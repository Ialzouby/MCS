# Requirement-to-test matrix

These are planned tests for the [product specification](requirements.md). The [build plan](build-plan.md) defines when to implement them. Name each test with its requirement ID so it is traceable in CI. `unit/` and `integration/` paths are relative to `tests/` and use Vitest. `e2e/` paths use Playwright. The manual column lists additional evidence expected before the applicable release.

| ID | Automated test and pass condition | Manual evidence |
| --- | --- | --- |
| PUB-01 | `e2e/public.spec.ts` opens the landing page at desktop and mobile sizes and follows the support, volunteer, contact, and resource paths. Every approved fixture page is reachable. | Approve migrated wording and page coverage. |
| PUB-02 | `e2e/public.spec.ts` filters by keyword and category and locates the configured external directory link. | Confirm the real directory handoff. |
| PUB-03 | `unit/public-links.test.ts` validates checkout URL and `e2e/public.spec.ts` verifies the donation action links to the configured hosted checkout. | Campaign owner verifies destination and giving options. |
| PUB-04 | `integration/public-forms.test.ts` verifies consent, allowed fields, delivery to local sinks, and excluded sensitive logs. | Verify actual contact and newsletter provider setup. |
| PUB-05 | `integration/public-urls.test.ts` verifies canonical URLs, the public sitemap, a legacy redirect, and appropriate public versus private cache behavior. | Review redirects against the source inventory. |
| MIG-01 | `unit/import.test.ts` ingests download-free HTML and sitemap fixtures, enumerates nested links, and records missing sources without making network requests. | Supply original public input bundle. |
| MIG-02 | `unit/import.test.ts` verifies source URL and checksum, preservation of structured content, and unresolved OCR and asset flags. | Review representative originals. |
| MIG-03 | `unit/import.test.ts` verifies required outputs, repeatable checksums, duplicate handling, and missing asset exceptions. | Inspect pre-cutover change reconciliation. |
| MIG-04 | `unit/import.test.ts` rejects unapproved source records from release content and checks planned dispositions, routes, and internal assets. | Content owner signs off on rights, retiring items, and external destinations. |
| ACC-01 | `e2e/auth.spec.ts` completes local email verification and recovery and confirms a pending user sees status and staff without MFA are denied. Test expired and reused links and revoked sessions. | Verify transactional sender and live delivery. |
| ACC-02 | `integration/applications.test.ts` denies a synthetic underage application and confirms teen access stops when the age transition is due until staff review. | Approve the age assurance, guardian, and transition policies. |
| ACC-03 | `integration/access.test.ts` verifies `403` for an applicant, `404` for unrelated members, and `401` after revocation on both reads and polling for conversations. Test age and assignment boundaries. | Independent access review. |
| ACC-04 | `e2e/application.spec.ts` verifies required agreement, connection and reason fields, optional referral, guideline version persistence, and account-only application visibility. | Approve final prompts and guidelines link. |
| COM-01 | `integration/requests.test.ts` accepts one adult intro, rejects extra sends before acceptance and repeat or concurrent requests, and opens a DM only for an eligible accepting recipient. | — |
| COM-02 | `integration/conversations.test.ts` rejects cross-cohort joins and reads, enforces admission history, and verifies leave and mute. | — |
| COM-03 | `integration/conversations.test.ts` allows only assigned teen-support participants, then denies access when the assignment ends. Reject ordinary teen-to-teen and adult-to-teen DMs. | Approve support staffing and disclosure. |
| COM-04 | `integration/requests.test.ts` rejects blocked contact at every write entry point and confirms reporting remains available after blocking or rate limiting message sends. | — |
| COM-05 | `e2e/messaging.spec.ts` verifies conversation types, unread state, keyboard composer and report, message submission retry, and visible held status. | Teen and older-adult usability checks. |
| COM-06 | `integration/access.test.ts` verifies display name handling and that API results omit email, phone, and searchable diagnosis information. | — |
| SAF-01 | `integration/reports.test.ts` accepts allowed targets with or without a message flag, persists the reporter’s case, and hides the reporter from the reported member. | Review reporting accessibility and paths. |
| SAF-02 | `integration/reports.test.ts` merges sources into the restricted workflow, checks allowed transitions and evidence retrieval, and returns restricted updates. | Rehearse triage and appeal. |
| SAF-03 | `integration/moderation.test.ts` verifies case-scoped staff actions, authorized message release and removal, and audit events. The classifier cannot sanction a member. | Verify access to evidence and authorized action procedure. |
| SAF-04 | `unit/screening.test.ts` verifies bounded context and identifiers excluded from the provider request. Reject malformed or out-of-policy model results. | Approve Bedrock request shape and model configuration. |
| SAF-05 | `unit/screening.test.ts` verifies representative synthetic ordinary grief and treatment scenarios remain free of sanctions and that distress can route to support review. | Review the approved evaluation set and outcomes. |
| SAF-06 | `integration/outbox.test.ts` simulates screening failure, verifies pending then held delivery, preserves report and block actions, and drains safely after recovery. | Rehearse approved fallback and absence procedures. |
| SAF-07 | `integration/alerts.test.ts` produces one synthetic routine digest, deduplicates urgent alerts, and inspects payloads for sensitive content. | Pilot reviewer signs off on volume and escalation. |
| SAF-08 | `e2e/coverage.spec.ts` verifies published coverage, help options, and the expected member experience when enrollment or delivery is paused. | Approve actual hours, absence rules, response targets, and escalation. |
| SAF-09 | `unit/safety-evaluation.test.ts` verifies synthetic evaluation scenarios, category metrics, language examples, and fixtures for report misuse and provider failure. | Evaluate the actual approved model and record release thresholds and workload. |
| SAF-10 | `e2e/application.spec.ts` links the current rules before agreement and `e2e/messaging.spec.ts` opens the same guidelines in the portal. | Approve the guideline version. |
| ADM-01 | `integration/admin.test.ts` approves, declines, and requests more information with protected reviewer actions. Reject self-approval and unauthorized roles. | — |
| ADM-02 | `integration/admin.test.ts` resolves a case, restricts a member, and confirms revocation while denying unassigned evidence. | Rehearse case action and appeal. |
| ADM-03 | `integration/admin.test.ts` verifies aggregate activity and response-time calculations and rejects overview access to private text. | Approve dashboard measures. |
| ADM-04 | `integration/sentiment.test.ts` checks coverage totals and suppression for low counts, plus authorized and denied case-label access. | Approve aggregation and visibility rules. |
| SEN-01 | `integration/sentiment.test.ts` verifies one analysis attempt for every synthetic introductory note, direct message, adult and teen group message, support thread message, and held message. | Approve use of real provider data flow. |
| SEN-02 | `unit/sentiment-adapter.test.ts` checks region, language and text-only input. `integration/privacy.test.ts` verifies output retention and access. | Verify AWS contracts, retention and effective account settings. |
| SEN-03 | `integration/outbox.test.ts` simulates timeout, oversized input, and unsupported language and verifies retry or unavailable status without delaying ordinary released messages. | — |
| PRV-01 | `e2e/application.spec.ts` exposes required notices before agreement and verifies direct links from the portal. | Approve notices and consent language. |
| PRV-02 | `unit/providers.test.ts` verifies fakes in test, disabled production providers until explicitly enabled, and minimal typed payloads. | Complete processor, purpose, regions, and vendor review. |
| PRV-03 | `e2e/session-isolation.spec.ts` checks private response headers, cache and offline behavior after logout and account switch, notification payloads, and redacted diagnostics. | Test installed app on supported devices. |
| PRV-04 | `integration/privacy.test.ts` exercises export and expiration for subjects, restricted evidence holds, deleted text in queued jobs, and sentiment and push record deletion. | Approve lifecycle policy and rehearse a restoration. |
| PRV-05 | `integration/release-config.test.ts` verifies the synthetic profile cannot enable real processing without explicit environment configuration. | Qualified review documents applicable obligations, approved processor terms, and any child-safety reporting process. |
| SEC-01 | `integration/access.test.ts` tests default deny, staff MFA, session expiry, cross-role and cross-cohort access, and browser exclusion from private data tables. `integration/rate-limits.test.ts` verifies threshold boundaries and independent reporting capacity. | Independent review and critical or high finding resolution. |
| UX-01 | `e2e/accessibility.spec.ts` runs axe on key screens and checks keyboard traversal, focus, and announced status updates. | Screen-reader review and owned document checks. |
| UX-02 | `e2e/messaging.spec.ts` exercises help and report controls, visible notice links, and notification preferences. | Validate language and navigation with approved usability scenarios. |
| UX-03 | `e2e/layout.spec.ts` checks mobile and desktop page and composer layout and availability of controls. | Approve visual design and responsive prototypes. |
| PWA-01 | `e2e/pwa.spec.ts` verifies manifest, icons, standalone setting, worker registration, and offline fallback with public assets only. | Confirm device installation and standalone launch on Android and iOS. |
| PWA-02 | `integration/push.test.ts` checks opt-in and one notification for each eligible released message type. `e2e/pwa.spec.ts` checks unread fallback. | Confirm background push on supported physical devices. |
| PWA-03 | `integration/push.test.ts` verifies generic payloads and current permission checks for held, opted-out, muted, signed-out, revoked and expired subscriptions. Check authenticated destination. | Verify lock-screen display and stale device behavior. |
| OPS-01 | `integration/release-config.test.ts` rejects crossed environment credentials and applies migrations to a clean local database. CI builds the pinned app and runs dependency and secret checks. | Rehearse cutover, rollback, and compatible upgrade with existing records. |
| OPS-02 | `integration/outbox.test.ts` checks queue lag and retries and `unit/observability.test.ts` checks health alerts and redaction. | Restore rehearsal, operator access recovery, incident runbook, and owner sign-off. |
| OPS-03 | `e2e/performance.spec.ts` measures landing-page lab performance and foreground message availability at 25 synthetic concurrent users against the agreed budgets. | Approve the device, network, and test profile and record results. |

Record manual evidence separately from CI results. Run the cutover, restore, credential rotation, and incident exercises from [requirements §10](requirements.md#10-security-and-deployment-scenarios) using the deployment runbook. Mark a provider, device, source, or policy check pending until that input exists. A local test pass is evidence for its assertion, while release approval follows the product gates.

## Step 4 synthetic preview checks

| ID | Current automated evidence in `tests/portal.test.mjs` |
| --- | --- |
| ADM-01 | The dashboard requires a live admin grant and a staff code. An administrator can request more information, review the resubmission, and approve membership. |
| ADM-02, SAF-02, SAF-03 | Assignment limits evidence, including safeguarding cases. Case actions and appeals follow the required states. Withholding protects delivery, suspension revokes sessions, and users receive only their own account updates. |
| ADM-03, ADM-04 | The sample loader is idempotent. Dashboard totals contain no message text, and sentiment counts become visible when the selected period reaches 10 analyses. An assigned reviewer can see the linked message’s sentiment in its case. |

The [Step 4 runbook](release-runbook.md#step-4-review-procedure) records the Chromium walkthrough and lists the checks still required for production.
