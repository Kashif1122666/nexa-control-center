# Nexa Labs — Control Center & Client Portal

An internal operating system for an AI-operated digital services company, plus a
separate, tenant-scoped client portal. The control center manages agents, tasks,
projects, clients, leads, proposals, finance, knowledge and approvals. The portal
shows clients only their own real project progress, milestones, payment status,
deliverables, messages and support tickets.

> **Resuming development?** Read [`docs/DEVELOPMENT_PROGRESS.md`](docs/DEVELOPMENT_PROGRESS.md)
> first. It records the current state, decisions, known gaps and the exact next task.

## Stack

- Next.js 16 (App Router, Server Components) + React 19
- TypeScript (strict) and Tailwind CSS 4
- PostgreSQL via Drizzle ORM — a real server through `DATABASE_URL`, or an
  embedded PostgreSQL-compatible database (PGlite) for local development
- Zod validation at every API boundary
- Inngest for optional cron/event workflows
- Provider-independent AI gateway (OpenAI, OpenRouter, Anthropic, Gemini,
  OpenAI-compatible, plus an explicitly-labelled development simulation adapter)
- Vitest for unit and database integration tests

## Quick start

```bash
npm install
cp .env.example .env.local   # optional for local development
npm run dev
```

Open <http://127.0.0.1:3000>.

On first boot the app creates the embedded database in `.data/nexa`, applies
migrations and seeds the 13 agent definitions. In development it also creates:

| Area | Email | Password |
| --- | --- | --- |
| Control center (founder) | `founder@nexalabs.local` | `nexa-dev-password` |
| Client portal (sample client) | `client@nexalabs.local` | `nexa-dev-client` |

These development credentials are never created when `NODE_ENV=production`.
Set `FOUNDER_EMAIL` and `FOUNDER_PASSWORD` before deploying. Set
`SEED_DEMO_DATA=false` to skip the sample client/project data.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server on `127.0.0.1:3000` |
| `npm run build` | Production build (works offline; no external font fetch) |
| `npm start` | Start the production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript without emitting |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run db:seed` | Apply migrations and seed an existing/empty database |
| `npm run ai:check` | Make a minimal real request to each configured provider |

## Architecture

```text
src/
  app/
    (internal)/        Internal control center (founder/staff only)
    portal/            Separate client portal (client role only)
    api/               43 route handlers; every mutation is authenticated
  components/          UI primitives and feature components
  db/                  Drizzle schema, connection factory, migrations, seed
  lib/
    agents/            Agent service, execution engine, permissions
    ai/                Provider-independent AI gateway and adapters
    auth/              Sessions, password hashing, guards, rate limiting
    projects/          Project service and real milestone-based progress
    portal/            Tenant-scoped client portal queries and mutations
    workflows/         Workflow catalog, runner, Inngest functions
    ...                Domain services for tasks, clients, leads, finance, etc.
  types/               Shared domain vocabulary and agent model
drizzle/               SQL migrations (applied automatically on boot)
docs/                  Development progress and continuation notes
```

Key boundaries:

- Server components read through domain services; browser code never talks to
  the database.
- All model calls go through `src/lib/ai/gateway.ts`. Agent code never imports a
  provider SDK directly.
- The database is the source of truth for agents. `src/data/agents.ts` is only
  the initial seed (13 definitions).
- Portal progress is derived from milestone states, never stored as a fabricated
  percentage.

## Agent configuration

Each agent profile (`/agents/[id]`) includes an editable configuration form for:

- Identity: name, department, category, role, description and system instructions
- Responsibilities and capabilities
- Model provider and model name
- Temperature and maximum retries
- Permissions: knowledge access, external tools, client data, approval for
  external actions
- Granted tools from the read-only tool catalog

Changes are validated server-side, persisted in PostgreSQL and recorded in the
audit log. API keys remain in server environment variables and are never sent to
the browser.

## AI gateway

Configure one or more providers in `.env.local`:

- `OPENROUTER_API_KEY` (one key for hundreds of models; choose a model per agent)
- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`
- `OPENAI_COMPATIBLE_BASE_URL` / `OPENAI_COMPATIBLE_API_KEY`
- `ALLOW_SIMULATED_AI=true` only for development/tests

Gemini is the zero-cost default: `GEMINI_MODEL` defaults to
`gemini-3.5-flash-lite` on the free tier. When an agent has no provider, the
seed binds it to the first configured provider (`DEFAULT_AI_PROVIDER` overrides
the order; Gemini is preferred). `DEFAULT_AI_MODEL` overrides the model.

Verify real credentials with `npm run ai:check` (or `npm run ai:check gemini`).
The command makes a minimal live request and exits non-zero on failure; it never
reports a fabricated success. The same check is available per provider on the
Settings page via **Test connection**.

The agent configuration form loads the live OpenRouter model catalogue, so any
hosted model slug can be selected while remaining free text. Models are shown
with a `(free)` marker; paid models require credits on the OpenRouter account.

## Generated web deliverables

Agents can produce real pages, not only text. From a task page, choose **Digital
business card** or **Website**, add a brief, and generate. The model returns a
structured spec which the server validates with Zod and renders to a
self-contained, script-free HTML page:

- Drafts preview at `/api/artifacts/<id>/preview` (staff session required).
- **Publish** exposes an unguessable public page at `/s/<slug>` for clients.
- Founder/staff can manage every page from **Web deliverables** in the sidebar
  (`/artifacts`); the internal project page also has a **Web pages** card that
  generates for that project. Both include drafts; clients only see published
  pages on their portal project page.
- Stored in `web_artifacts` with the spec, rendered HTML, task, project and client.
- Model output is always escaped and rendered deterministically — it is never
  executed as raw markup. Pages are served under a sandbox CSP in addition.

If an agent has no provider, task execution fails honestly and records the error
in `agent_executions`; it never returns a fabricated AI response. External
actions (email, deployment) are listed in the permission catalog but are
deliberately not executable until a dedicated integration and approval flow
exists. There is no payment gateway by design.

## Database

- Default: embedded PGlite at `.data/nexa` (no server required).
- Production: set `DATABASE_URL` to a PostgreSQL connection string. The same
  Drizzle schema and SQL migrations are used.
- Demo data is opt-in (`SEED_DEMO_DATA=true`). `npm run db:clean-demo` removes the
  sample client, project, tasks and lead.
- A full from-scratch test walkthrough lives in
  [`docs/TESTING_WORKFLOW.md`](docs/TESTING_WORKFLOW.md).
- Migrations in `drizzle/` are applied transactionally and tracked in
  `_nexa_migrations` on startup.
- `npm run db:seed` bootstraps an empty database explicitly.

Never run destructive database commands against production. Back up before
applying schema changes.

## Deploying to Vercel

1. Import this GitHub repository in Vercel (the Next.js preset is detected).
2. Add the environment variables from `.env.example` in **Project Settings →
   Environment Variables**. The important ones:
   - `DATABASE_URL` (PostgreSQL/Neon, required)
   - `FOUNDER_EMAIL`, `FOUNDER_PASSWORD`
   - the AI provider keys you use (`GEMINI_API_KEY`, `OPENAI_API_KEY`, …)
   - optional: `DATABASE_SSL`, `DATABASE_POOL_MAX`, `INNGEST_EVENT_KEY`,
     `INNGEST_SIGNING_KEY`
3. Deploy. The `vercel-build` script runs `npm run db:migrate` and then
   `next build`, so pending SQL migrations are applied before the app starts.
4. Sign in at `/login` and add your first client.

Notes for Vercel:

- The embedded PGlite database cannot persist there; `DATABASE_URL` is required
  and the app fails clearly at runtime without it.
- Deliverable uploads are capped at 4 MB because Vercel limits serverless
  request bodies.
- `SEED_DEMO_DATA` is off by default, so the deployment starts with no sample
  client or tasks.

## Security model

- HTTP-only, SameSite=Lax session cookies backed by hashed session tokens in the
  database; sessions expire after 7 days.
- Passwords hashed with scrypt (salted, constant-time comparison).
- Role-based guards (`founder`, `staff`, `client`) enforced on the server for
  pages and API routes.
- Every portal query is scoped by the authenticated user's `clientId`; clients
  cannot read another tenant's project, deliverable, message or ticket.
- Client-visible flags gate milestones, deliverables and project updates.
  Uploaded files are served only through scoped download routes.
- Payment tracking is a single paid / not paid flag per project. There is no
  partial payment, pre-payment or payment gateway.
- Same-origin checks protect cookie-authenticated mutations against CSRF.
- Audit logs record authentication, agent changes, workflow runs, approvals,
  financial changes and portal actions.
- Login attempts are rate limited. The current limiter is in-memory and
  per-process; replace it with a shared store before running multiple instances.

## Testing

```bash
npm test
```

The suite covers the agent seed model, permissions, task state transitions,
validation (including partial-update safety), real milestone progress, password
hashing, agent configuration persistence, portal tenant isolation, deliverable
file storage, and honest handling of missing AI providers. Integration tests use
an isolated in-memory PGlite database.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, tests and a production build
on every push to `main` and on pull requests.

## Current scope and deliberate gaps

Implemented: dashboard, agents and configuration, AI gateway, task execution and
approvals, projects/milestones/deliverables, clients, leads, proposals (accepting
a proposal creates a project), finance, knowledge, messages, support, analytics,
workflows, notifications, audit logs, internal auth, the client portal, and
generated web deliverables (digital business cards and one-page websites).

Not yet implemented or not verified in this environment:

- Real provider calls (no credentials configured here); failure handling is tested.
- Inngest scheduling against a live Inngest deployment.
- Email, deployment and other external-action integrations.
- Payment gateways are deliberately not integrated: a project is simply marked
  paid or not paid by the team.
- A first-class "Order" entity (accepted proposals currently create projects).
- Password reset / client self-service onboarding.
- A shared (multi-instance) rate limiter.

See `docs/DEVELOPMENT_PROGRESS.md` for details and the exact next steps.
