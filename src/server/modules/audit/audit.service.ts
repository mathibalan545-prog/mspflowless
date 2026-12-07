import { and, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { auditLogs, users } from '../../../db/schema.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import type { AuthContext } from '../../lib/permissions.ts';

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function recordAuditEvent(
  tx: DbTx | typeof db,
  params: {
    tenantId: string;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await tx.insert(auditLogs).values({
    tenantId: params.tenantId,
    actorId: params.actorId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    metadata: params.metadata ?? null,
  });
}

export async function listAuditLogs(
  auth: AuthContext,
  query: {
    page: number;
    pageSize: number;
    entityType?: string;
    entityId?: string;
    actorId?: string;
    from?: string;
    to?: string;
  },
) {
  const conditions: SQL[] = [eq(auditLogs.tenantId, auth.tenantId)];
  if (query.entityType) conditions.push(eq(auditLogs.entityType, query.entityType));
  if (query.entityId) conditions.push(eq(auditLogs.entityId, query.entityId));
  if (query.actorId) conditions.push(eq(auditLogs.actorId, query.actorId));
  if (query.from) conditions.push(gte(auditLogs.createdAt, new Date(`${query.from}T00:00:00.000Z`)));
  if (query.to) conditions.push(lte(auditLogs.createdAt, new Date(`${query.to}T23:59:59.999Z`)));

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
        actorId: auditLogs.actorId,
        actorName: users.name,
        actorEmail: users.email,
      })
      .from(auditLogs)
      .leftJoin(users, and(eq(auditLogs.actorId, users.id), eq(auditLogs.tenantId, users.tenantId)))
      .where(whereClause)
      .orderBy(desc(auditLogs.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(whereClause),
  ]);

  const total = countResult[0]?.total ?? 0;
  return {
    data: rows.map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
      actor: r.actorId ? { id: r.actorId, name: r.actorName, email: r.actorEmail } : null,
    })),
    meta: buildPaginationMeta(query.page, query.pageSize, total),
  };
}
