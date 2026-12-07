# MSPFlow -- Backend Architecture

## Technical Design Document

**Project:** MSPFlow -- IT Service Operations & Client Management
Platform\
**Document:** Backend Architecture\
**Version:** 1.0\
**Date:** 27 November 2026\
**Status:** Proposed architecture for the MVP

------------------------------------------------------------------------

## 1. Purpose

This document defines the backend architecture for MSPFlow, a
multi-tenant SaaS platform for small and medium-sized Managed Service
Providers (MSPs).

MSPFlow helps MSP companies manage:

-   Business clients and their contacts
-   IT support tickets and ticket conversations
-   Technician assignment and workload
-   Work logs and time tracking
-   Service contracts and included support hours
-   Service-level agreements (SLAs)
-   Notifications and operational reports

The architecture is intended to be realistic enough for a SaaS product
while remaining achievable by a college project team.

## 2. Architecture decision

### 2.1 Recommended style: Modular Monolith

Build one backend application, divided into independent business modules
with clear boundaries.

Do **not** begin with microservices. A modular monolith provides
separation of responsibilities without introducing distributed
deployment, service-to-service authentication, network failure handling
and distributed data consistency.

Each module owns its business rules and exposes services to other
modules through defined interfaces. Modules should not directly
manipulate another module's internal tables or repositories.

### 2.2 High-level architecture

``` mermaid
flowchart TB
    U[Web browser]
    FE[Frontend application]
    API[Backend API - NestJS]
    AUTH[Authentication and authorization]
    TENANT[Tenant and membership context]

    subgraph APP[Modular monolith]
      ORG[Organizations and users]
      CLIENT[Client management]
      TICKET[Ticket management]
      ASSIGN[Assignment and workload]
      TIME[Time tracking]
      CONTRACT[Contracts and entitlements]
      SLA[SLA monitoring]
      NOTIFY[Notifications]
      REPORT[Reports and analytics]
      AUDIT[Audit logging]
    end

    DB[(PostgreSQL)]
    REDIS[(Redis)]
    WORKER[Background worker]
    EMAIL[Email provider]
    FILES[Object storage]

    U --> FE --> API
    API --> AUTH --> TENANT
    TENANT --> ORG
    TENANT --> CLIENT
    TENANT --> TICKET
    TENANT --> ASSIGN
    TENANT --> TIME
    TENANT --> CONTRACT
    TENANT --> SLA
    TENANT --> NOTIFY
    TENANT --> REPORT
    TENANT --> AUDIT
    APP --> DB
    API --> REDIS
    REDIS --> WORKER
    WORKER --> EMAIL
    API --> FILES
    WORKER --> DB
```

The diagram is logical: modules run inside the same backend deployment
initially. The background worker may run as a separate process using the
same codebase.

## 3. Recommended technology stack

  -----------------------------------------------------------------------
  Layer                   Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Runtime                 Node.js (LTS)           Backend runtime

  Language                TypeScript              Type safety

  Backend framework       NestJS                  Modules, controllers,
                                                  dependency injection

  API style               REST with JSON          Frontend/backend
                                                  communication

  API documentation       Swagger / OpenAPI       Interactive API
                                                  documentation

  Primary database        PostgreSQL              Transactional
                                                  application data

  ORM                     Prisma                  Database access and
                                                  migrations

  Cache and queue         Redis                   Caching, job queue and
                                                  temporary data

  Queue library           BullMQ                  Scheduled and
                                                  asynchronous jobs

  Authentication          Short-lived JWT access  User sessions
                          token + rotating        
                          refresh token           

  Validation              NestJS validation with  Request validation
                          class-validator         

  File storage            S3-compatible object    Ticket attachments
                          storage                 

  Testing                 Jest and Supertest      Unit and API
                                                  integration tests

  Containers              Docker and Docker       Consistent development
                          Compose                 and deployment

  Logging                 Structured JSON logs    Debugging and
                                                  operations
  -----------------------------------------------------------------------

Pin compatible dependency versions in the project lockfile. Use
supported stable releases when implementation begins.

## 4. Core architectural principles

1.  **Tenant isolation:** Every organization-owned record belongs to one
    MSP organization.
2.  **Authorization on the server:** Hiding a frontend button is not
    access control.
3.  **Explicit module ownership:** Each module owns its business logic
    and data access.
4.  **Transactional writes:** Related database changes should succeed or
    fail together.
5.  **Asynchronous side effects:** Email, reminders and scheduled SLA
    checks should not slow down normal API requests.
6.  **Auditability:** Important business actions should be traceable.
7.  **Secure defaults:** Validate input, enforce access checks and avoid
    exposing internal errors.
8.  **MVP discipline:** Implement essential workflows before optional AI
    or advanced integrations.

## 5. Multi-tenant architecture

### 5.1 Tenant definition

A tenant is one MSP company using MSPFlow.

Example:

-   Tenant A: TechCare Solutions
-   Tenant B: CloudFix IT Services

Both use the same application and database, but users from one tenant
must never access the other tenant's private records.

### 5.2 Recommended isolation model

For the MVP, use a **shared PostgreSQL database with shared tables and
an `organization_id` column** on every tenant-owned record.

Example:

``` text
organizations
  id
  name

users
  id
  email
  password_hash

memberships
  id
  organization_id
  user_id
  role

tickets
  id
  organization_id
  client_id
  subject
  status
```

A user may belong to more than one MSP organization through the
`memberships` table. The active organization must be selected and
validated for every request.

### 5.3 Tenant enforcement rules

-   Resolve the active organization from a validated membership, not
    from an untrusted request parameter alone.
-   Every tenant-owned query must be scoped by `organization_id`.
-   Every update and delete must include tenant scope in its database
    condition.
-   Verify that related records belong to the same organization. For
    example, a ticket's client and assigned technician must belong to
    that ticket's organization.
-   Never trust a client-supplied `organization_id` as proof of access.
-   Add automated tests that attempt cross-tenant reads, updates and
    deletes.
-   Consider PostgreSQL Row-Level Security (RLS) as an additional
    defense after the basic application-level isolation is tested.

A useful database technique is to add composite unique constraints and
foreign keys involving `organization_id` where appropriate. This helps
prevent cross-tenant relationships even if application code contains a
mistake.

## 6. Backend module design

### 6.1 Identity and access module

Responsibilities:

-   User registration or invitation
-   Login and logout
-   Password hashing and password reset
-   Access-token and refresh-token lifecycle
-   Organization membership
-   Role-based authorization

Core entities: `users`, `memberships`, `refresh_tokens`,
`password_reset_tokens`.

### 6.2 Organization module

Responsibilities:

-   MSP organization profile
-   Organization settings and timezone
-   Staff membership management
-   Organization-level configuration

Core entity: `organizations`.

### 6.3 Client management module

Responsibilities:

-   Create and update business clients
-   Store client contacts and locations
-   Activate or archive a client
-   View a client's tickets, contracts and service history

Core entities: `clients`, `client_contacts`, `client_sites`.

### 6.4 Ticket management module

Responsibilities:

-   Create tickets from the client portal or staff interface
-   Maintain ticket status and priority
-   Store descriptions, comments and attachments
-   Maintain status history
-   Record resolution and closure details

Core entities: `tickets`, `ticket_comments`, `ticket_attachments`,
`ticket_status_history`.

Suggested ticket statuses:

``` text
OPEN
IN_PROGRESS
WAITING_FOR_CLIENT
WAITING_FOR_THIRD_PARTY
RESOLVED
CLOSED
```

Suggested priorities:

``` text
LOW
MEDIUM
HIGH
URGENT
```

Use controlled state transitions. For example, a closed ticket should
not silently return to in-progress without an authorized reopen action
and an audit record.

### 6.5 Assignment and workload module

Responsibilities:

-   Assign a ticket to a technician
-   Reassign tickets
-   View technician workload
-   Record assignment history

Core entities: `ticket_assignments`, `assignment_history`.

For the MVP, assignment can be manual. Automatic assignment based on
workload, skills or availability can be a later feature.

### 6.6 Time tracking module

Responsibilities:

-   Start and stop a work timer, or enter a manual time log
-   Record work description and technician
-   Associate time with a ticket
-   Mark time as billable or non-billable
-   Summarize time by client, ticket and billing period

Core entity: `work_logs`.

Store durations as integer seconds or minutes. Do not calculate elapsed
time solely in the browser. The backend should validate start/end values
and prevent invalid or overlapping timer records according to the chosen
business rules.

### 6.7 Contract management module

Responsibilities:

-   Define a client's support agreement
-   Store billing period and included support hours
-   Store contract start and end dates
-   Track usage against included hours
-   Identify overage or out-of-contract work

Core entities: `service_contracts`, `contract_entitlements`,
`contract_usage_entries`.

For the MVP, support one simple monthly-hours entitlement per contract.
More advanced rollover, multiple service bundles and billing
integrations can be added later.

### 6.8 SLA module

Responsibilities:

-   Define response and resolution targets
-   Calculate due times using the applicable business calendar
-   Track whether a ticket is approaching or has breached an SLA
-   Pause or resume timers for explicitly configured waiting statuses,
    if the contract permits it

Core entities: `sla_policies`, `sla_targets`, `ticket_sla_records`,
`business_calendars`.

Important: distinguish **first response time** from **resolution time**.
Define precisely which events count as a response and which statuses
pause a timer. Store timestamps in UTC and apply the organization's
configured timezone for display and business-calendar calculations.

### 6.9 Notification module

Responsibilities:

-   In-app notifications
-   Email notifications
-   Assignment alerts
-   Ticket updates
-   SLA warning notifications

Core entities: `notifications`, `notification_preferences`,
`notification_delivery_logs`.

Use a queue for email delivery and retries. A failed email should not
undo a successfully created ticket.

### 6.10 Reporting module

Responsibilities:

-   Ticket volume and status summaries
-   Technician workload and time summaries
-   Client support usage
-   SLA performance
-   Contract-hour utilization

For the MVP, generate reports using indexed PostgreSQL queries and date
filters. Add materialized views or a separate analytics store only if
actual performance needs justify them.

### 6.11 Audit module

Responsibilities:

-   Record important security and business events
-   Record actor, action, entity, timestamp and relevant metadata
-   Support investigation of changes to tickets, assignments, contracts
    and permissions

Core entity: `audit_logs`.

Audit logs should be append-only from the application's normal
user-facing workflows. Do not store passwords, access tokens or other
secrets in logs.

## 7. Suggested database model

The following is a logical entity overview, not the final migration
schema.

``` mermaid
erDiagram
    ORGANIZATIONS ||--o{ MEMBERSHIPS : has
    USERS ||--o{ MEMBERSHIPS : joins
    ORGANIZATIONS ||--o{ CLIENTS : manages
    CLIENTS ||--o{ CLIENT_CONTACTS : has
    CLIENTS ||--o{ SERVICE_CONTRACTS : signs
    ORGANIZATIONS ||--o{ TICKETS : owns
    CLIENTS ||--o{ TICKETS : submits
    TICKETS ||--o{ TICKET_COMMENTS : contains
    TICKETS ||--o{ TICKET_ASSIGNMENTS : assigned
    USERS ||--o{ TICKET_ASSIGNMENTS : receives
    TICKETS ||--o{ WORK_LOGS : records
    USERS ||--o{ WORK_LOGS : performs
    SERVICE_CONTRACTS ||--o{ CONTRACT_USAGE_ENTRIES : tracks
    TICKETS ||--o{ TICKET_SLA_RECORDS : measures
    SLA_POLICIES ||--o{ TICKET_SLA_RECORDS : applies
    USERS ||--o{ NOTIFICATIONS : receives
```

### 7.1 Initial table inventory

  Table                        Purpose
  ---------------------------- ------------------------------------
  organizations                MSP tenant accounts
  users                        Login identities
  memberships                  User-to-organization roles
  refresh_tokens               Hashed refresh-token records
  clients                      Business customers of an MSP
  client_contacts              Client employee/contact details
  client_sites                 Client locations
  tickets                      Support requests
  ticket_comments              Ticket discussion
  ticket_attachments           Attachment metadata
  ticket_status_history        Ticket status transitions
  ticket_assignments           Current and historical assignments
  work_logs                    Technician time entries
  service_contracts            Client support agreements
  contract_entitlements        Included hours and service limits
  contract_usage_entries       Usage ledger
  sla_policies                 Response and resolution targets
  ticket_sla_records           SLA clocks and outcomes
  business_calendars           Working hours and holidays
  notifications                In-app notifications
  notification_delivery_logs   Email delivery attempts
  audit_logs                   Traceable business/security events

### 7.2 Data conventions

-   Use UUID primary keys.
-   Use `timestamptz` for timestamps and store instants in UTC.
-   Use `numeric` for monetary values, with an explicit currency code.
-   Use integer seconds or minutes for time durations.
-   Add `created_at` and `updated_at` to mutable business records.
-   Use explicit foreign keys and indexes.
-   Add `organization_id` to tenant-owned tables.
-   Prefer archival or soft deletion for important business records
    where retention is required.
-   Define retention and deletion behavior for personal data and
    attachments.

Potential indexes include:

-   `tickets (organization_id, status, created_at)`
-   `tickets (organization_id, client_id, created_at)`
-   `work_logs (organization_id, technician_id, started_at)`
-   `memberships (organization_id, user_id)` with a unique constraint
-   `notifications (organization_id, user_id, read_at)`

Choose indexes based on real query patterns and inspect query plans as
the application grows.

## 8. API architecture

Use versioned REST endpoints under `/api/v1`.

### 8.1 API conventions

-   JSON request and response bodies.
-   Standard HTTP status codes.
-   DTO validation at the API boundary.
-   Pagination for collection endpoints.
-   Consistent error response format.
-   ISO 8601 timestamps.
-   Server-side authorization on every protected operation.
-   OpenAPI documentation generated from NestJS decorators.

Example error format:

``` json
{
  "statusCode": 403,
  "code": "FORBIDDEN",
  "message": "You do not have permission to perform this action",
  "requestId": "request-id"
}
```

### 8.2 Initial endpoint map

  Method      Endpoint                            Purpose
  ----------- ----------------------------------- ------------------------------
  POST        `/api/v1/auth/login`                Login
  POST        `/api/v1/auth/refresh`              Refresh session
  POST        `/api/v1/auth/logout`               Revoke refresh session
  GET         `/api/v1/me`                        Current user and memberships
  GET         `/api/v1/organizations/current`     Active organization
  GET/POST    `/api/v1/clients`                   List/create clients
  GET/PATCH   `/api/v1/clients/:id`               View/update client
  GET/POST    `/api/v1/tickets`                   List/create tickets
  GET/PATCH   `/api/v1/tickets/:id`               View/update ticket
  POST        `/api/v1/tickets/:id/comments`      Add comment
  POST        `/api/v1/tickets/:id/assignments`   Assign technician
  POST        `/api/v1/tickets/:id/work-logs`     Add work log
  GET/POST    `/api/v1/clients/:id/contracts`     List/create contracts
  GET         `/api/v1/reports/tickets`           Ticket report
  GET         `/api/v1/reports/technician-time`   Time report
  GET         `/api/v1/notifications`             Current user's notifications

The endpoint list is an initial contract. Refine request DTOs, response
DTOs, filtering and authorization during implementation.

### 8.3 Pagination example

``` http
GET /api/v1/tickets?page=1&limit=20&status=OPEN
```

Return metadata such as `items`, `page`, `limit` and `total`. Enforce a
maximum page size.

## 9. Authentication and authorization

### 9.1 Authentication flow

1.  User submits email and password.
2.  Backend verifies the password hash.
3.  Backend checks the user's active membership in the selected
    organization.
4.  Backend issues a short-lived access token.
5.  Backend issues a rotating refresh token and stores only its hash.
6.  Refresh requests rotate the token and revoke the previous token.
7.  Logout revokes the refresh-token session.

For browser clients, prefer secure, HttpOnly, SameSite cookies for
refresh tokens, with appropriate CSRF protection. Keep access tokens
short-lived. Never store plaintext passwords or refresh tokens in the
database.

### 9.2 Role-based access control

Initial organization roles:

  -----------------------------------------------------------------------
  Role                                Main permissions
  ----------------------------------- -----------------------------------
  OWNER                               Organization ownership,
                                      billing/settings and all
                                      operational access

  ADMIN                               User, client and configuration
                                      management

  SUPPORT_MANAGER                     Tickets, assignments, contracts,
                                      SLA and reports

  TECHNICIAN                          Assigned/authorized tickets,
                                      comments and own work logs

  CLIENT                              Own organization's client-portal
                                      tickets and permitted service
                                      history
  -----------------------------------------------------------------------

A `CLIENT` is an external portal role. Do not assume a client user is an
MSP employee. Model client portal identity and its relationship to a
client explicitly during schema design.

Authorization should combine: - Role permission: is this action allowed
for this role? - Tenant scope: does the record belong to the active
MSP? - Resource scope: is this user allowed to access this particular
client, ticket or work log?

## 10. Important business workflows

### 10.1 Ticket creation

``` mermaid
sequenceDiagram
    actor Client
    participant API
    participant Ticket as Ticket module
    participant DB as PostgreSQL
    participant Queue as Redis queue
    participant Worker

    Client->>API: Submit support request
    API->>Ticket: Validate tenant and client access
    Ticket->>DB: Create ticket and status history
    DB-->>Ticket: Commit
    Ticket->>Queue: Enqueue notification
    Ticket-->>API: Ticket created
    API-->>Client: 201 Created
    Queue->>Worker: Deliver notification job
    Worker->>DB: Load notification data
```

Ticket creation and status-history insertion should occur in one
database transaction. Notification delivery should happen asynchronously
after the ticket is committed.

### 10.2 Technician assignment

1.  Manager opens an unassigned ticket.
2.  Backend verifies manager permissions and tenant ownership.
3.  Backend verifies the technician has an active membership in the same
    MSP.
4.  Backend creates or updates the assignment.
5.  Backend records assignment history and audit event.
6.  Backend queues a notification.

### 10.3 Work log and contract usage

1.  Technician submits a work log against a ticket.
2.  Backend verifies ticket access and work-log rules.
3.  Backend determines the applicable contract and billing period.
4.  Backend stores the work log.
5.  Backend updates or derives contract usage using a consistent
    transaction/ledger strategy.
6.  Reports display used and remaining support time.

Avoid updating a cached `hours_used` number without a reliable ledger or
reconciliation method. Define how edits, deletions and non-billable
entries affect usage.

### 10.4 SLA monitoring

1.  Ticket is created and an applicable SLA policy is selected.
2.  Backend calculates response and resolution due times using the
    business calendar.
3.  A background job periodically checks approaching deadlines and
    breaches.
4.  Notifications are queued when thresholds are crossed.
5.  Ticket events update the SLA record according to defined
    pause/resume rules.

The SLA calculation service should be deterministic and unit-tested
independently of the queue.

## 11. Background jobs

Use BullMQ with Redis for work that should not block API requests.

  -----------------------------------------------------------------------
  Job                     Trigger                 Purpose
  ----------------------- ----------------------- -----------------------
  Send email              Ticket or assignment    Deliver notifications
                          event                   

  SLA warning scan        Scheduled               Find approaching
                                                  deadlines

  SLA breach scan         Scheduled               Identify breached
                                                  targets

  Contract usage summary  Scheduled               Prepare period
                                                  summaries

  Report generation       User request or         Generate larger reports
                          schedule                

  Attachment processing   Attachment uploaded     Validate and process
                                                  files
  -----------------------------------------------------------------------

Jobs should be retryable and idempotent. Use bounded retries with
backoff, record failures, and provide a way to inspect or reprocess
failed jobs. Do not put passwords, tokens or unnecessary personal data
into job payloads.

## 12. File attachment handling

For ticket attachments:

1.  Backend authorizes the user and ticket.
2.  Backend issues a short-lived pre-signed upload URL, or receives the
    file through a controlled upload endpoint.
3.  File is stored in private object storage.
4.  Backend stores metadata in `ticket_attachments`.
5.  Download requires a fresh authorization check and short-lived signed
    URL.

Validate file size, extension and content type. Do not trust the
browser-provided MIME type alone. Consider malware scanning before
making files available to other users.

## 13. Security requirements

Minimum security baseline:

-   Hash passwords with Argon2id or bcrypt using secure parameters.
-   Use TLS in production.
-   Validate and normalize all input.
-   Use parameterized database operations through Prisma.
-   Enforce tenant isolation in every query and mutation.
-   Apply role and resource-level authorization.
-   Rate-limit login, password reset and other sensitive endpoints.
-   Use secure cookies and CSRF protection where cookie authentication
    is used.
-   Restrict CORS to known frontend origins.
-   Store secrets in environment variables or a secrets manager, never
    in source control.
-   Keep logs free of passwords, tokens and sensitive attachment
    contents.
-   Validate upload size and file type; use private storage.
-   Keep dependencies updated and scan for known vulnerabilities.
-   Back up PostgreSQL and test restoration.
-   Record security-relevant actions in audit logs.

For production, add security headers, centralized secret rotation,
monitoring and a documented incident-response process.

## 14. Suggested NestJS project structure

``` text
mspflow-backend/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── common/
│   │   ├── decorators/
│   │   ├── filters/
│   │   ├── guards/
│   │   ├── interceptors/
│   │   ├── pipes/
│   │   └── utils/
│   ├── config/
│   ├── database/
│   ├── auth/
│   ├── organizations/
│   ├── memberships/
│   ├── clients/
│   ├── tickets/
│   ├── assignments/
│   ├── work-logs/
│   ├── contracts/
│   ├── sla/
│   ├── notifications/
│   ├── reports/
│   ├── audit/
│   └── jobs/
├── test/
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── package.json
└── README.md
```

A typical business module contains:

``` text
tickets/
├── tickets.module.ts
├── tickets.controller.ts
├── tickets.service.ts
├── tickets.repository.ts
├── dto/
├── entities/
└── tests/
```

Keep controllers thin: parse requests, invoke services and return
responses. Put business rules in services. Keep database access behind
repositories or a clearly defined data-access layer.

## 15. Environment configuration

Example `.env.example`:

``` env
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mspflow
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=replace-with-a-long-random-secret
JWT_ACCESS_TTL=15m
REFRESH_TOKEN_TTL_DAYS=30
FRONTEND_URL=http://localhost:5173
```

This is a template only. Use unique strong secrets outside local
development. Do not commit a real `.env` file. Validate required
environment variables at application startup.

## 16. Deployment architecture

### 16.1 College-project deployment

A practical first deployment can use:

-   One frontend hosting service
-   One backend application service
-   Managed PostgreSQL
-   Managed Redis, if background jobs are enabled
-   S3-compatible object storage for attachments

The API and worker can be separate processes built from the same backend
codebase.

### 16.2 Docker Compose development setup

``` mermaid
flowchart LR
    FRONT[Frontend]
    API[Backend API container]
    WORKER[Worker container]
    DB[(PostgreSQL container)]
    REDIS[(Redis container)]

    FRONT --> API
    API --> DB
    API --> REDIS
    WORKER --> REDIS
    WORKER --> DB
```

Use Docker Compose locally to start PostgreSQL and Redis consistently.
In production, prefer managed database and cache services with backups,
access controls and private networking where available.

### 16.3 Operational requirements

-   Health endpoint: `/health`
-   Readiness endpoint: `/ready`
-   Structured logs with request IDs
-   Error monitoring
-   Database migrations as a controlled deployment step
-   Automated database backups
-   HTTPS
-   Separate development, staging and production environments

Do not run destructive schema synchronization in production. Use
reviewed, version-controlled migrations.

## 17. Testing strategy

  -----------------------------------------------------------------------
  Test level                          What to verify
  ----------------------------------- -----------------------------------
  Unit                                Ticket transitions, SLA
                                      calculations, contract usage
                                      calculations

  Integration                         Services with PostgreSQL and
                                      transaction behavior

  API / E2E                           Login, client creation, ticket
                                      lifecycle and permissions

  Tenant isolation                    Tenant A cannot read or modify
                                      Tenant B records

  Security                            Invalid tokens, privilege
                                      escalation, rate limits and upload
                                      validation

  Background jobs                     Retry behavior, idempotency and
                                      failure handling

  Deployment smoke tests              Health, readiness, migrations and
                                      critical endpoints
  -----------------------------------------------------------------------

Essential acceptance tests:

1.  An MSP owner can create an organization and invite staff.
2.  A manager can create a client and a support ticket.
3.  A manager can assign a ticket to a technician in the same
    organization.
4.  A technician can comment on an authorized ticket and record work
    time.
5.  Contract usage reflects eligible work logs correctly.
6.  SLA deadlines are calculated using the configured policy and
    business calendar.
7.  A client portal user can see only their permitted client's records.
8.  A user from one MSP cannot access another MSP's data by changing an
    ID in the URL.
9.  Notification failure does not roll back a successfully created
    ticket.
10. Important changes appear in the audit log.

## 18. MVP implementation order

Build the backend in this order to reduce dependencies and rework.

  -----------------------------------------------------------------------
  Phase                   Modules                 Deliverable
  ----------------------- ----------------------- -----------------------
  1                       Project setup, config,  NestJS app, PostgreSQL,
                          database                Prisma migrations

  2                       Organizations, users,   Secure login and tenant
                          memberships, auth       context

  3                       Roles and authorization Server-side permission
                                                  checks

  4                       Clients                 Client CRUD and contact
                                                  management

  5                       Tickets and comments    Complete ticket
                                                  lifecycle

  6                       Assignments             Technician assignment
                                                  and history

  7                       Work logs               Manual time tracking

  8                       Contracts               Monthly included-hours
                                                  tracking

  9                       SLA                     Response/resolution
                                                  deadline calculation

  10                      Notifications and jobs  Email and SLA alerts

  11                      Reports and audit       Operational summaries
                                                  and traceability

  12                      Hardening and           Tests, backups,
                          deployment              monitoring and
                                                  production release
  -----------------------------------------------------------------------

Do not begin AI features until the core ticket, assignment, work-log and
contract workflows are reliable.

## 19. MVP scope versus future scope

### MVP

-   Multi-tenant organization model
-   Authentication and organization memberships
-   Role-based permissions
-   Client and contact management
-   Ticket creation, comments and status history
-   Manual technician assignment
-   Work logs
-   Basic monthly support contracts
-   Basic response and resolution SLA tracking
-   In-app or email notifications
-   Basic operational reports
-   Audit logging
-   Deployable web application

### Future releases

-   Email-to-ticket ingestion
-   WhatsApp integration, subject to provider access and policy
-   Automated technician assignment
-   Advanced SLA calendars and escalation rules
-   Contract invoicing and payment integrations
-   Customer satisfaction surveys
-   Knowledge base and self-service portal
-   Asset and device inventory
-   Monitoring integrations
-   AI ticket categorization and suggested responses
-   Advanced analytics and multi-region scaling

## 20. Key architecture decisions to confirm

These decisions should be finalized before database migrations and API
implementation:

1.  Can one login belong to multiple MSP organizations? Recommended:
    yes.
2.  Can client portal users log in? Recommended: yes, with restricted
    client-scoped access.
3.  Are support hours shared across all tickets for a contract? MVP
    recommendation: yes, with a simple monthly entitlement.
4.  Do waiting statuses pause SLA timers? Recommendation: configurable
    by SLA policy, not hard-coded globally.
5.  Can technicians edit submitted work logs? Recommendation: allow
    edits under defined rules and record changes in the audit log.
6.  Which notification channel is required for the demo? Recommendation:
    in-app notifications first, email second.

## 21. Definition of backend completion

The backend MVP is ready for frontend integration when:

-   Database migrations can create a clean environment.
-   Authentication and tenant selection work.
-   Role and resource permissions are enforced server-side.
-   Client and ticket workflows work through documented APIs.
-   Assignment and work logs are persisted correctly.
-   Contract usage and basic SLA calculations pass tests.
-   Background notifications work or fail safely.
-   Cross-tenant access tests pass.
-   Swagger documentation is available.
-   The application can be deployed from documented instructions.

------------------------------------------------------------------------

## Final recommendation

Build MSPFlow as a **NestJS modular monolith with PostgreSQL, Prisma,
Redis and BullMQ**. Start with tenant isolation, authentication, clients
and tickets. Add assignment, work tracking, contracts and SLA logic only
after the foundation is tested.

This architecture gives MSPFlow a credible SaaS foundation without
making the college project unnecessarily complicated.
