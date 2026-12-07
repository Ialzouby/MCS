# Database schema

The member portal stores its data in Supabase Postgres and uses Supabase Auth for accounts and email verification. The full definition lives in [`supabase/migrations/20261206000000_portal_schema.sql`](../supabase/migrations/20261206000000_portal_schema.sql) and follows the data model in the build plan (§4).

All IDs are UUIDs and all timestamps are UTC (`timestamptz`). Every table has row level security enabled. The browser roles (`anon`, `authenticated`) have no table access except the two read-own policies listed below. All other reads and writes go through trusted server code using `service_role`.

## Accounts and email verification

| Table | Purpose |
| --- | --- |
| `auth.users` | Managed by Supabase Auth. Holds email, password hash and `email_confirmed_at`. Contact details stay here, not in public tables. |
| `accounts` | One row per auth user (`id` references `auth.users.id`). Holds `role` (`member`, `staff`, `moderator`, `admin`), `status` (`applicant`, `active`, `suspended`, `removed`), `cohort` (`adult`, `teen`), `display_name` (max 60), optional `adult_review_date`, and `email_verified_at`. |
| `app_sessions` | Local session registry keyed by the verified Supabase `provider_session_id`. Records the assurance level (`aal1`/`aal2`), last-seen time and revocation. |

Verification flow:

1. A visitor signs up at `/auth/sign-up`. Supabase emails a single-use verification link.
2. The trigger `on_auth_user_created` creates the matching `accounts` row with `status = 'applicant'`.
3. The link opens `/auth/callback`, which exchanges the code (or `token_hash`) for a session and redirects to `/auth/verified`.
4. The trigger `on_auth_user_email_confirmed` copies `email_confirmed_at` into `accounts.email_verified_at` and writes an `email_verified` audit event.
5. Unverified users who sign in at `/auth/login` can request a new link. Responses stay neutral.

Signed-in users may read only these columns of their own row: `accounts(id, role, status, cohort, display_name, email_verified_at, created_at)` and `applications(id, account_id, status, submitted_at, decided_at, created_at)`.

## Invites and applications

| Table | Purpose |
| --- | --- |
| `invites` | Invite-only pilot. Stores a `token_hash` (never the raw token), expiry, optional bound account, and redemption or revocation. |
| `applications` | One per account. `status` is `draft`, `pending`, `needs_information`, `approved` or `declined`. Stores connection choices, `reason` (max 500), `referral` (max 200), age gate outcome, guideline version and acceptance time, reviewer and decision. Constraints block submitting without the reason, age gate and guideline acceptance, and block a decision without a reviewer. |

## Conversations

| Table | Purpose |
| --- | --- |
| `conversations` | `kind` is `adult_dm`, `adult_group`, `teen_group` or `teen_support`. `active` is false until a DM request is accepted. `next_sequence` allocates delivery order. |
| `conversation_memberships` | Admission, end, mute and `last_read_sequence` for unread counts. Only one current membership per account and conversation. |
| `staff_assignments` | Staff access by `purpose` (`teen_safeguarding`, `moderation`, `case_review`, `disclosed_reviewer`), optional conversation scope, and validity window. |
| `message_requests` | One introductory request per unordered adult pair, enforced by a unique index on generated `pair_low`/`pair_high`. `status` is `pending`, `accepted`, `declined`, `blocked` or `closed`. Links the inactive DM and the intro message. |
| `member_blocks` | Actor blocks target. One row per direction. A member cannot block themselves. |
| `messages` | Body is nonblank, max 1,000 code points and 4,000 bytes. Intros are max 300 code points and 1,200 bytes with no links. `state` is `pending`, `released`, `held` or `withheld`. `client_submission_id` makes sends idempotent per sender. Released messages get a unique `delivery_sequence` per conversation, and members poll by that sequence. Includes hidden and removal metadata. |

## Safety and moderation

| Table | Purpose |
| --- | --- |
| `report_cases` | `source` is `member_report`, `staff_flag` or `contextual_flag`. `status` moves through `received`, `triaged`, `assigned`, `in_review`, `resolved`, `appealed`. Holds severity, assignment, targets and an idempotency key for member reports. The reporter is stored here but never shown to the reported member. |
| `case_evidence` | Messages or conversations attached to a case. |
| `case_actions` | Append-only history of each disposition and status change. A trigger rejects updates and deletes. |
| `sentiment_results` | One result per message version. `status` is `pending`, `complete` or `unavailable`. Label is `positive`, `neutral`, `negative` or `mixed`. Kept separate from delivery state. |

## Delivery, jobs and audit

| Table | Purpose |
| --- | --- |
| `push_subscriptions` | Web Push endpoint and keys bound to an account and session. Disabled at logout or revocation. |
| `outbox_jobs` | Background work (screening, sentiment, push) by subject reference, with a unique `dedupe_key`, state, attempts and retry time. |
| `audit_events` | Append-only record of actor, action, subject and time, with no message bodies. A trigger rejects updates and deletes. |
| `rate_limit_counters` | Fixed-window counters keyed by bucket and a keyed hash of email or IP. |

## Server functions

These run as `security definer` with a pinned `search_path`. Only `service_role` can execute them.

| Function | Purpose |
| --- | --- |
| `consume_rate_limit(bucket, key_hash, window_seconds, max)` | Atomically increments a counter and returns whether the request is within its limit. |
| `release_message(message_id)` | Locks a pending or held message, allocates the next conversation sequence, and marks it released. |
| `handle_new_auth_user()` / `handle_auth_email_confirmed()` | Auth triggers described above. |

## Hosted database and local demonstration

Vercel v0 provisioned the hosted Supabase database, which contains real project data. The hosted auth routes connect to Supabase and read account status from Postgres. The loopback demo in `src/server/portal` uses a separate SQLite store. Its messaging and moderation API routes remain on SQLite in this checkout. Hosted SMTP behavior still needs verification.
