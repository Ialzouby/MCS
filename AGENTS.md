# Muslim Cancer Support

- Use [the product specification](docs/requirements.md) for scope, [the build plan](docs/build-plan.md) for stack, defaults, and task order, and [the test matrix](docs/test-matrix.md) for acceptance. The three files contain the requirements needed to build from a checkout.
- Implement one build-plan slice at a time. Cite its requirement IDs in the change and run the mapped tests. When a decision changes the stack, authentication, authorization, retention, or AWS data flow, propose an ADR in `docs/adr/` and pause the affected work for a decision. Continue independent slices using the locked defaults.
- Develop and test with synthetic fixtures only. Use local service fakes for external integrations and a local Supabase instance for database and auth integration tests. Keep real member data and nonpublic production exports out of the workspace. Keep secrets and credentials out of version control. Commit only variable names and non-sensitive defaults in `.env.example`.
- Use the offline migration input in the build plan. Record missing files as exceptions. Ask for a human-supplied public export or snapshot when actual source files are needed.
- Keep authorization in server-only policy and data-access code. Route handlers, background jobs, and the installed app must preserve the same access decisions. Use reviewed, versioned SQL migrations and preserve existing access and retention rules during changes.
- Ask before provisioning paid services, changing live DNS or authentication configuration, deploying to production, or enabling real email, push, or AWS processing. Legal and safeguarding sign-off gates real enrollment and processing.

## Commands

Phase 1 provides the public-site commands and lockfile. Database, auth, and portal test scripts arrive with their implementation slices.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies. The build plan targets Node.js 24, and Phase 1 was verified with Node.js 26. |
| `npm run dev` | Start Next.js on loopback with the synthetic review adapter enabled. Open `/demo` for test accounts and invitations. |
| `npm run lint` / `npm run typecheck` | Run ESLint and `tsc --noEmit`. |
| `npm test` | Run offline public content checks and synthetic portal API tests. The Supabase test suite follows when that environment is available. |
| `npm run db:start` / `npm run db:reset` | Start the local Docker-based Supabase stack or reset its database and apply migrations. Reset must refuse nonlocal targets. |
| `npm run db:fixtures` | Seed local synthetic auth users and matching database records. |
| `npm run test:integration` | Run Vitest with local database and auth. |
| `npm run e2e` | Run Playwright against a local application and database with synthetic providers. |
| `npm run build` | Build the production bundle without making provider calls. |
| `npm run build:preview` | Export the public website to `out/` for static review. |

## Layout

`src/app/` holds pages and route handlers. `src/components/` holds shared UI. `src/server/` holds authorization, SQL data access, provider adapters, and job handling. `content/` and `public/` contain approved public content and assets. `supabase/migrations/` is the SQL migration history. `tests/` holds unit, integration, browser tests, and synthetic fixtures. `migration/` holds public source inputs and generated review artifacts. `docs/` holds specifications, ADRs when needed, and the deployment runbook once environments are provisioned.

