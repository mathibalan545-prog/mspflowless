import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import {
  clientContacts,
  clients,
  serviceContracts,
  tenants,
  ticketComments,
  ticketHistory,
  tickets,
  timeEntries,
  users,
} from '../../../db/schema.ts';
import type {
  CommentVisibility,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../../../shared/enums.ts';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import {
  canRoleExecuteTransition,
  isAllowedTicketTransition,
  isClientPortalUser,
  isMspStaff,
  type AuthContext,
} from '../../lib/permissions.ts';
import { recordAuditEvent, type DbTx } from '../audit/audit.service.ts';
import { createNotification } from '../notifications/notifications.service.ts';
import {
  computeSlaDeadlines,
  computeTicketSlaState,
  getSlaTargetForPriority,
} from '../sla/sla.service.ts';

export async function assertTicketAccess(
  tx: DbTx | typeof db,
  auth: AuthContext,
  ticketId: string,
) {
  const conditions: SQL[] = [eq(tickets.id, ticketId), eq(tickets.tenantId, auth.tenantId)];

  if (auth.role === 'CLIENT_ADMIN') {
    conditions.push(eq(tickets.clientId, auth.clientId!));
  } else if (auth.role === 'CLIENT_REQUESTER') {
    conditions.push(eq(tickets.clientId, auth.clientId!));
    conditions.push(or(eq(tickets.requesterUserId, auth.userId), eq(tickets.createdById, auth.userId))!);
  }

  const [ticket] = await tx.select().from(tickets).where(and(...conditions)).limit(1);
  if (!ticket) {
    throw notFound('Ticket not found');
  }
  return ticket;
}

async function formatTicketDetail(auth: AuthContext, ticket: typeof tickets.$inferSelect) {
  const [clientRow, assigneeRows, reqUserRows, reqContactRows, timeSumRows] = await Promise.all([
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(and(eq(clients.id, ticket.clientId), eq(clients.tenantId, auth.tenantId)))
      .limit(1),
    ticket.assigneeId
      ? db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(and(eq(users.id, ticket.assigneeId), eq(users.tenantId, auth.tenantId)))
          .limit(1)
      : Promise.resolve([]),
    ticket.requesterUserId
      ? db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(and(eq(users.id, ticket.requesterUserId), eq(users.tenantId, auth.tenantId)))
          .limit(1)
      : Promise.resolve([]),
    ticket.requesterContactId
      ? db
          .select({ id: clientContacts.id, name: clientContacts.name, email: clientContacts.email })
          .from(clientContacts)
          .where(
            and(
              eq(clientContacts.id, ticket.requesterContactId),
              eq(clientContacts.tenantId, auth.tenantId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    isMspStaff(auth.role)
      ? db
          .select({ totalMinutes: sql<number>`coalesce(sum(${timeEntries.durationMinutes}), 0)::int` })
          .from(timeEntries)
          .where(and(eq(timeEntries.ticketId, ticket.id), eq(timeEntries.tenantId, auth.tenantId)))
      : Promise.resolve([]),
  ]);

  const sla = computeTicketSlaState({
    status: ticket.status as TicketStatus,
    createdAt: ticket.createdAt,
    responseDueAt: ticket.responseDueAt,
    resolutionDueAt: ticket.resolutionDueAt,
    firstRespondedAt: ticket.firstRespondedAt,
    resolvedAt: ticket.resolvedAt,
    closedAt: ticket.closedAt,
    slaAtRiskPercent: ticket.slaAtRiskPercent,
  });

  const requester = reqContactRows[0]
    ? { type: 'CONTACT' as const, ...reqContactRows[0] }
    : reqUserRows[0]
      ? { type: 'USER' as const, ...reqUserRows[0] }
      : null;

  return {
    id: ticket.id,
    tenantId: ticket.tenantId,
    clientId: ticket.clientId,
    clientName: clientRow[0]?.name ?? 'Unknown Client',
    contractId: ticket.contractId,
    reference: ticket.reference,
    subject: ticket.subject,
    description: ticket.description,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    resolutionSummary: ticket.resolutionSummary,
    assignee: assigneeRows[0] ?? null,
    requester,
    sla: {
      ...sla,
      responseMinutesTarget: ticket.slaResponseMinutes,
      resolutionMinutesTarget: ticket.slaResolutionMinutes,
      responseDueAt: ticket.responseDueAt?.toISOString() ?? null,
      resolutionDueAt: ticket.resolutionDueAt?.toISOString() ?? null,
      firstRespondedAt: ticket.firstRespondedAt?.toISOString() ?? null,
      resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
      closedAt: ticket.closedAt?.toISOString() ?? null,
    },
    ...(isMspStaff(auth.role) ? { totalLoggedMinutes: timeSumRows[0]?.totalMinutes ?? 0 } : {}),
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
  };
}

export async function listTickets(
  auth: AuthContext,
  query: {
    page: number;
    pageSize: number;
    search?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
    category?: TicketCategory;
    clientId?: string;
    assigneeId?: string;
    from?: string;
    to?: string;
  },
) {
  const conditions: SQL[] = [eq(tickets.tenantId, auth.tenantId)];

  if (auth.role === 'CLIENT_ADMIN') {
    conditions.push(eq(tickets.clientId, auth.clientId!));
  } else if (auth.role === 'CLIENT_REQUESTER') {
    conditions.push(eq(tickets.clientId, auth.clientId!));
    conditions.push(or(eq(tickets.requesterUserId, auth.userId), eq(tickets.createdById, auth.userId))!);
  } else if (query.clientId) {
    conditions.push(eq(tickets.clientId, query.clientId));
  }

  if (query.status) conditions.push(eq(tickets.status, query.status));
  if (query.priority) conditions.push(eq(tickets.priority, query.priority));
  if (query.category) conditions.push(eq(tickets.category, query.category));

  if (query.assigneeId === 'unassigned') {
    conditions.push(sql`${tickets.assigneeId} IS NULL`);
  } else if (query.assigneeId) {
    conditions.push(eq(tickets.assigneeId, query.assigneeId));
  }

  if (query.from) conditions.push(gte(tickets.createdAt, new Date(`${query.from}T00:00:00.000Z`)));
  if (query.to) conditions.push(lte(tickets.createdAt, new Date(`${query.to}T23:59:59.999Z`)));

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(or(ilike(tickets.reference, pattern), ilike(tickets.subject, pattern))!);
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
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
      .where(whereClause)
      .orderBy(desc(tickets.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(tickets)
      .where(whereClause),
  ]);

  const now = new Date();
  return {
    data: rows.map((r) => {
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
        category: r.ticket.category,
        priority: r.ticket.priority,
        status: r.ticket.status,
        clientId: r.ticket.clientId,
        clientName: r.clientName,
        assigneeId: r.ticket.assigneeId,
        assigneeName: r.assigneeName,
        slaState: sla.slaState,
        responseDueAt: r.ticket.responseDueAt?.toISOString() ?? null,
        resolutionDueAt: r.ticket.resolutionDueAt?.toISOString() ?? null,
        createdAt: r.ticket.createdAt.toISOString(),
        updatedAt: r.ticket.updatedAt.toISOString(),
      };
    }),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function getTicketById(auth: AuthContext, ticketId: string) {
  const ticket = await assertTicketAccess(db, auth, ticketId);
  return formatTicketDetail(auth, ticket);
}

export async function createTicket(
  auth: AuthContext,
  input: {
    clientId?: string;
    subject: string;
    description: string;
    category: TicketCategory;
    priority: TicketPriority;
    requesterUserId?: string;
    requesterContactId?: string;
  },
) {
  const isClient = isClientPortalUser(auth.role);
  if (isClient) {
    if (input.clientId && input.clientId !== auth.clientId) {
      throw forbidden('Client users can only create tickets for their own organization');
    }
    if (input.requesterContactId || (input.requesterUserId && input.requesterUserId !== auth.userId)) {
      throw forbidden('Client users cannot impersonate another requester');
    }
  }

  const targetClientId = isClient ? auth.clientId! : input.clientId;
  if (!targetClientId) {
    throw badRequest('clientId is required', { clientId: ['Select a client organization'] });
  }

  const created = await db.transaction(async (tx) => {
    const [client] = await tx
      .select()
      .from(clients)
      .where(and(eq(clients.id, targetClientId), eq(clients.tenantId, auth.tenantId)))
      .limit(1);

    if (!client) {
      throw notFound('Client organization not found');
    }
    if (client.status !== 'ACTIVE') {
      throw unprocessable('Cannot create a ticket for an inactive client');
    }

    let resolvedRequesterUserId: string | null = null;
    let resolvedRequesterContactId: string | null = null;

    if (isClient) {
      resolvedRequesterUserId = auth.userId;
    } else if (input.requesterContactId) {
      const [contact] = await tx
        .select()
        .from(clientContacts)
        .where(
          and(
            eq(clientContacts.id, input.requesterContactId),
            eq(clientContacts.clientId, targetClientId),
            eq(clientContacts.tenantId, auth.tenantId),
            eq(clientContacts.isActive, true),
          ),
        )
        .limit(1);
      if (!contact) {
        throw notFound('Client contact not found for this client');
      }
      resolvedRequesterContactId = contact.id;
    } else if (input.requesterUserId) {
      const [reqUser] = await tx
        .select()
        .from(users)
        .where(
          and(
            eq(users.id, input.requesterUserId),
            eq(users.tenantId, auth.tenantId),
            eq(users.status, 'ACTIVE'),
          ),
        )
        .limit(1);
      if (!reqUser) {
        throw notFound('Requester user not found');
      }
      if (reqUser.clientId && reqUser.clientId !== targetClientId) {
        throw unprocessable('Requester user belongs to a different client');
      }
      resolvedRequesterUserId = reqUser.id;
    } else {
      resolvedRequesterUserId = auth.userId;
    }

    const [activeContract] = await tx
      .select({ id: serviceContracts.id })
      .from(serviceContracts)
      .where(
        and(
          eq(serviceContracts.tenantId, auth.tenantId),
          eq(serviceContracts.clientId, targetClientId),
          eq(serviceContracts.status, 'ACTIVE'),
        ),
      )
      .limit(1);

    const [seqRow] = await tx
      .update(tenants)
      .set({
        ticketSequence: sql`${tenants.ticketSequence} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, auth.tenantId))
      .returning({
        seq: tenants.ticketSequence,
        prefix: tenants.ticketPrefix,
      });

    const reference = `${seqRow!.prefix}-${String(seqRow!.seq).padStart(4, '0')}`;
    const now = new Date();
    const slaTarget = await getSlaTargetForPriority(tx, auth.tenantId, input.priority);
    const { responseDueAt, resolutionDueAt } = computeSlaDeadlines(now, slaTarget);

    const [ticketRow] = await tx
      .insert(tickets)
      .values({
        tenantId: auth.tenantId,
        clientId: targetClientId,
        createdById: auth.userId,
        requesterUserId: resolvedRequesterUserId,
        requesterContactId: resolvedRequesterContactId,
        contractId: activeContract?.id ?? null,
        reference,
        subject: input.subject.trim(),
        description: input.description.trim(),
        category: input.category,
        priority: input.priority,
        status: 'NEW',
        slaResponseMinutes: slaTarget.responseMinutes,
        slaResolutionMinutes: slaTarget.resolutionMinutes,
        slaAtRiskPercent: slaTarget.atRiskPercent,
        responseDueAt,
        resolutionDueAt,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await tx.insert(ticketHistory).values({
      tenantId: auth.tenantId,
      ticketId: ticketRow!.id,
      actorId: auth.userId,
      field: 'status',
      oldValue: null,
      newValue: 'NEW',
    });

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'TICKET_CREATED',
      entityType: 'TICKET',
      entityId: ticketRow!.id,
      metadata: { reference, clientId: targetClientId, priority: input.priority },
    });

    return ticketRow!;
  });

  return formatTicketDetail(auth, created);
}

export async function updateTicket(
  auth: AuthContext,
  ticketId: string,
  input: {
    subject?: string;
    description?: string;
    category?: TicketCategory;
    priority?: TicketPriority;
  },
) {
  const updated = await db.transaction(async (tx) => {
    const ticket = await assertTicketAccess(tx, auth, ticketId);

    if (auth.role === 'TECHNICIAN' && ticket.assigneeId !== auth.userId) {
      throw forbidden('Technicians can only update tickets assigned to them');
    }
    if (ticket.status === 'CLOSED') {
      throw conflict('TICKET_CLOSED', 'Closed tickets must be reopened before editing');
    }

    const nextPriority = input.priority ?? (ticket.priority as TicketPriority);
    let slaFields: Partial<typeof tickets.$inferInsert> = {};

    if (input.priority && input.priority !== ticket.priority) {
      const target = await getSlaTargetForPriority(tx, auth.tenantId, input.priority);
      const { responseDueAt, resolutionDueAt } = computeSlaDeadlines(ticket.createdAt, target);
      slaFields = {
        slaResponseMinutes: target.responseMinutes,
        slaResolutionMinutes: target.resolutionMinutes,
        slaAtRiskPercent: target.atRiskPercent,
        responseDueAt,
        resolutionDueAt,
      };
      await tx.insert(ticketHistory).values({
        tenantId: auth.tenantId,
        ticketId: ticket.id,
        actorId: auth.userId,
        field: 'priority',
        oldValue: ticket.priority,
        newValue: input.priority,
      });
    }

    const [row] = await tx
      .update(tickets)
      .set({
        subject: input.subject?.trim() ?? ticket.subject,
        description: input.description?.trim() ?? ticket.description,
        category: input.category ?? ticket.category,
        priority: nextPriority,
        ...slaFields,
        updatedAt: new Date(),
      })
      .where(and(eq(tickets.id, ticket.id), eq(tickets.tenantId, auth.tenantId)))
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'TICKET_UPDATED',
      entityType: 'TICKET',
      entityId: ticket.id,
      metadata: { fields: Object.keys(input) },
    });

    return row!;
  });

  return formatTicketDetail(auth, updated);
}

export async function assignTicket(
  auth: AuthContext,
  ticketId: string,
  assigneeId: string | null,
) {
  const updated = await db.transaction(async (tx) => {
    const ticket = await assertTicketAccess(tx, auth, ticketId);

    if (assigneeId) {
      const [assignee] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, assigneeId), eq(users.tenantId, auth.tenantId)))
        .limit(1);

      if (!assignee) {
        throw notFound('Assignee user not found');
      }
      if (assignee.status !== 'ACTIVE' || !isMspStaff(assignee.role as AuthContext['role'])) {
        throw unprocessable('Assignee must be an active MSP staff member');
      }
    }

    const shouldMoveToOpen = Boolean(assigneeId) && ticket.status === 'NEW';
    const nextStatus: TicketStatus = shouldMoveToOpen ? 'OPEN' : (ticket.status as TicketStatus);

    const [row] = await tx
      .update(tickets)
      .set({
        assigneeId,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(tickets.id, ticket.id), eq(tickets.tenantId, auth.tenantId)))
      .returning();

    if (ticket.assigneeId !== assigneeId) {
      await tx.insert(ticketHistory).values({
        tenantId: auth.tenantId,
        ticketId: ticket.id,
        actorId: auth.userId,
        field: 'assigneeId',
        oldValue: ticket.assigneeId,
        newValue: assigneeId,
      });
    }

    if (shouldMoveToOpen) {
      await tx.insert(ticketHistory).values({
        tenantId: auth.tenantId,
        ticketId: ticket.id,
        actorId: auth.userId,
        field: 'status',
        oldValue: 'NEW',
        newValue: 'OPEN',
      });
    }

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'TICKET_ASSIGNED',
      entityType: 'TICKET',
      entityId: ticket.id,
      metadata: { previousAssigneeId: ticket.assigneeId, assigneeId },
    });

    if (assigneeId && assigneeId !== auth.userId) {
      await createNotification(tx, {
        tenantId: auth.tenantId,
        userId: assigneeId,
        type: 'TICKET_ASSIGNED',
        title: `Ticket assigned: ${ticket.reference}`,
        message: `You were assigned to "${ticket.subject}" (${ticket.priority}).`,
        entityType: 'TICKET',
        entityId: ticket.id,
      });
    }

    return row!;
  });

  return formatTicketDetail(auth, updated);
}

export async function transitionTicketStatus(
  auth: AuthContext,
  ticketId: string,
  input: { status: TicketStatus; resolutionSummary?: string },
) {
  const updated = await db.transaction(async (tx) => {
    const ticket = await assertTicketAccess(tx, auth, ticketId);
    const currentStatus = ticket.status as TicketStatus;

    if (!isAllowedTicketTransition(currentStatus, input.status)) {
      throw conflict(
        'INVALID_STATUS_TRANSITION',
        `Cannot transition ticket from ${currentStatus} to ${input.status}`,
      );
    }

    const perm = canRoleExecuteTransition(auth, ticket.assigneeId, currentStatus, input.status);
    if (!perm.allowed) {
      throw forbidden(perm.reason);
    }

    if (input.status === 'RESOLVED') {
      const summary = input.resolutionSummary?.trim() || ticket.resolutionSummary?.trim();
      if (!summary) {
        throw unprocessable('resolutionSummary is required when resolving a ticket', {
          resolutionSummary: ['Provide a resolution summary before resolving'],
        });
      }
    }

    const now = new Date();
    const isReopening =
      (currentStatus === 'RESOLVED' || currentStatus === 'CLOSED') &&
      (input.status === 'OPEN' || input.status === 'IN_PROGRESS');

    const [row] = await tx
      .update(tickets)
      .set({
        status: input.status,
        resolutionSummary:
          input.resolutionSummary !== undefined
            ? input.resolutionSummary.trim()
            : ticket.resolutionSummary,
        resolvedAt:
          input.status === 'RESOLVED'
            ? now
            : isReopening
              ? null
              : ticket.resolvedAt,
        closedAt:
          input.status === 'CLOSED'
            ? now
            : isReopening
              ? null
              : ticket.closedAt,
        updatedAt: now,
      })
      .where(and(eq(tickets.id, ticket.id), eq(tickets.tenantId, auth.tenantId)))
      .returning();

    await tx.insert(ticketHistory).values({
      tenantId: auth.tenantId,
      ticketId: ticket.id,
      actorId: auth.userId,
      field: 'status',
      oldValue: currentStatus,
      newValue: input.status,
    });

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: isReopening ? 'TICKET_REOPENED' : 'TICKET_STATUS_CHANGED',
      entityType: 'TICKET',
      entityId: ticket.id,
      metadata: { from: currentStatus, to: input.status },
    });

    const recipientIds = new Set<string>();
    if (ticket.requesterUserId && ticket.requesterUserId !== auth.userId) {
      recipientIds.add(ticket.requesterUserId);
    }
    if (ticket.assigneeId && ticket.assigneeId !== auth.userId) {
      recipientIds.add(ticket.assigneeId);
    }
    for (const userId of recipientIds) {
      await createNotification(tx, {
        tenantId: auth.tenantId,
        userId,
        type: 'TICKET_STATUS_CHANGED',
        title: `${ticket.reference} updated to ${input.status}`,
        message: `Ticket "${ticket.subject}" changed from ${currentStatus} to ${input.status}.`,
        entityType: 'TICKET',
        entityId: ticket.id,
      });
    }

    return row!;
  });

  return formatTicketDetail(auth, updated);
}

export async function listTicketComments(
  auth: AuthContext,
  ticketId: string,
  query: { page: number; pageSize: number },
) {
  await assertTicketAccess(db, auth, ticketId);

  const conditions: SQL[] = [
    eq(ticketComments.tenantId, auth.tenantId),
    eq(ticketComments.ticketId, ticketId),
  ];
  if (isClientPortalUser(auth.role)) {
    conditions.push(eq(ticketComments.visibility, 'PUBLIC'));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select({
        comment: ticketComments,
        authorName: users.name,
        authorRole: users.role,
      })
      .from(ticketComments)
      .innerJoin(
        users,
        and(eq(ticketComments.authorId, users.id), eq(ticketComments.tenantId, users.tenantId)),
      )
      .where(whereClause)
      .orderBy(asc(ticketComments.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(ticketComments)
      .where(whereClause),
  ]);

  return {
    data: rows.map((r) => ({
      id: r.comment.id,
      ticketId: r.comment.ticketId,
      body: r.comment.body,
      visibility: r.comment.visibility,
      author: {
        id: r.comment.authorId,
        name: r.authorName,
        role: r.authorRole,
      },
      createdAt: r.comment.createdAt.toISOString(),
    })),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function addTicketComment(
  auth: AuthContext,
  ticketId: string,
  input: { body: string; visibility: CommentVisibility },
) {
  if (isClientPortalUser(auth.role) && input.visibility === 'INTERNAL') {
    throw forbidden('Client users cannot create internal notes');
  }

  const created = await db.transaction(async (tx) => {
    const ticket = await assertTicketAccess(tx, auth, ticketId);
    const now = new Date();

    const [comment] = await tx
      .insert(ticketComments)
      .values({
        tenantId: auth.tenantId,
        ticketId: ticket.id,
        authorId: auth.userId,
        body: input.body.trim(),
        visibility: input.visibility,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    // First response rule (Decision A.12): first client-visible staff comment stamps firstRespondedAt
    if (isMspStaff(auth.role) && input.visibility === 'PUBLIC' && !ticket.firstRespondedAt) {
      await tx
        .update(tickets)
        .set({ firstRespondedAt: now, updatedAt: now })
        .where(and(eq(tickets.id, ticket.id), eq(tickets.tenantId, auth.tenantId)));
    }

    return comment!;
  });

  return {
    id: created.id,
    ticketId: created.ticketId,
    body: created.body,
    visibility: created.visibility,
    author: {
      id: auth.userId,
      name: auth.userName,
      role: auth.role,
    },
    createdAt: created.createdAt.toISOString(),
  };
}

export async function listTicketHistory(
  auth: AuthContext,
  ticketId: string,
  query: { page: number; pageSize: number },
) {
  await assertTicketAccess(db, auth, ticketId);

  const whereClause = and(
    eq(ticketHistory.tenantId, auth.tenantId),
    eq(ticketHistory.ticketId, ticketId),
  );
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select({
        history: ticketHistory,
        actorName: users.name,
        actorRole: users.role,
      })
      .from(ticketHistory)
      .innerJoin(
        users,
        and(eq(ticketHistory.actorId, users.id), eq(ticketHistory.tenantId, users.tenantId)),
      )
      .where(whereClause)
      .orderBy(asc(ticketHistory.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(ticketHistory)
      .where(whereClause),
  ]);

  return {
    data: rows.map((r) => ({
      id: r.history.id,
      ticketId: r.history.ticketId,
      field: r.history.field,
      oldValue: r.history.oldValue,
      newValue: r.history.newValue,
      actor: {
        id: r.history.actorId,
        name: r.actorName,
        role: r.actorRole,
      },
      createdAt: r.history.createdAt.toISOString(),
    })),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}
