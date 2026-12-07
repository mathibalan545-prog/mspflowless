# Developer 2 — Frontend, UI/UX and API Integration

**Ownership:** React frontend and user experience.  
**Primary responsibility:** Deliver the responsive MSPFlow web application and integrate it with the backend using `API_CONTRACT.md`.  
**Read with:** `PROJECT_REQUIREMENTS.md`, `AGENTS.md`, and `API_CONTRACT.md`.

## 1. Your mission

Build the MSPFlow interface for MSP owners, managers, technicians, and client users. Your work is complete when users can sign in, navigate role-appropriate screens, manage their permitted work, and complete the main support workflow through the real backend API.

You own the frontend structure, visual system, page routing, components, forms, client-side validation, API client, loading/error states, and frontend tests.

## 2. Ownership boundaries

### You own

- `frontend/**`
- React routes, page layouts, navigation, reusable components, forms, tables, charts, and responsive design.
- Typed frontend API client and UI-facing API types, kept aligned with `API_CONTRACT.md`.
- Frontend tests and visual test notes.
- Frontend `.env.example` and frontend setup documentation.

### You do not own

- Express routes/controllers or backend business logic.
- Prisma schema, database migrations, or seed scripts.
- Authentication/session validation on the server.
- Tenant permission enforcement.
- Contract usage, SLA deadline, or dashboard calculations as authoritative business logic.
- Changing API routes or payloads without agreement from Developer 1.

You may use development mocks while an endpoint is unavailable, but label them clearly and keep them behind a development-only adapter. Do not treat mock behaviour as completed backend functionality.

## 3. Recommended frontend structure

Adapt if a frontend already exists; do not create a duplicate application.

```text
frontend/
  src/
    app/
      router.tsx
      providers.tsx
    components/
      layout/
      navigation/
      ui/
      feedback/
    features/
      auth/
      dashboard/
      tickets/
      clients/
      team/
      contracts/
      assets/
      reports/
      notifications/
    lib/
      api-client.ts
      query-client.ts
      formatters.ts
      permissions.ts
    pages/
    styles/
    types/
    test/
```

Keep feature-specific components near their feature. Build reusable UI primitives only when they are genuinely shared.

## 4. User roles and navigation

Support these roles:

- `MSP_OWNER`
- `MANAGER`
- `TECHNICIAN`
- `CLIENT_ADMIN`
- `CLIENT_REQUESTER`

The frontend should adapt navigation and actions to the current user's role. This is a usability feature only; backend authorisation remains the security boundary.

Suggested navigation:

### MSP owner / manager

- Overview
- Tickets
- Clients
- Team (owner can manage users; manager can view permitted workload)
- Contracts
- Assets
- Reports
- Notifications
- Settings (owner)

### Technician

- My Overview
- My Tickets
- Ticket details and work logs
- Client/asset read views as permitted
- Notifications

### Client admin / requester

- Client Overview
- Create Ticket
- My Tickets
- Permitted client assets (only if enabled by backend)
- Profile

Do not show routes or data that the current role cannot use. Handle direct navigation to a forbidden page gracefully.

## 5. Required MVP screens

Build these screens in a coherent, production-style interface:

1. **Sign in:** Email/password form, validation, loading and safe error feedback.
2. **Dashboard:** KPI cards, tickets by status/priority, SLA risk list, technician workload, contract usage alerts.
3. **Ticket list:** Search, filters, pagination, priority/status badges, assignee, client, created date.
4. **Create ticket:** Subject, description, client (MSP staff only where applicable), priority, category.
5. **Ticket detail:** Ticket metadata, status/priority, assignment controls for managers, comments, internal/client-visible indicators, history, time entries, resolution action.
6. **Clients list/detail:** Client search/list, client profile, contacts (if endpoint exists), tickets, contracts, asset summary.
7. **Team/workload:** User list and technician workload; user-management actions for owner.
8. **Contracts list/detail:** Contract terms, included/consumed/remaining hours, overage, usage percentage, contributing time-entry list.
9. **Assets list/detail:** Asset register, client association, status, search/filter, create/edit for permitted users.
10. **Reports:** Date range and client filters, summary metrics, CSV export action.
11. **Notifications:** Notification list, read/unread state, mark-as-read action.
12. **Client portal:** Minimal client-facing overview, ticket creation, and own-ticket list/detail.

Prioritise the vertical workflow before polishing every secondary screen:

`Sign in → Dashboard → Create/view ticket → Assign → Add work log → Resolve → View contract usage`.

## 6. UI/UX direction

Aim for a clean, professional B2B SaaS interface suitable for daily operational use:

- Persistent sidebar on desktop with clear active navigation.
- Compact top bar with page title, tenant identity, notifications, and account menu.
- Clear page hierarchy and consistent spacing.
- Information-dense tables with readable filters and pagination.
- Status and priority badges with text labels (not colour alone).
- Consistent date, time, duration, and number formatting.
- Responsive layout for laptop, tablet, and smaller screens.
- Clear empty states that explain how to create the first record.
- Confirm destructive or high-impact actions such as deactivating a user or closing a ticket.
- Avoid decorative charts that do not answer an operational question.

Use a restrained visual system. Do not copy an existing commercial product's branding or exact interface.

## 7. API integration rules

`API_CONTRACT.md` is the source of truth.

- Build one central API client; do not call `fetch` directly throughout page components.
- Configure the API base URL through an environment variable.
- Include credentials for session-cookie authentication as required by the API deployment.
- Handle `401` by returning to or displaying the sign-in experience; do not create infinite redirect loops.
- Handle `403`, `404`, `409`, validation errors, and network failures distinctly.
- Use typed request and response shapes matching the API contract.
- Keep server-derived fields (contract usage, SLA state, permissions) read-only in the UI unless an API explicitly allows editing.
- Do not compute authoritative contract usage or SLA status in the browser.
- Do not send a `tenantId` as proof of access. The backend determines tenant scope from the session.
- Make internal notes visually distinct and ensure client users never receive or render them.

If an endpoint is not ready, use a small mock adapter with fixtures that match the final response shape. Add a clear TODO with the missing endpoint and remove or disable the mock before the final integrated demo.

## 8. Forms and validation

- Mark required fields and show inline error messages.
- Prevent duplicate submission while a request is pending.
- Preserve user input after recoverable server errors.
- Use server validation as authoritative; client validation is for fast feedback.
- Use integer minutes for time-entry API payloads, with a friendly hours/minutes UI control.
- Display contract allowance, consumed time, remaining allowance, and overage separately.
- Make the distinction between `billable` and `contractEligible` clear to staff users.
- Only show internal-note controls to MSP staff roles.
- Confirm resolve/reopen/deactivate actions and show the result after the API succeeds.

## 9. Dashboard requirements

Use real backend data when available. Dashboard sections should include:

- Open tickets and tickets by status.
- Tickets by priority.
- At-risk and overdue SLA tickets.
- Technician workload.
- Client contract usage and warning alerts.
- Recent ticket activity or notifications.

Each widget should link to a filtered list/detail view where practical. Include sensible skeleton/loading states, empty states, and retry behaviour. If the backend does not yet provide an aggregate, coordinate the response shape rather than performing expensive client-side aggregation across every record.

## 10. Accessibility and quality

- Use semantic headings, buttons, labels, and form controls.
- Ensure keyboard navigation and visible focus states.
- Use accessible dialog patterns for modals.
- Use text in addition to colour for ticket status, priority, SLA state, and contract warning.
- Provide alternative text for meaningful imagery; avoid unnecessary imagery in data-heavy screens.
- Test at desktop and tablet widths and ensure tables remain usable on narrow screens.
- Add component or workflow tests for authentication states, role-aware navigation, form validation, ticket workflow, and API error states.

## 11. Handoff and integration with Developer 1

Share these items early:

1. Frontend folder structure and local setup commands.
2. Agreed API base URL and cookie/CORS expectations.
3. Current session and role handling implementation.
4. API endpoints currently integrated and endpoints still mocked.
5. Any response fields the UI needs that are missing from `API_CONTRACT.md`.
6. Screenshots or short recordings of the main workflow.

Do not wait for every backend endpoint. Integrate incrementally as soon as auth, clients, and tickets are available.

## 12. Completion checklist

- [ ] Frontend starts from documented commands.
- [ ] Sign-in, sign-out, and current-user state work with the backend session.
- [ ] Navigation and actions respond to the signed-in role.
- [ ] Dashboard uses real API data or clearly documented temporary mocks.
- [ ] Ticket create/list/detail/assignment/comment/status/resolution workflow works.
- [ ] Technician can record time on an authorised ticket.
- [ ] Contract usage view displays backend-calculated totals and overage.
- [ ] Client, team, asset, report, and notification screens work for supported endpoints.
- [ ] Client portal only displays the signed-in client's permitted data.
- [ ] Loading, empty, success, validation, forbidden, not-found, and network states are handled.
- [ ] UI is responsive and keyboard usable.
- [ ] Frontend tests pass.
- [ ] No production build depends on development-only mock data.
