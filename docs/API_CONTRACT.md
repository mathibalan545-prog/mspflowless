# MSPFlow MVP API Contract (`/api/v1`)

## 1. Conventions & Security

- **Base URL**: `/api/v1` (plus `/health` for unauthenticated uptime checks).
- **Content-Type**: `application/json` (except `GET /api/v1/reports/export.csv`, returning `text/csv; charset=utf-8`).
- **Authentication**:
  - Server-managed session cookie (`mspflow.sid`, `HttpOnly`, `SameSite=None; Secure; Partitioned` on HTTPS / `SameSite=Lax` on HTTP) stored in PostgreSQL `sessions` table.
  - Optional SSO login via Firebase Google Workspace `idToken` exchanged for a server-managed session (`POST /api/v1/auth/firebase`). Email-based account linking requires Firebase `email_verified === true`; direct Bearer authentication requires an already-linked Firebase UID.
  - Session invalidation: modifying a user's `role`, `status`, or `password` increments `users.session_version`, immediately invalidating active sessions.
- **CSRF Protection**:
  - Required on all authenticated state-changing endpoints (`POST`, `PATCH`, `PUT`, `DELETE`) except `POST /api/v1/auth/login` and `POST /api/v1/auth/firebase`.
  - Send header `X-CSRF-Token` matching the `csrfToken` returned by `GET /api/v1/auth/csrf`, `POST /api/v1/auth/login`, or `GET /api/v1/auth/me`.
- **Standard Envelopes**:
  - Single resource: `{ "data": { ... } }`
  - Paginated list: `{ "data": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 } }`
  - Error: `{ "error": { "code": "ERROR_CODE", "message": "Human readable message", "fieldErrors": { "field": ["Reason"] } } }`
- **Pagination Defaults**: `?page=1&pageSize=20` (`page >= 1`, `1 <= pageSize <= 100`).
- **Cross-Tenant / Cross-Client Isolation**:
  - `tenantId` is resolved strictly from the authenticated server session (`req.auth.tenantId`), never from client request payloads.
  - Queries for out-of-tenant or out-of-client resource IDs return `404 NOT_FOUND` (preventing ID existence enumeration).

## 2. Role Matrix

| Role | Scope | Key Capabilities |
| :--- | :--- | :--- |
| `MSP_OWNER` | Full tenant | All staff capabilities + manage tenant users, update SLA policies, reopen tickets |
| `MANAGER` | Full tenant | Manage clients, contacts, contracts, assets, reports, audit logs, assign/reopen tickets, list staff |
| `TECHNICIAN` | Tenant queue | View clients/contracts/assets (read-only), create tickets, edit/transition **assigned** tickets, log time entries, view/add internal notes |
| `CLIENT_ADMIN` | Own `clientId` | View/create tickets for own `clientId`, add `PUBLIC` comments, read-only own client assets and contract usage (no internal notes) |
| `CLIENT_REQUESTER` | Own `clientId` + own tickets | View/create only tickets where `requesterUserId = auth.userId OR createdById = auth.userId`, add `PUBLIC` comments; `403` on assets/contracts/clients |

## 3. Ticket Status Transition Matrix

| Current Status | Allowed Next Statuses | Role Constraints |
| :--- | :--- | :--- |
| `NEW` | `OPEN`, `IN_PROGRESS`, `CLOSED` | Closing directly from `NEW` requires `MSP_OWNER` or `MANAGER` |
| `OPEN` | `IN_PROGRESS`, `PENDING_CLIENT`, `PENDING_THIRD_PARTY`, `RESOLVED`, `CLOSED` | `TECHNICIAN` only if assigned (`assigneeId === auth.userId`) |
| `IN_PROGRESS` | `OPEN`, `PENDING_CLIENT`, `PENDING_THIRD_PARTY`, `RESOLVED`, `CLOSED` | `TECHNICIAN` only if assigned |
| `PENDING_CLIENT` | `OPEN`, `IN_PROGRESS`, `PENDING_THIRD_PARTY`, `RESOLVED`, `CLOSED` | `TECHNICIAN` only if assigned |
| `PENDING_THIRD_PARTY` | `OPEN`, `IN_PROGRESS`, `PENDING_CLIENT`, `RESOLVED`, `CLOSED` | `TECHNICIAN` only if assigned |
| `RESOLVED` | `OPEN`, `IN_PROGRESS`, `CLOSED` | **Reopen (`OPEN`, `IN_PROGRESS`)**: `MSP_OWNER` and `MANAGER` only (`403` for `TECHNICIAN`). Transitioning to `RESOLVED` requires non-empty `resolutionSummary` (`422`). |
| `CLOSED` | `OPEN` | **Reopen**: `MSP_OWNER` and `MANAGER` only (`403` for `TECHNICIAN`). |

## 4. Endpoints

### Authentication (`/api/v1/auth`)
- `GET /api/v1/auth/csrf` — Public. Issues CSRF token (`{ data: { csrfToken } }`).
- `POST /api/v1/auth/login` — Public. Body `{ email, password, tenantSlug? }`. Returns `{ data: { user, tenant, csrfToken } }` and sets session cookie. `401` on invalid credentials, `403` if suspended/inactive, `409` if email exists across multiple tenants without `tenantSlug`.
- `POST /api/v1/auth/firebase` — Public. Body `{ idToken, tenantSlug? }`. Requires a verified Firebase email; resolves exact linked UID first, otherwise links only one unclaimed MSPFlow account with the same verified email. Returns `409 TENANT_SELECTION_REQUIRED` when more than one tenant account matches.
- `POST /api/v1/auth/logout` — Authenticated + CSRF. Destroys session in PostgreSQL and clears cookie.
- `GET /api/v1/auth/me` — Authenticated. Returns `{ data: { user, tenant, csrfToken } }`.

### Users (`/api/v1/users`)
- `GET /api/v1/users` — Roles: `MSP_OWNER`, `MANAGER` (Managers see MSP staff only; `403` if requesting `CLIENT_*` filter). Query: `page`, `pageSize`, `role`, `status`, `search`.
- `POST /api/v1/users` — Roles: `MSP_OWNER`. CSRF. Body: `{ name, email, password (min 10), role, clientId? }`. `clientId` required iff `CLIENT_ADMIN` or `CLIENT_REQUESTER`.
- `GET /api/v1/users/:id` — Authenticated (Own profile or `MSP_OWNER`; `403` otherwise).
- `PATCH /api/v1/users/:id` — Roles: `MSP_OWNER`. CSRF. Body: `{ name?, role?, status?, clientId?, password? }`. Guards against demoting/deactivating sole active `MSP_OWNER` (`422`). Increments `sessionVersion` on role/status/password change.

### Clients & Contacts (`/api/v1/clients`)
- `GET /api/v1/clients` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`. Query: `page`, `pageSize`, `status`, `search`.
- `POST /api/v1/clients` — Roles: `MSP_OWNER`, `MANAGER`. CSRF. Body: `{ name, contactEmail?, contactPhone?, address?, internalNote? }`.
- `GET /api/v1/clients/:clientId` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId` only). Redacts `internalNote` for `CLIENT_ADMIN`.
- `PATCH /api/v1/clients/:clientId` — Roles: `MSP_OWNER`, `MANAGER`. CSRF.
- `GET /api/v1/clients/:clientId/contacts` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId`). Query: `page`, `pageSize`, `isActive`.
- `POST /api/v1/clients/:clientId/contacts` — Roles: `MSP_OWNER`, `MANAGER`. CSRF.
- `PATCH /api/v1/clients/:clientId/contacts/:contactId` — Roles: `MSP_OWNER`, `MANAGER`. CSRF.

### Tickets, Comments, History & Time Entries (`/api/v1/tickets`, `/api/v1/time-entries`)
- `GET /api/v1/tickets` — Authenticated. Scoped by role (`CLIENT_ADMIN` -> `clientId`; `CLIENT_REQUESTER` -> `requesterUserId = userId OR createdById`). Query: `page`, `pageSize`, `search`, `status`, `priority`, `category`, `clientId`, `assigneeId`, `from`, `to`.
- `POST /api/v1/tickets` — Authenticated. CSRF. Body: `{ clientId?, subject, description, category?, priority?, requesterUserId?, requesterContactId? }`. Client users are forced to their own `clientId` and `requesterUserId = auth.userId`. Generates atomic tenant reference (`TC-0001`), stamps SLA deadlines from `sla_policies`, and links client's `ACTIVE` contract if present.
- `GET /api/v1/tickets/:ticketId` — Authenticated with resource scoping. Includes computed `sla` state (`ON_TRACK`, `AT_RISK`, `OVERDUE`, `MET`, `BREACHED`). `totalLoggedMinutes` omitted for client roles.
- `PATCH /api/v1/tickets/:ticketId` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN` (assigned only). CSRF. Recomputes SLA deadlines if `priority` changes. `409` if `CLOSED`.
- `POST /api/v1/tickets/:ticketId/assign` — Roles: `MSP_OWNER`, `MANAGER`. CSRF. Body: `{ assigneeId: uuid | null }`. Moves `NEW` -> `OPEN` when assigning a staff user; emits `TICKET_ASSIGNED` notification.
- `POST /api/v1/tickets/:ticketId/status` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`. CSRF. Body: `{ status, resolutionSummary? }`. Enforces transition matrix and reopen/resolve rules; emits `TICKET_STATUS_CHANGED` notifications.
- `GET /api/v1/tickets/:ticketId/comments` — Authenticated. Client portal roles receive `PUBLIC` comments only.
- `POST /api/v1/tickets/:ticketId/comments` — Authenticated. CSRF. Body: `{ body, visibility }`. `403` if client user attempts `INTERNAL`. First `PUBLIC` MSP staff comment stamps `tickets.firstRespondedAt`.
- `GET /api/v1/tickets/:ticketId/history` — Authenticated. Append-only field transition history.
- `GET /api/v1/tickets/:ticketId/time-entries` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN` (`403` for clients). A technician must be the ticket's current assignee and sees only their own entries; otherwise the endpoint returns `404`.
- `POST /api/v1/tickets/:ticketId/time-entries` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`. CSRF. Body: `{ workDate, durationMinutes (1..1440), description, billable, contractEligible }`. A technician may log only on a ticket currently assigned to them (`403` otherwise). `AUTO_APPROVED` on creation; links matching active contract and fires deduplicated `CONTRACT_THRESHOLD_REACHED` alerts.
- `GET /api/v1/time-entries` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN` (technicians are always scoped to their own entries, including when filtering by `ticketId`; ticket-specific reads additionally require current assignment).
- `PATCH /api/v1/time-entries/:id` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN` (own entries only). CSRF. `409` if ticket is `CLOSED`.

### Contracts (`/api/v1/contracts`)
- `GET /api/v1/contracts` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId` only; notes redacted).
- `POST /api/v1/contracts` — Roles: `MSP_OWNER`, `MANAGER`. CSRF. Enforces at most one `ACTIVE` contract per client (`409 ACTIVE_CONTRACT_EXISTS`).
- `GET /api/v1/contracts/:id` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId`).
- `PATCH /api/v1/contracts/:id` — Roles: `MSP_OWNER`, `MANAGER`. CSRF.
- `GET /api/v1/contracts/:id/usage` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId`). Query: `?period=YYYY-MM`. Returns `includedMinutes`, `consumedMinutes`, `remainingMinutes` (clamped at `0`), `overageMinutes` (`max(0, consumed - included)`), `usagePercent`, and contributing entries (client-safe projection for `CLIENT_ADMIN`).

### SLA Policies, Assets, Dashboard, Reports, Notifications, Audit Logs
- `GET /api/v1/sla-policies` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`.
- `PUT /api/v1/sla-policies` — Roles: `MSP_OWNER`. CSRF. Updates priority SLA targets (`responseMinutes <= resolutionMinutes`, `1 <= atRiskPercent <= 99`).
- `GET /api/v1/assets` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId`; `notes` redacted).
- `POST /api/v1/assets` — Roles: `MSP_OWNER`, `MANAGER`. CSRF.
- `GET /api/v1/assets/:id` — Roles: `MSP_OWNER`, `MANAGER`, `TECHNICIAN`, `CLIENT_ADMIN` (own `clientId`).
- `PATCH /api/v1/assets/:id` — Roles: `MSP_OWNER`, `MANAGER`. CSRF.
- `GET /api/v1/dashboard/summary` — Authenticated (role-scoped KPI counts, status/priority distribution, elapsed-clock SLA alerts, staff workload, contract alerts, recent notifications).
- `GET /api/v1/reports/tickets`, `/time-entries`, `/client-summary`, `/export.csv` — Roles: `MSP_OWNER`, `MANAGER`. CSV export neutralizes formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
- `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all` — Authenticated (scoped to `auth.userId`).
- `GET /api/v1/audit-logs` — Roles: `MSP_OWNER`, `MANAGER`. Append-only tenant audit trail.

## 5. Error Codes

| HTTP Status | `error.code` | Cause |
| :--- | :--- | :--- |
| `400` | `BAD_REQUEST` / `VALIDATION_ERROR` | Malformed request or Zod schema failure (`fieldErrors`) |
| `401` | `UNAUTHENTICATED` | Missing, expired, or invalidated session |
| `403` | `FORBIDDEN` | Role lacks permission, invalid CSRF token, or suspended account |
| `404` | `NOT_FOUND` | Resource missing or belongs to another tenant/client |
| `409` | `CONFLICT` / `DUPLICATE_*` / `ACTIVE_CONTRACT_EXISTS` / `INVALID_STATUS_TRANSITION` / `TICKET_CLOSED` | Business state or uniqueness conflict |
| `422` | `UNPROCESSABLE_ENTITY` | Domain invariant violation (e.g., resolving without summary, demoting sole `MSP_OWNER`) |
