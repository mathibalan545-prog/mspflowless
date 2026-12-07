import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { assets, clients } from '../../../db/schema.ts';
import type { AssetStatus } from '../../../shared/enums.ts';
import { notFound } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import { isClientPortalUser, type AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent } from '../audit/audit.service.ts';

function serializeAsset(
  a: typeof assets.$inferSelect,
  clientName: string,
  includeInternalNotes: boolean,
) {
  return {
    id: a.id,
    tenantId: a.tenantId,
    clientId: a.clientId,
    clientName,
    name: a.name,
    assetType: a.assetType,
    manufacturer: a.manufacturer,
    model: a.model,
    serialNumber: a.serialNumber,
    assignedUser: a.assignedUser,
    status: a.status,
    ...(includeInternalNotes ? { notes: a.notes } : {}),
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function listAssets(
  auth: AuthContext,
  query: {
    page: number;
    pageSize: number;
    clientId?: string;
    status?: AssetStatus;
    assetType?: string;
    search?: string;
  },
) {
  const isClient = isClientPortalUser(auth.role);
  const conditions: SQL[] = [eq(assets.tenantId, auth.tenantId)];

  if (isClient) {
    conditions.push(eq(assets.clientId, auth.clientId!));
  } else if (query.clientId) {
    conditions.push(eq(assets.clientId, query.clientId));
  }

  if (query.status) conditions.push(eq(assets.status, query.status));
  if (query.assetType) conditions.push(ilike(assets.assetType, `%${query.assetType}%`));
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(assets.name, pattern),
        ilike(assets.assetType, pattern),
        ilike(assets.serialNumber, pattern),
        ilike(assets.assignedUser, pattern),
      )!,
    );
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select({ asset: assets, clientName: clients.name })
      .from(assets)
      .innerJoin(
        clients,
        and(eq(assets.clientId, clients.id), eq(assets.tenantId, clients.tenantId)),
      )
      .where(whereClause)
      .orderBy(asc(assets.name))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(assets)
      .where(whereClause),
  ]);

  return {
    data: rows.map((r) => serializeAsset(r.asset, r.clientName, !isClient)),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function getAssetById(auth: AuthContext, assetId: string) {
  const isClient = isClientPortalUser(auth.role);
  const conditions: SQL[] = [eq(assets.id, assetId), eq(assets.tenantId, auth.tenantId)];
  if (isClient) {
    conditions.push(eq(assets.clientId, auth.clientId!));
  }

  const [row] = await db
    .select({ asset: assets, clientName: clients.name })
    .from(assets)
    .innerJoin(
      clients,
      and(eq(assets.clientId, clients.id), eq(assets.tenantId, clients.tenantId)),
    )
    .where(and(...conditions))
    .limit(1);

  if (!row) {
    throw notFound('Asset not found');
  }

  return serializeAsset(row.asset, row.clientName, !isClient);
}

export async function createAsset(
  auth: AuthContext,
  input: {
    clientId: string;
    name: string;
    assetType: string;
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    assignedUser?: string | null;
    status: AssetStatus;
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

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(assets)
      .values({
        tenantId: auth.tenantId,
        clientId: input.clientId,
        name: input.name.trim(),
        assetType: input.assetType.trim(),
        manufacturer: input.manufacturer?.trim() ?? null,
        model: input.model?.trim() ?? null,
        serialNumber: input.serialNumber?.trim() ?? null,
        assignedUser: input.assignedUser?.trim() ?? null,
        status: input.status,
        notes: input.notes?.trim() ?? null,
      })
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'ASSET_CREATED',
      entityType: 'ASSET',
      entityId: row!.id,
      metadata: { clientId: input.clientId, assetType: row!.assetType },
    });

    return row!;
  });

  return serializeAsset(created, client.name, true);
}

export async function updateAsset(
  auth: AuthContext,
  assetId: string,
  input: {
    name?: string;
    assetType?: string;
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    assignedUser?: string | null;
    status?: AssetStatus;
    notes?: string | null;
  },
) {
  const [existing] = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, assetId), eq(assets.tenantId, auth.tenantId)))
    .limit(1);

  if (!existing) {
    throw notFound('Asset not found');
  }

  const [client] = await db
    .select({ name: clients.name })
    .from(clients)
    .where(and(eq(clients.id, existing.clientId), eq(clients.tenantId, auth.tenantId)))
    .limit(1);

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(assets)
      .set({
        name: input.name?.trim() ?? existing.name,
        assetType: input.assetType?.trim() ?? existing.assetType,
        manufacturer:
          input.manufacturer !== undefined
            ? (input.manufacturer?.trim() ?? null)
            : existing.manufacturer,
        model: input.model !== undefined ? (input.model?.trim() ?? null) : existing.model,
        serialNumber:
          input.serialNumber !== undefined
            ? (input.serialNumber?.trim() ?? null)
            : existing.serialNumber,
        assignedUser:
          input.assignedUser !== undefined
            ? (input.assignedUser?.trim() ?? null)
            : existing.assignedUser,
        status: input.status ?? existing.status,
        notes: input.notes !== undefined ? (input.notes?.trim() ?? null) : existing.notes,
        updatedAt: new Date(),
      })
      .where(and(eq(assets.id, assetId), eq(assets.tenantId, auth.tenantId)))
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: input.status === 'RETIRED' ? 'ASSET_RETIRED' : 'ASSET_UPDATED',
      entityType: 'ASSET',
      entityId: assetId,
      metadata: { status: row!.status },
    });

    return row!;
  });

  return serializeAsset(updated, client?.name ?? 'Unknown Client', true);
}
