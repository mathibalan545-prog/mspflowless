# MSPFlow MVP

Multi-tenant IT Service Operations & Client Management Platform.

## Stack and source of truth

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide.
- **Backend:** Node.js, Express 4, TypeScript, Zod.
- **Database:** PostgreSQL / Google Cloud SQL.
- **Active runtime ORM:** Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`, `drizzle/`).
- **Reference only:** `docs/prisma/` contains non-authoritative Prisma artifacts. Do not run Prisma and Drizzle migrations against the same database.
- **Authentication:** PostgreSQL-backed server sessions in an HTTP-only `mspflow.sid` cookie with CSRF protection. Optional Firebase Google SSO exchanges a verified Firebase ID token for a server session.

The repository's original requirements name Prisma, while the running application and provisioned Cloud SQL schema use Drizzle. That historical decision is documented in `AGENTS.md`. This handoff keeps the existing Drizzle implementation; it does not rewrite the ORM or claim joint sign-off that has not occurred. The project pins Node.js `>=24.12.0` because that is the minimum engine declared by the Firebase packages resolved in the current lockfile. `.npmrc` preserves the existing legacy peer-dependency resolution so `npm ci` uses the same dependency graph as the lockfile; revisit this after upgrading the Vite/esbuild peer pair together.

## MVP boundaries

- AI ticket classification/summarization, outbound email, file attachments, recurring billing and invoicing are deferred.
- SLA calculations use 24/7 elapsed clock time from `tickets.created_at`, without business-hour calendars or pause states. `AT_RISK` begins at 80%.
- Time entries are auto-approved on creation and are bounded to 1–1,440 integer minutes.
- Technicians may log and inspect their own time entries only on tickets currently assigned to them. Owners and managers can inspect tenant-wide time entries.
- Contract usage uses eligible time entries within a calendar month (`YYYY-MM`). At most one `ACTIVE` contract is allowed per client. Overages remain visible separately from remaining allowance.
- Audit logs and ticket history are append-only at the database level.

## Local PostgreSQL demo setup

The repository includes a disposable PostgreSQL 16 Docker Compose setup. It creates a dedicated, least-privileged `mspflow_app` role for runtime queries and a separate `mspflow_admin` role for migrations.

1. Install Node.js `24.12.0` or newer (or run `nvm use`), then install the locked dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env`. The placeholder passwords in the example are for local development only; change them before starting Docker, and keep `.env` out of Git.

3. Start local PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

   The Docker init script creates the runtime role using `SQL_PASSWORD`. The migration role is created from `SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD`.

4. Provision a fresh local database and demo data:

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

   `db:migrate` uses `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`. `db:seed` and the Express server use only `SQL_USER` / `SQL_PASSWORD`.

5. Start the app:

   ```bash
   npm run dev
   ```

   The Express server checks the required runtime database settings, opens a PostgreSQL connection, and verifies that the `public.tenants` table exists before accepting HTTP traffic.

To stop the database without deleting demo data:

```bash
docker compose down
```

To delete the local database and all local demo data, use `docker compose down -v`. This is destructive and applies only to the local Docker volume.

## Cloud SQL and existing databases

For a local connection to Cloud SQL, use the Cloud SQL Auth Proxy with your authorized Google Cloud account. Do not expose PostgreSQL publicly or commit service-account keys.

```bash
gcloud auth application-default login
cloud-sql-proxy YOUR_PROJECT:YOUR_REGION:YOUR_INSTANCE --port 5432
```

Set `SQL_HOST=127.0.0.1`, `SQL_PORT=5432`, `SQL_DB_NAME`, and the least-privileged `SQL_USER` / `SQL_PASSWORD` in `.env`.

**Important:** the existing handoff Cloud SQL database was initialized with `drizzle-kit push` and has no Drizzle migration baseline. `npm run db:migrate` deliberately refuses to run when it detects an existing `public.tenants` table without recorded Drizzle migration history. Do not bypass this guard or run `drizzle-kit migrate` directly against that database. Use a fresh database for the migration workflow. Baselining the existing Cloud SQL database requires a separately reviewed, administrator-run operation; this repository does not attempt it automatically.

The `0001_constraints_and_triggers.sql` migration is now registered in `drizzle/meta/_journal.json`, so fresh installations receive the custom CHECK constraints, functional/partial unique indexes, and append-only triggers after `0000_wonderful_tempest.sql`.

## Scripts and checks

```bash
npm run lint       # TypeScript type check
npm test           # Unit tests and gated live API integration tests
npm run build      # Vite production build
npm run dev        # Express + Vite development server
npm run db:migrate  # Guarded Drizzle migrations (admin database role)
npm run db:seed     # Seed demo data (runtime database role)
npm run db:generate # Generate a Drizzle schema migration
```

The live API integration tests run only when `LIVE_BASE_URL` is set. They use the seeded demo accounts and create test records, so point them at a dedicated test database—not a production tenant database.

To run the direct PostgreSQL append-only-trigger tests, set `DB_CONSTRAINT_TESTS=true` and provide `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD`, then run:

```bash
npm run test:db
```

The DB trigger tests need at least one existing row in each append-only table. Each attempted UPDATE or DELETE runs in its own transaction and is rolled back, including when a missing trigger unexpectedly allows the statement. Run these checks only against a dedicated non-production database.

## Demo accounts

All demo users use password `MspFlowDemo!2026`:

### Tenant A: TechCare Solutions (`techcare-solutions`, prefix `TC`)
- `owner@techcare.example` — `MSP_OWNER`
- `manager@techcare.example` — `MANAGER`
- `alex.tech@techcare.example` — `TECHNICIAN`
- `priya.tech@techcare.example` — `TECHNICIAN`
- `morgan.admin@abctech.example` — `CLIENT_ADMIN`
- `sam.user@abctech.example` — `CLIENT_REQUESTER`
- `dana.admin@northwind.example` — `CLIENT_ADMIN`

### Tenant B: CloudFix IT Services (`cloudfix-it`, prefix `CF`)
- `owner@cloudfix.example` — `MSP_OWNER`

These are demonstration-only credentials. Never reuse them in a public or production deployment.

## Important project files

- `AGENTS.md` — Repository instructions and ORM reconciliation history.
- `docs/API_CONTRACT.md` — REST endpoints, roles, request/response conventions.
- `src/db/schema.ts` — Authoritative Drizzle schema.
- `drizzle/` — Journaled SQL migrations.
- `scripts/migrate.ts` — Migration preflight guard for existing unbaselined databases.
- `src/server/modules/*` — Express routes and business services.
- `src/client/*` — React pages and API client.
- `tests/` — Unit, live API and optional direct database integration tests.
