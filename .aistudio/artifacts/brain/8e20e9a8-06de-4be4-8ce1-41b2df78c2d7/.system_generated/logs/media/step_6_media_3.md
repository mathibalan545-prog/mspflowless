# MSPFlow — Project Requirements Document

**Document type:** Product Requirements Document (PRD) and Software Requirements Specification (SRS)  
**Project:** MSPFlow — IT Service Operations Platform  
**Version:** 1.0  
**Status:** Initial baseline for college project development  
**Date:** 27 November 2026

---

## 1. Executive Summary

MSPFlow is a web-based IT Service Operations and Client Management Platform for small and medium-sized Managed Service Providers (MSPs) and IT support companies. These businesses provide ongoing technical support and IT maintenance to multiple client organisations.

MSPFlow will centralise the workflows used to receive and manage support requests, assign technicians, record work time, monitor service-level agreements (SLAs), manage client contracts and IT assets, and produce operational reports.

The project will be designed as a **multi-tenant SaaS application**. Each MSP organisation will have its own users, clients, tickets, contracts, assets, and reports. Data belonging to one MSP must not be accessible to another MSP.

The first release will focus on a reliable end-to-end service workflow rather than attempting to reproduce every feature of a large enterprise IT service management (ITSM) product.

## 2. Problem Statement

Small IT service providers often receive support requests through several channels, such as email, phone calls, messaging applications, and informal conversations. They may then use spreadsheets or separate tools to assign work, record technician time, monitor client support allowances, and prepare monthly reports.

This fragmented process can lead to:

- Support requests being missed, duplicated, or difficult to trace.
- Unclear ticket ownership and technician workload.
- Incomplete records of the work performed and time spent.
- Difficulty determining whether work is covered by a client contract or is chargeable separately.
- Missed response or resolution targets.
- Limited visibility into client service history and IT assets.
- Time-consuming manual preparation of operational reports.

MSPFlow aims to provide a single system of record for these core service operations.

## 3. Product Vision and Objectives

### 3.1 Product vision

Provide small IT service companies with a practical, affordable, and easy-to-use platform for managing client support operations from ticket creation through resolution, time recording, contract tracking, and reporting.

### 3.2 Project objectives

1. Centralise support requests in a trackable ticket management workflow.
2. Give managers visibility into ticket ownership, status, priority, and SLA deadlines.
3. Allow technicians to record work performed and time spent on tickets.
4. Track client support contracts and usage against included service hours.
5. Maintain client, contact, and IT asset records.
6. Provide clear operational dashboards and downloadable reports.
7. Enforce role-based access control and tenant-level data isolation.
8. Deliver a complete demonstration using realistic MSP scenarios and sample data.

### 3.3 Intended outcomes

The project should demonstrate that an MSP can manage a support request in one platform, assign it to a technician, record the work, update contract usage, monitor deadlines, and report on the outcome without manually joining information from unrelated spreadsheets.

## 4. Target Users and Operating Context

### 4.1 Target organisation

The initial target customer is a small or medium-sized MSP or IT support provider. The college-project demonstration will model an organisation with approximately:

- 1 owner or administrator.
- 1 operations manager.
- 5–20 technicians (configurable for the demo).
- Multiple client organisations.
- Monthly or otherwise time-based support agreements.

These numbers are planning assumptions for the project, not market-size claims or product limitations.

### 4.2 User roles

| Role | Description | Main responsibilities |
|---|---|---|
| Platform administrator | Operates the overall MSPFlow SaaS platform | Manages tenant onboarding and platform-level administration; no routine access to tenant business data unless explicitly authorised for support |
| MSP owner / tenant administrator | Owns or administers one MSP organisation | Manages MSP settings, users, roles, clients, service contracts, and organisation-wide reports |
| Operations manager | Coordinates service delivery | Manages tickets, assigns technicians, monitors SLAs, reviews time entries, and views operational reports |
| Technician | Resolves technical issues | Views assigned tickets, updates progress, records work notes and time entries, and records resolution details |
| Client administrator | Represents a client organisation | Creates and views tickets for their own organisation, views permitted updates, and accesses their organisation's permitted assets or service information |
| Client requester | Employee of a client organisation | Creates tickets and views their own submitted requests and permitted ticket updates |

**MVP note:** Platform administrator functionality may be limited to a basic tenant-management interface or seeded administrative account. Client administrator and client requester may initially share a simplified client-portal permission set, provided access remains restricted to the correct client organisation.

## 5. Scope

### 5.1 In scope for the MVP

The first release should include:

1. MSP tenant setup and tenant-scoped data model.
2. Authentication, user management, and role-based permissions.
3. Client organisation and client contact management.
4. Ticket creation, assignment, prioritisation, status tracking, comments, and resolution.
5. Technician work logs and time entries associated with tickets.
6. Basic service contracts with included hours and a defined usage period.
7. Contract usage calculation using approved, eligible time entries.
8. Basic SLA targets and deadline monitoring.
9. Client IT asset register.
10. Operational dashboard and basic ticket, time, contract-usage, and asset reports.
11. In-app notifications for key workflow events; email notifications may be included if time permits.
12. CSV export for selected reports. PDF export is a stretch goal.

### 5.2 Future enhancements (not required for MVP)

- AI-generated ticket summaries and weekly client service summaries.
- Natural-language questions over authorised business data.
- Email-to-ticket ingestion and two-way email conversations.
- WhatsApp or other messaging integrations.
- Automated invoicing, payment collection, and accounting integrations.
- Advanced recurring maintenance and preventive-maintenance schedules.
- Remote monitoring and management (RMM) integrations.
- Software licence discovery and automated asset discovery.
- Advanced customer satisfaction surveys and customer success workflows.
- Mobile applications and offline support.
- Advanced workflow automation and custom approval rules.
- Multi-currency, tax, and region-specific billing support.

### 5.3 Out of scope

The MVP is not intended to:

- Remotely control or access client computers.
- Detect, investigate, or remediate malware or cybersecurity incidents automatically.
- Replace a full accounting, payroll, CRM, RMM, or enterprise ITSM system.
- Generate legally compliant tax invoices without a separately specified jurisdictional design.
- Guarantee that an SLA will be met; it will track configured targets and highlight risk or breaches.

## 6. Functional Requirements

Requirement priority uses the following labels:

- **Must:** Required for a successful MVP demonstration.
- **Should:** Important, but can be simplified if project time is limited.
- **Could:** Optional enhancement.

### 6.1 Authentication and organisation management

| ID | Requirement | Priority |
|---|---|---|
| AUTH-01 | The system shall allow registered users to sign in and sign out securely. | Must |
| AUTH-02 | The system shall store passwords using a suitable salted password-hashing algorithm; plaintext passwords shall never be stored. | Must |
| AUTH-03 | The system shall associate each MSP user and business record with an MSP tenant. | Must |
| AUTH-04 | The system shall enforce role-based permissions on protected pages and API operations. | Must |
| AUTH-05 | An MSP administrator shall be able to create, deactivate, and manage users within their own MSP organisation. | Must |
| AUTH-06 | An MSP administrator shall be able to assign supported roles to users in their tenant. | Must |
| AUTH-07 | The system shall prevent users from one MSP tenant from reading or modifying another tenant's data. | Must |
| AUTH-08 | The system should provide password reset and account recovery. | Should |
| AUTH-09 | The system could support optional multi-factor authentication in a later release. | Could |

### 6.2 Client management

| ID | Requirement | Priority |
|---|---|---|
| CLI-01 | Authorised MSP users shall be able to create, view, update, and deactivate client organisations. | Must |
| CLI-02 | A client record shall support organisation name, contact details, address, status, and internal notes. | Must |
| CLI-03 | Authorised users shall be able to maintain multiple contacts for a client. | Should |
| CLI-04 | The system shall display a client's tickets, assets, contracts, and service history to authorised MSP users. | Must |
| CLI-05 | Client portal users shall only access records belonging to their own client organisation and permitted user scope. | Must |

### 6.3 Ticket management

| ID | Requirement | Priority |
|---|---|---|
| TKT-01 | An authorised user shall be able to create a ticket for a client organisation. | Must |
| TKT-02 | A ticket shall have a unique, human-readable ticket reference within the MSP tenant. | Must |
| TKT-03 | A ticket shall include a subject, description, client, requester, category, priority, status, and creation timestamp. | Must |
| TKT-04 | Authorised managers shall be able to assign or reassign a ticket to a technician. | Must |
| TKT-05 | Users with permission shall be able to update ticket priority and status. | Must |
| TKT-06 | The system shall maintain a timestamped history of significant ticket changes. | Must |
| TKT-07 | Technicians and authorised client users shall be able to add comments or updates according to their permissions. | Must |
| TKT-08 | The system shall distinguish internal notes from client-visible comments. | Must |
| TKT-09 | A technician shall be able to record a resolution summary before resolving a ticket. | Must |
| TKT-10 | Users shall be able to search and filter tickets by reference, client, status, priority, assignee, and date. | Must |
| TKT-11 | The system should support file attachments with file-type and size restrictions. | Should |
| TKT-12 | The system should support ticket categories such as hardware, software, network, email, and access. | Should |
| TKT-13 | The system could support ticket templates and recurring tickets. | Could |

#### Ticket status model

The initial workflow should support:

`New → Open → In Progress → Pending Client / Pending Third Party → Resolved → Closed`

A ticket may be reopened by an authorised user where appropriate. The application shall validate status transitions rather than accepting arbitrary status values from the client.

#### Ticket priority model

The initial priorities are:

- **Critical:** Major service disruption or urgent business impact.
- **High:** Significant impact requiring prompt attention.
- **Medium:** Normal business-impacting issue.
- **Low:** Minor issue or service request.

The exact response and resolution targets for each priority shall be configurable by the MSP.

### 6.4 Technician assignment and workload

| ID | Requirement | Priority |
|---|---|---|
| OPS-01 | Managers shall be able to view tickets assigned to each technician. | Must |
| OPS-02 | Managers shall be able to assign and reassign tickets. | Must |
| OPS-03 | Technicians shall have a personal view of their assigned and unassigned permitted tickets. | Must |
| OPS-04 | Managers should be able to filter workload by technician, priority, status, and due date. | Should |
| OPS-05 | The system could recommend a technician based on workload or skill category in a later version. | Could |

### 6.5 Time tracking and work logs

| ID | Requirement | Priority |
|---|---|---|
| TIME-01 | A technician shall be able to add a time entry to a ticket. | Must |
| TIME-02 | A time entry shall include the technician, ticket, work date, duration, work description, and billable status. | Must |
| TIME-03 | The system shall validate that duration is positive and within configured limits. | Must |
| TIME-04 | The system shall calculate total recorded time for each ticket and client. | Must |
| TIME-05 | The system should allow managers to review and approve or reject time entries. | Should |
| TIME-06 | Contract consumption shall use only time entries that meet the configured eligibility and approval rules. | Must |
| TIME-07 | The system could provide start/stop timers in a later release. | Could |

**MVP rule:** If approval is not implemented, the system must clearly identify entries as unapproved or use a documented automatic-approval rule. Contract usage must not silently include and exclude time inconsistently.

### 6.6 Service contracts and contract-hour tracking

| ID | Requirement | Priority |
|---|---|---|
| CON-01 | Authorised MSP users shall be able to create a service contract for a client. | Must |
| CON-02 | A contract shall include a name, client, start date, end date (where applicable), status, billing period, and included support hours. | Must |
| CON-03 | A contract shall define which time entries or work categories count toward included hours. | Must |
| CON-04 | The system shall calculate hours consumed and remaining for the active contract period. | Must |
| CON-05 | The system shall display contract usage as hours and as a percentage of included hours. | Must |
| CON-06 | The system shall identify when usage reaches a configurable warning threshold. | Must |
| CON-07 | The system shall identify eligible work that exceeds included support hours. | Must |
| CON-08 | The system should support multiple contracts or service agreements for a client. | Should |
| CON-09 | The system could support rollover rules, retainers, fixed-fee plans, and more complex billing models later. | Could |

**Contract calculation assumptions for the MVP:**

1. Each contract has a defined usage period (for example, calendar month).
2. Included hours are a configurable number for that period.
3. Consumed hours equal the sum of eligible time-entry durations within the period.
4. Remaining hours equal included hours minus consumed hours; the UI may show zero remaining and separately display any overage rather than displaying a misleading negative balance.
5. The system shall retain the underlying time entries so a manager can explain how a total was calculated.
6. Rollover, partial-period proration, taxes, and invoice generation are excluded unless separately approved as enhancements.

### 6.7 SLA monitoring

| ID | Requirement | Priority |
|---|---|---|
| SLA-01 | Authorised MSP users shall be able to configure response and resolution targets by priority. | Must |
| SLA-02 | The system shall calculate a ticket's response and resolution deadlines using the configured SLA policy. | Must |
| SLA-03 | The system shall display whether a ticket is on track, approaching a deadline, overdue, or completed within target. | Must |
| SLA-04 | The system should support business hours, holidays, and pause conditions for pending states. | Should |
| SLA-05 | The system shall record the timestamps used to calculate SLA performance. | Must |
| SLA-06 | The system could provide advanced SLA calendars and escalation rules later. | Could |

**MVP simplification:** If business-hours calendars are not implemented, the first release may calculate targets using elapsed clock time. This limitation must be visible in project documentation and the demo; it must not be presented as business-hours SLA compliance.

### 6.8 IT asset management

| ID | Requirement | Priority |
|---|---|---|
| AST-01 | Authorised MSP users shall be able to create, view, update, and retire client assets. | Must |
| AST-02 | An asset shall belong to one client organisation. | Must |
| AST-03 | An asset shall support asset name/type, manufacturer, model, serial number, status, assigned user, and notes where available. | Must |
| AST-04 | Authorised users shall be able to view a client's assets from the client profile. | Must |
| AST-05 | Users shall be able to search assets by name, type, serial number, or client. | Should |
| AST-06 | The system could support warranty dates, maintenance schedules, QR codes, and discovery integrations later. | Could |

### 6.9 Dashboard and reporting

| ID | Requirement | Priority |
|---|---|---|
| RPT-01 | The dashboard shall show ticket counts by status and priority. | Must |
| RPT-02 | The dashboard shall show overdue or at-risk SLA tickets. | Must |
| RPT-03 | The dashboard shall show technician workload. | Must |
| RPT-04 | The dashboard shall show client contract usage and low-remaining-hour alerts. | Must |
| RPT-05 | Authorised users shall be able to view ticket and time-entry reports for a date range. | Must |
| RPT-06 | Authorised users shall be able to filter reports by client and technician where appropriate. | Must |
| RPT-07 | The system shall allow selected report data to be exported as CSV. | Must |
| RPT-08 | The system should generate a client service summary containing tickets, work performed, time logged, and contract usage. | Should |
| RPT-09 | PDF report export is a stretch goal. | Could |

### 6.10 Notifications

| ID | Requirement | Priority |
|---|---|---|
| NOT-01 | The system shall create an in-app notification when a ticket is assigned to a technician. | Must |
| NOT-02 | The system shall notify authorised users about important ticket status changes. | Should |
| NOT-03 | The system shall alert managers when contract usage crosses a configured threshold. | Must |
| NOT-04 | The system should alert managers about approaching or breached SLA deadlines. | Should |
| NOT-05 | The system should support email notifications through a configured email provider. | Should |
| NOT-06 | The system could support WhatsApp or SMS notifications through approved integrations later. | Could |

### 6.11 Audit history

| ID | Requirement | Priority |
|---|---|---|
| AUD-01 | The system shall record important actions such as ticket assignment, status changes, contract edits, and user-role changes. | Must |
| AUD-02 | Audit records shall include actor, action, affected record, timestamp, and relevant change details. | Must |
| AUD-03 | Ordinary users shall not be able to modify or delete audit records through the application. | Must |

## 7. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | Passwords shall be hashed using a modern, established password-hashing algorithm. |
| NFR-02 | Security | All protected API endpoints shall enforce authentication and authorisation on the server side. |
| NFR-03 | Security | Tenant isolation shall be enforced in backend queries and, where practical, strengthened with database-level controls. |
| NFR-04 | Security | Inputs shall be validated on both client and server sides; database access shall use parameterised queries or a safe ORM. |
| NFR-05 | Security | Secrets, API keys, and database credentials shall not be committed to source control. |
| NFR-06 | Privacy | Users shall only see personal, client, and operational information required for their role. |
| NFR-07 | Reliability | Errors shall be handled gracefully and shall not expose stack traces, secrets, or sensitive data to end users. |
| NFR-08 | Performance | For the college-project demonstration dataset, common dashboard and list views should normally load within 3 seconds under typical test conditions. |
| NFR-09 | Performance | Ticket and client lists shall support pagination or an equivalent strategy rather than requiring all records to load at once. |
| NFR-10 | Usability | The interface shall be responsive and usable on common desktop and tablet screen sizes. |
| NFR-11 | Usability | Forms shall provide clear validation messages and distinguish required from optional fields. |
| NFR-12 | Maintainability | The application shall use a modular structure with separated UI, business logic, API, and data-access responsibilities. |
| NFR-13 | Maintainability | The project shall include setup instructions, environment-variable examples, and database migration or schema instructions. |
| NFR-14 | Backup and recovery | The deployment plan shall document how the database is backed up and restored. |
| NFR-15 | Compatibility | The web application shall support current versions of major browsers used for the demonstration. |
| NFR-16 | Accessibility | Forms, navigation, status indicators, and controls should use accessible labels, keyboard navigation, and sufficient visual contrast. |
| NFR-17 | Observability | The backend shall log operational errors without unnecessarily logging passwords, tokens, or sensitive client data. |

Performance targets are project acceptance targets to be validated in the chosen deployment environment; they are not a production service-level guarantee.

## 8. Key Business Rules

1. Every MSP-owned business record must be associated with exactly one MSP tenant.
2. A client organisation must belong to exactly one MSP tenant.
3. A ticket must belong to one tenant and one client organisation within that tenant.
4. A ticket may be assigned to a technician who belongs to the same MSP tenant.
5. A time entry must reference a ticket and a technician authorised within the same tenant.
6. A client portal user may only access tickets and assets belonging to their own client organisation, subject to their role permissions.
7. Internal ticket notes must never be shown to client portal users.
8. Contract consumption must be calculated from eligible time entries in the contract's active usage period.
9. The application must show enough detail for a manager to trace contract usage back to individual time entries.
10. SLA calculations must use the configured policy and preserve the timestamps and rules used for the calculation.
11. Deactivated users must not be able to sign in, but historical actions and time entries must remain attributable to them.
12. Deactivated clients or contracts must remain available for historical reporting unless a documented retention or deletion process applies.

## 9. Main User Workflows

### 9.1 MSP setup and user onboarding

1. An MSP organisation is created.
2. The tenant administrator signs in.
3. The administrator adds managers and technicians.
4. The administrator assigns roles.
5. The administrator configures basic ticket priorities and SLA targets.

### 9.2 Client and contract setup

1. An authorised MSP user creates a client organisation.
2. The user adds client contacts or portal users.
3. The user registers the client's IT assets.
4. The user creates a service contract and sets the included hours and usage period.
5. The system makes the client and contract available for ticket operations.

### 9.3 Ticket resolution and time tracking

1. A client requester or MSP employee creates a ticket.
2. The system creates a unique ticket reference and records the requester and client.
3. The manager reviews priority and assigns a technician.
4. The technician updates status and adds work notes.
5. The technician records time spent and marks whether the work is billable or contract-eligible.
6. The technician enters a resolution summary and resolves the ticket.
7. The manager or configured workflow reviews time entries if approval is enabled.
8. The system updates client and contract usage totals.
9. The requester can see permitted ticket updates.

### 9.4 Contract warning

1. A new eligible time entry is approved or otherwise accepted under the configured rule.
2. The system recalculates the active contract's consumed and remaining hours.
3. If usage crosses the configured warning threshold, the system creates a notification for authorised managers.
4. The manager opens the contract and reviews the time entries contributing to the total.

### 9.5 SLA monitoring

1. A ticket is created and assigned a priority.
2. The system selects the relevant SLA policy.
3. The system calculates response and resolution targets.
4. The dashboard displays tickets approaching or exceeding their deadlines.
5. When a ticket is responded to or resolved, the system records the relevant timestamps and outcome.

### 9.6 Monthly service reporting

1. A manager selects a client and reporting period.
2. MSPFlow gathers ticket counts, ticket outcomes, time entries, and contract consumption.
3. The manager reviews the report.
4. The manager exports the report data to CSV; PDF export may be added as a stretch goal.

## 10. Proposed Information Architecture

### 10.1 Main navigation

**MSP staff application**

- Overview
- Tickets
- Clients
- Technicians / Team
- Contracts
- Assets
- Reports
- Notifications
- Settings

**Client portal**

- My Overview
- My Tickets
- Create Ticket
- My Assets (if permitted)
- Profile / Contacts (if permitted)

Navigation items and data displayed shall depend on the signed-in user's permissions.

### 10.2 Suggested screens

| Screen | Primary purpose |
|---|---|
| Sign in | Authenticate users |
| MSP dashboard | Show service operations at a glance |
| Ticket list | Search, filter, and manage tickets |
| Ticket detail | View conversation, history, assignment, time entries, and resolution |
| Create/edit ticket | Submit or update a support request |
| Client list | Manage client organisations |
| Client detail | View contacts, tickets, assets, and contracts |
| Technician workload | Review technician assignments and workload |
| Contract list/detail | Configure contracts and inspect usage |
| Asset list/detail | Maintain client asset records |
| Reports | Filter and export operational reports |
| User management | Manage tenant users and roles |
| Client portal | Allow client users to submit and follow permitted requests |

## 11. Initial Data Model — Core Entities

The final database design will be produced in the database-design stage. The following entities are the initial conceptual baseline.

| Entity | Purpose | Example important fields |
|---|---|---|
| Tenant | Represents an MSP organisation | id, name, status, created_at |
| User | Represents an MSP or client portal user | id, tenant_id, name, email, password_hash, status |
| Role / Permission | Defines what a user can do | role_id, permission_key |
| Client | Represents a business supported by an MSP | id, tenant_id, name, status, contact details |
| ClientContact | Stores client contacts | id, client_id, name, email, phone |
| Ticket | Stores a support request | id, tenant_id, client_id, requester_id, assignee_id, reference, subject, priority, status |
| TicketComment | Stores ticket discussion and internal notes | id, ticket_id, author_id, body, visibility, created_at |
| TicketHistory | Stores important ticket changes | id, ticket_id, actor_id, action, old_value, new_value, created_at |
| TimeEntry | Stores technician work time | id, ticket_id, technician_id, duration_minutes, work_date, billable, approval_status |
| Contract | Stores a client service agreement | id, tenant_id, client_id, included_minutes, period_type, start_date, end_date, warning_threshold |
| SLAPolicy | Stores response and resolution targets | id, tenant_id, priority, response_minutes, resolution_minutes |
| Asset | Stores an IT asset belonging to a client | id, tenant_id, client_id, asset_type, manufacturer, model, serial_number, status |
| Notification | Stores in-app notifications | id, tenant_id, user_id, type, message, read_at |
| AuditLog | Stores security- and operations-relevant actions | id, tenant_id, actor_id, action, entity_type, entity_id, created_at |

### Data-model notes

- Use primary keys and foreign keys consistently.
- Add tenant identifiers to tenant-owned records and enforce tenant ownership in all relevant queries.
- Add indexes for common filters such as tenant, client, status, priority, assignee, and creation date.
- Store time durations in a consistent unit, preferably integer minutes, and format them for display.
- Store timestamps consistently, preferably in UTC, and convert them for display using the configured organisation or user timezone.
- Avoid storing derived contract totals as the only source of truth. Totals should be calculated from eligible time entries or maintained with a reliable reconciliation strategy.
- Define deletion, archival, and retention behaviour before production use.

## 12. External Interfaces and Integrations

### 12.1 MVP interfaces

- Responsive browser-based user interface.
- Backend REST API or equivalent documented application interface.
- Relational database, preferably PostgreSQL.
- Optional configured email service for notification delivery.

### 12.2 Future integrations

- Email ingestion for automatic ticket creation.
- WhatsApp Business Platform or another approved messaging service.
- Accounting and invoicing software.
- Remote monitoring and management (RMM) platforms.
- Identity providers and single sign-on.
- AI service for authorised ticket summaries and report drafting.

No integration shall be treated as available until credentials, provider configuration, error handling, and data-protection requirements have been implemented and tested.

## 13. Recommended Technical Direction

The exact stack can be finalised by the project team. A practical option is:

| Layer | Suggested technology | Reason |
|---|---|---|
| Frontend | React with TypeScript | Component-based UI and maintainable type checking |
| Styling | Tailwind CSS | Consistent responsive interface |
| Backend | Node.js with Express and TypeScript | Familiar REST API development and shared language with frontend |
| Database | PostgreSQL | Relational data, constraints, transactions, and reporting queries |
| ORM / database access | Prisma or another suitable ORM | Schema management and safer data access |
| Authentication | Secure server sessions or short-lived access tokens with refresh strategy | Authenticated access; select one approach and implement it consistently |
| Charts | Recharts | Dashboard visualisations |
| Testing | Unit, API integration, and end-to-end tests | Validate business rules and user workflows |
| Deployment | Any suitable frontend/backend host plus managed PostgreSQL | Public demo deployment |

This stack is a recommendation, not a mandatory requirement. The team should choose technologies it can implement and explain confidently.

## 14. Acceptance Criteria for the MVP

The MVP will be considered ready for demonstration when all of the following are true:

1. An MSP administrator can sign in and create or manage users in their tenant.
2. The administrator can create at least two client organisations.
3. The administrator can create a contract for a client with included support hours and a usage period.
4. A client user or MSP staff member can create a ticket for the correct client.
5. A manager can assign the ticket to a technician.
6. The technician can update ticket status, add work notes, record time, and provide a resolution summary.
7. The application calculates contract consumption from the eligible time entries according to the documented rule.
8. The application shows a warning when contract usage reaches the configured threshold.
9. The dashboard displays ticket status, priority, technician workload, SLA status, and contract usage using the available test data.
10. An authorised user can register an asset against a client and view it in that client's asset list.
11. An authorised user can filter a report by client and date range and export the result as CSV.
12. A client user cannot view another client's tickets, assets, or contract information.
13. A user from one MSP tenant cannot access another MSP tenant's records by changing a URL, request parameter, or API identifier.
14. Internal ticket notes are not visible to client portal users.
15. The project can be installed and run using the documented setup instructions.
16. The main demonstration workflow can be completed using seeded sample data without manual database edits.

## 15. Success Measures for the College Demonstration

The project should measure the following using a controlled sample scenario:

- Time required to create, assign, update, and close a ticket.
- Time required to calculate a client's contract-hour usage manually versus using MSPFlow.
- Ability to identify unassigned, overdue, and at-risk tickets from the dashboard.
- Accuracy of contract usage totals compared with the underlying eligible time entries.
- Successful prevention of cross-client and cross-tenant data access in security tests.
- Successful generation and export of a client service report.

Do not claim that MSPFlow reduces real business costs or no-show rates unless those outcomes have been measured with an actual business pilot. For the college project, report measured test results and clearly label simulated data.

## 16. Sample Demonstration Scenario

Use a fictional MSP named **TechCare Solutions** and a client named **ABC Technologies**.

1. TechCare Solutions has one owner, one operations manager, and several technicians.
2. ABC Technologies has a monthly support contract that includes 20 hours.
3. A client requester submits a ticket: “Employee laptop cannot connect to company Wi-Fi.”
4. The manager assigns the ticket to a technician and sets its priority to High.
5. The technician investigates the issue, adds a work note, and records 90 minutes of eligible support time.
6. The technician resolves the ticket and adds a resolution summary.
7. MSPFlow updates ABC Technologies' contract consumption from the associated eligible time entries.
8. The manager views the updated remaining hours, ticket history, technician workload, and SLA result.
9. The manager exports a service report for the selected reporting period.

For a stronger demonstration, seed additional tickets so the dashboard also shows different statuses, priorities, overdue examples, and contract-usage levels.

## 17. Risks, Constraints, and Mitigations

| Risk / constraint | Potential impact | Mitigation |
|---|---|---|
| Scope becomes too large | Core workflow remains unfinished | Prioritise the Must requirements and defer integrations and AI |
| Multi-tenant access control is implemented incorrectly | Serious data exposure | Design tenant ownership early and test cross-tenant access explicitly |
| Contract calculations are ambiguous | Incorrect usage and billing indicators | Document eligibility, approval, period, and rounding rules before implementation |
| SLA rules become too complex | Delays in implementation | Start with simple, explicit targets; document any business-hours limitations |
| External messaging integration takes too much time | MVP schedule risk | Use in-app notifications first; add email only when core workflows work |
| Poor sample data | Dashboard and demo appear empty | Prepare realistic seed data for multiple clients, technicians, tickets, assets, and contracts |
| Security shortcuts | Unsafe demonstration or deployment | Use password hashing, server-side authorisation, input validation, and secret management |
| Team members implement incompatible modules | Integration problems | Define API contracts, naming conventions, data ownership, and Git workflow early |

### Project constraints and assumptions

- This is initially a college project and demonstration, not a production-certified ITSM product.
- The team has limited development time and should prioritise a complete vertical workflow.
- Integrations requiring third-party approval, paid accounts, or business verification may not be available.
- Sample companies, clients, tickets, users, and service contracts may be fictional and must be labelled as demo data.
- Legal, privacy, tax, and regulatory requirements for a commercial launch require separate review.

## 18. Suggested Development Milestones

| Milestone | Deliverable |
|---|---|
| M1 — Requirements and analysis | Approved requirements, use cases, user stories, and scope |
| M2 — UI/UX and architecture | Wireframes, navigation, API plan, and architecture diagram |
| M3 — Database foundation | ER diagram, schema, migrations, and seeded demo tenant |
| M4 — Identity and clients | Authentication, tenant isolation, roles, user management, and clients |
| M5 — Ticket operations | Ticket creation, assignment, comments, status history, and resolution |
| M6 — Time and contracts | Time entries, approval rule, contract usage, and warning notifications |
| M7 — SLA and assets | SLA calculation, monitoring views, and asset register |
| M8 — Dashboard and reporting | Dashboard, filters, CSV export, and client report |
| M9 — Quality and security | Test cases, access-control tests, bug fixes, and deployment |
| M10 — Final submission | Project report, diagrams, demo script, and presentation |

Milestones may overlap depending on team size, but tenant isolation and core business rules should be designed before feature implementation spreads across modules.

## 19. Initial User Stories

### MSP administrator

- As an MSP administrator, I want to create users and assign roles so that employees can access only the functions required for their jobs.
- As an MSP administrator, I want to register client organisations so that their tickets, contracts, and assets can be managed centrally.
- As an MSP administrator, I want to configure service contracts so that support usage can be monitored against agreed allowances.

### Operations manager

- As an operations manager, I want to see unassigned and overdue tickets so that I can coordinate support work.
- As an operations manager, I want to assign tickets to technicians so that each request has a clear owner.
- As an operations manager, I want to see contract usage and eligible time entries so that I can identify work approaching or exceeding the included hours.
- As an operations manager, I want to export a client service report so that I can review service activity for a reporting period.

### Technician

- As a technician, I want to see my assigned tickets so that I know which issues require attention.
- As a technician, I want to add work notes and time entries so that the work performed is recorded accurately.
- As a technician, I want to record a resolution summary so that the client and manager can understand how an issue was resolved.

### Client requester

- As a client requester, I want to submit a support ticket so that my IT issue is recorded and assigned.
- As a client requester, I want to view permitted updates to my tickets so that I know the current status.
- As a client requester, I want to see my own submitted requests without accessing other client organisations' information.

## 20. Open Decisions for the Design Stage

The following choices should be confirmed before detailed architecture and database implementation:

1. Whether client portal users can see all tickets for their client organisation or only tickets they submitted.
2. Whether time entries require manager approval in the MVP or are automatically accepted with a visible audit trail.
3. Whether the MVP uses elapsed-clock SLA calculations or supports business-hours calendars.
4. Whether one client can have multiple active contracts at the same time.
5. Whether contract usage is based on all logged time, approved time, or only time explicitly marked as contract-eligible.
6. Whether the first release includes email notifications or only in-app notifications.
7. Whether file attachments are required for the first release.
8. Whether MSP users can create tickets on behalf of a client requester.

Recommended default for a manageable MVP: allow client portal users to view tickets belonging to their client organisation; use manager-approved time entries if the team can implement them cleanly; begin with elapsed-clock SLAs and document the limitation; support one active standard-hours contract per client for the first demo; and launch with in-app notifications before external integrations.

---

## Appendix A — Glossary

| Term | Meaning |
|---|---|
| MSP | Managed Service Provider; a company that manages IT services for other organisations |
| ITSM | IT Service Management; processes and tools used to deliver and manage IT services |
| Ticket | A recorded support request or technical issue |
| SLA | Service-Level Agreement; an agreed service target such as response or resolution time |
| Response time | Time between ticket creation and the first qualifying response |
| Resolution time | Time between ticket creation and the ticket reaching the defined resolved state, subject to the configured SLA rules |
| Tenant | An organisation using the shared MSPFlow SaaS application with isolated data |
| Contract hours | Support time included in a client's service agreement for a defined period |
| Billable time | Time that may be charged separately under the applicable service agreement |
| RMM | Remote Monitoring and Management; tools used to monitor and manage client devices and systems |

## Appendix B — Document Change History

| Version | Date | Description |
|---|---|---|
| 1.0 | 27 November 2026 | Initial project requirements baseline |

---

**End of document**
