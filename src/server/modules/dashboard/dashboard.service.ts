import { and, desc, eq, inArray, isNull, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import {
  clients,
  notifications,
  serviceContracts,
  tickets,
  users,
} from '../../../db/schema.ts';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketStatus,
} from '../../../shared/enums.ts';
import { isClientPortalUser, type AuthContext } from '../../lib/permissions.ts';
import { calculateContractUsage } from '../contracts/contracts.service.ts';
import { computeTicketSlaState } from '../sla/sla.service.ts';

export async function getDashboardSummary(auth: AuthContext) {
  const ticketConditions: SQL[] = [eq(tickets.tenantId, auth.tenantId)];

  if (auth.role === 'CLIENT_ADMIN') {
    ticketConditions.push(eq(tickets.clientId, auth.clientId!));
  } else if (auth.role === 'CLIENT_REQUESTER') {
    ticketConditions.push(eq(tickets.clientId, auth.clientId!));
    ticketConditions.push(
      or(eq(tickets.requesterUserId, auth.userId), eq(tickets.createdById, auth.userId))!,
    );
  }

  const baseTicketWhere = and(...ticketConditions);

  const [statusRows, priorityRows, openTicketRows, recentNotifs] = await Promise.all([
    db
      .select({
        status: tickets.status,
        count: sql<number>`count(*)::int`,
      })
      .from(tickets)
      .where(baseTicketWhere)
      .groupBy(tickets.status),
    db
      .select({
        priority: tickets.priority,
        count: sql<number>`count(*)::int`,
      })
      .from(tickets)
      .where(and(baseTicketWhere, notInArray(tickets.status, ['RESOLVED', 'CLOSED'])))
      .groupBy(tickets.priority),
    db
      .select({
        ticket: tickets,
        clientName: clients.name,
        assigneeName: users.name,
      })
      .from(tickets)
      .innerJoin(
        clients,
        and(eq(tickets.clientId, clients.id), eq(tickets.tenantId, clients.tenantId)),
      )
      .leftJoin(users, and(eq(tickets.assigneeId, users.id), eq(tickets.tenantId, users.tenantId)))
      .where(and(baseTicketWhere, notInArray(tickets.status, ['RESOLVED', 'CLOSED'])))
      .orderBy(tickets.resolutionDueAt),
    db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.tenantId, auth.tenantId),
          eq(notifications.userId, auth.userId),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(6),
  ]);

  const ticketsByStatus = Object.fromEntries(TICKET_STATUSES.map((s) => [s, 0])) as Record<
    (typeof TICKET_STATUSES)[number],
    number
  >;
  for (const row of statusRows) {
    ticketsByStatus[row.status as (typeof TICKET_STATUSES)[number]] = row.count;
  }

  const ticketsByPriority = Object.fromEntries(TICKET_PRIORITIES.map((p) => [p, 0])) as Record<
    (typeof TICKET_PRIORITIES)[number],
    number
  >;
  for (const row of priorityRows) {
    ticketsByPriority[row.priority as (typeof TICKET_PRIORITIES)[number]] = row.count;
  }

  const now = new Date();
  const atRiskAndOverdueTickets = openTicketRows
    .map((r) => {
      const sla = computeTicketSlaState(
        {
          status: r.ticket.status as TicketStatus,
          createdAt: r.ticket.createdAt,
          responseDueAt: r.ticket.responseDueAt,
          resolutionDueAt: r.ticket.resolutionDueAt,
          firstRespondedAt: r.ticket.firstRespondedAt,
          resolvedAt: r.ticket.resolvedAt,
          closedAt: r.ticket.closedAt,
          slaAtRiskPercent: r.ticket.slaAtRiskPercent,
        },
        now,
      );
      return {
        id: r.ticket.id,
        reference: r.ticket.reference,
        subject: r.ticket.subject,
        priority: r.ticket.priority,
        status: r.ticket.status,
        clientName: r.clientName,
        assigneeName: r.assigneeName,
        slaState: sla.slaState,
        resolutionDueAt: r.ticket.resolutionDueAt?.toISOString() ?? null,
        resolutionRemainingMinutes: sla.resolutionRemainingMinutes,
      };
    })
    .filter((t) => t.slaState === 'AT_RISK' || t.slaState === 'OVERDUE')
    .slice(0, 12);

  const totalOpenTickets = openTicketRows.length;
  const unassignedCount = openTicketRows.filter((r) => !r.ticket.assigneeId).length;
  const myAssignedCount = openTicketRows.filter((r) => r.ticket.assigneeId === auth.userId).length;

  let technicianWorkload: Array<{
    technicianId: string;
    name: string;
    role: string;
    openCount: number;
    criticalOrHighCount: number;
  }> = [];

  let contractAlerts: Array<{
    contractId: string;
    contractName: string;
    clientId: string;
    clientName: string;
    includedMinutes: number;
    consumedMinutes: number;
    remainingMinutes: number;
    overageMinutes: number;
    usagePercent: number;
    warningThresholdPercent: number;
    isWarningTriggered: boolean;
    isOverLimit: boolean;
  }> = [];

  if (!isClientPortalUser(auth.role)) {
    const [staffUsers, activeContracts] = await Promise.all([
      db
        .select({ id: users.id, name: users.name, role: users.role })
        .from(users)
        .where(
          and(
            eq(users.tenantId, auth.tenantId),
            eq(users.status, 'ACTIVE'),
            inArray(users.role, ['MSP_OWNER', 'MANAGER', 'TECHNICIAN']),
          ),
        ),
      db
        .select({ contract: serviceContracts, clientName: clients.name })
        .from(serviceContracts)
        .innerJoin(
          clients,
          and(eq(serviceContracts.clientId, clients.id), eq(serviceContracts.tenantId, clients.tenantId)),
        )
        .where(
          and(eq(serviceContracts.tenantId, auth.tenantId), eq(serviceContracts.status, 'ACTIVE')),
        ),
    ]);

    technicianWorkload = staffUsers.map((u) => {
      const assigned = openTicketRows.filter((r) => r.ticket.assigneeId === u.id);
      return {
        technicianId: u.id,
        name: u.name,
        role: u.role,
        openCount: assigned.length,
        criticalOrHighCount: assigned.filter(
          (r) => r.ticket.priority === 'CRITICAL' || r.ticket.priority === 'HIGH',
        ).length,
      };
    });

    const contractList = await Promise.all(
      activeContracts.map(async (row) => {
        const usage = await calculateContractUsage(db, {
          tenantId: auth.tenantId,
          contract: row.contract,
        });
        return {
          contractId: row.contract.id,
          contractName: row.contract.name,
          clientId: row.contract.clientId,
          clientName: row.clientName,
          includedMinutes: usage.includedMinutes,
          consumedMinutes: usage.consumedMinutes,
          remainingMinutes: usage.remainingMinutes,
          overageMinutes: usage.overageMinutes,
          usagePercent: usage.usagePercent,
          warningThresholdPercent: usage.warningThresholdPercent,
          isWarningTriggered: usage.isWarningTriggered,
          isOverLimit: usage.isOverLimit,
        };
      }),
    );

    contractAlerts = contractList.sort((a, b) => b.usagePercent - a.usagePercent);
  } else if (auth.role === 'CLIENT_ADMIN' && auth.clientId) {
    const [ownContract] = await db
      .select({ contract: serviceContracts, clientName: clients.name })
      .from(serviceContracts)
      .innerJoin(
        clients,
        and(eq(serviceContracts.clientId, clients.id), eq(serviceContracts.tenantId, clients.tenantId)),
      )
      .where(
        and(
          eq(serviceContracts.tenantId, auth.tenantId),
          eq(serviceContracts.clientId, auth.clientId),
          eq(serviceContracts.status, 'ACTIVE'),
        ),
      )
      .limit(1);

    if (ownContract) {
      const usage = await calculateContractUsage(db, {
        tenantId: auth.tenantId,
        contract: ownContract.contract,
      });
      contractAlerts = [
        {
          contractId: ownContract.contract.id,
          contractName: ownContract.contract.name,
          clientId: ownContract.contract.clientId,
          clientName: ownContract.clientName,
          includedMinutes: usage.includedMinutes,
          consumedMinutes: usage.consumedMinutes,
          remainingMinutes: usage.remainingMinutes,
          overageMinutes: usage.overageMinutes,
          usagePercent: usage.usagePercent,
          warningThresholdPercent: usage.warningThresholdPercent,
          isWarningTriggered: usage.isWarningTriggered,
          isOverLimit: usage.isOverLimit,
        },
      ];
    }
  }

  const [unreadCountRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(
      and(
        eq(notifications.tenantId, auth.tenantId),
        eq(notifications.userId, auth.userId),
        isNull(notifications.readAt),
      ),
    );

  return {
    totalOpenTickets,
    unassignedCount: isClientPortalUser(auth.role) ? undefined : unassignedCount,
    myAssignedCount: isClientPortalUser(auth.role) ? undefined : myAssignedCount,
    unreadNotifications: unreadCountRow?.count ?? 0,
    slaClockMode: 'ELAPSED_CLOCK_TIME_MVP',
    ticketsByStatus,
    ticketsByPriority,
    atRiskAndOverdueTickets,
    technicianWorkload,
    contractAlerts,
    recentNotifications: recentNotifs.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      entityType: n.entityType,
      entityId: n.entityId,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}
