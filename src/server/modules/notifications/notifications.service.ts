import { and, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { notifications } from '../../../db/schema.ts';
import type { NotificationType } from '../../../shared/enums.ts';
import { notFound } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import type { AuthContext } from '../../lib/permissions.ts';
import type { DbTx } from '../audit/audit.service.ts';

export async function createNotification(
  tx: DbTx | typeof db,
  params: {
    tenantId: string;
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    entityType?: string;
    entityId?: string;
    dedupeKey?: string;
  },
): Promise<void> {
  if (params.dedupeKey) {
    await tx
      .insert(notifications)
      .values({
        tenantId: params.tenantId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        entityType: params.entityType ?? null,
        entityId: params.entityId ?? null,
        dedupeKey: params.dedupeKey,
      })
      .onConflictDoNothing();
    return;
  }

  await tx.insert(notifications).values({
    tenantId: params.tenantId,
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    entityType: params.entityType ?? null,
    entityId: params.entityId ?? null,
    dedupeKey: null,
  });
}

export async function listNotifications(
  auth: AuthContext,
  query: { page: number; pageSize: number; unreadOnly?: boolean },
) {
  const conditions: SQL[] = [
    eq(notifications.tenantId, auth.tenantId),
    eq(notifications.userId, auth.userId),
  ];
  if (query.unreadOnly) {
    conditions.push(isNull(notifications.readAt));
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult, unreadResult] = await Promise.all([
    db
      .select()
      .from(notifications)
      .where(whereClause)
      .orderBy(desc(notifications.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(notifications)
      .where(whereClause),
    db
      .select({ unread: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.tenantId, auth.tenantId),
          eq(notifications.userId, auth.userId),
          isNull(notifications.readAt),
        ),
      ),
  ]);

  return {
    data: rows.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      entityType: n.entityType,
      entityId: n.entityId,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    })),
    meta: {
      ...buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
      unreadCount: unreadResult[0]?.unread ?? 0,
    },
  };
}

export async function markNotificationRead(auth: AuthContext, notificationId: string) {
  const [updated] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.tenantId, auth.tenantId),
        eq(notifications.userId, auth.userId),
      ),
    )
    .returning();

  if (!updated) {
    throw notFound('Notification not found');
  }

  return {
    id: updated.id,
    type: updated.type,
    title: updated.title,
    message: updated.message,
    entityType: updated.entityType,
    entityId: updated.entityId,
    readAt: updated.readAt ? updated.readAt.toISOString() : null,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function markAllNotificationsRead(auth: AuthContext) {
  const updated = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.tenantId, auth.tenantId),
        eq(notifications.userId, auth.userId),
        isNull(notifications.readAt),
      ),
    )
    .returning({ id: notifications.id });

  return { updatedCount: updated.length };
}
