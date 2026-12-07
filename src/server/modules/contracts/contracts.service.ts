import { and, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import {
  clients,
  serviceContracts,
  tickets,
  timeEntries,
  users,
} from '../../../db/schema.ts';
import type { ContractStatus } from '../../../shared/enums.ts';
import { conflict, notFound, unprocessable } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import { isClientPortalUser, type AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent, type DbTx } from '../audit/audit.service.ts';
import { createNotification } from '../notifications/notifications.service.ts';

export function getMonthBounds(period?: string): {
  period: string;
  periodStart: string;
  periodEnd: string;
} {
  const targetPeriod = period ?? new Date().toISOString().slice(0, 7);
  const [yearStr, monthStr] = targetPeriod.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    period: targetPeriod,
    periodStart: `${targetPeriod}-01`,
    periodEnd: `${targetPeriod}-${String(lastDay).padStart(2, '0')}`,
  };
}

export async function calculateContractUsage(
  tx: DbTx | typeof db,
  params: {
    tenantId: string;
    contract: typeof serviceContracts.$inferSelect;
    period?: string;
    includeEntries?: boolean;
    clientSafeProjection?: boolean;
  },
) {
  const { period, periodStart, periodEnd } = getMonthBounds(params.period);

  const [sumRow] = await tx
    .select({
      consumedMinutes: sql<number>`coalesce(sum(${timeEntries.durationMinutes}), 0)::int`,
    })
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.tenantId, params.tenantId),
        eq(timeEntries.contractId, params.contract.id),
        eq(timeEntries.contractEligible, true),
        eq(timeEntries.approvalStatus, 'AUTO_APPROVED'),
        gte(timeEntries.workDate, periodStart),
        lte(timeEntries.workDate, periodEnd),
      ),
    );

  const consumedMinutes = sumRow?.consumedMinutes ?? 0;
  const includedMinutes = params.contract.includedMinutes;
  const remainingMinutes = Math.max(0, includedMinutes - consumedMinutes);
  const overageMinutes = Math.max(0, consumedMinutes - includedMinutes);
  const usagePercent =
    includedMinutes > 0 ? Math.round((consumedMinutes / includedMinutes) * 1000) / 10 : 0;
  const isWarningTriggered = usagePercent >= params.contract.warningThresholdPercent;
  const isOverLimit = consumedMinutes > includedMinutes;

  let contributingEntries: Array<Record<string, unknown>> | undefined;
  if (params.includeEntries) {
    const entries = await tx
      .select({
        id: timeEntries.id,
        workDate: timeEntries.workDate,
        durationMinutes: timeEntries.durationMinutes,
        description: timeEntries.description,
        billable: timeEntries.billable,
        ticketId: tickets.id,
        ticketReference: tickets.reference,
        ticketSubject: tickets.subject,
        technicianId: users.id,
        technicianName: users.name,
      })
      .from(timeEntries)
      .innerJoin(
        tickets,
        and(eq(timeEntries.ticketId, tickets.id), eq(timeEntries.tenantId, tickets.tenantId)),
      )
      .innerJoin(
        users,
        and(eq(timeEntries.technicianId, users.id), eq(timeEntries.tenantId, users.tenantId)),
      )
      .where(
        and(
          eq(timeEntries.tenantId, params.tenantId),
          eq(timeEntries.contractId, params.contract.id),
          eq(timeEntries.contractEligible, true),
          eq(timeEntries.approvalStatus, 'AUTO_APPROVED'),
          gte(timeEntries.workDate, periodStart),
          lte(timeEntries.workDate, periodEnd),
        ),
      )
      .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt));

    contributingEntries = entries.map((e) =>
      params.clientSafeProjection
        ? {
            id: e.id,
            workDate: e.workDate,
            durationMinutes: e.durationMinutes,
            ticketId: e.ticketId,
            ticketReference: e.ticketReference,
            ticketSubject: e.ticketSubject,
          }
        : {
            id: e.id,
            workDate: e.workDate,
            durationMinutes: e.durationMinutes,
            description: e.description,
            billable: e.billable,
            ticketId: e.ticketId,
            ticketReference: e.ticketReference,
            ticketSubject: e.ticketSubject,
            technicianId: e.technicianId,
            technicianName: e.technicianName,
          },
    );
  }

  return {
    contractId: params.contract.id,
    period,
    periodStart,
    periodEnd,
    includedMinutes,
    consumedMinutes,
    remainingMinutes,
    overageMinutes,
    usagePercent,
    warningThresholdPercent: params.contract.warningThresholdPercent,
    isWarningTriggered,
    isOverLimit,
    ...(contributingEntries ? { contributingEntries } : {}),
  };
}

export async function checkAndNotifyContractThreshold(
  tx: DbTx,
  params: {
    tenantId: string;
    contractId: string;
    workDate: string;
  },
) {
  const [contract] = await tx
    .select()
    .from(serviceContracts)
    .where(and(eq(serviceContracts.id, params.contractId), eq(serviceContracts.tenantId, params.tenantId)))
    .limit(1);

  if (!contract) return;

  const period = params.workDate.slice(0, 7);
  const usage = await calculateContractUsage(tx, {
    tenantId: params.tenantId,
    contract,
    period,
    includeEntries: false,
  });

  if (!usage.isWarningTriggered) return;

  const managers = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.tenantId, params.tenantId),
        eq(users.status, 'ACTIVE'),
        inArray(users.role, ['MSP_OWNER', 'MANAGER']),
      ),
    );

  const [clientRow] = await tx
    .select({ name: clients.name })
    .from(clients)
    .where(and(eq(clients.id, contract.clientId), eq(clients.tenantId, params.tenantId)))
    .limit(1);

  const clientLabel = clientRow?.name ?? 'Client';
  const dedupeKey = `contract-warn:${contract.id}:${period}`;

  for (const mgr of managers) {
    await createNotification(tx, {
      tenantId: params.tenantId,
      userId: mgr.id,
      type: 'CONTRACT_THRESHOLD_REACHED',
      title: `Contract usage threshold reached (${usage.usagePercent}%)`,
      message: `${clientLabel} — ${contract.name} reached ${usage.usagePercent}% of included hours for ${period}.`,
      entityType: 'CONTRACT',
      entityId: contract.id,
      dedupeKey,
    });
  }
}

export async function listContracts(
  auth: AuthContext,
  query: { page: number; pageSize: number; clientId?: string; status?: ContractStatus },
) {
  const conditions: SQL[] = [eq(serviceContracts.tenantId, auth.tenantId)];
  if (isClientPortalUser(auth.role)) {
    conditions.push(eq(serviceContracts.clientId, auth.clientId!));
  } else if (query.clientId) {
    conditions.push(eq(serviceContracts.clientId, query.clientId));
  }
  if (query.status) {
    conditions.push(eq(serviceContracts.status, query.status));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select({
        contract: serviceContracts,
        clientName: clients.name,
      })
      .from(serviceContracts)
      .innerJoin(
        clients,
        and(eq(serviceContracts.clientId, clients.id), eq(serviceContracts.tenantId, clients.tenantId)),
      )
      .where(whereClause)
      .orderBy(desc(serviceContracts.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(serviceContracts)
      .where(whereClause),
  ]);

  const isClient = isClientPortalUser(auth.role);
  const items = await Promise.all(
    rows.map(async (r) => {
      const usage = await calculateContractUsage(db, {
        tenantId: auth.tenantId,
        contract: r.contract,
      });
      return {
        id: r.contract.id,
        tenantId: r.contract.tenantId,
        clientId: r.contract.clientId,
        clientName: r.clientName,
        name: r.contract.name,
        status: r.contract.status,
        periodType: r.contract.periodType,
        includedMinutes: r.contract.includedMinutes,
        warningThresholdPercent: r.contract.warningThresholdPercent,
        startDate: r.contract.startDate,
        endDate: r.contract.endDate,
        ...(isClient ? {} : { notes: r.contract.notes }),
        currentPeriodUsage: usage,
        createdAt: r.contract.createdAt.toISOString(),
        updatedAt: r.contract.updatedAt.toISOString(),
      };
    }),
  );

  return {
    data: items,
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function getContractById(auth: AuthContext, contractId: string) {
  const conditions: SQL[] = [
    eq(serviceContracts.id, contractId),
    eq(serviceContracts.tenantId, auth.tenantId),
  ];
  if (isClientPortalUser(auth.role)) {
    conditions.push(eq(serviceContracts.clientId, auth.clientId!));
  }

  const [row] = await db
    .select({ contract: serviceContracts, clientName: clients.name })
    .from(serviceContracts)
    .innerJoin(
      clients,
      and(eq(serviceContracts.clientId, clients.id), eq(serviceContracts.tenantId, clients.tenantId)),
    )
    .where(and(...conditions))
    .limit(1);

  if (!row) {
    throw notFound('Service contract not found');
  }

  const isClient = isClientPortalUser(auth.role);
  const usage = await calculateContractUsage(db, {
    tenantId: auth.tenantId,
    contract: row.contract,
    includeEntries: true,
    clientSafeProjection: isClient,
  });

  return {
    id: row.contract.id,
    tenantId: row.contract.tenantId,
    clientId: row.contract.clientId,
    clientName: row.clientName,
    name: row.contract.name,
    status: row.contract.status,
    periodType: row.contract.periodType,
    includedMinutes: row.contract.includedMinutes,
    warningThresholdPercent: row.contract.warningThresholdPercent,
    startDate: row.contract.startDate,
    endDate: row.contract.endDate,
    ...(isClient ? {} : { notes: row.contract.notes }),
    currentPeriodUsage: usage,
    createdAt: row.contract.createdAt.toISOString(),
    updatedAt: row.contract.updatedAt.toISOString(),
  };
}

export async function getContractUsage(auth: AuthContext, contractId: string, period?: string) {
  const conditions: SQL[] = [
    eq(serviceContracts.id, contractId),
    eq(serviceContracts.tenantId, auth.tenantId),
  ];
  if (isClientPortalUser(auth.role)) {
    conditions.push(eq(serviceContracts.clientId, auth.clientId!));
  }

  const [contract] = await db
    .select()
    .from(serviceContracts)
    .where(and(...conditions))
    .limit(1);

  if (!contract) {
    throw notFound('Service contract not found');
  }

  return calculateContractUsage(db, {
    tenantId: auth.tenantId,
    contract,
    period,
    includeEntries: true,
    clientSafeProjection: isClientPortalUser(auth.role),
  });
}

export async function createContract(
  auth: AuthContext,
  input: {
    clientId: string;
    name: string;
    status: 'DRAFT' | 'ACTIVE';
    periodType: 'MONTHLY';
    includedMinutes: number;
    warningThresholdPercent: number;
    startDate: string;
    endDate?: string | null;
    notes?: string | null;
  },
) {
  const [client] = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .where(and(eq(clients.id, input.clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);

  if (!client) {
    throw notFound('Client organization not found');
  }

  if (input.status === 'ACTIVE') {
    const [active] = await db
      .select({ id: serviceContracts.id })
      .from(serviceContracts)
      .where(
        and(
          eq(serviceContracts.tenantId, auth.tenantId),
          eq(serviceContracts.clientId, input.clientId),
          eq(serviceContracts.status, 'ACTIVE'),
        ),
      )
      .limit(1);
    if (active) {
      throw conflict(
        'ACTIVE_CONTRACT_EXISTS',
        'This client already has an active service contract',
      );
    }
  }

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(serviceContracts)
      .values({
        tenantId: auth.tenantId,
        clientId: input.clientId,
        name: input.name.trim(),
        status: input.status,
        periodType: input.periodType,
        includedMinutes: input.includedMinutes,
        warningThresholdPercent: input.warningThresholdPercent,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        notes: input.notes?.trim() ?? null,
      })
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'CONTRACT_CREATED',
      entityType: 'CONTRACT',
      entityId: row!.id,
      metadata: {
        clientId: row!.clientId,
        status: row!.status,
        includedMinutes: row!.includedMinutes,
      },
    });

    return row!;
  });

  const usage = await calculateContractUsage(db, {
    tenantId: auth.tenantId,
    contract: created,
  });

  return {
    id: created.id,
    tenantId: created.tenantId,
    clientId: created.clientId,
    clientName: client.name,
    name: created.name,
    status: created.status,
    periodType: created.periodType,
    includedMinutes: created.includedMinutes,
    warningThresholdPercent: created.warningThresholdPercent,
    startDate: created.startDate,
    endDate: created.endDate,
    notes: created.notes,
    currentPeriodUsage: usage,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateContract(
  auth: AuthContext,
  contractId: string,
  input: {
    name?: string;
    status?: ContractStatus;
    includedMinutes?: number;
    warningThresholdPercent?: number;
    startDate?: string;
    endDate?: string | null;
    notes?: string | null;
  },
) {
  const [existing] = await db
    .select()
    .from(serviceContracts)
    .where(and(eq(serviceContracts.id, contractId), eq(serviceContracts.tenantId, auth.tenantId)))
    .limit(1);

  if (!existing) {
    throw notFound('Service contract not found');
  }

  const nextStart = input.startDate ?? existing.startDate;
  const nextEnd = input.endDate !== undefined ? input.endDate : existing.endDate;
  if (nextEnd && nextEnd < nextStart) {
    throw unprocessable('endDate must be on or after startDate');
  }

  if (input.status === 'ACTIVE' && existing.status !== 'ACTIVE') {
    const [otherActive] = await db
      .select({ id: serviceContracts.id })
      .from(serviceContracts)
      .where(
        and(
          eq(serviceContracts.tenantId, auth.tenantId),
          eq(serviceContracts.clientId, existing.clientId),
          eq(serviceContracts.status, 'ACTIVE'),
        ),
      )
      .limit(1);
    if (otherActive) {
      throw conflict(
        'ACTIVE_CONTRACT_EXISTS',
        'This client already has an active service contract',
      );
    }
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(serviceContracts)
      .set({
        name: input.name?.trim() ?? existing.name,
        status: input.status ?? existing.status,
        includedMinutes: input.includedMinutes ?? existing.includedMinutes,
        warningThresholdPercent:
          input.warningThresholdPercent ?? existing.warningThresholdPercent,
        startDate: nextStart,
        endDate: nextEnd,
        notes: input.notes !== undefined ? (input.notes?.trim() ?? null) : existing.notes,
        updatedAt: new Date(),
      })
      .where(and(eq(serviceContracts.id, contractId), eq(serviceContracts.tenantId, auth.tenantId)))
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'CONTRACT_UPDATED',
      entityType: 'CONTRACT',
      entityId: contractId,
      metadata: {
        previousStatus: existing.status,
        nextStatus: row!.status,
        includedMinutes: row!.includedMinutes,
      },
    });

    return row!;
  });

  return getContractById(auth, updated.id);
}
