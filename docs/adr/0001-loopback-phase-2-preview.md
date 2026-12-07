# Loopback adapter for the Phase 2 review

**Status** · Implemented for the synthetic review only.

The review environment has Node.js with built-in SQLite and lacks Docker, the Supabase CLI, and PostgreSQL. Use a loopback-only preview adapter so the owner can review signup and messaging before the managed services are provisioned. Use the HTTP paths and state transitions in the build plan where they apply to this checkpoint.

The adapter stores fictional records under ignored `.mcs-demo/` and accepts only `@example.test` email addresses. Fixtures include adult peers, a teen, a pending applicant, and an assigned reviewer with a synthetic second factor. The mock mailbox exposes local verification and recovery links to the preview operator. Invitations are consumed when a test account is created. Approval in Preview tools is a test control for this checkpoint. Message release is deterministic during this review.

The Next.js API requires `MCS_DEMO_MODE=1` and a loopback host, and disables the adapter in Vercel environments. The development command binds to `127.0.0.1`. Review credentials and the operator token are generated at runtime. The app build can run with the adapter disabled.

The production target remains Supabase Postgres and Auth, supported transactional email, and the provider stack in the build plan. The preview does not validate Supabase session and TOTP behavior, Postgres permissions, SES delivery, or production migration and recovery. Exercise those in an approved synthetic Supabase environment before activating the portal.
