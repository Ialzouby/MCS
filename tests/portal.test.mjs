import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ids, initialize } from '../src/server/portal/database.ts';
import { dispatch } from '../src/server/portal/http.ts';
import { drainPreviewAnalysis } from '../src/server/portal/analysis.ts';
import { awsAnalysisProviders, screeningModel, syntheticAnalysisProviders } from '../src/server/portal/analysis-providers.ts';

const origin = 'http://127.0.0.1:3000';

function createPreview(t) {
  const db = initialize(new DatabaseSync(':memory:'));
  t.after(() => db.close());
  async function request(route, { method = 'GET', body, cookie, urlOrigin = origin, caller = origin } = {}) {
    const url = new URL(`/api/${route}`, urlOrigin);
    const headers = { origin: caller, host: url.host };
    if (cookie) headers.cookie = cookie;
    if (body) headers['content-type'] = 'application/json';
    const response = await dispatch(db, new Request(url, { method, headers, body: body ? JSON.stringify(body) : undefined }),
      url.pathname.slice(5).split('/'));
    const setCookie = response.headers.get('set-cookie');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, data: await response.json(), cookie: setCookie?.split(';')[0], headers: response.headers };
  }
  const post = (route, body, cookie) => request(route, { method: 'POST', body, cookie });
  const patch = (route, body, cookie) => request(route, { method: 'PATCH', body, cookie });
  async function signIn(handle, options = {}) {
    const { data } = await request('demo');
    const body = { email: `${handle}@example.test`, password: data.password, ...options };
    const result = await post('auth/login', body);
    assert.equal(result.status, 200, result.data.error);
    assert.match(result.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
    return result.cookie;
  }
  return { db, request, post, patch, signIn };
}

test('signup, single-use verification and invitation, locked pending account, approval, and recovery', async t => {
  const { request, post } = createPreview(t);
  const { data: demo } = await request('demo');
  const { data: { invite } } = await post('demo/invite', { operator: demo.operator });
  const input = { email: 'new-review@example.test', password: 'Fictional-test-password', 'display name': 'Test member', cohort: 'adult', invite };
  assert.equal((await post('auth/signup', { ...input, cohort: 'under-13' })).status, 422);
  assert.equal((await post('auth/signup', { ...input, email: 'not-a-fixture@example.com' })).status, 422);
  assert.equal((await post('auth/signup', input)).status, 201);
  assert.equal((await post('auth/signup', { ...input, email: 'second@example.test' })).status, 422);
  assert.equal((await post('auth/login', input)).status, 403);
  const { data: withMail } = await request('demo');
  const verification = withMail.mail.find(item => item.email === input.email).code;
  assert.equal((await post('auth/verify', { code: verification })).status, 200);
  assert.equal((await post('auth/verify', { code: verification })).status, 422);
  const { cookie } = await post('auth/login', input);
  assert.ok(cookie);
  assert.equal((await request(`conversations/${ids.adultGroup}/messages`, { cookie })).status, 403);
  assert.equal((await post('application', { connections: ['Caregiver'], reason: 'Trying the test flow.', agreement: false }, cookie)).status, 422);
  assert.equal((await post('application', { connections: ['Caregiver'], reason: 'Trying the test flow.', agreement: true }, cookie)).status, 201);
  assert.equal((await request('account', { cookie })).data.account.application, 'pending');
  const { data: pending } = await request('demo');
  const entry = pending.applications.find(item => item.email === input.email);
  assert.equal((await post('demo/review', { operator: 'bad', id: entry.id, decision: 'approved' })).status, 403);
  assert.equal((await post('demo/review', { operator: demo.operator, id: entry.id, decision: 'approved' })).status, 200);
  assert.equal((await request('conversations', { cookie })).data.conversations[0].id, ids.adultGroup);
  assert.equal((await post('auth/recover', { email: input.email })).status, 200);
  const { data: mail } = await request('demo');
  const code = mail.mail.find(item => item.purpose === 'recover').code;
  assert.equal((await post('auth/reset', { code, password: 'New-fictional-password' })).status, 200);
  assert.equal((await request('conversations', { cookie })).status, 401);
  assert.equal((await post('auth/reset', { code, password: 'Different-fictional-password' })).status, 422);
  assert.equal((await post('auth/login', { ...input, password: 'New-fictional-password' })).status, 200);
});

test('adult request, acceptance, text limits, idempotent sends, and durable blocking', async t => {
  const { request, post, patch, signIn } = createPreview(t);
  const mariam = await signIn('mariam-demo');
  const samir = await signIn('samir-demo');
  const intro = { handle: 'samir-demo', body: 'Hello. Would you like to connect?', submission: 'synthetic-intro' };
  assert.equal((await post('message-requests', { ...intro, body: 'https://example.test/offer' }, mariam)).status, 422);
  const first = await post('message-requests', intro, mariam);
  assert.equal(first.status, 201);
  const conversation = first.data.conversation;
  assert.equal((await post('message-requests', intro, mariam)).data.conversation, conversation);
  assert.equal((await post('message-requests', { ...intro, submission: 'another-request' }, mariam)).status, 409);
  const route = `conversations/${conversation}/messages`;
  const payload = { body: 'Thanks for accepting.', submission: 'test-second-message' };
  assert.equal((await post(route, payload, mariam)).status, 409);
  const incoming = (await request(route, { cookie: samir })).data;
  assert.ok(incoming.conversation.request.incoming);
  assert.equal(incoming.messages[0].body, intro.body);
  const reply = `message-requests/${incoming.conversation.request.id}`;
  assert.equal((await patch(reply, { action: 'accept' }, mariam)).status, 404);
  assert.equal((await patch(reply, { action: 'accept' }, samir)).status, 200);
  const sent = await post(route, payload, mariam);
  assert.equal(sent.status, 201);
  assert.equal((await post(route, payload, mariam)).data.id, sent.data.id);
  assert.equal((await post(route, { ...payload, body: 'Conflicting content.' }, mariam)).status, 409);
  assert.equal((await post(route, { body: 'a'.repeat(1001), submission: 'too-long-message' }, samir)).status, 422);
  assert.equal((await request(`${route}?after=${incoming.messages[0].seq}`, { cookie: samir })).data.messages[0].body, payload.body);
  assert.equal((await patch(`conversations/${conversation}`, { action: 'block' }, samir)).status, 200);
  assert.equal((await post(route, { ...payload, submission: 'blocked-send-1' }, mariam)).status, 409);
  assert.equal((await post(route, { ...payload, submission: 'blocked-send-2' }, samir)).status, 409);
});

test('cohort separation, staff second factor, assignment, and revocation', async t => {
  const { db, request, post, patch, signIn } = createPreview(t);
  const adult = await signIn('mariam-demo');
  const teen = await signIn('noor-demo');
  const pending = await signIn('pending-demo');
  const unrelated = await signIn('layla-demo');
  const { data: demo } = await request('demo');
  assert.equal((await post('auth/login', { email: 'reviewer-demo@example.test', password: demo.password })).status, 403);
  const reviewer = await signIn('reviewer-demo', { 'staff code': demo.staffCode });
  assert.equal((await request(`conversations/${ids.teenGroup}/messages`, { cookie: adult })).status, 404);
  assert.equal((await request(`conversations/${ids.adultGroup}/messages`, { cookie: teen })).status, 404);
  assert.equal((await request(`conversations/${ids.adultGroup}/messages`, { cookie: pending })).status, 403);
  assert.equal((await request(`conversations/${ids.adultGroup}/messages`, { cookie: unrelated })).status, 404);
  assert.equal((await request(`conversations/${ids.support}/messages`, { cookie: reviewer })).status, 200);
  assert.equal((await request(`conversations/${ids.teenGroup}/messages`, { cookie: reviewer })).status, 404);
  assert.equal((await post('message-requests', { handle: 'noor-demo', body: 'Hello Noor.', submission: 'restricted-intro' }, adult)).status, 404);
  assert.equal((await post('message-requests', { handle: 'mariam-demo', body: 'Hello Mariam.', submission: 'restricted-teen' }, teen)).status, 403);
  assert.equal((await patch(`conversations/${ids.adultGroup}`, { action: 'leave' }, adult)).status, 200);
  assert.equal((await request(`conversations/${ids.adultGroup}/messages`, { cookie: adult })).status, 404);
  db.prepare("UPDATE accounts SET status='suspended' WHERE id=?").run(ids.teen);
  assert.equal((await request(`conversations/${ids.support}/messages?after=0`, { cookie: teen })).status, 401);
  assert.equal((await post('auth/logout', {}, reviewer)).status, 200);
  assert.equal((await request('conversations', { cookie: reviewer })).status, 401);
});

test('preview rejects non-loopback hosts and cross-origin actions', async t => {
  const { request } = createPreview(t);
  assert.equal((await request('demo', { urlOrigin: 'https://example.test' })).status, 404);
  assert.equal((await request('auth/logout', { method: 'POST', caller: 'https://example.test', body: {} })).status, 403);
});

test('message rate limit, current request preference, group history and unread state', async t => {
  const { request, post, patch, signIn } = createPreview(t);
  const mariam = await signIn('mariam-demo');
  const samir = await signIn('samir-demo');
  assert.equal((await patch('account', { requests: false }, samir)).status, 200);
  assert.equal((await post('message-requests', { handle: 'samir-demo', body: 'Hi.', submission: 'disabled-pref' }, mariam)).status, 404);
  for (let index = 0; index < 15; index++) {
    assert.equal((await post(`conversations/${ids.adultGroup}/messages`, { body: `Practice note ${index}`, submission: `test-msg-${index}` }, mariam)).status, 201);
  }
  const limited = await post(`conversations/${ids.adultGroup}/messages`, { body: 'Extra note.', submission: 'test-msg-final' }, mariam);
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('retry-after'));
  const thread = await request(`conversations/${ids.adultGroup}/messages`, { cookie: samir });
  assert.equal(thread.data.conversation.unread, 15);
  const sequence = thread.data.messages.at(-1).seq;
  assert.equal((await patch(`conversations/${ids.adultGroup}`, { action: 'seen', sequence }, samir)).status, 200);
  assert.equal((await request('conversations', { cookie: samir })).data.conversations[0].unread, 0);
});

test('screening, sentiment, held message privacy and release order are independent', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const sender = await signIn('mariam-demo');
  const receiver = await signIn('samir-demo');
  const { data: { operator } } = await request('demo');
  const route = `conversations/${ids.adultGroup}/messages`;
  const inspect = id => post('demo/message-evidence', { operator, id });
  const send = async (body, submission) => {
    const result = await post(route, { body, submission }, sender);
    assert.equal(result.status, 201);
    await drainPreviewAnalysis(db);
    return result.data.id;
  };

  const grief = await send('I am scared about treatment, but grateful for your support.', 'safety-grief');
  const flagged = await send('Nobody wants you here.', 'safety-harassment');
  const held = await send('I will hurt you.', 'safety-threat');
  const later = await send('I can join the next group meeting.', 'safety-later');
  const griefResult = (await inspect(grief)).data;
  assert.equal(griefResult.jobs.sentiment.result, 'mixed');
  assert.deepEqual(griefResult.jobs.screening.result, { category: 'clear', severity: 'none' });
  assert.equal(griefResult.case, null);
  const flaggedResult = (await inspect(flagged)).data;
  assert.equal(flaggedResult.case.category, 'harassment');
  assert.equal(flaggedResult.delivery, 'released');
  const heldResult = (await inspect(held)).data;
  assert.equal(heldResult.delivery, 'held');
  assert.equal(heldResult.case.category, 'threat');
  assert.equal(heldResult.jobs.sentiment.result, 'negative');
  assert.equal((await post('demo/message-evidence', { operator: 'incorrect', id: held }, receiver)).status, 403);
  const receiverBefore = (await request(route, { cookie: receiver })).data;
  assert.equal(receiverBefore.messages.some(message => message.id === held), false);
  assert.equal(receiverBefore.queued.length, 0);
  assert.ok((await request(route, { cookie: sender })).data.queued.some(message => message.id === held));
  const after = receiverBefore.messages.find(message => message.id === later).seq;
  assert.equal((await post('demo/hold-decision', { operator, id: held, action: 'release' })).data.delivery, 'released');
  assert.deepEqual((await request(`${route}?after=${after}`, { cookie: receiver })).data.messages.map(message => message.id), [held]);
  assert.equal((await inspect(held)).data.case.status, 'resolved');
});

test('outages retry independently and keep a held introduction private until review', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const sender = await signIn('mariam-demo');
  const receiver = await signIn('samir-demo');
  const { data: { operator } } = await request('demo');
  const toggle = (pipeline, available) => post('demo/analysis-availability', { operator, pipeline, available });
  const inspect = id => post('demo/message-evidence', { operator, id });
  const retry = id => post('demo/analysis-retry', { operator, id });

  assert.equal((await toggle('sentiment', false)).status, 200);
  const group = await post(`conversations/${ids.adultGroup}/messages`, { body: 'Thank you for listening.', submission: 'sentiment-outage' }, sender);
  await drainPreviewAnalysis(db);
  const delayed = (await inspect(group.data.id)).data;
  assert.equal(delayed.delivery, 'released');
  assert.equal(delayed.jobs.sentiment.status, 'pending');
  assert.equal(delayed.jobs.sentiment.attempts, 1);
  await toggle('sentiment', true);
  assert.equal((await retry(group.data.id)).data.jobs.sentiment.result, 'positive');

  await toggle('screening', false);
  const created = await post('message-requests', { handle: 'samir-demo', body: 'Hello. I would like to connect.', submission: 'screening-outage' }, sender);
  assert.equal(created.status, 201);
  await drainPreviewAnalysis(db);
  const path = `conversations/${created.data.conversation}/messages`;
  const pending = (await request(path, { cookie: sender })).data.queued[0];
  assert.equal(pending.status, 'pending');
  assert.equal((await request(path, { cookie: receiver })).status, 404);
  assert.ok(!(await request('conversations', { cookie: receiver })).data.conversations.some(conversation => conversation.id === created.data.conversation));
  assert.equal((await inspect(pending.id)).data.jobs.sentiment.status, 'complete');
  assert.equal((await retry(pending.id)).data.jobs.screening.attempts, 2);
  const held = (await retry(pending.id)).data;
  assert.equal(held.delivery, 'held');
  assert.equal(held.jobs.screening.attempts, 3);
  assert.equal(held.jobs.screening.status, 'unavailable');
  assert.equal(held.case.category, 'screening_unavailable');
  await toggle('screening', true);
  assert.equal((await retry(pending.id)).status, 409);
  assert.equal((await inspect(pending.id)).data.delivery, 'held');
  assert.equal((await post('demo/hold-decision', { operator, id: pending.id, action: 'withhold' })).data.delivery, 'withheld');
  assert.equal((await request(path, { cookie: receiver })).status, 404);
});

test('a member can report an accessible unflagged message without exposing the reporter', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const sender = await signIn('samir-demo');
  const reporter = await signIn('mariam-demo');
  const outsider = await signIn('layla-demo');
  const { data: { operator } } = await request('demo');
  const posted = await post(`conversations/${ids.adultGroup}/messages`, { body: 'Please remember the next group meeting.', submission: 'message-to-report' }, sender);
  await drainPreviewAnalysis(db);
  assert.equal((await post('demo/message-evidence', { operator, id: posted.data.id })).data.case, null);
  const payload = { conversation: ids.adultGroup, message: posted.data.id, explanation: 'Fictional concern about the wider conversation.', submission: 'test-member-report' };
  assert.equal((await post('reports', payload, outsider)).status, 404);
  const report = await post('reports', payload, reporter);
  assert.equal(report.status, 201);
  assert.equal((await post('reports', payload, reporter)).data.id, report.data.id);
  assert.equal((await post('reports', { ...payload, explanation: 'Changed report text.' }, reporter)).status, 409);
  assert.equal((await post('demo/report-evidence', { operator: '', id: report.data.id }, sender)).status, 403);
  const evidence = (await post('demo/report-evidence', { operator, id: report.data.id })).data;
  assert.equal(evidence.source, 'member');
  assert.equal(evidence.status, 'received');
  assert.ok(!('reporter' in evidence) && !('explanation' in evidence));
});

test('supervised teen messages in both directions get independent analysis', async t => {
  const { db, post, request, signIn } = createPreview(t);
  const { data: { operator, staffCode } } = await request('demo');
  const teen = await signIn('noor-demo');
  const staff = await signIn('reviewer-demo', { 'staff code': staffCode });
  for (const [body, submission, session] of [['Could we talk about a worry?', 'teen-analysis', teen], ['Thank you for reaching out.', 'staff-analysis', staff]]) {
    const result = await post(`conversations/${ids.support}/messages`, { body, submission }, session);
    assert.equal(result.status, 201);
    await drainPreviewAnalysis(db);
    const { data } = await post('demo/message-evidence', { operator, id: result.data.id });
    assert.equal(data.jobs.screening.status, 'complete');
    assert.equal(data.jobs.sentiment.status, 'complete');
  }
});

test('a reviewer cannot deliver a previously held direct message after contact is blocked', async t => {
  const { db, post, patch, request, signIn } = createPreview(t);
  const sender = await signIn('mariam-demo');
  const receiver = await signIn('samir-demo');
  const { data: { operator } } = await request('demo');
  const opened = await post('message-requests', { handle: 'samir-demo', body: 'Hello Samir.', submission: 'late-hold-intro' }, sender);
  await drainPreviewAnalysis(db);
  const conversation = opened.data.conversation;
  const route = `conversations/${conversation}/messages`;
  const incoming = (await request(route, { cookie: receiver })).data;
  assert.equal((await patch(`message-requests/${incoming.conversation.request.id}`, { action: 'accept' }, receiver)).status, 200);
  const held = await post(route, { body: 'I will hurt you.', submission: 'late-held-threat' }, sender);
  await drainPreviewAnalysis(db);
  assert.equal((await post('demo/message-evidence', { operator, id: held.data.id })).data.delivery, 'held');
  assert.equal((await patch(`conversations/${conversation}`, { action: 'block' }, receiver)).status, 200);
  assert.equal((await post('demo/hold-decision', { operator, id: held.data.id, action: 'release' })).data.delivery, 'withheld');
  assert.ok(!(await request(route, { cookie: receiver })).data.messages.some(message => message.id === held.data.id));
});

test('local context fixture detects repeated pressure and keeps distress distinct', async () => {
  const provider = syntheticAnalysisProviders(() => true);
  const message = 'Send me your phone number.';
  assert.equal((await provider.screen({ text: message, preceding: [] })).category, 'clear');
  assert.deepEqual(await provider.screen({ text: message, preceding: [{ text: 'No, please stop asking.', sameSender: false }] }),
    { category: 'off_platform_pressure', severity: 'review' });
  assert.deepEqual(await provider.screen({ text: 'I feel hopeless and would like support.', preceding: [] }), { category: 'distress', severity: 'review' });
});

test('AWS adapters use bounded text-only inputs and reject unexpected responses', async () => {
  let bedrockInput, comprehendInput;
  const provider = awsAnalysisProviders({
    async converse(input) { bedrockInput = input; return { stopReason: 'end_turn', output: { message: { content: [{ text: '{"category":"clear","severity":"none"}' }] } } }; },
    async detectSentiment(input) { comprehendInput = input; return { Sentiment: 'MIXED' }; },
  });
  const prior = Array.from({ length: 5 }, (_, index) => ({ text: `Fictional prior ${index}`, sameSender: false }));
  assert.deepEqual(await provider.screen({ text: 'Fictional test text', preceding: prior }), { category: 'clear', severity: 'none' });
  assert.equal(bedrockInput.modelId, screeningModel);
  assert.deepEqual(JSON.parse(bedrockInput.messages[0].content[0].text), { target: 'Fictional test text', preceding: prior.slice(-3) });
  assert.equal(await provider.sentiment('Fictional test text'), 'mixed');
  assert.deepEqual(comprehendInput, { LanguageCode: 'en', Text: 'Fictional test text' });
  const invalid = awsAnalysisProviders({
    async converse() { return { output: { message: { content: [{ text: '{"category":"distress","severity":"high"}' }] } } }; },
    async detectSentiment() { return { Sentiment: 'unexpected' }; },
  });
  await assert.rejects(() => invalid.screen({ text: 'Fictional test text', preceding: [] }));
  await assert.rejects(() => invalid.sentiment('Fictional test text'));
});

test('Phase 2 released messages keep their delivery position when the preview database upgrades', t => {
  const { db } = createPreview(t);
  const before = db.prepare('SELECT id,seq,created FROM messages ORDER BY seq').all();
  db.exec(`DROP INDEX messages_delivery_order;
    ALTER TABLE messages DROP COLUMN delivery_seq;
    ALTER TABLE messages DROP COLUMN released_at;`);
  initialize(db);
  const after = db.prepare('SELECT id,delivery_seq AS seq,released_at AS created FROM messages ORDER BY seq').all();
  assert.deepEqual(after, before);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM analysis_jobs').get().count, 0);
});

test('admin dashboard requires an active administrator grant and the staff factor', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const { data: fixture } = await request('demo');
  const member = await signIn('mariam-demo');
  const reviewer = await signIn('reviewer-demo', { 'staff code': fixture.staffCode });
  assert.equal((await request('admin/overview')).status, 401);
  assert.equal((await request('admin/overview', { cookie: member })).status, 403);
  assert.equal((await request('admin/cases', { cookie: reviewer })).status, 403);
  assert.equal((await post('auth/login', { email: 'admin-demo@example.test', password: fixture.password })).status, 403);
  const admin = await signIn('admin-demo', { 'staff code': fixture.staffCode });
  assert.equal((await request('account', { cookie: admin })).data.account.admin, true);
  assert.equal((await request('admin/overview?days=30', { cookie: admin })).data.activity.length, 30);
  const privateCase = 'assigned-teen-fixture';
  db.prepare(`INSERT INTO report_cases(id,conversation,source,category,status,explanation,created)
    VALUES(?,?,'screening','child_safety','received','Fictional scoped evidence.',?)`).run(privateCase, ids.support, Date.now());
  assert.ok((await request('admin/cases', { cookie: admin })).data.cases.some(item => item.id === privateCase));
  db.prepare('UPDATE admin_grants SET safeguarding=0 WHERE account=?').run(ids.administrator);
  assert.equal((await request(`admin/cases/${privateCase}`, { cookie: admin })).status, 404);
  assert.ok(!(await request('admin/cases', { cookie: admin })).data.cases.some(item => item.id === privateCase));
  db.prepare('DELETE FROM admin_grants WHERE account=?').run(ids.administrator);
  assert.equal((await request('admin/overview', { cookie: admin })).status, 403);
});

test('admin follows up on an application, reviews the answers and approves membership', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const { data: fixture } = await request('demo');
  const admin = await signIn('admin-demo', { 'staff code': fixture.staffCode });
  const applicant = await signIn('pending-demo');
  const path = `admin/applications/${ids.pending}`;
  assert.equal((await request(path, { cookie: applicant })).status, 403);
  assert.equal((await request('admin/applications?status=pending', { cookie: admin })).data.applications[0].email, undefined);
  assert.deepEqual((await request(path, { cookie: admin })).data.connections, ['Caregiver']);
  assert.equal((await post(path, { decision: 'needs_information', 'follow-up': 'Please supply a fictional update.' }, admin)).status, 200);
  assert.equal((await request('account', { cookie: applicant })).data.account.followUp, 'Please supply a fictional update.');
  assert.equal((await request('conversations', { cookie: applicant })).status, 403);
  assert.equal((await post('application', { connections: ['Friend'], reason: 'Here is the fictional update.', agreement: true }, applicant)).status, 201);
  assert.equal((await post(path, { decision: 'approved' }, admin)).status, 200);
  assert.equal((await request('account', { cookie: applicant })).data.account.canMessage, true);
  assert.ok(db.prepare("SELECT 1 FROM audit WHERE actor=? AND action='application-approved'").get(ids.administrator));
  assert.equal((await post(path, { decision: 'declined' }, admin)).status, 409);
});

test('sample activity is idempotent, and small sentiment samples stay private', async t => {
  const { request, post, signIn } = createPreview(t);
  const { data: fixture } = await request('demo');
  const admin = await signIn('admin-demo', { 'staff code': fixture.staffCode });
  assert.equal((await request('admin/overview', { cookie: admin })).data.sentiment.breakdown, null);
  assert.equal((await post('demo/admin-sample', { operator: 'bad' })).status, 403);
  assert.equal((await post('demo/admin-sample', { operator: fixture.operator })).data.created, true);
  assert.equal((await post('demo/admin-sample', { operator: fixture.operator })).data.created, false);
  const { data } = await request('admin/overview', { cookie: admin });
  assert.equal(data.sentiment.analyzed, 12);
  assert.equal(data.sentiment.breakdown.reduce((total, label) => total + label.count, 0), 12);
  assert.equal(data.counts.memberReports, 1);
  assert.equal(data.counts.screeningFlags, 2);
  assert.equal(data.counts.urgentCases, 1);
  assert.ok(!JSON.stringify(data).includes('Thank you for listening'));
});

test('case assignment bounds evidence, and members see only their own updates and appeals', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const { data: fixture } = await request('demo');
  const admin = await signIn('admin-demo', { 'staff code': fixture.staffCode });
  const sender = await signIn('mariam-demo');
  const reporter = await signIn('samir-demo');
  const path = `conversations/${ids.adultGroup}/messages`;
  const sent = await post(path, { body: 'I am worried about the appointment.', submission: 'case-evidence-test' }, sender);
  await drainPreviewAnalysis(db);
  const report = await post('reports', { conversation: ids.adultGroup, message: sent.data.id, explanation: 'Fictional report.', submission: 'admin-evidence-report' }, reporter);
  const casePath = `admin/cases/${report.data.id}`;
  const sendAction = (action, note) => post(casePath, { action, 'review note': note }, admin);
  assert.equal((await request(casePath, { cookie: reporter })).status, 403);
  assert.equal((await request(casePath, { cookie: admin })).data.evidence, null);
  assert.equal((await sendAction('claim')).data.evidence.message.body, 'I am worried about the appointment.');
  const scoped = await request(casePath, { cookie: admin });
  assert.equal(scoped.data.evidence.message.analysis.sentiment.result, 'negative');
  assert.ok(!JSON.stringify(scoped.data).includes(ids.peer));
  assert.ok(!JSON.stringify(scoped.data).includes('Welcome, Mariam'));
  assert.equal((await sendAction('start')).data.status, 'in_review');
  assert.equal((await sendAction('warn', 'Fictional rule reminder.')).status, 200);
  assert.equal((await sendAction('remove_message', 'Fictional removal.')).status, 200);
  const withdrawn = (await request(path, { cookie: reporter })).data;
  assert.ok(withdrawn.withdrawn.includes(sent.data.id));
  assert.ok(!withdrawn.messages.some(message => message.id === sent.data.id));
  assert.equal((await sendAction('resolve', 'Fictional resolution.')).data.status, 'resolved');
  assert.equal((await request('account/updates', { cookie: reporter })).data.reports[0].status, 'resolved');
  assert.equal((await request('account/updates', { cookie: reporter })).data.notices.length, 0);
  assert.ok((await request('account/updates', { cookie: sender })).data.notices.length > 0);
  assert.equal((await post(`account/appeals/${report.data.id}`, { appeal: 'Fictional appeal.' }, reporter)).status, 404);
  assert.equal((await post(`account/appeals/${report.data.id}`, { appeal: 'Fictional appeal.' }, sender)).status, 201);
  assert.equal((await request(casePath, { cookie: admin })).data.status, 'appealed');
  assert.equal((await sendAction('start')).data.status, 'in_review');
  assert.equal((await sendAction('resolve', 'Appeal reviewed.')).data.status, 'resolved');
});

test('a scoped suspension revokes sessions, and reinstatement requires a fresh sign-in', async t => {
  const { db, request, post, signIn } = createPreview(t);
  const { data: fixture } = await request('demo');
  const admin = await signIn('admin-demo', { 'staff code': fixture.staffCode });
  const priorSession = await signIn('mariam-demo');
  const message = await post(`conversations/${ids.adultGroup}/messages`, { body: 'I will hurt you.', submission: 'test-suspension' }, priorSession);
  await drainPreviewAnalysis(db);
  const queue = (await request('admin/cases', { cookie: admin })).data.cases;
  const path = `admin/cases/${queue[0].id}`;
  const act = (action, note) => post(path, { action, 'review note': note }, admin);
  assert.equal((await act('claim')).data.evidence.message.id, message.data.id);
  assert.equal((await post('demo/hold-decision', { operator: fixture.operator, id: message.data.id, action: 'release' })).status, 409);
  await act('start');
  assert.equal((await act('resolve', 'Without hold decision')).status, 409);
  assert.equal((await act('withhold', 'Keep the synthetic message private.')).status, 200);
  assert.equal((await act('suspend', 'Fictional suspension.')).status, 200);
  assert.equal((await request('conversations', { cookie: priorSession })).status, 401);
  await act('resolve', 'Fictional resolved case.');
  assert.equal((await act('record_appeal', 'Synthetic appeal from the support channel.')).data.status, 'appealed');
  await act('start');
  assert.equal((await act('reinstate', 'Access restored after fictional appeal.')).status, 200);
  assert.equal((await request('conversations', { cookie: priorSession })).status, 401);
  assert.equal((await request('conversations', { cookie: await signIn('mariam-demo') })).status, 200);
});
