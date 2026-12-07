export const USER_ROLES = [
  'MSP_OWNER',
  'MANAGER',
  'TECHNICIAN',
  'CLIENT_ADMIN',
  'CLIENT_REQUESTER',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MSP_STAFF_ROLES: readonly UserRole[] = ['MSP_OWNER', 'MANAGER', 'TECHNICIAN'];
export const CLIENT_PORTAL_ROLES: readonly UserRole[] = ['CLIENT_ADMIN', 'CLIENT_REQUESTER'];

export const USER_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const CLIENT_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const TICKET_STATUSES = [
  'NEW',
  'OPEN',
  'IN_PROGRESS',
  'PENDING_CLIENT',
  'PENDING_THIRD_PARTY',
  'RESOLVED',
  'CLOSED',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_CATEGORIES = [
  'HARDWARE',
  'SOFTWARE',
  'NETWORK',
  'EMAIL',
  'ACCESS',
  'OTHER',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const COMMENT_VISIBILITIES = ['PUBLIC', 'INTERNAL'] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

export const CONTRACT_STATUSES = ['DRAFT', 'ACTIVE', 'EXPIRED', 'INACTIVE'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_PERIOD_TYPES = ['MONTHLY'] as const;
export type ContractPeriodType = (typeof CONTRACT_PERIOD_TYPES)[number];

export const ASSET_STATUSES = ['ACTIVE', 'MAINTENANCE', 'RETIRED'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'TICKET_ASSIGNED',
  'TICKET_STATUS_CHANGED',
  'CONTRACT_THRESHOLD_REACHED',
  'SLA_AT_RISK',
  'SLA_BREACHED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const SLA_STATES = ['ON_TRACK', 'AT_RISK', 'OVERDUE', 'MET', 'BREACHED'] as const;
export type SlaState = (typeof SLA_STATES)[number];
