# MSPFlow — Agent and Repository Instructions

**Purpose:** Shared instructions for every human developer and AI coding agent working on MSPFlow.

**Read first:** `PROJECT_REQUIREMENTS.md`, this file, `API_CONTRACT.md`, and the developer assignment file relevant to your task.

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

Use these decisions unless both developers explicitly agree to change them and update this document plus `API_CONTRACT.md`:

| Area | Decision |
|---|---|
| Frontend | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL |
| ORM and migrations | Prisma |
| API style | REST under `/api/v1` |
| API data format | JSON, except CSV export |
| Charts | Recharts |
| Validation | Shared, explicit validation schemas; Zod is the preferred option |
| Tests | Backend unit/API integration tests; frontend component and workflow tests |
| Source control | Git with feature branches and pull requests |

Use stable, mutually compatible package versions when setting up the repository. Commit lockfiles. Do not add another framework or database without agreement.

### Authentication decision

Use server-managed sessions. Session identifiers must be stored in an HTTP-only cookie, with `Secure` enabled in production and an appropriate `SameSite` policy. Use a PostgreSQL-backed session store in deployed environments. Never store passwords in plain text, and never put session identifiers or authentication secrets in browser local storage. Protect state-changing requests against CSRF according to the deployment topology.

## 3. Architecture boundaries

Use a clear separation of concerns:

- `frontend/`: React application, pages, components, UI state, and typed API client.
- `backend/`: Express application, routes/controllers, validation, business services, data access, authentication, and API tests.
- `docs/`: product and engineering documents, including `PROJECT_REQUIREMENTS.md`, `AGENTS.md`, `API_CONTRACT.md`, and developer assignments.

If the repository already uses a different folder structure, preserve it and map these boundaries onto the existing structure rather than creating a second application.

Backend request flow should normally be:

`HTTP route → authentication/authorization middleware → request validation → service/business logic → Prisma/database → response`.

Frontend request flow should normally be:

`Page → feature component/hook → typed API client → REST API`.

Do not put business rules directly in React components or Express route handlers.

## 4. Critical security rules

### 4.1 Tenant isolation is mandatory

MSPFlow is multi-tenant. Every MSP-owned record must be scoped to the authenticated user's `tenantId`.

- Derive `tenantId` from the authenticated server-side session. Never trust a tenant ID supplied in a request body, query string, or arbitrary header.
- Apply tenant scoping in backend services and every database query for tenant-owned records.
- Verify relationships belong to the same tenant. For example, a ticket's client, assignee, contract, and time entries must not cross tenant boundaries.
- A client portal user must be scoped to both their MSP `tenantId` and their own `clientId`.
- Never rely only on hiding links or buttons in the frontend. The backend must enforce every permission.
- Add automated tests for cross-tenant and cross-client access attempts, including attempts using guessed or substituted record IDs.

### 4.2 Role permissions

Use the MVP roles defined in `API_CONTRACT.md`:

- `MSP_OWNER`
- `MANAGER`
- `TECHNICIAN`
- `CLIENT_ADMIN`
- `CLIENT_REQUESTER`

Centralise authorization checks. Do not scatter ad hoc role-string conditions throughout the codebase. Client users must never see internal notes. A technician must not manage tenant users or contracts unless an explicit permission is added to the requirements.

### 4.3 General secure-development rules

- Hash passwords with a modern password-hashing library (prefer Argon2id; use bcrypt if the environment requires it and document the choice).
- Validate all untrusted input on the server.
- Use Prisma or parameterized SQL; do not concatenate user input into SQL.
- Enforce file upload type and size limits if attachments are added.
- Keep `.env` files and secrets out of Git. Maintain `.env.example` with placeholder values only.
- Do not log passwords, session cookies, tokens, or unnecessary client-sensitive information.
- Return safe error messages; do not expose stack traces or database details in production responses.
- Use HTTPS in deployed environments.

## 5. Domain and business-rule invariants

These rules must be consistent across frontend, backend, tests, and documentation:

1. Every tenant-owned entity belongs to one MSP tenant.
2. A client belongs to one tenant.
3. A ticket belongs to one tenant and one client within that tenant.
4. A ticket assignee must be a technician or other explicitly permitted staff member of the same tenant.
5. A time entry must belong to a ticket and an authorised technician in the same tenant.
6. Client portal users may only access their own client's permitted records.
7. Internal notes are never returned to client portal users.
8. Ticket status values are `NEW`, `OPEN`, `IN_PROGRESS`, `PENDING_CLIENT`, `PENDING_THIRD_PARTY`, `RESOLVED`, and `CLOSED`.
9. Ticket priority values are `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL`.
10. Time durations are stored and transferred as integer minutes. Display hours/minutes in the UI.
11. For the MVP, newly created valid time entries are automatically approved and included in contract usage only when marked contract-eligible. This is an explicit simplification; do not imply manager approval exists.
12. Contract usage is calculated from eligible time-entry minutes whose work date falls within the contract's active usage period. Keep the underlying entries traceable.
13. Contract remaining hours shown to users must not hide overage. Display remaining allowance as zero when consumed exceeds included hours and show the overage separately.
14. MVP SLA calculations use elapsed clock time, not business-hours calendars. Show this limitation in documentation; do not describe it as business-hours SLA tracking.
15. Preserve historical records when users, clients, assets, or contracts are deactivated. Prefer status changes/soft deactivation over destructive deletes for operational records.
16. All dates exchanged through the API use ISO 8601 timestamps. Store timestamps consistently (UTC) and render them in the user's locale.

## 6. API and integration rules

- `API_CONTRACT.md` is the shared source of truth for routes, role access, payloads, response envelopes, enums, and error formats.
- Do not independently invent or rename routes, fields, enum values, or response shapes.
- If a change is necessary, propose it to both developers, update the API contract first, then implement it on both sides.
- Use `/api/v1` for all application API routes.
- Use consistent response envelopes: successful JSON responses use `{ "data": ... }`; errors use `{ "error": { "code": "...", "message": "...", "fieldErrors": ... } }`.
- Lists use `page` and `pageSize` query parameters and return pagination metadata.
- Keep API types in one shared contract location or generate frontend types from the backend schema if the repository supports it. Do not maintain competing hand-written definitions.

## 7. Code quality expectations

- TypeScript strict mode should be enabled where practical. Avoid `any`; explain unavoidable use.
- Use descriptive names and small, focused modules.
- Keep controllers thin and business logic in services.
- Keep database access out of frontend code.
- Avoid duplicate business-rule implementations. The backend is authoritative for permissions, SLA calculations, and contract usage.
- Add loading, empty, success, and error states to user-facing screens.
- Forms must have labels, validation feedback, and keyboard-accessible controls.
- Use accessible status text/icons; do not rely on colour alone.
- Do not commit commented-out code, unused dependencies, debug statements, or fake production credentials.
- Do not claim a feature is complete unless it is implemented, tested, and connected to the real API or clearly labelled as a prototype.

## 8. Git collaboration rules

- Each developer works on their own feature branch.
- Do not commit directly to the shared main branch.
- Use focused commits with clear messages, for example `feat(api): add tenant-scoped ticket creation`.
- Do not overwrite or reformat another developer's files unnecessarily.
- Before changing a shared contract or shared configuration, coordinate with the other developer.
- Keep pull requests small enough to review. Include a summary, test instructions, screenshots for UI changes, and any migration notes.
- Resolve merge conflicts with the file owner; do not blindly accept one side.
- Keep the root README and setup instructions accurate as the project changes.

## 9. Definition of done

A feature is done only when:

- It matches the requirements and API contract.
- It handles valid, invalid, empty, and unauthorized cases.
- Tenant and role checks are enforced server-side.
- Relevant tests pass.
- No secrets or sensitive data are exposed.
- The UI includes loading, empty, and error states where applicable.
- The developer has updated setup/API documentation if behaviour or configuration changed.
- The other developer can integrate it using the documented contract without guessing.

## 10. Required first steps for any coding agent

Before editing code:

1. Read `PROJECT_REQUIREMENTS.md`, `AGENTS.md`, `API_CONTRACT.md`, and your assigned developer file.
2. Inspect the current repository and report the existing folder structure, scripts, and implementation status.
3. Do not replace an existing working implementation without explaining why.
4. Identify assumptions or conflicts with these documents before coding.
5. Implement only the assigned ownership area unless both developers agree otherwise.
6. Run the relevant checks and report exactly what passed, failed, or remains unimplemented.

When unsure, prefer the smallest implementation that preserves the documented MVP workflow, tenant isolation, and API compatibility.
