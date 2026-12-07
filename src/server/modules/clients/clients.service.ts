import { and, asc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { assets, clientContacts, clients, serviceContracts, tickets } from '../../../db/schema.ts';
import type { ClientStatus } from '../../../shared/enums.ts';
import { conflict, notFound } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import { isClientPortalUser, type AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent } from '../audit/audit.service.ts';

function serializeClient(c: typeof clients.$inferSelect, includeInternalNote: boolean) {
  return {
    id: c.id,
    tenantId: c.tenantId,
    name: c.name,
    contactEmail: c.contactEmail,
    contactPhone: c.contactPhone,
    address: c.address,
    ...(includeInternalNote ? { internalNote: c.internalNote } : {}),
    status: c.status,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function serializeContact(c: typeof clientContacts.$inferSelect) {
  return {
    id: c.id,
    tenantId: c.tenantId,
    clientId: c.clientId,
    name: c.name,
    email: c.email,
    phone: c.phone,
    jobTitle: c.jobTitle,
    isPrimary: c.isPrimary,
    isActive: c.isActive,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export async function listClients(
  auth: AuthContext,
  query: { page: number; pageSize: number; status?: ClientStatus; search?: string },
) {
  const conditions: SQL[] = [eq(clients.tenantId, auth.tenantId)];
  if (query.status) conditions.push(eq(clients.status, query.status));
  if (query.search) {
    conditions.push(ilike(clients.name, `%${query.search}%`));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select()
      .from(clients)
      .where(whereClause)
      .orderBy(asc(clients.name))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(clients)
      .where(whereClause),
  ]);

  return {
    data: rows.map((c) => serializeClient(c, true)),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function getClientById(auth: AuthContext, clientId: string) {
  if (isClientPortalUser(auth.role) && auth.clientId !== clientId) {
    throw notFound('Client organization not found');
  }

  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);

  if (!client) {
    throw notFound('Client organization not found');
  }

  const [ticketStats, assetStats, activeContractRows] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        open: sql<number>`count(*) filter (where ${tickets.status} not in ('RESOLVED', 'CLOSED'))::int`,
      })
      .from(tickets)
      .where(and(eq(tickets.tenantId, auth.tenantId), eq(tickets.clientId, clientId))),
    db
      .select({
        total: sql<number>`count(*) filter (where ${assets.status} != 'RETIRED')::int`,
      })
      .from(assets)
      .where(and(eq(assets.tenantId, auth.tenantId), eq(assets.clientId, clientId))),
    db
      .select()
      .from(serviceContracts)
      .where(
        and(
          eq(serviceContracts.tenantId, auth.tenantId),
          eq(serviceContracts.clientId, clientId),
          eq(serviceContracts.status, 'ACTIVE'),
        ),
      )
      .limit(1),
  ]);

  const activeContract = activeContractRows[0];
  const includeInternal = !isClientPortalUser(auth.role);

  return {
    ...serializeClient(client, includeInternal),
    summary: {
      totalTickets: ticketStats[0]?.total ?? 0,
      openTickets: ticketStats[0]?.open ?? 0,
      activeAssets: assetStats[0]?.total ?? 0,
      activeContract: activeContract
        ? {
            id: activeContract.id,
            name: activeContract.name,
            includedMinutes: activeContract.includedMinutes,
            warningThresholdPercent: activeContract.warningThresholdPercent,
            startDate: activeContract.startDate,
            endDate: activeContract.endDate,
          }
        : null,
    },
  };
}

export async function createClient(
  auth: AuthContext,
  input: {
    name: string;
    contactEmail?: string | null;
    contactPhone?: string | null;
    address?: string | null;
    internalNote?: string | null;
  },
) {
  const nameLower = input.name.trim().toLowerCase();
  const [existing] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.tenantId, auth.tenantId), sql`LOWER(${clients.name}) = ${nameLower}`))
    .limit(1);

  if (existing) {
    throw conflict('DUPLICATE_CLIENT_NAME', 'A client with this name already exists');
  }

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(clients)
      .values({
        tenantId: auth.tenantId,
        name: input.name.trim(),
        contactEmail: input.contactEmail?.trim().toLowerCase() ?? null,
        contactPhone: input.contactPhone?.trim() ?? null,
        address: input.address?.trim() ?? null,
        internalNote: input.internalNote?.trim() ?? null,
        status: 'ACTIVE',
      })
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'CLIENT_CREATED',
      entityType: 'CLIENT',
      entityId: row!.id,
      metadata: { name: row!.name },
    });

    return row!;
  });

  return serializeClient(created, true);
}

export async function updateClient(
  auth: AuthContext,
  clientId: string,
  input: {
    name?: string;
    contactEmail?: string | null;
    contactPhone?: string | null;
    address?: string | null;
    internalNote?: string | null;
    status?: ClientStatus;
  },
) {
  const [existing] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);

  if (!existing) {
    throw notFound('Client organization not found');
  }

  if (input.name && input.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
    const [dup] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(
        and(
          eq(clients.tenantId, auth.tenantId),
          sql`LOWER(${clients.name}) = ${input.name.trim().toLowerCase()}`,
        ),
      )
      .limit(1);
    if (dup) {
      throw conflict('DUPLICATE_CLIENT_NAME', 'A client with this name already exists');
    }
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(clients)
      .set({
        name: input.name?.trim() ?? existing.name,
        contactEmail:
          input.contactEmail !== undefined
            ? (input.contactEmail?.trim().toLowerCase() ?? null)
            : existing.contactEmail,
        contactPhone:
          input.contactPhone !== undefined
            ? (input.contactPhone?.trim() ?? null)
            : existing.contactPhone,
        address: input.address !== undefined ? (input.address?.trim() ?? null) : existing.address,
        internalNote:
          input.internalNote !== undefined
            ? (input.internalNote?.trim() ?? null)
            : existing.internalNote,
        status: input.status ?? (existing.status as ClientStatus),
        updatedAt: new Date(),
      })
      .where(and(eq(clients.id, clientId), eq(clients.tenantId, auth.tenantId)))
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'CLIENT_UPDATED',
      entityType: 'CLIENT',
      entityId: clientId,
      metadata: { status: row!.status },
    });

    return row!;
  });

  return serializeClient(updated, true);
}

export async function listClientContacts(
  auth: AuthContext,
  clientId: string,
  query: { page: number; pageSize: number; isActive?: boolean },
) {
  if (isClientPortalUser(auth.role) && auth.clientId !== clientId) {
    throw notFound('Client organization not found');
  }

  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);
  if (!client) {
    throw notFound('Client organization not found');
  }

  const conditions: SQL[] = [
    eq(clientContacts.tenantId, auth.tenantId),
    eq(clientContacts.clientId, clientId),
  ];
  if (query.isActive !== undefined) {
    conditions.push(eq(clientContacts.isActive, query.isActive));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select()
      .from(clientContacts)
      .where(whereClause)
      .orderBy(asc(clientContacts.name))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(clientContacts)
      .where(whereClause),
  ]);

  return {
    data: rows.map(serializeContact),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function createClientContact(
  auth: AuthContext,
  clientId: string,
  input: {
    name: string;
    email?: string | null;
    phone?: string | null;
    jobTitle?: string | null;
    isPrimary?: boolean;
  },
) {
  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);
  if (!client) {
    throw notFound('Client organization not found');
  }

  const [row] = await db
    .insert(clientContacts)
    .values({
      tenantId: auth.tenantId,
      clientId,
      name: input.name.trim(),
      email: input.email?.trim().toLowerCase() ?? null,
      phone: input.phone?.trim() ?? null,
      jobTitle: input.jobTitle?.trim() ?? null,
      isPrimary: input.isPrimary ?? false,
      isActive: true,
    })
    .returning();

  return serializeContact(row!);
}

export async function updateClientContact(
  auth: AuthContext,
  clientId: string,
  contactId: string,
  input: {
    name?: string;
    email?: string | null;
    phone?: string | null;
    jobTitle?: string | null;
    isPrimary?: boolean;
    isActive?: boolean;
  },
) {
  const [existing] = await db
    .select()
    .from(clientContacts)
    .where(
      and(
        eq(clientContacts.id, contactId),
        eq(clientContacts.clientId, clientId),
        eq(clientContacts.tenantId, auth.tenantId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw notFound('Client contact not found');
  }

  const [row] = await db
    .update(clientContacts)
    .set({
      name: input.name?.trim() ?? existing.name,
      email:
        input.email !== undefined
          ? (input.email?.trim().toLowerCase() ?? null)
          : existing.email,
      phone: input.phone !== undefined ? (input.phone?.trim() ?? null) : existing.phone,
      jobTitle: input.jobTitle !== undefined ? (input.jobTitle?.trim() ?? null) : existing.jobTitle,
      isPrimary: input.isPrimary ?? existing.isPrimary,
      isActive: input.isActive ?? existing.isActive,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(clientContacts.id, contactId),
        eq(clientContacts.clientId, clientId),
        eq(clientContacts.tenantId, auth.tenantId),
      ),
    )
    .returning();

  return serializeContact(row!);
}
