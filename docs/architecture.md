# Muslim Cancer Support architecture

Vercel hosts Muslim Cancer Support with a real Supabase Postgres database provisioned through v0. The project author confirmed that database contains project data. The repository also has a separate loopback portal for demonstrations with fictional records.

| Entry point | Implementation | Data source |
| --- | --- | --- |
| Public home and resources | Next.js App Router, React and local content | Captured public resource copy, downloads, and curated links |
| `/community`, `/demo`, `/admin` | Demo React pages and a guarded Next.js catch-all API | SQLite in `.mcs-demo/` |
| `/auth/sign-up`, `/auth/login`, `/auth/callback`, `/auth/verified` | Supabase clients and Next.js auth routes | Hosted Supabase Auth and project Postgres database |

The loopback API resolves the session and checks approval, cohort, membership, staff assignment and admin authority on the server. Application, conversation, and case states determine which transitions are allowed. Case assignment controls access to evidence. Admin overview reads counts and sentiment coverage without exposing conversation text.

A submitted message creates separate screening and sentiment jobs. Screening updates delivery or creates a hold. Sentiment can finish or retry independently of delivery. In production, Bedrock and Comprehend are planned behind provider adapters, with output and error handling verified locally through fixtures. The browser manifest and worker lay the groundwork for an installable site. Device push delivery remains a deployment test.

## v0 integration review

| Git change | Observed result |
| --- | --- |
| `31b6b31` | Public-home sections became reusable components and portal styles moved to a separate stylesheet. |
| `a77061e` | Restored the floating pill header with glass styling. |
| `37ab448` | Added the Supabase migration, auth forms, verification callback, and status page. |

The migration contains row-level security, two restricted read-own policies, auth triggers, delivery sequencing, and case and audit tables. The hosted auth path can establish a Supabase session and read account status. The checked-in portal API still uses SQLite in loopback mode. The checkout shows the hosted auth and account-status connection to Postgres. It does not show a Supabase-backed implementation of the loopback messaging and moderation routes. The local tests exercise SQLite, provider contract fixtures, and public content. They do not execute this Postgres migration or verify staging email delivery. See the [schema reference](database-schema.md) and [security review](security.md).
