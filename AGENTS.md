# MSPFlow — Agent and Repository Instructions

**Purpose:** Shared instructions for every human developer and AI coding agent working on MSPFlow.

**Read first:** `PROJECT_REQUIREMENTS.md`, this file, `docs/API_CONTRACT.md`, and the developer assignment file relevant to your task.

---

## Handoff Addendum: ORM & Repository Structure Reconciliation (Pending Joint Approval)

> **Status:** Drafted for OpenCode + AI Studio Developer review per Section 2 and Section 10.

### 1. Drizzle vs. Prisma Conflict Resolution
- **Original Section 2 Decision:** Specified **Prisma** as the ORM and migration system.
- **Actual Running Application:** Uses **Drizzle ORM** (`src/db/schema.ts`, `src/db/index.ts`, `src/db/seed.ts`, `drizzle-orm`, `drizzle-kit`) against Google Cloud SQL for PostgreSQL, because the AI Studio Cloud SQL provisioning runtime restricts ORM tooling to Drizzle and discrete `SQL_*` connection variables.
- **Section 10 Compliance:** Changing the fixed Section 2 ORM decision requires explicit joint agreement from both developers and an update to `AGENTS.md` and `docs/API_CONTRACT.md`. Until both developers formally ratify Option A or Option B below, do not mix ORM migration tools against the same database.
- **Single Authoritative Schema & Migration System (Current Codebase):**
  - **Authoritative runtime schema & SQL migrations:** `src/db/schema.ts` + `drizzle/0000_wonderful_tempest.sql` + `drizzle/0001_constraints_and_triggers.sql`.
  - **Non-authoritative reference artifacts:** `docs/prisma/schema.prisma` and `docs/prisma/0001_constraints.sql` are preserved strictly as reference documentation if OpenCode later chooses to re-implement on a separate database under Prisma.
  - **Strict Rule:** Never run both Drizzle (`drizzle-kit push` / `drizzle-kit migrate`) and Prisma (`prisma migrate`) against the same PostgreSQL database.
- **Migration Safety:** `npm run db:migrate` is guarded and must be used only on a fresh database or one with an established Drizzle migration history. Existing `drizzle-kit push` databases without a baseline must not be migrated automatically; see `README.md`.
- **Decision Options for Joint Sign-Off:**
  - **Option A (Recommended for MVP continuity):** Formally approve **Drizzle ORM** (`src/db/schema.ts` + `drizzle/`) in Section 2 and switch from ad-hoc `drizzle-kit push` to sequential Drizzle SQL migrations (`drizzle/0000_*.sql`, `drizzle/0001_*.sql`) on a fresh or baselined database.
  - **Option B (If OpenCode mandates Prisma):** Keep this codebase as the verified functional reference, provision a **separate** PostgreSQL database for the Prisma repo, run `prisma migrate` + `docs/prisma/0001_constraints.sql` there, and port the `src/server/modules/*` queries from Drizzle to Prisma Client.

### 2. Actual Repository Structure (Preserved per Section 3)
Per Section 3 ("If the repository already uses a different folder structure, preserve it and map these boundaries onto the existing structure"), the codebase uses a unified TypeScript monorepo layout served from `server.ts`:

- `server.ts` — Express + Vite dev/prod entrypoint on port 3000
- `src/client/` — React 19 + TypeScript + Tailwind CSS v4 frontend (`app/`, `components/`, `lib/`, `pages/`)
- `src/server/` — Express backend (`app.ts`, `lib/`, `middleware/`, `modules/`)
- `src/shared/` — Shared Zod schemas, TypeScript types, enums, and JSON envelope helpers (`enums.ts`, `envelope.ts`, `schemas.ts`)
- `src/db/` — Drizzle ORM PostgreSQL pool (`index.ts`), schema (`schema.ts`), Drizzle Kit config (`drizzle.config.ts`), and demo seed (`seed.ts`)
- `drizzle/` — Authoritative SQL migrations (`0000_wonderful_tempest.sql`, `0001_constraints_and_triggers.sql`, `meta/`)
- `docs/` — `API_CONTRACT.md` and non-authoritative Prisma reference (`docs/prisma/`)
- `tests/` — Vitest unit tests (`tests/unit/`) and live Cloud SQL integration security tests (`tests/integration/`)

---

## 1. Product context

MSPFlow is a multi-tenant IT Service Operations platform for small Managed Service Providers (MSPs). It manages MSP organisations, their users, client businesses, support tickets, technician work logs, service contracts, SLA targets, IT assets, notifications, and operational reports.

The MVP goal is a complete, reliable workflow:

1. An MSP user signs in.
2. The MSP creates a client and a support contract.
3. A client requester or MSP employee creates a support ticket.
4. A manager assigns it to a technician.
5. The technician updates the ticket, records work and time, and resolves it.
6. MSPFlow updates contract usage and SLA status.
7. The manager reviews the dashboard and exports a client service report.

Do not expand the MVP into a full enterprise ITSM, accounting, RMM, CRM, or messaging product.

## 2. Fixed MVP technology decisions

Use these decisions unless both developers explicitly agree to change them and update this document plus `docs/API_CONTRACT.md`:

| Area | Decision |
|---|---|
| Frontend | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL (Google Cloud SQL) |
| ORM and migrations | **Prisma (original spec) / Drizzle ORM (active Cloud SQL runtime — see Handoff Addendum pending joint sign-off)** |
| API style | REST under `/api/v1` |
| API data format | JSON, except CSV export |
| Charts | Recharts |
| Validation | Shared, explicit validation schemas; Zod |
| Tests | Backend unit/API integration tests (`vitest`) |
| Source control | Git with feature branches and pull requests |

Use stable, mutually compatible package versions when setting up the repository. Commit lockfiles (`package-lock.json` — note: run `npm ci --legacy-peer-deps` with current Vite/esbuild peer constraints unless updated by joint agreement). Do not add another framework or database without agreement.

### Authentication decision

Use server-managed sessions. Session identifiers must be stored in an HTTP-only cookie (`mspflow.sid`), with `Secure` enabled in production and an appropriate `SameSite` policy. Use a PostgreSQL-backed session store (`sessions` table) in deployed environments. Never store passwords in plain text, and never put session identifiers or authentication secrets in browser local storage. Protect state-changing requests against CSRF (`X-CSRF-Token` double-submit/session-bound token).

## 3. Architecture boundaries

Use a clear separation of concerns mapped onto the existing repository layout:

- `src/client/`: React application, pages, components, UI state, and typed API client.
- `src/server/`: Express application, routes/controllers, validation, business services, data access, and authentication.
- `src/shared/`: Shared Zod schemas, enums, and response envelope helpers.
- `src/db/`: Database client, authoritative schema, migrations (`drizzle/`), and seed script.
- `docs/`: Engineering documents including `API_CONTRACT.md` and `docs/prisma/`.

Backend request flow:

`HTTP route → authentication/authorization middleware → request validation → service/business logic → Drizzle/PostgreSQL → response`.

Frontend request flow:

`Page → feature component/hook → typed API client → REST API`.

Do not put business rules directly in React components or Express route handlers.

## 4. Critical security rules

### 4.1 Tenant isolation is mandatory

MSPFlow is multi-tenant. Every MSP-owned record must be scoped to the authenticated user's `tenantId`.

- Derive `tenantId` from the authenticated server-side session. Never trust a tenant ID supplied in a request body, query string, or arbitrary header.
- Apply tenant scoping in backend services and every database query for tenant-owned records.
- Verify relationships belong to the same tenant (enforced both in service logic and via composite PostgreSQL foreign keys).
- A client portal user must be scoped to both their MSP `tenantId` and their own `clientId`.
- Never rely only on hiding links or buttons in the frontend. The backend must enforce every permission.
- Maintain automated tests for cross-tenant and cross-client access attempts, including attempts using guessed or substituted record IDs.

### 4.2 Role permissions

Use the MVP roles defined in `docs/API_CONTRACT.md`:

- `MSP_OWNER`
- `MANAGER`
- `TECHNICIAN`
- `CLIENT_ADMIN`
- `CLIENT_REQUESTER`

Centralise authorization checks (`src/server/middleware/auth.ts` and `src/server/lib/rbac.ts`). Client users must never see internal notes. A technician must not manage tenant users or contracts.

### 4.3 General secure-development rules

- Hash passwords with a modern password-hashing library (`bcryptjs` cost 12 in current runtime; Argon2id recommended if migrating runtime/build environment).
- Validate all untrusted input on the server via Zod.
- Use Drizzle ORM parameterized queries or parameterized SQL; never concatenate user input into SQL.
- Enforce least-privileged database user (`SQL_USER`) for runtime application queries and reserve `SQL_ADMIN_USER` strictly for migrations/DDL.
- Keep `.env` files and secrets out of Git. Maintain `.env.example` with placeholder values only.
- Do not log passwords, session cookies, tokens, or unnecessary client-sensitive information.
- Return safe error messages; do not expose stack traces or database details in production responses.
- Use HTTPS in deployed environments.

## 5. Domain and business-rule invariants

These rules must be consistent across frontend, backend, tests, and documentation:

1. Every tenant-owned entity belongs to one MSP tenant.
2. A client belongs to one tenant.
3. A ticket belongs to one tenant and one client within that tenant.
4. A ticket assignee must be an active MSP staff member (`MSP_OWNER`, `MANAGER`, `TECHNICIAN`) of the same tenant.
5. A time entry must belong to a ticket and an authorised MSP staff technician in the same tenant, bounded to `1..1440` minutes. `TECHNICIAN` users may create time entries only on tickets currently assigned to them and may view only their own entries; `MSP_OWNER` and `MANAGER` may inspect tenant-wide entries.
6. Client portal users may only access their own client's permitted records (`CLIENT_ADMIN`: all client tickets + read-only assets/contracts; `CLIENT_REQUESTER`: own created/requested tickets only).
7. Internal notes (`INTERNAL`) are never returned to client portal users.
8. Ticket status values are `NEW`, `OPEN`, `IN_PROGRESS`, `PENDING_CLIENT`, `PENDING_THIRD_PARTY`, `RESOLVED`, and `CLOSED`. Only `MSP_OWNER` and `MANAGER` can reopen tickets.
9. Ticket priority values are `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL`.
10. Time durations are stored and transferred as integer minutes. Display hours/minutes in the UI.
11. For the MVP, newly created valid time entries are automatically approved (`AUTO_APPROVED`) and included in contract usage only when marked contract-eligible.
12. Contract usage is calculated from eligible time-entry minutes whose work date falls within the active calendar-month billing period (`YYYY-MM`). Keep the underlying entries traceable. At most one `ACTIVE` contract per client is allowed.
13. Contract remaining hours shown to users must not hide overage. Display remaining allowance as zero when consumed exceeds included hours and show the overage separately.
14. MVP SLA calculations use elapsed clock time from `created_at` without pause rules (`AT_RISK` at `>= 80%`). Document this limitation explicitly.
15. Preserve historical records when users, clients, assets, or contracts are deactivated. `audit_logs` and `ticket_history` are protected by PostgreSQL append-only triggers.
16. All dates exchanged through the API use ISO 8601 timestamps (UTC).

## 6. API and integration rules

- `docs/API_CONTRACT.md` is the shared source of truth for routes, role access, payloads, response envelopes, enums, and error formats.
- Do not independently invent or rename routes, fields, enum values, or response shapes without updating `docs/API_CONTRACT.md` first.
- Use `/api/v1` for all application API routes.
- Successful JSON responses use `{ "data": ... }` (with optional `meta`); errors use `{ "error": { "code": "...", "message": "...", "fieldErrors": ... } }`.
- Keep shared schemas and enums in `src/shared/`.

## 7. Code quality expectations

- TypeScript strict checking (`npm run lint` / `tsc --noEmit`) must pass without errors.
- Keep controllers/routes thin and business logic in services (`src/server/modules/`).
- Keep database access out of frontend code.
- Avoid duplicate business-rule implementations. The backend is authoritative for permissions, SLA calculations, and contract usage.
- Add loading, empty, success, and error states to user-facing screens.
- Do not commit commented-out code, unused dependencies, debug statements, or fake production credentials.
- Do not claim a feature is production-ready without full CI, migration hygiene, and production hardening.

## 8. Git collaboration rules

- Each developer works on their own feature branch.
- Do not commit directly to the shared main branch.
- Before changing a shared contract (`docs/API_CONTRACT.md`, `src/shared/`, `src/db/schema.ts`), coordinate with the other developer.
- Keep pull requests small enough to review, including migration notes and test outputs.
- Keep `README.md` accurate as setup or architecture changes.

## 9. Definition of done

A feature is done only when:

- It matches the requirements and `docs/API_CONTRACT.md`.
- It handles valid, invalid, empty, and unauthorized cases.
- Tenant and role checks are enforced server-side.
- Relevant tests pass (`npm test`).
- No secrets or sensitive data are exposed.
- Documentation and migrations match the actual database and runtime behavior.

## 10. Required first steps for any coding agent

Before editing code:

1. Read `PROJECT_REQUIREMENTS.md`, `AGENTS.md`, `docs/API_CONTRACT.md`, and your assigned developer file.
2. Inspect the current repository and report the existing folder structure, scripts, and implementation status.
3. Do not replace an existing working implementation without explaining why.
4. Identify assumptions or conflicts with these documents before coding.
5. Implement only the assigned ownership area unless both developers agree otherwise.
6. Run the relevant checks (`npm run lint`, `npm test`, `npm run build`) and report exactly what passed, failed, or remains unimplemented.
