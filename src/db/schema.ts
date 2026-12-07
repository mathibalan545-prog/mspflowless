import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  unique,
  uniqueIndex,
  index,
  foreignKey,
} from 'drizzle-orm/pg-core';

// ==========================================
// ENUMS
// ==========================================

export const tenantStatusEnum = pgEnum('tenant_status', ['ACTIVE', 'SUSPENDED']);

export const userRoleEnum = pgEnum('user_role', [
  'MSP_OWNER',
  'MANAGER',
  'TECHNICIAN',
  'CLIENT_ADMIN',
  'CLIENT_REQUESTER',
]);

export const userStatusEnum = pgEnum('user_status', ['ACTIVE', 'INACTIVE']);

export const clientStatusEnum = pgEnum('client_status', ['ACTIVE', 'INACTIVE']);

export const ticketStatusEnum = pgEnum('ticket_status', [
  'NEW',
  'OPEN',
  'IN_PROGRESS',
  'PENDING_CLIENT',
  'PENDING_THIRD_PARTY',
  'RESOLVED',
  'CLOSED',
]);

export const ticketPriorityEnum = pgEnum('ticket_priority', [
  'LOW',
  'MEDIUM',
  'HIGH',
  'CRITICAL',
]);

export const ticketCategoryEnum = pgEnum('ticket_category', [
  'HARDWARE',
  'SOFTWARE',
  'NETWORK',
  'EMAIL',
  'ACCESS',
  'OTHER',
]);

export const commentVisibilityEnum = pgEnum('comment_visibility', ['PUBLIC', 'INTERNAL']);

export const timeEntryApprovalStatusEnum = pgEnum('time_entry_approval_status', [
  'AUTO_APPROVED',
]);

export const contractStatusEnum = pgEnum('contract_status', [
  'DRAFT',
  'ACTIVE',
  'EXPIRED',
  'INACTIVE',
]);

export const contractPeriodTypeEnum = pgEnum('contract_period_type', ['MONTHLY']);

export const assetStatusEnum = pgEnum('asset_status', ['ACTIVE', 'MAINTENANCE', 'RETIRED']);

export const notificationTypeEnum = pgEnum('notification_type', [
  'TICKET_ASSIGNED',
  'TICKET_STATUS_CHANGED',
  'CONTRACT_THRESHOLD_REACHED',
  'SLA_AT_RISK',
  'SLA_BREACHED',
]);

// ==========================================
// SERVER-MANAGED SESSION STORE
// ==========================================

export const sessions = pgTable(
  'sessions',
  {
    sid: varchar('sid', { length: 128 }).primaryKey(),
    sess: jsonb('sess').notNull(),
    expire: timestamp('expire', { withTimezone: true, precision: 6 }).notNull(),
  },
  (t) => [index('idx_sessions_expire').on(t.expire)],
);

// ==========================================
// TENANTS
// ==========================================

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 150 }).notNull(),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  ticketPrefix: varchar('ticket_prefix', { length: 10 }).default('TKT').notNull(),
  ticketSequence: integer('ticket_sequence').default(0).notNull(),
  timezone: varchar('timezone', { length: 64 }).default('UTC').notNull(),
  status: tenantStatusEnum('status').default('ACTIVE').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
});

// ==========================================
// CLIENTS
// ==========================================

export const clients = pgTable(
  'clients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 150 }).notNull(),
    contactEmail: varchar('contact_email', { length: 255 }),
    contactPhone: varchar('contact_phone', { length: 40 }),
    address: text('address'),
    internalNote: text('internal_note'),
    status: clientStatusEnum('status').default('ACTIVE').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_clients_id_tenant').on(t.id, t.tenantId),
    uniqueIndex('uq_clients_tenant_name').on(t.tenantId, t.name),
    index('idx_clients_tenant_status').on(t.tenantId, t.status),
  ],
);

// ==========================================
// USERS
// ==========================================

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    clientId: uuid('client_id'),
    firebaseUid: varchar('firebase_uid', { length: 128 }).unique(),
    name: varchar('name', { length: 120 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    role: userRoleEnum('role').notNull(),
    status: userStatusEnum('status').default('ACTIVE').notNull(),
    sessionVersion: integer('session_version').default(1).notNull(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true, precision: 6 }),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_users_id_tenant').on(t.id, t.tenantId),
    uniqueIndex('uq_users_tenant_email').on(t.tenantId, t.email),
    index('idx_users_tenant_role_status').on(t.tenantId, t.role, t.status),
    index('idx_users_tenant_client').on(t.tenantId, t.clientId),
    foreignKey({
      name: 'fk_users_client_tenant',
      columns: [t.clientId, t.tenantId],
      foreignColumns: [clients.id, clients.tenantId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// CLIENT CONTACTS
// ==========================================

export const clientContacts = pgTable(
  'client_contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    clientId: uuid('client_id').notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    email: varchar('email', { length: 255 }),
    phone: varchar('phone', { length: 40 }),
    jobTitle: varchar('job_title', { length: 100 }),
    isPrimary: boolean('is_primary').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_client_contacts_id_tenant').on(t.id, t.tenantId),
    unique('uq_client_contacts_id_tenant_client').on(t.id, t.tenantId, t.clientId),
    index('idx_client_contacts_tenant_client_active').on(t.tenantId, t.clientId, t.isActive),
    foreignKey({
      name: 'fk_client_contacts_client_tenant',
      columns: [t.clientId, t.tenantId],
      foreignColumns: [clients.id, clients.tenantId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// SERVICE CONTRACTS
// ==========================================

export const serviceContracts = pgTable(
  'service_contracts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    clientId: uuid('client_id').notNull(),
    name: varchar('name', { length: 150 }).notNull(),
    status: contractStatusEnum('status').default('ACTIVE').notNull(),
    periodType: contractPeriodTypeEnum('period_type').default('MONTHLY').notNull(),
    includedMinutes: integer('included_minutes').notNull(),
    warningThresholdPercent: integer('warning_threshold_percent').default(80).notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_service_contracts_id_tenant').on(t.id, t.tenantId),
    unique('uq_service_contracts_id_tenant_client').on(t.id, t.tenantId, t.clientId),
    index('idx_service_contracts_tenant_client_status').on(t.tenantId, t.clientId, t.status),
    index('idx_service_contracts_tenant_dates').on(t.tenantId, t.startDate, t.endDate),
    foreignKey({
      name: 'fk_service_contracts_client_tenant',
      columns: [t.clientId, t.tenantId],
      foreignColumns: [clients.id, clients.tenantId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// TICKETS
// ==========================================

export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    clientId: uuid('client_id').notNull(),
    createdById: uuid('created_by_id').notNull(),
    requesterUserId: uuid('requester_user_id'),
    requesterContactId: uuid('requester_contact_id'),
    assigneeId: uuid('assignee_id'),
    contractId: uuid('contract_id'),
    reference: varchar('reference', { length: 32 }).notNull(),
    subject: varchar('subject', { length: 200 }).notNull(),
    description: text('description').notNull(),
    category: ticketCategoryEnum('category').default('OTHER').notNull(),
    priority: ticketPriorityEnum('priority').default('MEDIUM').notNull(),
    status: ticketStatusEnum('status').default('NEW').notNull(),
    resolutionSummary: text('resolution_summary'),
    slaResponseMinutes: integer('sla_response_minutes'),
    slaResolutionMinutes: integer('sla_resolution_minutes'),
    slaAtRiskPercent: integer('sla_at_risk_percent').default(80).notNull(),
    responseDueAt: timestamp('response_due_at', { withTimezone: true, precision: 6 }),
    resolutionDueAt: timestamp('resolution_due_at', { withTimezone: true, precision: 6 }),
    firstRespondedAt: timestamp('first_responded_at', { withTimezone: true, precision: 6 }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, precision: 6 }),
    closedAt: timestamp('closed_at', { withTimezone: true, precision: 6 }),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_tickets_id_tenant').on(t.id, t.tenantId),
    unique('uq_tickets_id_tenant_client').on(t.id, t.tenantId, t.clientId),
    uniqueIndex('uq_tickets_tenant_reference').on(t.tenantId, t.reference),
    index('idx_tickets_tenant_status_created').on(t.tenantId, t.status, t.createdAt),
    index('idx_tickets_tenant_priority_status').on(t.tenantId, t.priority, t.status),
    index('idx_tickets_tenant_client_created').on(t.tenantId, t.clientId, t.createdAt),
    index('idx_tickets_tenant_assignee_status').on(t.tenantId, t.assigneeId, t.status),
    index('idx_tickets_tenant_requester_user').on(t.tenantId, t.requesterUserId),
    index('idx_tickets_tenant_res_due').on(t.tenantId, t.resolutionDueAt),
    foreignKey({
      name: 'fk_tickets_client_tenant',
      columns: [t.clientId, t.tenantId],
      foreignColumns: [clients.id, clients.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_tickets_created_by_tenant',
      columns: [t.createdById, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_tickets_requester_user_tenant',
      columns: [t.requesterUserId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_tickets_requester_contact_tenant_client',
      columns: [t.requesterContactId, t.tenantId, t.clientId],
      foreignColumns: [clientContacts.id, clientContacts.tenantId, clientContacts.clientId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_tickets_assignee_tenant',
      columns: [t.assigneeId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_tickets_contract_tenant_client',
      columns: [t.contractId, t.tenantId, t.clientId],
      foreignColumns: [serviceContracts.id, serviceContracts.tenantId, serviceContracts.clientId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// TICKET COMMENTS & IMMUTABLE HISTORY
// ==========================================

export const ticketComments = pgTable(
  'ticket_comments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    ticketId: uuid('ticket_id').notNull(),
    authorId: uuid('author_id').notNull(),
    body: text('body').notNull(),
    visibility: commentVisibilityEnum('visibility').default('PUBLIC').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_ticket_comments_tenant_ticket_vis_created').on(
      t.tenantId,
      t.ticketId,
      t.visibility,
      t.createdAt,
    ),
    foreignKey({
      name: 'fk_ticket_comments_ticket_tenant',
      columns: [t.ticketId, t.tenantId],
      foreignColumns: [tickets.id, tickets.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_ticket_comments_author_tenant',
      columns: [t.authorId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
  ],
);

export const ticketHistory = pgTable(
  'ticket_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    ticketId: uuid('ticket_id').notNull(),
    actorId: uuid('actor_id').notNull(),
    field: varchar('field', { length: 64 }).notNull(),
    oldValue: text('old_value'),
    newValue: text('new_value'),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_ticket_history_tenant_ticket_created').on(t.tenantId, t.ticketId, t.createdAt),
    foreignKey({
      name: 'fk_ticket_history_ticket_tenant',
      columns: [t.ticketId, t.tenantId],
      foreignColumns: [tickets.id, tickets.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_ticket_history_actor_tenant',
      columns: [t.actorId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// TIME ENTRIES
// ==========================================

export const timeEntries = pgTable(
  'time_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    clientId: uuid('client_id').notNull(),
    ticketId: uuid('ticket_id').notNull(),
    technicianId: uuid('technician_id').notNull(),
    contractId: uuid('contract_id'),
    workDate: date('work_date').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    description: text('description').notNull(),
    billable: boolean('billable').default(true).notNull(),
    contractEligible: boolean('contract_eligible').default(true).notNull(),
    approvalStatus: timeEntryApprovalStatusEnum('approval_status')
      .default('AUTO_APPROVED')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_time_entries_tenant_client_date').on(t.tenantId, t.clientId, t.workDate),
    index('idx_time_entries_tenant_ticket_date').on(t.tenantId, t.ticketId, t.workDate),
    index('idx_time_entries_tenant_tech_date').on(t.tenantId, t.technicianId, t.workDate),
    index('idx_time_entries_tenant_contract_date_elig').on(
      t.tenantId,
      t.contractId,
      t.workDate,
      t.contractEligible,
    ),
    foreignKey({
      name: 'fk_time_entries_client_tenant',
      columns: [t.clientId, t.tenantId],
      foreignColumns: [clients.id, clients.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_time_entries_ticket_tenant_client',
      columns: [t.ticketId, t.tenantId, t.clientId],
      foreignColumns: [tickets.id, tickets.tenantId, tickets.clientId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_time_entries_tech_tenant',
      columns: [t.technicianId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_time_entries_contract_tenant_client',
      columns: [t.contractId, t.tenantId, t.clientId],
      foreignColumns: [serviceContracts.id, serviceContracts.tenantId, serviceContracts.clientId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// SLA POLICIES
// ==========================================

export const slaPolicies = pgTable(
  'sla_policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    priority: ticketPriorityEnum('priority').notNull(),
    responseMinutes: integer('response_minutes').notNull(),
    resolutionMinutes: integer('resolution_minutes').notNull(),
    atRiskPercent: integer('at_risk_percent').default(80).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uq_sla_policies_tenant_priority').on(t.tenantId, t.priority)],
);

// ==========================================
// ASSETS
// ==========================================

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    clientId: uuid('client_id').notNull(),
    name: varchar('name', { length: 150 }).notNull(),
    assetType: varchar('asset_type', { length: 80 }).notNull(),
    manufacturer: varchar('manufacturer', { length: 100 }),
    model: varchar('model', { length: 100 }),
    serialNumber: varchar('serial_number', { length: 120 }),
    assignedUser: varchar('assigned_user', { length: 120 }),
    status: assetStatusEnum('status').default('ACTIVE').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    unique('uq_assets_id_tenant_client').on(t.id, t.tenantId, t.clientId),
    index('idx_assets_tenant_client_status').on(t.tenantId, t.clientId, t.status),
    index('idx_assets_tenant_serial').on(t.tenantId, t.serialNumber),
    foreignKey({
      name: 'fk_assets_client_tenant',
      columns: [t.clientId, t.tenantId],
      foreignColumns: [clients.id, clients.tenantId],
    }).onDelete('restrict'),
  ],
);

// ==========================================
// NOTIFICATIONS & APPEND-ONLY AUDIT LOGS
// ==========================================

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').notNull(),
    type: notificationTypeEnum('type').notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    message: text('message').notNull(),
    entityType: varchar('entity_type', { length: 50 }),
    entityId: uuid('entity_id'),
    dedupeKey: varchar('dedupe_key', { length: 120 }),
    readAt: timestamp('read_at', { withTimezone: true, precision: 6 }),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_notifications_tenant_user_dedupe').on(t.tenantId, t.userId, t.dedupeKey),
    index('idx_notifications_tenant_user_read_created').on(
      t.tenantId,
      t.userId,
      t.readAt,
      t.createdAt,
    ),
    foreignKey({
      name: 'fk_notifications_user_tenant',
      columns: [t.userId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    actorId: uuid('actor_id'),
    action: varchar('action', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 6 }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_audit_logs_tenant_entity_created').on(
      t.tenantId,
      t.entityType,
      t.entityId,
      t.createdAt,
    ),
    index('idx_audit_logs_tenant_actor_created').on(t.tenantId, t.actorId, t.createdAt),
    index('idx_audit_logs_tenant_created').on(t.tenantId, t.createdAt),
    foreignKey({
      name: 'fk_audit_logs_actor_tenant',
      columns: [t.actorId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete('restrict'),
  ],
);
