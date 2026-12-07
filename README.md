# MSPFlow MVP

Multi-tenant IT Service Operations & Client Management Platform.

## Technology Stack & ORM Decision Status

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide Icons
- **Backend**: Node.js, Express 4, TypeScript, Zod validation
- **Database**: Google Cloud SQL for PostgreSQL
  - **Authoritative Runtime ORM & Schema**: Drizzle ORM (`src/db/schema.ts`, `drizzle/0000_wonderful_tempest.sql`, `drizzle/0001_constraints_and_triggers.sql`)
  - **Prisma Reference Artifacts (Non-Authoritative)**: `docs/prisma/schema.prisma` and `docs/prisma/0001_constraints.sql`
  - **Reconciliation Note**: `AGENTS.md` Section 2 originally specified Prisma, while the live Cloud SQL runtime uses Drizzle ORM due to AI Studio Cloud SQL provisioning constraints. Per `AGENTS.md` Section 10, adopting Drizzle permanently or switching back to Prisma on a separate database requires joint developer approval. **Never run both Drizzle and Prisma migration tools against the same database.**
- **Authentication**: Server-managed PostgreSQL sessions (`sessions` table, `mspflow.sid` HTTP-only cookie) + CSRF header (`X-CSRF-Token`), with optional Firebase Google Workspace SSO (`POST /api/v1/auth/firebase`)

## MVP Scope & Documented Limitations

- **Excluded from MVP (Phase 2)**: AI ticket classification/summarization, outbound SMTP/email notifications, file attachments, automated recurring billing/invoicing.
- **SLA Calculation**: Uses 24/7 elapsed clock time from `tickets.created_at` without business-hour calendars or pause states when waiting on clients (`slaClockMode: ELAPSED_CLOCK_TIME_MVP`, `AT_RISK` at `>= 80%`).
- **Time Entries**: Auto-approved on creation (`AUTO_APPROVED`); duration bounded between `1` and `1,440` minutes per entry.
- **Contracts**: Maximum one `ACTIVE` monthly service contract per client (`YYYY-MM` calendar-month billing period). Remaining minutes floor at `0` with positive `overageMinutes` tracked separately.
- **Not Production-Ready**: Intended as an MVP handoff codebase; see `AGENTS.md` and handoff audit notes before production deployment.

## Local Setup Instructions (OpenCode / VS Code)

### 1. Install Dependencies

`package-lock.json` is included in the repository. Because `vite@8.x` declares `peerOptional esbuild@"^0.27.0 || ^0.28.0"` while `package.json` and `drizzle-kit@0.31.11` use `esbuild@^0.25.0`, strict `npm ci` fails with `ERESOLVE` unless `--legacy-peer-deps` is passed:

```bash
npm ci --legacy-peer-deps
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

Set the required values locally:
- `SQL_HOST`: `127.0.0.1` (via Cloud SQL Auth Proxy) or Unix socket path
- `SQL_DB_NAME`: Database name in Cloud SQL
- `SQL_USER` / `SQL_PASSWORD`: Least-privileged runtime DB role (e.g. `ai_studio_app_user`)
- `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`: Schema/migration DB role (only needed for DDL/migrations, never used by the Express runtime)
- `SESSION_SECRET`: Strong random string (`openssl rand -hex 32`)
- `APP_URL`: `http://localhost:3000`

### 3. Connect to Google Cloud SQL from Local VS Code

Use the **Cloud SQL Auth Proxy** (do not open public `0.0.0.0/0` firewall rules or share static admin keys):

```bash
# 1. Authenticate with Google Cloud using your authorized developer account
gcloud auth application-default login

# 2. Start Cloud SQL Auth Proxy on localhost:5432
cloud-sql-proxy cryptic-resource-2ggh3:asia-southeast1:ai-studio-9b395f85 --port 5432
```

Then set `SQL_HOST=127.0.0.1` in `.env`.
*(If connecting to a local PostgreSQL 16+ instance instead of Cloud SQL, start Postgres locally, set `SQL_HOST=127.0.0.1`, apply `drizzle/0000_wonderful_tempest.sql` followed by `drizzle/0001_constraints_and_triggers.sql`, and run `npx tsx src/db/seed.ts`.)*

> **Important Migration Warning**: The live Cloud SQL database was originally initialized with `drizzle-kit push` plus custom SQL constraints, so no `__drizzle_migrations` table exists in live Cloud SQL yet. Do not run `drizzle-kit migrate` or `prisma migrate` against the live Cloud SQL instance without baselining first, or provision a fresh database and apply `drizzle/0000_wonderful_tempest.sql` + `drizzle/0001_constraints_and_triggers.sql` cleanly.

## Running & Testing

```bash
npm run lint     # tsc --noEmit
npm test         # Vitest unit tests (skips live integration tests unless LIVE_BASE_URL is set)
npm run build    # Vite production bundle
npm run dev      # Starts Express + Vite dev server on port 3000
```

To run the live Cloud SQL API security & integration suite (requires the server running on port 3000):

```bash
LIVE_BASE_URL=http://localhost:3000 npm test
```

## Demo Seed Accounts

All seeded users use password: `MspFlowDemo!2026`

### Tenant A: TechCare Solutions (`techcare-solutions`, Prefix `TC`)
- `owner@techcare.example` — `MSP_OWNER`
- `manager@techcare.example` — `MANAGER`
- `alex.tech@techcare.example` — `TECHNICIAN`
- `priya.tech@techcare.example` — `TECHNICIAN`
- `morgan.admin@abctech.example` — `CLIENT_ADMIN` (ABC Technologies)
- `sam.user@abctech.example` — `CLIENT_REQUESTER` (ABC Technologies)
- `dana.admin@northwind.example` — `CLIENT_ADMIN` (Northwind Logistics)

### Tenant B: CloudFix IT Services (`cloudfix-it`, Prefix `CF`)
- `owner@cloudfix.example` — `MSP_OWNER` (Isolated second tenant for multi-tenant security verification)

## Key Project Files

- `AGENTS.md` — Shared engineering rules and Drizzle vs. Prisma reconciliation addendum
- `docs/API_CONTRACT.md` — Shared REST API contract (`/api/v1`)
- `src/db/schema.ts` — Authoritative Drizzle schema
- `drizzle/` — SQL DDL migration (`0000_wonderful_tempest.sql`) and custom constraints/triggers (`0001_constraints_and_triggers.sql`)
- `docs/prisma/` — Non-authoritative Prisma reference schema & constraints SQL
- `src/server/modules/*` — Express routes & domain services
- `src/shared/schemas.ts` — Zod validation schemas & DTO contracts
- `src/client/*` — React frontend pages, components, and API client
- `tests/` — Unit and live Cloud SQL security integration tests
