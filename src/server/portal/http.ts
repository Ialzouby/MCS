import type { DatabaseSync } from 'node:sqlite';
import { accountView, apply, currentAccount, decideApplication, demoView, issueInvite, login, PortalError, redeemMail, requestMail,
  requireAccount, requireAdmin, requireMember, requireOperator, reviewApplication, sessionSeconds, signup } from './accounts.ts';
import { listConversations, messages, openRequest, respondToRequest, sendMessage, updateConversation } from './conversations.ts';
import { analysisAvailability, analysisEvidence, decidePreviewHold, drainPreviewAnalysis, retryPreviewAnalysis, setAnalysisAvailability } from './analysis.ts';
import { createReport, reportEvidence } from './reports.ts';
import { accountUpdates, applicationForReview, applicationsForReview, caseForReview, caseQueue, dashboardOverview, reviewCase, submitAppeal } from './admin.ts';
import { loadAdminSample } from './admin-sample.ts';
import { hash } from './database.ts';

const cookieName = 'mcs_demo_session';
const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isLoopback(request: Request) {
  const url = new URL(request.url);
  try {
    const host = new URL(`${url.protocol}//${request.headers.get('host') || url.host}`);
    return loopback.has(url.hostname) && loopback.has(host.hostname);
  } catch {
    return false;
  }
}

export function previewResponse(value: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}

export function previewError(error: unknown) {
  if (error instanceof PortalError) return previewResponse({ error: error.message }, error.status, error.retry ? { 'Retry-After': String(error.retry) } : {});
  return previewResponse({ error: 'The synthetic service could not complete this request. Try again.' }, 500);
}

async function requestBody(request: Request) {
  const url = new URL(request.url);
  const actualHost = request.headers.get('host') || url.host;
  if (request.headers.get('origin') !== `${url.protocol}//${actualHost}` ||
      !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new PortalError(403, 'Only same-origin preview actions are allowed.');
  }
  const text = await request.text();
  try {
    if (text.length > 16_000) throw new Error();
    const input: unknown = JSON.parse(text);
    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error();
    return input as Record<string, unknown>;
  } catch {
    throw new PortalError(422, 'Invalid request data.');
  }
}

function sessionToken(request: Request) {
  const session = request.headers.get('cookie')?.split(/;\s*/).find(value => value.startsWith(`${cookieName}=`));
  return session?.slice(cookieName.length + 1) ?? '';
}

function sessionCookie(request: Request, value: string, expires: number) {
  return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${expires}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
}

type Schedule = (job: () => Promise<void>) => void;

export async function dispatch(db: DatabaseSync, request: Request, path: string[], schedule: Schedule = job => { void job(); }) {
  if (!isLoopback(request)) return previewResponse({ error: 'Not found.' }, 404);
  try {
    const route = path.join('/');
    const method = request.method;
    const session = sessionToken(request);
    const wakeAnalysis = () => schedule(async () => {
      try { await drainPreviewAnalysis(db); } catch { console.error('Preview analysis could not drain queued work.'); }
    });

    if (path[0] === 'admin') {
      const owner = requireAdmin(db, session);
      const filters = new URL(request.url).searchParams;
      if (method === 'GET') {
        if (route === 'admin/overview') return previewResponse(dashboardOverview(db, filters.get('days') === '30' ? 30 : 7));
        if (route === 'admin/applications') return previewResponse({ applications: applicationsForReview(db, filters.get('status') ?? 'pending') });
        if (route === 'admin/cases') return previewResponse({ cases: caseQueue(db, owner, filters.get('status') ?? 'open') });
        if (path.length === 3 && path[1] === 'applications') return previewResponse(applicationForReview(db, path[2], owner));
        if (path.length === 3 && path[1] === 'cases') return previewResponse(caseForReview(db, path[2], owner));
      } else if (method === 'POST' && path.length === 3) {
        const input = await requestBody(request);
        if (path[1] === 'applications') {
          decideApplication(db, path[2], owner.id, input);
          return previewResponse({ ok: true });
        }
        if (path[1] === 'cases') {
          reviewCase(db, path[2], owner, input);
          return previewResponse(caseForReview(db, path[2], owner));
        }
      }
      return previewResponse({ error: 'Not found.' }, 404);
    }

    if (method === 'GET') {
      if (route === 'demo') return previewResponse({ ...demoView(db), availability: analysisAvailability(db) });
      if (route === 'account') {
        const account = currentAccount(db, session);
        return previewResponse({ account: account ? accountView(db, account) : null });
      }
      if (route === 'account/updates') return previewResponse(accountUpdates(db, requireAccount(db, session)));
      if (route === 'conversations') {
        const member = requireMember(db, session);
        wakeAnalysis();
        return previewResponse({ conversations: listConversations(db, member) });
      }
      if (path[0] === 'conversations' && path.length === 3 && path[2] === 'messages') {
        const member = requireMember(db, session);
        wakeAnalysis();
        return previewResponse(messages(db, member, path[1], new URL(request.url).searchParams));
      }
    }

    if (method === 'POST' || method === 'PATCH') {
      const input = await requestBody(request);
      if (method === 'POST') {
        switch (route) {
          case 'auth/signup': signup(db, input); return previewResponse({ ok: true }, 201);
          case 'auth/resend': requestMail(db, input, 'verify'); return previewResponse({ ok: true });
          case 'auth/recover': requestMail(db, input, 'recover'); return previewResponse({ ok: true });
          case 'auth/verify': redeemMail(db, input, 'verify'); return previewResponse({ ok: true });
          case 'auth/reset': redeemMail(db, input, 'recover'); return previewResponse({ ok: true });
          case 'auth/login': {
            const nextSession = login(db, input);
            if (session) db.prepare('DELETE FROM sessions WHERE digest=?').run(hash(session));
            return previewResponse({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, nextSession, sessionSeconds) });
          }
          case 'auth/logout':
            if (session) db.prepare('DELETE FROM sessions WHERE digest=?').run(hash(session));
            return previewResponse({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
          case 'application':
            apply(db, requireAccount(db, session), input);
            return previewResponse({ ok: true }, 201);
          case 'demo/invite':
            requireOperator(db, input);
            return previewResponse({ invite: issueInvite(db) }, 201);
          case 'demo/review':
            reviewApplication(db, input);
            return previewResponse({ ok: true });
          case 'demo/admin-sample':
            requireOperator(db, input);
            return previewResponse(await loadAdminSample(db));
          case 'demo/message-evidence':
            requireOperator(db, input);
            return previewResponse(analysisEvidence(db, String(input.id ?? '')));
          case 'demo/report-evidence':
            requireOperator(db, input);
            return previewResponse(reportEvidence(db, String(input.id ?? '')));
          case 'demo/analysis-availability':
            requireOperator(db, input);
            setAnalysisAvailability(db, input.pipeline, input.available);
            return previewResponse(analysisAvailability(db));
          case 'demo/analysis-retry':
            requireOperator(db, input);
            retryPreviewAnalysis(db, String(input.id ?? ''));
            await drainPreviewAnalysis(db);
            return previewResponse(analysisEvidence(db, String(input.id ?? '')));
          case 'demo/hold-decision':
            requireOperator(db, input);
            decidePreviewHold(db, String(input.id ?? ''), input.action);
            return previewResponse(analysisEvidence(db, String(input.id ?? '')));
          case 'reports':
            return previewResponse(createReport(db, requireMember(db, session), input), 201);
          case 'message-requests': {
            const result = openRequest(db, requireMember(db, session), input);
            wakeAnalysis();
            return previewResponse(result, 201);
          }
        }
        if (path[0] === 'conversations' && path.length === 3 && path[2] === 'messages') {
          const result = sendMessage(db, requireMember(db, session), path[1], input);
          wakeAnalysis();
          return previewResponse(result, 201);
        }
        if (path[0] === 'account' && path[1] === 'appeals' && path.length === 3) {
          submitAppeal(db, requireAccount(db, session), path[2], input);
          return previewResponse({ ok: true }, 201);
        }
      }

      if (method === 'PATCH') {
        if (route === 'account') {
          const member = requireMember(db, session);
          if (member.cohort !== 'adult' || member.role !== 'member' || typeof input.requests !== 'boolean') {
            throw new PortalError(422, 'This setting is for adult peer requests.');
          }
          db.prepare('UPDATE accounts SET requests=? WHERE id=?').run(Number(input.requests), member.id);
          return previewResponse({ ok: true });
        }
        if (path[0] === 'message-requests' && path.length === 2) return previewResponse(respondToRequest(db, requireMember(db, session), path[1], input));
        if (path[0] === 'conversations' && path.length === 2) {
          updateConversation(db, requireMember(db, session), path[1], input);
          return previewResponse({ ok: true });
        }
      }
    }
    return previewResponse({ error: 'Not found.' }, 404);
  } catch (error) {
    return previewError(error);
  }
}
