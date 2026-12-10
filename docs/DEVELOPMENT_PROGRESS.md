# Nexa Labs — Development Progress

Last updated: **2026-12-08**
Repository: `/home/kashif/nexa-control-center-backup`
Branch: `main`
Last commit before this session: `7deb9c7 feat: build Nexa Labs core platform architecture`

> **Continuation note:** the next concrete task is listed at the end of this
> document. Read “Current status” and “Known issues” before changing code.

## 1. Overall objective

Build Nexa Labs as an internal AI company operating system plus a separate
client portal:

- 13 specialised AI agents managed from one control center
- A provider-independent AI gateway and real agent execution
- Tasks, approvals, projects, milestones and deliverables
- Client acquisition, leads, proposals and client management
- Finance, knowledge management, analytics and audit logging
- PostgreSQL persistence, authentication and authorization
- A tenant-scoped client portal showing real progress derived from milestones
- Inngest-powered scheduled and event-driven workflows
- Strict separation between internal data and client-visible data

## 2. How to resume

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

Local development uses an embedded PostgreSQL-compatible database (PGlite) in
`.data/nexa`; migrations and seed data are applied automatically. To use a real
PostgreSQL server, set `DATABASE_URL`. See `.env.example` and `README.md`.

Development sign-in:

- Founder: `founder@nexalabs.local` / `nexa-dev-password`
- Sample client: `client@nexalabs.local` / `nexa-dev-client`

## 3. State found at the start of this session

The repository was significantly further along than the continuation prompt
assumed. The “Editable AI Agent Configuration” milestone was **already
implemented**, and most of the long-term platform was present.

Important findings:

- `src/components/agents/agent-profile-editor.tsx` does **not** exist.
- The agent editor is implemented inline in
  `src/app/(internal)/agents/[id]/page.tsx` using the shared `ApiForm`.
  It edits identity, responsibilities, capabilities, provider, model,
  temperature, retries, permissions and granted tools, and persists through
  `PATCH /api/agents/[id]`.
- Therefore the editor was **not rebuilt**. It was inspected, tested and kept.
- The project did **not** compile: three pages imported a non-existent
  `PROPOSAL_STATUS_LABELS` export.
- The production build also failed offline because `next/font/google` tried to
  fetch Geist fonts from Google.
- There was no `docs/` directory, no `DEVELOPMENT_PROGRESS.md`, no test files and
  no test script, even though Vitest was already installed.
- Several cookie-authenticated mutations skipped the same-origin (CSRF) check.
- Partial agent/task/knowledge updates had a real data-loss bug: omitted fields
  were materialised by Zod transforms (for example, a PATCH containing only
  `temperature` also produced `modelProvider: null` and
  `systemInstructions: ""`).
- The client portal overview computed progress from **all** milestones,
  including `clientVisible = false` ones, and exposed hidden milestone titles.
  It also listed draft invoices.

## 4. Completed features

### Control center

- Responsive sidebar/navigation and internal workspace layout
- Dashboard with real counts, recent activity and system status
- Agent management: search, department filtering, 13 predefined agents
- Dynamic agent profile pages with metrics, assigned tasks and execution history
- Editable agent configuration:
  - identity, department, category, role, description, system instructions
  - responsibilities and capabilities
  - provider, model, temperature, max retries
  - knowledge/external/client-data permissions and approval requirement
  - granted tools
- Agent activation, pause, resume and deactivation
- Task creation, assignment, status transitions, cancellation and execution
- Human approval workflow for tasks and external actions
- Projects, milestones, deliverables, project updates and project agents
- Clients, client detail pages and portal account provisioning
- Leads, lead activities, lead conversion and proposals
- Proposal acceptance creates a client/project from real proposal data
- Invoices, invoice items, payments, expenses and finance overview
- Knowledge documents with company/department/agent/client/project scopes
- Internal and portal conversations/messages
- Support tickets and status handling
- Analytics, notifications, workflow catalog and manual workflow runs
- Settings page showing server-side provider configuration status
- Audit log for authentication, agent changes, tasks, workflows, approvals,
  finance and portal actions

### AI and execution

- Central AI gateway with adapters for OpenAI, Anthropic, Gemini,
  OpenAI-compatible endpoints and an explicitly labelled simulation adapter
- Per-agent provider/model/temperature/retry configuration
- Execution records with real provider, model, token usage, cost and latency
- Provider credentials read only from server environment variables
- Honest failure when a provider is missing or misconfigured — no fake output
- External tools are catalogued but intentionally not executable
- Inngest cron definitions for five real workflows (manual runs also work)

### Client portal

- Separate authentication entry point and layout
- Tenant-scoped overview, projects, project detail, invoices, support and messages
- Real progress derived from client-visible milestone states
- Client milestone approval / revision requests recorded as approvals and updates
- Client-visible flags for milestones, deliverables and updates
- Draft invoices hidden from portal lists and totals
- Cross-tenant project access rejected with 404

### Platform

- Drizzle schema with 29 tables and an idempotent migration runner
- PostgreSQL support via `DATABASE_URL`; PGlite fallback for local development
- Automatic migrations and seed on first boot; explicit `npm run db:seed`
- Zod validation at API boundaries
- scrypt password hashing, database-backed sessions, role guards
- Same-origin CSRF protection on all cookie-authenticated mutations
- Audit logging that never breaks the request on failure
- 53 automated tests (unit + in-memory database integration)
- GitHub Actions CI workflow for typecheck, lint, tests and production build
- Offline-capable production build (system font stack instead of Google Fonts)

## 5. Files created or modified in this session

Created:

- `docs/DEVELOPMENT_PROGRESS.md`
- `.env.example`
- `.github/workflows/ci.yml`
- `scripts/seed.ts`
- `vitest.config.mts`
- `src/types/domain.test.ts`
- `src/lib/projects/progress.test.ts`
- `src/lib/agents/permissions.test.ts`
- `src/lib/validation.test.ts`
- `src/data/agents.test.ts`
- `src/lib/format.test.ts`
- `src/lib/auth/password.test.ts`
- `src/lib/platform.integration.test.ts`

Modified:

- `README.md` — replaced the create-next-app boilerplate with real project docs
- `package.json` — added `typecheck`, `test`, `test:watch`, `db:seed` scripts
- `.gitignore` — ignore `.data/`, allow `.env.example`
- `src/types/domain.ts` — added `PROPOSAL_STATUS_LABELS` (fixed compile error)
- `src/app/layout.tsx`, `src/app/globals.css` — local system font stack
- `src/lib/validation.ts` — fixed partial-update materialisation; clearing system
  instructions now stores an empty string
- `src/lib/portal/service.ts` — filter hidden milestones and draft invoices
- `src/app/api/auth/logout/route.ts`
- `src/app/api/knowledge/[id]/route.ts`
- `src/app/api/leads/[id]/convert/route.ts`
- `src/app/api/tasks/[id]/cancel/route.ts`
- `src/app/api/tasks/[id]/run/route.ts`
- `src/app/api/workflows/[id]/run/route.ts`
- `src/app/(internal)/agents/[id]/page.tsx` — removed unused import
- `src/app/(internal)/clients/page.tsx` — removed unused imports
- `src/app/(internal)/leads/[id]/page.tsx` — removed unused import
- `src/app/(internal)/leads/page.tsx` — removed unused imports
- `src/app/(internal)/tasks/new/page.tsx` — removed unused import
- `src/app/api/tasks/route.ts` — removed unused import
- `src/lib/dashboard.ts` — removed unused import

No changes were committed or pushed. The working tree contains this session’s
work for review.

## 6. Database and migration status

- Migration `drizzle/0001_init.sql` is the only migration and is applied.
- 29 tables, including agents, tasks, task events/dependencies, projects,
  project agents, milestones, deliverables, project updates, approvals, clients,
  users, sessions, leads, lead activities, proposals, agent executions,
  conversations, messages, support tickets, knowledge documents, invoices,
  invoice items, payments, expenses, workflows, workflow runs, audit logs and
  notifications.
- No schema change was required this session, so no `0002_*` migration was added.
- Integration tests apply the same migrations to an isolated in-memory PGlite
  database. They do not touch `.data/nexa`.
- `npm run db:seed` was verified against a temporary PGlite directory: migration
  applied, 13 agents seeded, founder account created.

## 7. Installed dependencies

No dependencies were added or removed.

Already present and now actively used: `vitest`, `tsx`, `@electric-sql/pglite`,
`drizzle-orm`, `pg`, `zod`, `inngest`, Next.js 16, React 19, Tailwind CSS 4.

## 8. Architecture decisions

- **Database is the source of truth for agents.** `src/data/agents.ts` is only
  the initial seed; edits persist in PostgreSQL.
- **Editor lives on the profile page.** No separate
  `agent-profile-editor.tsx`; the existing inline `ApiForm` implementation is
  working and was preserved.
- **One AI gateway.** All provider calls pass through `src/lib/ai/gateway.ts`;
  agent execution never imports provider SDKs.
- **No fabricated activity.** Missing providers fail and record a real failed
  execution. The simulation adapter requires `ALLOW_SIMULATED_AI=true` and labels
  its output clearly.
- **Progress is derived, never stored.** `computeProjectProgress` derives a
  percentage from milestone states.
- **Tenant isolation is enforced in service queries**, not only in the UI. Every
  portal lookup includes the authenticated `clientId`.
- **Client visibility is opt-in.** Hidden milestones, deliverables and updates
  are filtered in the portal queries; draft invoices are excluded.
- **Dual database support.** PGlite for zero-setup local development; PostgreSQL
  through `DATABASE_URL` for production, using the same SQL migrations.
- **Security in depth.** Server-side role guards, hashed sessions, scrypt
  passwords, same-origin checks on mutations, audit logging and server-only
  credentials.
- **Offline builds.** Google Fonts were replaced with a system font stack so
  `next build` does not depend on network access.

## 9. Tests executed and results

Commands run on 2026-11-29:

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed, no errors |
| `npm run lint` | Passed, 0 errors / 0 warnings |
| `npm test` | **8 test files, 53 tests passed** |
| `npm run build` | Passed (all routes compiled) |
| `npm run db:seed` (temporary PGlite dir) | Passed |

Test coverage includes:

- 13 predefined agents, unique IDs, valid categories/tools, safe permission defaults
- Tool permission decisions, including “external tools are never executed”
- Task state transitions, including terminal-state protection
- Agent/task/knowledge validation, partial-update safety, scoped knowledge rules
- Real milestone progress, next-milestone selection, service templates
- Currency/format helpers
- scrypt hashing and verification
- Agent configuration persistence and audit entries
- Rejection of unknown providers
- Portal progress using only client-visible milestones
- Draft invoice hiding
- Cross-tenant project access returning 404
- Missing-provider execution failing honestly (502, failed execution record, no output)

Manual HTTP smoke tests against the running dev server:

- Founder login, `/api/auth/me`, agent list and agent PATCH: passed
- Agent config restored after the write test
- All internal pages returned 200
- Client portal login and all portal pages returned 200
- Cross-origin workflow run and logout returned `403 CSRF_REJECTED`
- Same-origin workflow run succeeded with real output
- Session remained valid after a rejected cross-origin logout

## 10. Known issues and unresolved items

None of these block local development:

- **Real AI providers:** Gemini was exercised with a live request on
  2026-12-04 (see section 15). OpenAI, Anthropic and OpenRouter live calls are
  still unverified here. The honest failure path remains tested.
- **Gemini model deprecation:** `gemini-2.5-flash` is retired for new API users.
  The default is now `gemini-3.5-flash-lite`; set `GEMINI_MODEL` to override.
- **Inngest was not connected** to a live deployment. Definitions and the shared
  runner are in place; manual workflow runs were tested.
- **PostgreSQL server mode was not tested here** (no external server available).
  PGlite uses the same migrations and SQL dialect.
- **Rate limiting is in-memory and per-process.** It resets on restart and does
  not coordinate across instances.
- **No first-class “Order” entity.** Accepting a proposal creates a project;
  document this mapping or add an explicit order model if the business needs one.
- **External actions are not implemented** (email, deployment, payments). They
  are catalogued with approval requirements but intentionally not executable.
- **No password reset / client invitation flow.** Client portal accounts are
  provisioned from the internal client form.
- **No CI pipeline has run on GitHub yet.** The workflow is committed in the
  working tree but has not been pushed or executed by GitHub Actions.
- **No file storage.** Deliverables accept an external URL.
- The previous session’s dev server may still occupy port 3000. Stop it before
  starting a new one, or use a different port.

## 11. Exact next implementation steps

Recommended order:

1. **Replace the in-memory login rate limiter with a shared store.** Add a
   `rate_limits` table and migration `drizzle/0002_rate_limits.sql`, or use a
   managed Redis/KV store. Keep the same API and audit rejected attempts.
2. **Verify Inngest end-to-end** in a staging environment and record the setup
   steps and required keys here.
3. **Decide on the Order model.** Either add an `orders` table linking proposals,
   clients and projects, or document accepted-proposal-to-project as the official
   order flow.
4. **Add client invitation/password-reset flow** with expiring, single-use tokens
   and audit logging.
5. **Add DB integration tests for finance and approvals** (payment totals,
   invoice status transitions, approval decisions) using the same PGlite pattern.
6. **Confirm the CI workflow passes on GitHub** after the changes are pushed by a
   human reviewer.

The provider connection check (previously step 2) is complete — see section 15.

## 12. Required credentials and external setup

For local development: none. PGlite and the seeded development accounts are
enough.

For production:

- `DATABASE_URL` pointing at PostgreSQL (recommended), or a persistent volume for
  PGlite
- `FOUNDER_EMAIL` and `FOUNDER_PASSWORD`
- At least one provider credential (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`,
  `GEMINI_API_KEY`, or an OpenAI-compatible endpoint)
- `INNGEST_EVENT_KEY` / `INNGEST_SIGNING_KEY` if scheduled workflows are enabled
- `SEED_DEMO_DATA=false`
- `ALLOW_SIMULATED_AI` must remain unset/false in production

Do not commit `.env.local` or any real credentials. Do not enable the simulation
adapter in production.

## 13. Continuation note for the next session

Start with `git status` and re-read this document. The agent editor milestone is
complete and tested; do not rebuild it. A CI workflow now runs typecheck, lint,
tests and build on pushes/PRs. The immediate next task is **step 1 above: replace
the in-memory rate limiter with a shared store and migration**. If a real provider
credential becomes available, prioritize step 2 and record the verified result
here. Update this document whenever a milestone is completed.

## 14. 2026-11-30 — provider and environment integration milestone

- Development now runs against a managed Neon PostgreSQL instance via
  `DATABASE_URL` (the embedded PGlite path remains the zero-setup fallback).
- `src/db/client.ts` raises Node's Happy Eyeballs attempt timeout, because the
  250 ms default aborted cross-region handshakes with `ETIMEDOUT`. Migrations
  now run inside a real single-connection transaction in PostgreSQL mode.
- `npm run db:seed` loads `.env.local` through `tsx --env-file-if-exists`.
- Inngest event and signing keys are configured; `/api/inngest` rejects
  unsigned requests, confirming signature verification is active.
- OpenRouter is a first-class provider (`src/lib/ai/providers/openrouter.ts`)
  with `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, and optional attribution
  headers. The gateway's model fallback is now provider-specific rather than
  reading `OPENAI_MODEL` for every adapter.
- Added a cached OpenRouter catalogue (`src/lib/ai/models.ts`) exposed through
  the internal `GET /api/ai/models` route. The agent profile model field is a
  datalist, so any of the live models can be selected while remaining free text.
  Free models are marked; paid models need credits on the OpenRouter account.
- `.env.example` is secret-free and safe to push. Real values exist only in the
  git-ignored `.env.local`.
- Verified: typecheck, lint, 53 tests, founder and client portal sign-in, all
  main pages, migrations and seed against Neon, and a live OpenRouter
  chat-completion request (free-tier model).

## 15. 2026-12-04 — Gemini default provider and live connection check

- Gemini is now the zero-cost default. `src/lib/ai/defaults.ts` resolves the
  default provider in this order: `gemini → openai → openrouter → anthropic →
  openai-compatible`, unless `DEFAULT_AI_PROVIDER` overrides it. The simulated
  adapter is never selected automatically, and an explicit but unconfigured
  provider logs a warning and resolves to none rather than silently faking a
  default.
- The seed now binds agents that have **no** provider to the resolved default
  (`seedAgentProviders` in `src/db/seed.ts`). Agents with an explicit provider
  are never touched, and when no real provider is configured nothing is written,
  so execution still fails honestly. Running `npm run db:seed` (or booting the
  app) backfills existing databases.
- `gemini-2.5-flash` is retired for new API users (the API returns HTTP 404 and
  recommends `gemini-3.5-flash-lite`). The adapter default and `.env.example`
  now use `gemini-3.5-flash-lite`; `GEMINI_MODEL` still overrides it.
- Added `POST /api/ai/check` (internal-only) and `npm run ai:check [provider]`.
  Both make a minimal real completion, record success/failure in the audit log,
  and return the real latency, model, token usage or error. The Settings page
  exposes the same check per configured provider via **Test connection**.
- Verified live: `npm run ai:check gemini` returned
  `OK gemini/gemini-3.5-flash-lite` (≈1.7 s, 14 input / 1 output tokens,
  sample `"OK"`). `gemini-flash-lite-latest` also succeeded; `gemini-flash-latest`
  returned HTTP 503 (temporary high demand). The new default is stable.
- Verified: `npm run typecheck`, `npm run lint`, and 63 Vitest tests pass (the
  suite grew by 10 tests covering default-provider resolution and the honest
  provider check).

## 16. 2026-12-04 — generated web deliverables

The complaint that a "create business card" task returned only text is addressed
with a real artifact pipeline.

- New `web_artifacts` table and migration `drizzle/0002_web_artifacts.sql`
  (kind, title, slug, status, validated spec, rendered HTML, task/project/client).
- `src/lib/artifacts/generate.ts` asks the assigned agent's model for a strict
  JSON spec, makes one repair attempt, and reports an honest failure if the
  output is still invalid.
- `src/lib/artifacts/render.ts` renders deterministic, fully escaped, script-free
  HTML for two kinds: `business_card` (with a downloadable vCard) and `website`
  (hero, sections, services, testimonials, contact). Model text is never trusted
  as markup, and only `http(s)`, `mailto` and `tel` URLs are emitted.
- `src/lib/artifacts/service.ts` stores artifacts, derives task/project/client
  links, allocates unguessable slugs, and audits create/publish actions.
- API: `POST /api/artifacts`, `POST /api/artifacts/[id]/status`,
  `GET /api/artifacts/[id]/preview` (staff only).
- Public delivery: `GET /s/[slug]` serves only published artifacts, under a
  `sandbox` Content-Security-Policy with `noindex`; `?download=1` returns the
  page as a standalone HTML file.
- The client portal project page lists published artifacts for that client's
  project (drafts and other tenants are excluded and covered by a test).
- Task detail page gained a **Web deliverable** card: generate, list, inline
  preview (sandboxed iframe), download, publish/unpublish and a public link.
- Founder/staff visibility: a **Web deliverables** page at `/artifacts` lists
  every page across clients and projects (drafts included), and the internal
  project page has a **Web pages** card that can generate for that project and
  manage drafts/published pages in place. Publishing is what makes a page
  reachable at `/s/<slug>`; drafts remain visible only to internal users.
- Tests added for escaping, URL-scheme filtering, vCard output, both renderers,
  JSON extraction, and portal artifact isolation (10 new tests, 73 total).

## 17. 2026-12-08 — billing, payment coordination and job billing

### Existing functionality found

- `invoices`, `invoice_items` and `payments` tables, `createInvoice` /
  `recordPayment` services and a `/finance` page with a single-line-item invoice
  form plus a manual payment form.
- Invoice statuses `draft | sent | partially_paid | paid | overdue | void`,
  server-side client scoping in the portal invoice list, and draft-invoice
  hiding in the portal.
- No payment-method catalogue, no payment-arrangement or discussion record, no
  invoice detail page, no payment reversal, no billing timeline and no finance
  tests.

### What was added or improved

- **Invoices** now support multiple line items, discount, description, payment
  terms, a billing kind (`standard`, `advance`, `milestone`, `project`) and an
  optional milestone link. Subtotal, discount, tax, total and balance are always
  recomputed on the server in integer cents; client-submitted totals are
  ignored. The legacy single-line-item payload is still accepted.
- **Payments** gained currency, status (`received` / `reversed`), internal
  notes, a client-visible description, reversal metadata and an idempotency key.
  Recording is transactional, locks the invoice row, rejects overpayment,
  duplicate references and replayed idempotency keys, and recalculates the
  invoice status. Payments are append-only: there is no update or delete API and
  a reversal keeps the original row.
- **Payment method catalogue** (`payment_methods`) with seeded bank transfer,
  cash and cheque options plus custom methods created by staff.
- **Payment arrangements** (`billing_arrangements`) with proposed/agreed
  amount, currency, terms, due date, offered-method snapshot, selected method
  and client response.
- **Discussions** (`billing_messages`) with explicit internal/client
  visibility, and an immutable **billing timeline** (`billing_events`) storing
  previous/new values, actor, role, note and client visibility.
- **Invoice status integrity**: staff may only set draft/pending/overdue/
  cancelled by hand. `paid` and `partially_paid` are derived from real payments.
  Cancelling an invoice with payments is blocked until they are reversed.
- **Job billing**: an invoice can reference a project and a milestone, an
  arrangement can reference client/project/milestone/invoice, and a project can
  have many invoices and arrangements. No duplicate Job or Order entity was
  introduced.

### Internal dashboard

- `/finance`: summary metrics, search, status/client/project filters, invoice
  table with paid and balance, overdue and upcoming balances, arrangements,
  manual payment recording, arrangement creation, payment-method management and
  the existing expense workflow.
- `/finance/invoices/new`: line-item composer with a live totals preview.
- `/finance/invoices/[id]`: invoice detail, line items, payments, manual
  recording, founder-only reversal, status/terms settings, arrangement creation
  and the billing timeline.
- `/finance/arrangements/[id]`: terms, method offer, discussion, status
  transitions and timeline.
- The project detail page links to billing filtered by that project.

### Client portal

- `/portal/invoices` and `/portal/invoices/[id]`: invoices with paid, balance
  and derived status, items, confirmed payments, terms and history. Draft
  invoices and internal notes are never returned.
- `/portal/billing` and `/portal/billing/[id]`: arrangements, offered methods
  with instructions, method selection or a custom request, replies, agreed
  terms and client-visible history.

### Payment coordination workflow

1. Staff create an arrangement from finance or from an invoice.
2. Staff offer active methods with a client-visible message (status
   `method_requested`).
3. The client selects an offered method or requests another one; the response is
   stored and the status becomes `client_responded`.
4. Staff agree the amount, currency, terms and due date (status `agreed`).
5. Selecting a method never creates a payment and never marks an invoice paid.

### Manual payment workflow

1. An authorized internal user records amount, currency, received date, method,
   reference, invoice, internal notes and an optional client description.
2. The server validates the invoice, currency, remaining balance and duplicates
   inside a transaction.
3. The payment row is inserted, the invoice status recalculated, and a billing
   event plus a security audit log written.
4. A founder can reverse a payment with a reason; the row is marked reversed and
   the balance/status recalculated. Nothing is deleted.

### Security and tenant isolation

- Every internal billing route requires `founder` or `staff`; reversal requires
  `founder`. Services repeat the role check as defence in depth.
- Every portal query and mutation derives `clientId` from the session and
  includes it in the SQL `WHERE` clause. Cross-tenant invoice/arrangement ids
  return 404.
- Portal payloads select explicit client-safe columns; internal notes, hidden
  messages and payment notes are never selected.
- Amounts, currencies, dates and cross-entity links (project/client,
  milestone/project, invoice/client) are validated server-side.
- No card numbers, bank credentials or gateway tokens are stored. Payment
  methods hold only a name and human-readable instructions.

### Database and migrations

- `drizzle/0003_billing_coordination.sql` (additive): new columns on `invoices`
  and `payments`, new tables `payment_methods`, `billing_arrangements`,
  `billing_messages`, `billing_events`, indexes and check constraints. Existing
  rows are preserved; the only `UPDATE` backfills `payments.currency` from the
  invoice.
- `npm run db:migrate` (`scripts/migrate.ts`) applies pending migrations without
  seeding. It was run against the Neon database configured in `.env.local` on
  2026-12-08: `[db] applied migration 0003_billing_coordination.sql`.
- No existing data was dropped, reset or deleted.

### Tests and results

- `npm test`: **12 test files, 105 tests passed** (74 before this task; 31 new).
- New coverage: money rounding, server totals, status derivation,
  partial/full/multiple payments, overpayment, duplicate references,
  idempotency, reversal permissions, cancellation rules, arrangement lifecycle,
  offered-method validation, client selection, internal-note isolation, tenant
  isolation, client-account authorization, and database persistence/audit.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed.

## 2026-12-10 — Payments simplified, client approval and file delivery

- Removed the invoice, payment, payment-method and billing-arrangement system.
  Payment is now one `payment_status` (`unpaid` / `paid`) per project, toggled
  from the finance page or the project page. There is no partial payment,
  pre-payment or payment gateway. Expenses remain.
- Milestone approval belongs to the client: the team can only set
  `pending`, `in_progress`, `awaiting_approval` or `blocked`. The client
  approves or rejects an `awaiting_approval` milestone from the portal, and the
  decision is recorded in `approvals` plus a client-visible project update.
- Deliverables now support real file uploads stored in PostgreSQL (`bytea`,
  10 MB limit) with scoped download routes for staff and clients. Published web
  pages can also be downloaded as standalone HTML from the portal.
- Migration: `drizzle/0004_simplify_payments_and_client_delivery.sql`.
- Sections above that describe invoices, payments or billing arrangements are
  historical and no longer reflect the code.
