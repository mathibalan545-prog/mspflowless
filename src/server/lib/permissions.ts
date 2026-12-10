import {
  CLIENT_PORTAL_ROLES,
  MSP_STAFF_ROLES,
  type TicketStatus,
  type UserRole,
} from '../../shared/enums.ts';

export interface AuthContext {
  userId: string;
  tenantId: string;
  role: UserRole;
  clientId: string | null;
  userName: string;
  userEmail: string;
  tenantName: string;
  tenantSlug: string;
  tenantTicketPrefix: string;
  tenantTimezone: string;
  csrfToken: string;
  authMethod: 'session' | 'firebase';
}

export function isMspStaff(role: UserRole): boolean {
  return (MSP_STAFF_ROLES as readonly string[]).includes(role);
}

export function isClientPortalUser(role: UserRole): boolean {
  return (CLIENT_PORTAL_ROLES as readonly string[]).includes(role);
}

export function isOwnerOrManager(role: UserRole): boolean {
  return role === 'MSP_OWNER' || role === 'MANAGER';
}

// Ticket status transition matrix (Section 6 of API_CONTRACT.md)
const ALLOWED_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  NEW: ['OPEN', 'IN_PROGRESS', 'CLOSED'],
  OPEN: ['IN_PROGRESS', 'PENDING_CLIENT', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['OPEN', 'PENDING_CLIENT', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED'],
  PENDING_CLIENT: ['OPEN', 'IN_PROGRESS', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED'],
  PENDING_THIRD_PARTY: ['OPEN', 'IN_PROGRESS', 'PENDING_CLIENT', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['OPEN', 'IN_PROGRESS', 'CLOSED'],
  CLOSED: ['OPEN'],
};

export function isAllowedTicketTransition(from: TicketStatus, to: TicketStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function isReopenTransition(from: TicketStatus, to: TicketStatus): boolean {
  return (
    (from === 'RESOLVED' && (to === 'OPEN' || to === 'IN_PROGRESS')) ||
    (from === 'CLOSED' && to === 'OPEN')
  );
}

export function canRoleExecuteTransition(
  auth: AuthContext,
  ticketAssigneeId: string | null,
  from: TicketStatus,
  to: TicketStatus,
): { allowed: boolean; reason?: string } {
  if (!isMspStaff(auth.role)) {
    return { allowed: false, reason: 'Client portal users cannot transition ticket status' };
  }
  if (isReopenTransition(from, to)) {
    if (!isOwnerOrManager(auth.role)) {
      return { allowed: false, reason: 'Only MSP_OWNER and MANAGER can reopen tickets' };
    }
    return { allowed: true };
  }
  if (to === 'CLOSED' && from === 'NEW') {
    if (!isOwnerOrManager(auth.role)) {
      return { allowed: false, reason: 'Only MSP_OWNER and MANAGER can close NEW tickets directly' };
    }
  }
  if (auth.role === 'TECHNICIAN' && ticketAssigneeId !== auth.userId) {
    return { allowed: false, reason: 'Technicians can only update status on tickets assigned to them' };
  }
  return { allowed: true };
}

/**
 * Technicians may record work only against tickets currently assigned to them.
 * Owners and managers are governed by the route-level role check instead.
 */
export function canTechnicianLogTime(
  role: UserRole,
  userId: string,
  ticketAssigneeId: string | null,
): boolean {
  return role !== 'TECHNICIAN' || ticketAssigneeId === userId;
}
