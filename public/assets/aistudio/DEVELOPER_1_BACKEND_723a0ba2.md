# Developer 1 — Backend, Database, Authentication and API

**Ownership:** Backend and data platform.  
**Primary responsibility:** Deliver the secure REST API and database that the frontend developer can integrate with.  
**Read with:** `PROJECT_REQUIREMENTS.md`, `AGENTS.md`, and `API_CONTRACT.md`.

## 1. Your mission

Build the backend foundation and MVP business logic for MSPFlow. Your work is complete when the frontend can use documented endpoints to sign in, manage clients and tickets, assign technicians, record time, calculate contract usage, view SLA/dashboard data, manage assets, and export reports.

You own the backend, schema, migrations, API validation, session authentication, authorisation, business services, and backend tests.

## 2. Ownership boundaries

### You own

- `backend/**`
- Prisma schema and migrations (normally under `backend/prisma/**`)
- Backend seed/demo data scripts
- Backend unit and API integration tests
- Backend `.env.example`
- API implementation documentation
- Updates to `API_CONTRACT.md`, coordinated with Developer 2

### You do not own

- React pages, UI components, styles, or frontend routing.
- Frontend-specific state management.
- Visual design decisions, except when providing required UI data or errors.
- Changing shared API shapes without agreement from Developer 2.

Do not edit frontend implementation files except to fix a jointly agreed integration issue.

## 3. Required backend modules

Implement these in a modular structure. Exact folder naming can follow the repository's conventions.

1. **Configuration and server:** Express app, environment validation, CORS/credentials configuration, health endpoint, safe error handler.
2. **Authentication:** Login, logout, current-user endpoint, password hashing, server-side sessions, session persistence.
3. **Authorisation:** Role middleware and tenant/client-scope enforcement.
4. **Tenant and users:** MSP tenant context, user creation/list/update, deactivation.
5. **Clients:** Client CRUD, contacts if time permits, client detail summary.
6. **Tickets:** Creation, unique tenant-scoped reference, list/filter/detail, assignment, status transitions, comments, internal/client-visible note filtering, resolution/reopen, history.
7. **Time entries:** Work logs in integer minutes; MVP auto-approval; billable and contract-eligible flags; ticket and tenant relationship validation.
8. **Contracts:** Contract CRUD, monthly usage calculation, warning threshold, remaining hours and overage.
9. **SLA:** Priority-based response/resolution targets, deadline calculation, status indicators using elapsed clock time.
10. **Assets:** Client asset CRUD and retirement.
11. **Dashboard and reporting:** KPI aggregates, filters, CSV export, client summary.
12. **Notifications and audit:** In-app notification creation/list/read and audit entries for important changes.

## 4. Suggested backend structure

Adapt to the repo if a structure already exists; do not make a duplicate backend.

```text
backend/
  prisma/
    schema.prisma
    migrations/
    seed.ts
  src/
    app.ts
    server.ts
    config/
    middleware/
      authenticate.ts
      authorize.ts
      validate.ts
      error-handler.ts
    modules/
      auth/
      tenants/
      users/
      clients/
      tickets/
      time-entries/
      contracts/
      sla/
      assets/
      dashboard/
      reports/
      notifications/
      audit/
    lib/
      prisma.ts
      session.ts
      errors.ts
      pagination.ts
    routes/
  tests/
```

Each module should separate routes/controllers, input schemas, services, and database access where useful. Keep controllers thin.

## 5. Database and modelling requirements

Create a Prisma schema and migrations for at least these entities:

- `Tenant`
- `User`
- `Client`
- `ClientContact` (can be simplified if needed)
- `Ticket`
- `TicketComment`
- `TicketStatusHistory` or a general `AuditLog`
- `TimeEntry`
- `ServiceContract`
- `SlaPolicy` (or tenant-level SLA configuration)
- `Asset`
- `Notification`
- `AuditLog`

Use UUIDs or another consistent opaque ID strategy. Add indexes for common filters and relationship lookups (tenant, client, ticket status, priority, assignee, created date, contract period). Add unique constraints for tenant-scoped email addresses where appropriate and tenant-scoped ticket references.

Every tenant-owned model must contain `tenantId` or have a rigorously enforced ownership path that cannot be bypassed. Prefer explicit `tenantId` columns on core operational tables to simplify isolation and indexing.

Use database constraints for required fields and valid relationships where practical. Never depend solely on frontend validation.

## 6. Mandatory tenant-isolation implementation

This is a release blocker, not a stretch feature.

- Build authenticated request context containing `userId`, `tenantId`, `role`, and `clientId` where applicable.
- Do not accept a user-controlled tenant ID as the scope for queries.
- Every service method that reads or writes tenant-owned records should receive trusted tenant context.
- For client portal access, include the authenticated `clientId` in query conditions as well as `tenantId`.
- Validate all related IDs under the same tenant before connecting records.
- Return `404` for IDs outside the caller's permitted scope.
- Add tests proving tenant A cannot read, update, delete, assign, comment on, or export tenant B records. Also test that one client cannot access another client's ticket within the same tenant.

A useful code-review question is: “Can a user change an ID in the URL or request body and access another tenant's data?” The answer must be no.

## 7. Business logic that must live on the backend

Implement and test these calculations/validations server-side:

- Ticket status-transition validation.
- Ticket reference generation unique within a tenant.
- Assignee must be active and in the same tenant.
- Client requester can create a ticket only for their own client.
- Client portal responses never include internal notes.
- Work duration must be a positive integer number of minutes within a documented maximum.
- `billable` and `contractEligible` are independent booleans.
- MVP time entries are automatically approved on creation.
- Contract usage is the sum of contract-eligible time-entry minutes in the active monthly period, following tenant/client/contract matching rules.
- Contract warning is triggered when usage percentage reaches or exceeds the configured threshold.
- When consumed time exceeds the allowance, report zero remaining minutes and a positive overage.
- SLA deadlines are computed from configured priority targets using elapsed clock time for MVP.
- CSV exports must be tenant-scoped and role-protected.

Do not implement contract usage or SLA calculations only in the browser.

## 8. API implementation

Implement the routes and shapes in `API_CONTRACT.md`. If you discover that a route needs a change, coordinate before altering the contract.

The frontend developer needs early, stable integration. Prioritise the following vertical slice first:

1. `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`.
2. `GET/POST /clients` and `GET /clients/:clientId`.
3. `GET/POST /tickets`, `GET /tickets/:ticketId`, assignment, comments, status update, resolve.
4. `POST /tickets/:ticketId/time-entries` and list time entries.
5. `GET /contracts` and `GET /contracts/:contractId/usage`.
6. `GET /dashboard/summary`.

Then finish assets, SLA configuration, notifications, and report exports.

## 9. Seed data and demo account support

Provide a repeatable seed script for local development with clearly fake data:

- One MSP tenant: TechCare Solutions.
- One owner, one manager, and at least two technicians.
- At least two client organisations.
- One or more client portal users with distinct client scopes.
- Several tickets with mixed priorities and statuses.
- Time entries that demonstrate contract consumption and an overage/warning case.
- Active service contracts, SLA targets, assets, and notifications.

Provide demo login credentials in local setup documentation only. Use non-production passwords and require developers to change them for any real deployment. Never use real people's personal information.

## 10. Testing requirements

At minimum, add tests for:

- Passwords are not stored in plaintext.
- Login/logout/current user session behaviour.
- Role-based access for protected endpoints.
- Tenant A cannot access tenant B records.
- Client A cannot access client B records in the same tenant.
- Internal comments are hidden from client users.
- Invalid ticket status changes are rejected.
- Time-entry validation and auto-approval rule.
- Contract usage, warning threshold, remaining hours, and overage calculations.
- SLA deadline calculation for each priority.
- CSV export is tenant-scoped.

Run migrations and tests against a test database, not production or shared demo data.

## 11. Handoff to Developer 2

Provide these items as early as possible:

1. `.env.example` and exact local backend setup commands.
2. Database migration and seed commands.
3. Working login and `/auth/me` endpoint.
4. The implemented API route list and example responses.
5. A stable API base URL and CORS/session-cookie instructions for local Vite development.
6. Demo user credentials and roles for local testing.
7. Any known limitations or unimplemented fields.

Do not wait until the whole backend is complete before sharing a working vertical slice.

## 12. Completion checklist

- [ ] Backend starts from documented commands.
- [ ] PostgreSQL connection and Prisma migrations work.
- [ ] Seed script is repeatable.
- [ ] Session-based authentication works.
- [ ] Role and tenant/client scoping are enforced on every relevant endpoint.
- [ ] Core ticket lifecycle works through API.
- [ ] Time entries and contract calculations are accurate and tested.
- [ ] SLA deadlines and dashboard aggregates are returned.
- [ ] Assets and CSV reports work for authorised users.
- [ ] API contract matches implementation.
- [ ] Automated tests pass.
- [ ] No secrets, unsafe debug logs, or plaintext passwords are committed.
- [ ] Setup and handoff notes are current.
