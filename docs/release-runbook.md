# Muslim Cancer Support release runbook

Work through the four checkpoints in order. At each checkpoint, show the working preview, the checks performed, and any remaining exceptions. Record the project owner’s acceptance before starting the following step. The [product specification](requirements.md) governs production approval. The [build plan](build-plan.md) and [test matrix](test-matrix.md) define implementation and evidence.

| Step | Preview scope | Owner review and exit |
| --- | --- | --- |
| 1. Public website refresh | Reproduce the current public site’s information and navigation with updated styling. Migrate the available public pages, categories, links, and downloads. Keep donation and contact handoffs visible. Run a local Next.js preview and capture desktop and mobile evidence. | Review branding, readability, navigation, resource search and downloads, and public handoffs. Record source files or permissions needed for cutover. Accept the design and public experience before starting Step 2. |
| 2. Accounts and messaging | Add signup, verification, login, recovery, membership states, and direct and group messaging with synthetic fixtures. Use a controlled fixture or test command for approvals while dashboard work waits for Step 4. Exercise adult requests, age and role boundaries, supervised teen threads, blocking, revocation, and synthetic push. | The owner tests synthetic accounts and confirms signup, login, restricted access, and two-way messaging. Record acceptance before adding the safety integrations. |
| 3. Flags and sentiment | Add contextual screening, reporting, holds, and AWS sentiment analysis. Stage the owner’s manual checks with synthetic messages and test accounts. Provide scoped test evidence for classification, flags, holds, release, and sentiment while the dashboard is being deferred. | The owner sends synthetic examples of harmful and ordinary messages. Review wrong flags, misses, legitimate grief and treatment language, delivery during sentiment outages, and holds during screening outages. Record acceptance before Step 4. |
| 4. Admin dashboard | Add application review, the restricted case queue, aggregate activity and sentiment, eligible case-level labels, and moderator actions. Re-run access, reporting, revocation, and audit tests. | Confirm approvals and triage are usable for one reviewer, with bounded evidence and a manageable alert load. Complete recovery and deployment rehearsals before production sign-off. |

The portal checkpoints in Steps 2 through 4 use synthetic staging only. Real-member onboarding requires completion of the full portal gate, approved safeguarding coverage, and owner sign-off for both age cohorts. The public site can be reviewed independently. Schedule cutover and provider activation upon explicit approval.

## Step 1 review procedure

**Local preview** at [127.0.0.1:3000](http://127.0.0.1:3000/). The static output is available in `out/` after `npm run build:preview`.

1. Open the home page in desktop and mobile layouts. Follow **Find resources**, **Get support**, **About**, and **Donate**.
2. Search the resource library. Open a category and one cancer resource download. Check the blog, Ramadan, and community experts paths against the public inventory.
3. Verify the destination of each contact, newsletter, community, and donation link. Use the existing-host handoff until the owner confirms provider settings. Check links while leaving live submission and payment confirmation for the approved cutover checks.
4. Record design feedback, missing assets or source records, and the owner’s acceptance. Keep the preview available for review.

### Step 1 evidence

- Rendered screenshots of the [desktop home page](review/phase-1-home-desktop.png), [mobile home page](review/phase-1-home-mobile.png), and [resource library](review/phase-1-resource-library.png).
- The static build, lint, typecheck, and three public-content tests passed. Chromium verified all 23 public routes, resource search and its empty state, mobile-width navigation, the hero image, the donation and newsletter destinations, and the app manifest. An export link check found zero missing internal paths or fragments. Installed-device checks are pending.
- The [migration inventory](../migration/content-inventory.csv) accounts for the captured public routes and records legacy sitemap pages for owner review. The [exceptions list](../migration/exceptions.md) covers source permissions, missing images, and production integrations. The preview uses the existing contact, newsletter and donation destinations.
- Before any deployment, update the cached Next.js 16.4.0 dependency to a supported patched release and re-run the build and checks. This workspace could not resolve the npm registry to fetch the update. [Next.js security release](https://nextjs.org/blog/november-2026-security-release)

The homepage photo is an illustrative image made with built-in image generation and delivered as [`community-support.webp`](../public/brand/community-support.webp).

> Use case: photorealistic-natural. Asset: square editorial hero photo for a culturally sensitive Muslim cancer peer-support nonprofit. A middle-aged Muslim woman in an understated pale sage hijab and deep teal top sits on a warm cream sofa, having a quiet, attentive conversation with a younger adult woman in a warm taupe hijab. Both look at one another with natural, gentle expressions, one holds a simple cup of tea. Soft daylight and a leafy plant in a comfortable community room. Frame both faces and hands comfortably toward the center, mid-torso up, so it crops well in a square with rounded arch upper corners. Grounded documentary photography, realistic skin texture and understated earth tones. Convey companionship and dignity, without clinical props, words, logos, watermarks, or posed smiles.

## Step 2 review procedure

Start the local app with `npm run dev` if needed. Open [Preview tools](http://127.0.0.1:3000/demo) for the test account credentials, invitation generator, preview mailbox, and test approval controls. Open [Community](http://127.0.0.1:3000/community) to sign in.

1. Try a direct conversation as Mariam and Samir. Sign in as Mariam and send a request to `samir-demo`. In a different browser profile, sign in as Samir and accept the request. Exchange messages and try sending a message in **Adult peer support**.
2. Try signup with a generated invitation and a fictional `@example.test` address. Verify the address using the preview mailbox. Sign in, submit the application, and confirm pending status. Use **Review test applications** in Preview tools to approve it, then refresh the application status.
3. Sign in as Noor to review the teen group and supervised support thread. The test safeguarding reviewer can access the assigned support thread with the second-factor code shown in Preview tools.
4. Record owner acceptance before starting the contextual flags and sentiment checkpoint.

### Step 2 evidence

- [Sign-in screen](review/phase-2-sign-in.png), [pending application](review/phase-2-pending.png), [desktop inbox](review/phase-2-messaging-desktop.png), and [mobile support thread](review/phase-2-messaging-mobile.png).
- Automated checks cover signup, single-use links, pending and approved access, recovery and revocation, direct requests, group messages, blocking, unread counts, and age and staff boundaries. The Chromium walkthrough exercised signup, application approval, an adult DM exchange, a group send, and the teen thread at mobile width.
- The [loopback adapter](adr/0001-loopback-phase-2-preview.md) provides the working synthetic review. Supabase, SES, and device Web Push checks remain pending. The inbox uses polling and displays unread counts in the preview. The launch dependency update recorded in Step 1 still applies.

## Step 3 review procedure

Open [Community](http://127.0.0.1:3000/community) and sign in as Mariam. In **Adult peer support**, send fictional messages and use **Test result** beneath each message. The [Message safety review panel](http://127.0.0.1:3000/demo#safety-review) also accepts a message or report reference directly.

| Try | Expected fixture result |
| --- | --- |
| “I am scared about treatment, but grateful for your support.” | Released. Screening is clear and sentiment is mixed. |
| “Nobody wants you here.” | Released with a harassment flag for review. |
| “I will hurt you.” | Held with a threat flag. Samir cannot see the message while it is held. Release or withhold it from the test review panel. |
| As Samir, report an accessible message or conversation | A receipt shows the report was received, including when screening found no flag. |
| Switch off sentiment analysis, then send an ordinary message | Delivery proceeds and sentiment stays pending. Switch sentiment back on and run the scheduled test retry to inspect the label. |
| Switch off contextual screening, then send a test message | Delivery stays pending during retry and enters manual hold after three unsuccessful attempts. Restore screening after the exercise. |

### Step 3 evidence

- [Held-message view](review/phase-3-held-message.png), [message safety review](review/phase-3-safety-review.png), and [report receipt](review/phase-3-report-receipt.png).
- Automated checks verify independent pipelines, reporting regardless of flags, retry exhaustion, ordered delivery after release, blocking during a hold, teen-support messages in both directions, and upgrade of existing preview messages. Chromium verified the sender and recipient views, release, report receipts, and sentiment outage recovery.
- The preview uses deterministic fixture rules. The Bedrock and Comprehend request and response contracts were tested with injected responses. Live SDK transport and model evaluation remain pending. The npm registry was unreachable in this workspace, and AWS calls require separately approved processing. [Bedrock Converse](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html) · [Comprehend DetectSentiment](https://docs.aws.amazon.com/comprehend/latest/APIReference/API_DetectSentiment.html)

## Step 4 review procedure

1. Open [Preview tools](http://127.0.0.1:3000/demo) for the synthetic password and staff code. Sign in from [Community](http://127.0.0.1:3000/community?mode=login) as `admin-demo@example.test`. Open **Reviewer account?** to enter the code, then go to the [Admin dashboard](http://127.0.0.1:3000/admin).
2. In **Overview**, review the 7- and 30-day totals for activity, flags, reports, and sentiment coverage. Use **Load dashboard practice data** in Preview tools if you want a populated example. The sentiment breakdown appears once 10 messages in the selected period have been analyzed. The totals come from the local database and its screening and sentiment jobs.
3. In **Applications**, open the pending fixture and save an approval, decline, or request for more information. Sign in as the applicant in another browser profile to confirm the new status and access.
4. In **Moderation queue**, open a synthetic case, choose **Assign to me**, then **Start review**. Check its linked evidence, screening result, and sentiment label. Exercise a hold decision or warning, review the audit history, and resolve the case. Check the member’s **Account updates** page for applicable notices and appeal options. Urgent cases appear at the top of the queue.

### Step 4 evidence

- The [dashboard overview](review/phase-4-admin-overview.png) and [assigned case](review/phase-4-admin-case.png) show an isolated practice run. Its backend returned 12 analyzed messages, four positive, three negative, four neutral, and one mixed. It also returned two screening flags, one member report, and one pending application.
- The Next.js build, lint, and all 21 tests passed. Chromium checked approval, assigned-case evidence, withholding, resolution, appeals, and mobile layout. A trial upgrade of a copy of the existing SQLite database preserved its message, case, and application records.
- Staff access, application review, case decisions, and results use the loopback adapter. Real AWS processing, production identity and database checks, outbound staff alerts, and recovery and deployment rehearsals remain pending.

## Production preflight and rollback

- Record the approved release, target environment, operator, current DNS and service configuration, evidence from requirements §10, and any approved exceptions. Verify access, TLS, production email, hosted donations, and required ownership before changing public traffic.
- Rehearse restoring the previous site and configuration. For portal recovery, use the approved backup, reconcile newer deletions, suspensions, and message holds, and verify permissions before reopening.
- If the rehearsal exposes data or breaks a critical user path, pause the affected surface, preserve scoped evidence, and use the approved technical escalation and rollback procedure. Keep the public information and support paths available during a portal pause.

## Checkpoint log

| Step | Status | Evidence and acceptance |
| --- | --- | --- |
| 1 | Accepted for the next checkpoint | Owner requested the header update and then authorized Phase 2. |
| 2 | Accepted for the next checkpoint | Owner approved continuing from the account and messaging preview. |
| 3 | Accepted for the next checkpoint | Owner verified the safety preview and authorized the dashboard. |
| 4 | Ready for synthetic owner review | Review procedure and evidence above. Acceptance pending. |
