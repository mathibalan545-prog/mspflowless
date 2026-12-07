import { z } from 'zod';
import {
  ASSET_STATUSES,
  COMMENT_VISIBILITIES,
  CONTRACT_PERIOD_TYPES,
  CONTRACT_STATUSES,
  CLIENT_STATUSES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  USER_ROLES,
  USER_STATUSES,
} from './enums.ts';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const periodRegex = /^\d{4}-\d{2}$/;

export const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// ==========================================
// AUTH SCHEMAS
// ==========================================

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(200),
  tenantSlug: z.string().trim().min(1).max(80).optional(),
});

export const firebaseLoginSchema = z.object({
  idToken: z.string().min(10),
  tenantSlug: z.string().trim().min(1).max(80).optional(),
});

// ==========================================
// USERS SCHEMAS
// ==========================================

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255),
    password: z.string().min(10).max(200),
    role: z.enum(USER_ROLES),
    clientId: z.string().uuid().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const isClientRole = data.role === 'CLIENT_ADMIN' || data.role === 'CLIENT_REQUESTER';
    if (isClientRole && !data.clientId) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientId'],
        message: 'clientId is required for client portal roles',
      });
    }
    if (!isClientRole && data.clientId) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientId'],
        message: 'clientId must be omitted for MSP staff roles',
      });
    }
  });

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
    clientId: z.string().uuid().nullable().optional(),
    password: z.string().min(10).max(200).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

// ==========================================
// CLIENTS & CONTACTS SCHEMAS
// ==========================================

export const listClientsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(CLIENT_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createClientSchema = z.object({
  name: z.string().trim().min(2).max(150),
  contactEmail: z.string().trim().email().max(255).nullable().optional(),
  contactPhone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(1000).nullable().optional(),
  internalNote: z.string().trim().max(2000).nullable().optional(),
});

export const updateClientSchema = createClientSchema
  .partial()
  .extend({
    status: z.enum(CLIENT_STATUSES).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export const listContactsQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const createClientContactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  isPrimary: z.boolean().optional(),
});

export const updateClientContactSchema = createClientContactSchema
  .partial()
  .extend({
    isActive: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

// ==========================================
// TICKETS, COMMENTS & TIME ENTRIES SCHEMAS
// ==========================================

export const listTicketsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  clientId: z.string().uuid().optional(),
  assigneeId: z.string().trim().optional(),
  from: z.string().regex(dateRegex).optional(),
  to: z.string().regex(dateRegex).optional(),
});

export const createTicketSchema = z
  .object({
    clientId: z.string().uuid().optional(),
    subject: z.string().trim().min(3).max(200),
    description: z.string().trim().min(1).max(10000),
    category: z.enum(TICKET_CATEGORIES).default('OTHER'),
    priority: z.enum(TICKET_PRIORITIES).default('MEDIUM'),
    requesterUserId: z.string().uuid().optional(),
    requesterContactId: z.string().uuid().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.requesterUserId && data.requesterContactId) {
      ctx.addIssue({
        code: 'custom',
        path: ['requesterContactId'],
        message: 'Provide either requesterUserId or requesterContactId, not both',
      });
    }
  });

export const updateTicketSchema = z
  .object({
    subject: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().min(1).max(10000).optional(),
    category: z.enum(TICKET_CATEGORIES).optional(),
    priority: z.enum(TICKET_PRIORITIES).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export const assignTicketSchema = z.object({
  assigneeId: z.string().uuid().nullable(),
});

export const transitionTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
  resolutionSummary: z.string().trim().max(5000).optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(5000),
  visibility: z.enum(COMMENT_VISIBILITIES).default('PUBLIC'),
});

export const createTimeEntrySchema = z.object({
  workDate: z.string().regex(dateRegex, 'workDate must be YYYY-MM-DD'),
  durationMinutes: z.coerce.number().int().min(1).max(1440),
  description: z.string().trim().min(1).max(2000),
  billable: z.boolean().default(true),
  contractEligible: z.boolean().default(true),
});

export const updateTimeEntrySchema = z
  .object({
    workDate: z.string().regex(dateRegex, 'workDate must be YYYY-MM-DD').optional(),
    durationMinutes: z.coerce.number().int().min(1).max(1440).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    billable: z.boolean().optional(),
    contractEligible: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export const listTimeEntriesQuerySchema = paginationQuerySchema.extend({
  ticketId: z.string().uuid().optional(),
  technicianId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  contractId: z.string().uuid().optional(),
  from: z.string().regex(dateRegex).optional(),
  to: z.string().regex(dateRegex).optional(),
  billable: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  contractEligible: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

// ==========================================
// CONTRACTS SCHEMAS
// ==========================================

export const listContractsQuerySchema = paginationQuerySchema.extend({
  clientId: z.string().uuid().optional(),
  status: z.enum(CONTRACT_STATUSES).optional(),
});

export const createContractSchema = z
  .object({
    clientId: z.string().uuid(),
    name: z.string().trim().min(2).max(150),
    status: z.enum(['DRAFT', 'ACTIVE']).default('ACTIVE'),
    periodType: z.enum(CONTRACT_PERIOD_TYPES).default('MONTHLY'),
    includedMinutes: z.coerce.number().int().min(1).max(1000000),
    warningThresholdPercent: z.coerce.number().int().min(1).max(100).default(80),
    startDate: z.string().regex(dateRegex, 'startDate must be YYYY-MM-DD'),
    endDate: z.string().regex(dateRegex, 'endDate must be YYYY-MM-DD').nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'endDate must be on or after startDate',
      });
    }
  });

export const updateContractSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    status: z.enum(CONTRACT_STATUSES).optional(),
    includedMinutes: z.coerce.number().int().min(1).max(1000000).optional(),
    warningThresholdPercent: z.coerce.number().int().min(1).max(100).optional(),
    startDate: z.string().regex(dateRegex).optional(),
    endDate: z.string().regex(dateRegex).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export const contractUsageQuerySchema = z.object({
  period: z.string().regex(periodRegex, 'period must be YYYY-MM').optional(),
});

// ==========================================
// SLA POLICIES SCHEMAS
// ==========================================

export const updateSlaPoliciesSchema = z.object({
  policies: z
    .array(
      z
        .object({
          priority: z.enum(TICKET_PRIORITIES),
          responseMinutes: z.coerce.number().int().min(1).max(525600),
          resolutionMinutes: z.coerce.number().int().min(1).max(525600),
          atRiskPercent: z.coerce.number().int().min(1).max(99).default(80),
        })
        .superRefine((item, ctx) => {
          if (item.resolutionMinutes < item.responseMinutes) {
            ctx.addIssue({
              code: 'custom',
              path: ['resolutionMinutes'],
              message: 'resolutionMinutes must be >= responseMinutes',
            });
          }
        }),
    )
    .min(1)
    .max(4),
});

// ==========================================
// ASSETS SCHEMAS
// ==========================================

export const listAssetsQuerySchema = paginationQuerySchema.extend({
  clientId: z.string().uuid().optional(),
  status: z.enum(ASSET_STATUSES).optional(),
  assetType: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createAssetSchema = z.object({
  clientId: z.string().uuid(),
  name: z.string().trim().min(2).max(150),
  assetType: z.string().trim().min(2).max(80),
  manufacturer: z.string().trim().max(100).nullable().optional(),
  model: z.string().trim().max(100).nullable().optional(),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  assignedUser: z.string().trim().max(120).nullable().optional(),
  status: z.enum(ASSET_STATUSES).default('ACTIVE'),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const updateAssetSchema = createAssetSchema
  .omit({ clientId: true })
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

// ==========================================
// REPORTS, NOTIFICATIONS & AUDIT SCHEMAS
// ==========================================

const baseReportFields = {
  from: z.string().regex(dateRegex, 'from must be YYYY-MM-DD'),
  to: z.string().regex(dateRegex, 'to must be YYYY-MM-DD'),
  clientId: z.string().uuid().optional(),
  assigneeId: z.string().uuid().optional(),
  technicianId: z.string().uuid().optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  billable: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  contractEligible: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
};

export const reportDateRangeSchema = z.object(baseReportFields).superRefine((data, ctx) => {
  if (data.from > data.to) {
    ctx.addIssue({
      code: 'custom',
      path: ['to'],
      message: 'to date must be on or after from date',
    });
  }
});

export const exportCsvQuerySchema = z
  .object({
    ...baseReportFields,
    type: z.enum(['tickets', 'time-entries', 'client-summary']),
  })
  .superRefine((data, ctx) => {
    if (data.from > data.to) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'to date must be on or after from date',
      });
    }
  });

export const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const listAuditLogsQuerySchema = paginationQuerySchema.extend({
  entityType: z.string().trim().max(50).optional(),
  entityId: z.string().uuid().optional(),
  actorId: z.string().uuid().optional(),
  from: z.string().regex(dateRegex).optional(),
  to: z.string().regex(dateRegex).optional(),
});
