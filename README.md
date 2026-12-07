[easier to read readME](https://chatgpt.com/space/page_ac0126fb54a48191a05e118ce38237d9) · [Vercel staging site](https://mcs-alpha-flax.vercel.app/) · [Screenshot index](screenshots/README.md)

# Muslim Cancer Support

## 1. Project Overview

Muslim Cancer Support is a web application for people affected by cancer who want culturally relevant resources and peer support. The public site organizes resources, downloads, support pathways, and ways to get involved. The private course demo supports membership applications, direct and group messaging, supervised teen support, reporting, screening, sentiment analysis, and an admin dashboard.

| To review | Where to start |
| --- | --- |
| Vercel site connected to the project’s real Supabase database | [Vercel staging](https://mcs-alpha-flax.vercel.app/) |
| Full synthetic accounts, messaging, safety, and admin workflow | Run locally and open [Preview tools](http://127.0.0.1:3000/demo) |
| Planning and development evidence | [Prompt and application screenshots](screenshots/README.md) |

Vercel v0 provisioned the real hosted Supabase database and the project author confirmed it contains project data. The coursework walkthrough uses the separate local demo with fictional fixtures.

### Run and review

With Node.js 24 or 26 and npm:

```sh
npm ci
npm run dev
```

1. Open [the home page](http://127.0.0.1:3000/) and browse the resource library.
2. Open [Preview tools](http://127.0.0.1:3000/demo) for the fictional accounts, password, and reviewer code. As Mariam and Samir in separate browser profiles, exchange a direct request and a group message in [Community](http://127.0.0.1:3000/community).
3. Load **Dashboard practice data** from Preview tools. Sign in as `admin-demo@example.test` using **Reviewer account?** for the staff code. In the [admin dashboard](http://127.0.0.1:3000/admin), check sentiment totals, review the pending application, and claim a flagged case to reveal its linked evidence.

Run `npm test`, `npm run lint`, and `npm run typecheck` for the automated checks. `npm run build:preview` creates a static public-site export.

## 2. Architecture Summary

Next.js App Router, React, and TypeScript power the public site and forms. Public pages read captured content and bundled assets. The loopback-only portal API enforces authorization on the server and stores fictional records in SQLite. New messages enter independent screening and sentiment jobs. Screening can hold delivery for review. Sentiment uses a local deterministic implementation and reports coverage and labels in the dashboard.

The v0 contribution reorganized the homepage into components, refreshed the styling, and restored the floating pill navigation after review. It also provisioned the real Supabase Postgres database used by the Vercel deployment and added Supabase Auth forms and an email callback. The migration defines accounts, applications, conversations, safety cases, sentiment results, outbox jobs, and audit records. In the checked-in code, hosted auth uses a Supabase session and reads account status from Postgres. The optional loopback messaging and moderation routes still use SQLite. [Architecture](docs/architecture.md) · [Database schema](docs/database-schema.md)

### Development through the SDLC

| Area | Engineering decision and evidence |
| --- | --- |
| Planning | Start with the existing Squarespace content and a separate gated community. Review the AI-written plan and delegate repeatable content extraction to the agent. [Plan](PLAN.md) · [Published planning preview](https://muslim-cancer-relief-plan-20261206.speckledhatch2.chatgpt.site/) |
| Requirements | Cover adult and teen needs, a single reviewer, moderated messaging, and sentiment on every new message. Give each requirement a traceable ID. [Requirements](docs/requirements.md) · [Personas and stories](docs/personas.md) |
| System and UI design | Give public resources a low-friction path. Restrict community access by eligibility and case scope. Use separate queues for screening and sentiment. [Architecture](docs/architecture.md) · [Security](docs/security.md) |
| Implementation | Advance in four owner-reviewed checkpoints for the public site, accounts and messaging, flags and sentiment, and the admin dashboard. Evaluate v0 as a separate design and hosted-auth iteration. [Release runbook](docs/release-runbook.md) |
| Testing | Work through the walkthrough and test contract, state, and permission boundaries. The offline suite passed 21 tests on the integrated checkout. Lint passed. Full type checking remains unverified because the registry was unreachable for the new Supabase dependencies. Previous Chromium evidence covers the loopback checkpoints. [Test matrix](docs/test-matrix.md) |
| Documentation | Keep agent context, decisions, test evidence, and launch gates in the repository so a new collaborator can reproduce the intended behavior. [Agent instructions](AGENTS.md) · [Screenshot index](screenshots/README.md) |

## 3. AI Models and Tools Used

| Tool or model | Role and handoff |
| --- | --- |
| Google Gemini | Refined my opening assignment and vision into a planning prompt. I passed the revised prompt to ChatGPT. |
| ChatGPT with GPT-6 Astra Max | Developed the initial software plan. I chose a higher reasoning setting for the up-front decisions about scope, safety, and release sequencing. |
| ChatGPT Codex | Asked clarifying questions, built the application in stages, migrated content, wrote tests, and recorded verification. I gave it the approved plan and stopped after each release checkpoint to review the result. |
| Anthropic Claude | Independently reviewed the spec as a build handoff. I brought its feedback on stack defaults, state machines, acceptance tests, and repo commands back to Codex. |
| Vercel v0 | Took the GitHub code as context, revised the presentation, and generated the initial Supabase schema and email-auth flow for staging. I compared its output against the existing portal and release requirements. |
| OpenAI ImageGen | Produced the illustrative peer-support photo used in the public-site design. [Image brief](docs/release-runbook.md#step-1-evidence) |

The specific Gemini, Claude, and v0 model versions were not recorded in the author's notes. The evidence index links to the available original screenshots.

## 4. AI Engineering Analysis

### What did the tools do well?

My first Gemini prompt had the assignment brief, my idea for replacing the Squarespace site, and a request to plan the whole project. Gemini helped me turn that into a prompt I could reuse. I kept the course rubric as my own checklist and gave ChatGPT a more focused planning job. Claude was most helpful later, when I asked whether Codex could actually build from the spec. It pointed out that phrases like “select during design” left Codex to choose the database and auth flow. It also asked for acceptance tests concrete enough to tell me when an applicant had been correctly denied access to conversations. That feedback became a build plan and test matrix. [Original Gemini prompt](screenshots/prompts/01-gemini-initial-planning-prompt.png) · [Claude’s spec review](screenshots/prompts/12-claude-spec-review.png)

### Where did AI get ahead of me?

At one point the agent started writing code while I was still making planning decisions. I also noticed that my long prompts made it easy to miss individual requests. One of mine was that the agent should do the repetitive work of extracting content from Squarespace. I brought that back as a direct instruction in the plan. Later I gave the agent four checkpoints and told it what I wanted to see before it moved on. The first checkpoint made that concrete. I saw the homepage, asked for a floating pill header with a liquid-glass effect, and then approved work on messaging. [Planning correction](screenshots/prompts/05-chatgpt-migration-and-safeguarding.png) · [Release checkpoints](screenshots/prompts/14-codex-release-runbook.png) · [Header feedback](screenshots/prompts/16-codex-liquid-glass-header.png)

### What tradeoff did I have to manage?

I sent the GitHub code to v0 because I wanted to see whether another tool could improve the front end. I kept the revised layout and the floating header. v0 also provisioned the real Supabase database and added email verification. That gave me a hosted path to review, while the independent local demo still gave me repeatable messaging and moderation tests. The two paths answer different questions. Seeing an account status read from Supabase tells me about hosted auth. Seeing a report resolve in the local dashboard tells me about that case workflow. I have to check both before claiming the hosted portal is complete. [v0 redesign](screenshots/prompts/19-v0-frontend-redesign.png) · [v0 Supabase integration](screenshots/prompts/20-v0-supabase-integration.png) · [Schema](docs/database-schema.md)

### Which prompts got better results?

The clearest instructions came out of looking at a specific result. I started with “Sentiment Analysis through AWS,” then clarified that every message should be analyzed and that I wanted to see the results in the admin dashboard. Those two short follow-ups settled questions the feature list left open. For the safety review, I wanted us to send fictional bad messages ourselves before moving on. For this community, a sentence about being scared of treatment can deserve a negative sentiment label and still be entirely appropriate to share. Separating sentiment from the decision to hold a message made that behavior something I could check. [Sentiment scope](screenshots/prompts/10-codex-sentiment-scope.png) · [Sentiment design discussion](screenshots/prompts/21-chatgpt-sentiment-design.png) · [Safety review and approval](screenshots/prompts/18-codex-safety-and-dashboard.png)

## 5. Engineering Reflection

### How would I have approached it without AI?

I would have started with a spreadsheet of Squarespace pages, downloads, and links. Then I would have built one full member journey before doing the rest of the site. That journey would start with verification and an application, continue through approval and a first message, and end with a report that the reviewer can resolve. I would still separate the teen support path and test who can see each conversation before adding sentiment charts. Those checks matter more to me than how quickly I can get a convincing homepage on screen.

### What did AI make easier, and what did it make harder?

It saved me the most effort when the task had a clear input and output. Extracting the old site’s content, turning Claude’s critique into files Codex could use, and asking v0 for a second design from the existing code are three examples. It also gave me more decisions to track. When two tools touched the same project, I had to work out whether each change was a screen, a database schema, or a complete path that a user could actually exercise. Reading the Supabase migration alongside the Next.js route handlers was more informative than relying on the staging screenshot alone.

### What would I do differently next time?

I would put the stopping point in the first prompt. During planning I would say to deliver the plan, list the open decisions, and wait. During development I would state the result I want to see, such as a pending applicant being denied access to a conversation, and name the test or walkthrough that would prove it. With one person monitoring the community, I would also keep asking what that person has to do on a normal day. That question is why I asked for fewer notifications and a dashboard that puts urgent cases where the reviewer can find them.

## 6. Supporting Documentation and Context Files

- [PLAN.md](PLAN.md) records the scope, assumptions, migration approach, and risk register.
- [Requirements](docs/requirements.md), [personas and stories](docs/personas.md), [build plan](docs/build-plan.md), and [test matrix](docs/test-matrix.md) define what to build and how to check it.
- [Architecture](docs/architecture.md), [database schema](docs/database-schema.md), and [security review](docs/security.md) describe the implemented paths and remaining hosted integration work.
- [AGENTS.md](AGENTS.md) provides repository context and commands for coding agents. [The local adapter ADR](docs/adr/0001-loopback-phase-2-preview.md) records the demo decision.
- [Release runbook](docs/release-runbook.md) and [screenshots](screenshots/README.md) document the iterations, approval gates, and application evidence.
