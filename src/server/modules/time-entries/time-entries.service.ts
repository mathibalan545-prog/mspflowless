import { and, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { clients, serviceContracts, tickets, timeEntries, users } from '../../../db/schema.ts';
import { conflict, forbidden, notFound } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import { canTechnicianLogTime, isOwnerOrManager, type AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent, type DbTx } from '../audit/audit.service.ts';
import { checkAndNotifyContractThreshold } from '../contracts/contracts.service.ts';
import { assertTicketAccess } from '../tickets/tickets.service.ts';

async function resolveContractForWorkDate(
  tx: DbTx,
  params: {
    tenantId: string;
    clientId: string;
    workDate: string;
    contractEligible: boolean;
  },
): Promise<string | null> {
  if (!params.contractEligible) return null;

  const [contract] = await tx
    .select({ id: serviceContracts.id })
    .from(serviceContracts)
    .where(
      and(
        eq(serviceContracts.tenantId, params.tenantId),
        eq(serviceContracts.clientId, params.clientId),
        eq(serviceContracts.status, 'ACTIVE'),
        lte(serviceContracts.startDate, params.workDate),
        sql`(${serviceContracts.endDate} IS NULL OR ${serviceContracts.endDate} >= ${params.workDate})`,
      ),
    )
    .limit(1);

  return contract?.id ?? null;
}

export async function listTimeEntries(
  auth: AuthContext,
  query: {
    page: number;
    pageSize: number;
    ticketId?: string;
    technicianId?: string;
    clientId?: string;
    contractId?: string;
    from?: string;
    to?: string;
    billable?: boolean;
    contractEligible?: boolean;
  },
) {
  const conditions: SQL[] = [eq(timeEntries.tenantId, auth.tenantId)];

  if (query.ticketId) {
    const ticket = await assertTicketAccess(db, auth, query.ticketId);
    if (!canTechnicianLogTime(auth.role, auth.userId, ticket.assigneeId)) {
      // Use 404 so an unassigned technician cannot use this endpoint to probe ticket IDs.
      throw notFound('Ticket not found');
    }
    conditions.push(eq(timeEntries.ticketId, query.ticketId));
  }

  // A technician may only inspect entries they personally recorded, including
  // when a ticketId filter is supplied. Owners/managers may filter by any technician.
  if (auth.role === 'TECHNICIAN') {
    conditions.push(eq(timeEntries.technicianId, auth.userId));
  } else if (query.technicianId) {
    conditions.push(eq(timeEntries.technicianId, query.technicianId));
  }

  if (query.clientId) conditions.push(eq(timeEntries.clientId, query.clientId));
  if (query.contractId) conditions.push(eq(timeEntries.contractId, query.contractId));
  if (query.from) conditions.push(gte(timeEntries.workDate, query.from));
  if (query.to) conditions.push(lte(timeEntries.workDate, query.to));
  if (query.billable !== undefined) conditions.push(eq(timeEntries.billable, query.billable));
  if (query.contractEligible !== undefined) {
    conditions.push(eq(timeEntries.contractEligible, query.contractEligible));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select({
        entry: timeEntries,
        ticketReference: tickets.reference,
        ticketSubject: tickets.subject,
        clientName: clients.name,
        technicianName: users.name,
      })
      .from(timeEntries)
      .innerJoin(
        tickets,
        and(eq(timeEntries.ticketId, tickets.id), eq(timeEntries.tenantId, tickets.tenantId)),
      )
      .innerJoin(
        clients,
        and(eq(timeEntries.clientId, clients.id), eq(timeEntries.tenantId, clients.tenantId)),
      )
      .innerJoin(
        users,
        and(eq(timeEntries.technicianId, users.id), eq(timeEntries.tenantId, users.tenantId)),
      )
      .where(whereClause)
      .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(timeEntries)
      .where(whereClause),
  ]);

  return {
    data: rows.map((r) => ({
      id: r.entry.id,
      tenantId: r.entry.tenantId,
      clientId: r.entry.clientId,
      clientName: r.clientName,
      ticketId: r.entry.ticketId,
      ticketReference: r.ticketReference,
      ticketSubject: r.ticketSubject,
      technicianId: r.entry.technicianId,
      technicianName: r.technicianName,
      contractId: r.entry.contractId,
      workDate: r.entry.workDate,
      durationMinutes: r.entry.durationMinutes,
      description: r.entry.description,
      billable: r.entry.billable,
      contractEligible: r.entry.contractEligible,
      approvalStatus: r.entry.approvalStatus,
      createdAt: r.entry.createdAt.toISOString(),
      updatedAt: r.entry.updatedAt.toISOString(),
    })),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function createTimeEntry(
  auth: AuthContext,
  ticketId: string,
  input: {
    workDate: string;
    durationMinutes: number;
    description: string;
    billable: boolean;
    contractEligible: boolean;
  },
) {
  const created = await db.transaction(async (tx) => {
    const ticket = await assertTicketAccess(tx, auth, ticketId);
    if (!canTechnicianLogTime(auth.role, auth.userId, ticket.assigneeId)) {
      throw forbidden('Technicians can only log time on tickets assigned to them');
    }
    if (ticket.status === 'CLOSED') {
      throw conflict('TICKET_CLOSED', 'Cannot log time on a closed ticket');
    }

    const contractId = await resolveContractForWorkDate(tx, {
      tenantId: auth.tenantId,
      clientId: ticket.clientId,
      workDate: input.workDate,
      contractEligible: input.contractEligible,
    });

    const [row] = await tx
      .insert(timeEntries)
      .values({
        tenantId: auth.tenantId,
        clientId: ticket.clientId,
        ticketId: ticket.id,
        technicianId: auth.userId,
        contractId,
        workDate: input.workDate,
        durationMinutes: input.durationMinutes,
        description: input.description.trim(),
        billable: input.billable,
        contractEligible: input.contractEligible,
        approvalStatus: 'AUTO_APPROVED',
      })
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'TIME_ENTRY_CREATED',
      entityType: 'TIME_ENTRY',
      entityId: row!.id,
      metadata: {
        ticketId: ticket.id,
        durationMinutes: row!.durationMinutes,
        contractId,
        billable: row!.billable,
        contractEligible: row!.contractEligible,
      },
    });

    if (contractId) {
      await checkAndNotifyContractThreshold(tx, {
        tenantId: auth.tenantId,
        contractId,
        workDate: input.workDate,
      });
    }

    return { row: row!, ticket };
  });

  return {
    id: created.row.id,
    tenantId: created.row.tenantId,
    clientId: created.row.clientId,
    ticketId: created.row.ticketId,
    ticketReference: created.ticket.reference,
    technicianId: created.row.technicianId,
    technicianName: auth.userName,
    contractId: created.row.contractId,
    workDate: created.row.workDate,
    durationMinutes: created.row.durationMinutes,
    description: created.row.description,
    billable: created.row.billable,
    contractEligible: created.row.contractEligible,
    approvalStatus: created.row.approvalStatus,
    createdAt: created.row.createdAt.toISOString(),
    updatedAt: created.row.updatedAt.toISOString(),
  };
}

export async function updateTimeEntry(
  auth: AuthContext,
  timeEntryId: string,
  input: {
    workDate?: string;
    durationMinutes?: number;
    description?: string;
    billable?: boolean;
    contractEligible?: boolean;
  },
) {
  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(timeEntries)
      .where(and(eq(timeEntries.id, timeEntryId), eq(timeEntries.tenantId, auth.tenantId)))
      .limit(1);

    if (!existing) {
      throw notFound('Time entry not found');
    }

    if (!isOwnerOrManager(auth.role) && existing.technicianId !== auth.userId) {
      throw forbidden('Technicians can only edit their own time entries');
    }

    const [ticket] = await tx
      .select()
      .from(tickets)
      .where(and(eq(tickets.id, existing.ticketId), eq(tickets.tenantId, auth.tenantId)))
      .limit(1);

    if (!ticket || ticket.status === 'CLOSED') {
      throw conflict('TICKET_CLOSED', 'Cannot modify time entries on a closed ticket');
    }

    const nextWorkDate = input.workDate ?? existing.workDate;
    const nextContractEligible = input.contractEligible ?? existing.contractEligible;
    const nextContractId = await resolveContractForWorkDate(tx, {
      tenantId: auth.tenantId,
      clientId: existing.clientId,
      workDate: nextWorkDate,
      contractEligible: nextContractEligible,
    });

    const [row] = await tx
      .update(timeEntries)
      .set({
        workDate: nextWorkDate,
        durationMinutes: input.durationMinutes ?? existing.durationMinutes,
        description: input.description?.trim() ?? existing.description,
        billable: input.billable ?? existing.billable,
        contractEligible: nextContractEligible,
        contractId: nextContractId,
        updatedAt: new Date(),
      })
      .where(and(eq(timeEntries.id, timeEntryId), eq(timeEntries.tenantId, auth.tenantId)))
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'TIME_ENTRY_UPDATED',
      entityType: 'TIME_ENTRY',
      entityId: timeEntryId,
      metadata: {
        previousMinutes: existing.durationMinutes,
        nextMinutes: row!.durationMinutes,
      },
    });

    if (nextContractId) {
      await checkAndNotifyContractThreshold(tx, {
        tenantId: auth.tenantId,
        contractId: nextContractId,
        workDate: nextWorkDate,
      });
    }

    return row!;
  });

  return {
    id: updated.id,
    tenantId: updated.tenantId,
    clientId: updated.clientId,
    ticketId: updated.ticketId,
    technicianId: updated.technicianId,
    contractId: updated.contractId,
    workDate: updated.workDate,
    durationMinutes: updated.durationMinutes,
    description: updated.description,
    billable: updated.billable,
    contractEligible: updated.contractEligible,
    approvalStatus: updated.approvalStatus,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}
