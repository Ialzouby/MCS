# Security considerations

| Risk | Implemented course-demo control | Hosted release evidence still needed |
| --- | --- | --- |
| Unauthorized community access | Server-side session, approval and membership checks. Staff fixture requires a second factor. API responses use no-store. | Verify invitation enforcement, staff MFA, session revocation, and role transitions with Supabase sessions. |
| Adult and teen boundary failures | Separate cohorts and scoped staff access to supervised support threads. | Test tenant and cohort isolation against a deployed policy configuration using synthetic accounts. |
| Excess review access | Explicit case assignment, scoped evidence, audit history, and sentiment suppression below 10 analyzed messages. | Verify how privileged jobs and server credentials enforce the same boundaries. |
| Unprocessed or unsafe content | Screening can hold delivery. Members can still report accessible content independently. | Evaluate real screening and sentiment adapters with representative synthetic examples. Approve data flow, safeguarding coverage, and retention before enrolling members. |
| Public disclosure | Local fixtures and credentials stay loopback-only. The Vercel deployment uses a real Supabase database with project data, and browser Supabase configuration uses the public key. | Verify secret rotation, provider privileges, backup restoration, and scoped operations procedures. |

The v0 SQL restricts browser tables to two read-own paths and grants the privileged server role broader access. Those restrictions need database-backed verification before launch. The hosted signup can create a verified applicant without consuming an invite, and the SQLite portal does not accept a Supabase session. Keep hosted enrollment gated until the production flow enforces that distinction end to end. Follow the [product release gates](requirements.md) and [runbook](release-runbook.md).
