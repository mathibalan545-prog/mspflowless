import { and, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { clients, serviceContracts, tickets, timeEntries, users } from '../../../db/schema.ts';
import type { TicketPriority, TicketStatus } from '../../../shared/enums.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import type { AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent } from '../audit/audit.service.ts';
import { calculateContractUsage } from '../contracts/contracts.service.ts';
import { computeTicketSlaState } from '../sla/sla.service.ts';

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export async function getTicketReport(
  auth: AuthContext,
  query: {
    from: string;
    to: string;
    clientId?: string;
    assigneeId?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
  },
) {
  const conditions: SQL[] = [
    eq(tickets.tenantId, auth.tenantId),
    gte(tickets.createdAt, new Date(`${query.from}T00:00:00.000Z`)),
    lte(tickets.createdAt, new Date(`${query.to}T23:59:59.999Z`)),
  ];
  if (query.clientId) conditions.push(eq(tickets.clientId, query.clientId));
  if (query.assigneeId) conditions.push(eq(tickets.assigneeId, query.assigneeId));
  if (query.status) conditions.push(eq(tickets.status, query.status));
  if (query.priority) conditions.push(eq(tickets.priority, query.priority));

  const rows = await db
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
    .where(and(...conditions))
    .orderBy(desc(tickets.createdAt));

  const now = new Date();
  const items = rows.map((r) => {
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
      clientId: r.ticket.clientId,
      clientName: r.clientName,
      assigneeName: r.assigneeName,
      category: r.ticket.category,
      priority: r.ticket.priority,
      status: r.ticket.status,
      slaState: sla.slaState,
      createdAt: r.ticket.createdAt.toISOString(),
      resolvedAt: r.ticket.resolvedAt?.toISOString() ?? null,
    };
  });

  return {
    period: { from: query.from, to: query.to },
    totalTickets: items.length,
    resolvedCount: items.filter((i) => i.status === 'RESOLVED' || i.status === 'CLOSED').length,
    slaMetCount: items.filter((i) => i.slaState === 'MET').length,
    slaBreachedOrOverdueCount: items.filter(
      (i) => i.slaState === 'BREACHED' || i.slaState === 'OVERDUE',
    ).length,
    items,
  };
}

export async function getTimeEntriesReport(
  auth: AuthContext,
  query: {
    from: string;
    to: string;
    clientId?: string;
    technicianId?: string;
    billable?: boolean;
    contractEligible?: boolean;
  },
) {
  const conditions: SQL[] = [
    eq(timeEntries.tenantId, auth.tenantId),
    gte(timeEntries.workDate, query.from),
    lte(timeEntries.workDate, query.to),
  ];
  if (query.clientId) conditions.push(eq(timeEntries.clientId, query.clientId));
  if (query.technicianId) conditions.push(eq(timeEntries.technicianId, query.technicianId));
  if (query.billable !== undefined) conditions.push(eq(timeEntries.billable, query.billable));
  if (query.contractEligible !== undefined) {
    conditions.push(eq(timeEntries.contractEligible, query.contractEligible));
  }

  const rows = await db
    .select({
      entry: timeEntries,
      clientName: clients.name,
      ticketReference: tickets.reference,
      ticketSubject: tickets.subject,
      technicianName: users.name,
    })
    .from(timeEntries)
    .innerJoin(
      clients,
      and(eq(timeEntries.clientId, clients.id), eq(timeEntries.tenantId, clients.tenantId)),
    )
    .innerJoin(
      tickets,
      and(eq(timeEntries.ticketId, tickets.id), eq(timeEntries.tenantId, tickets.tenantId)),
    )
    .innerJoin(
      users,
      and(eq(timeEntries.technicianId, users.id), eq(timeEntries.tenantId, users.tenantId)),
    )
    .where(and(...conditions))
    .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt));

  let totalMinutes = 0;
  let billableMinutes = 0;
  let contractEligibleMinutes = 0;

  const items = rows.map((r) => {
    totalMinutes += r.entry.durationMinutes;
    if (r.entry.billable) billableMinutes += r.entry.durationMinutes;
    if (r.entry.contractEligible) contractEligibleMinutes += r.entry.durationMinutes;
    return {
      id: r.entry.id,
      workDate: r.entry.workDate,
      clientId: r.entry.clientId,
      clientName: r.clientName,
      ticketReference: r.ticketReference,
      ticketSubject: r.ticketSubject,
      technicianName: r.technicianName,
      durationMinutes: r.entry.durationMinutes,
      billable: r.entry.billable,
      contractEligible: r.entry.contractEligible,
      description: r.entry.description,
    };
  });

  return {
    period: { from: query.from, to: query.to },
    totalMinutes,
    billableMinutes,
    contractEligibleMinutes,
    items,
  };
}

export async function getClientSummaryReport(
  auth: AuthContext,
  query: { clientId?: string; from: string; to: string },
) {
  if (!query.clientId) {
    throw badRequest('clientId is required for client-summary report', {
      clientId: ['Select a client organization'],
    });
  }

  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, query.clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);

  if (!client) {
    throw notFound('Client organization not found');
  }

  const [ticketReport, timeReport, activeContractRows] = await Promise.all([
    getTicketReport(auth, { from: query.from, to: query.to, clientId: client.id }),
    getTimeEntriesReport(auth, { from: query.from, to: query.to, clientId: client.id }),
    db
      .select()
      .from(serviceContracts)
      .where(
        and(
          eq(serviceContracts.tenantId, auth.tenantId),
          eq(serviceContracts.clientId, client.id),
          eq(serviceContracts.status, 'ACTIVE'),
        ),
      )
      .limit(1),
  ]);

  const contractUsage = activeContractRows[0]
    ? await calculateContractUsage(db, {
        tenantId: auth.tenantId,
        contract: activeContractRows[0],
        period: query.to.slice(0, 7),
      })
    : null;

  return {
    client: { id: client.id, name: client.name, status: client.status },
    period: { from: query.from, to: query.to },
    ticketSummary: {
      totalTickets: ticketReport.totalTickets,
      resolvedCount: ticketReport.resolvedCount,
      slaMetCount: ticketReport.slaMetCount,
      slaBreachedOrOverdueCount: ticketReport.slaBreachedOrOverdueCount,
    },
    timeSummary: {
      totalMinutes: timeReport.totalMinutes,
      billableMinutes: timeReport.billableMinutes,
      contractEligibleMinutes: timeReport.contractEligibleMinutes,
    },
    contractUsage,
    tickets: ticketReport.items,
    timeEntries: timeReport.items,
  };
}

export async function exportReportCsv(
  auth: AuthContext,
  query: {
    type: 'tickets' | 'time-entries' | 'client-summary';
    from: string;
    to: string;
    clientId?: string;
    assigneeId?: string;
    technicianId?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
  },
): Promise<{ filename: string; csv: string }> {
  let csv = '';
  let filename = `mspflow-${query.type}-${query.from}-to-${query.to}.csv`;

  if (query.type === 'tickets') {
    const report = await getTicketReport(auth, query);
    csv = toCsv(
      [
        'Reference',
        'Subject',
        'Client',
        'Category',
        'Priority',
        'Status',
        'Assignee',
        'SLA State',
        'Created At (UTC)',
        'Resolved At (UTC)',
      ],
      report.items.map((t) => [
        t.reference,
        t.subject,
        t.clientName,
        t.category,
        t.priority,
        t.status,
        t.assigneeName ?? 'Unassigned',
        t.slaState,
        t.createdAt,
        t.resolvedAt ?? '',
      ]),
    );
  } else if (query.type === 'time-entries') {
    const report = await getTimeEntriesReport(auth, query);
    csv = toCsv(
      [
        'Work Date',
        'Client',
        'Ticket Reference',
        'Ticket Subject',
        'Technician',
        'Duration (Minutes)',
        'Billable',
        'Contract Eligible',
        'Description',
      ],
      report.items.map((e) => [
        e.workDate,
        e.clientName,
        e.ticketReference,
        e.ticketSubject,
        e.technicianName,
        e.durationMinutes,
        e.billable ? 'Yes' : 'No',
        e.contractEligible ? 'Yes' : 'No',
        e.description,
      ]),
    );
  } else {
    const report = await getClientSummaryReport(auth, query);
    filename = `mspflow-client-summary-${report.client.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${query.from}-to-${query.to}.csv`;
    csv = toCsv(
      [
        'Record Type',
        'Date / Created At',
        'Ticket Reference',
        'Subject / Description',
        'Technician / Assignee',
        'Status / Eligible',
        'Duration (Minutes)',
      ],
      [
        ...report.tickets.map((t) => [
          'TICKET',
          t.createdAt,
          t.reference,
          t.subject,
          t.assigneeName ?? 'Unassigned',
          `${t.status} (${t.slaState})`,
          '',
        ]),
        ...report.timeEntries.map((e) => [
          'TIME_ENTRY',
          e.workDate,
          e.ticketReference,
          e.description,
          e.technicianName,
          e.contractEligible ? 'Contract Eligible' : 'Non-Contract',
          e.durationMinutes,
        ]),
      ],
    );
  }

  await recordAuditEvent(db, {
    tenantId: auth.tenantId,
    actorId: auth.userId,
    action: 'REPORT_EXPORTED',
    entityType: 'REPORT',
    entityId: query.clientId ?? auth.tenantId,
    metadata: { type: query.type, from: query.from, to: query.to },
  });

  return { filename, csv };
}
