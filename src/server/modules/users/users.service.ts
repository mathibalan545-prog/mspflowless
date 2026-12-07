import { and, asc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { clients, users } from '../../../db/schema.ts';
import type { UserRole, UserStatus } from '../../../shared/enums.ts';
import { conflict, forbidden, notFound, unprocessable } from '../../lib/errors.ts';
import { buildPaginationMeta } from '../../lib/pagination.ts';
import { hashPassword } from '../../lib/password.ts';
import type { AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent } from '../audit/audit.service.ts';

function serializeUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    tenantId: u.tenantId,
    clientId: u.clientId,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

export async function listUsers(
  auth: AuthContext,
  query: {
    page: number;
    pageSize: number;
    role?: UserRole;
    status?: UserStatus;
    search?: string;
  },
) {
  const isOwner = auth.role === 'MSP_OWNER';
  if (!isOwner && query.role && (query.role === 'CLIENT_ADMIN' || query.role === 'CLIENT_REQUESTER')) {
    throw forbidden('Only MSP_OWNER can list client portal users');
  }

  const conditions: SQL[] = [eq(users.tenantId, auth.tenantId)];
  if (!isOwner) {
    conditions.push(inArray(users.role, ['MSP_OWNER', 'MANAGER', 'TECHNICIAN']));
  }
  if (query.role) conditions.push(eq(users.role, query.role));
  if (query.status) conditions.push(eq(users.status, query.status));
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern))!);
  }

  const whereClause = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, countResult] = await Promise.all([
    db
      .select()
      .from(users)
      .where(whereClause)
      .orderBy(asc(users.name))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(users)
      .where(whereClause),
  ]);

  return {
    data: rows.map(serializeUser),
    meta: buildPaginationMeta(query.page, query.pageSize, countResult[0]?.total ?? 0),
  };
}

export async function getUserById(auth: AuthContext, userId: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.tenantId, auth.tenantId)))
    .limit(1);

  if (!user) {
    throw notFound('User not found');
  }

  if (auth.role !== 'MSP_OWNER' && auth.userId !== user.id) {
    throw forbidden('Only MSP_OWNER can inspect other user accounts');
  }

  return serializeUser(user);
}

export async function createUser(
  auth: AuthContext,
  input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    clientId?: string | null;
  },
) {
  const emailLower = input.email.trim().toLowerCase();

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, auth.tenantId), sql`LOWER(${users.email}) = ${emailLower}`))
    .limit(1);

  if (existing) {
    throw conflict('DUPLICATE_EMAIL', 'A user with this email already exists in this organization');
  }

  if (input.clientId) {
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, input.clientId), eq(clients.tenantId, auth.tenantId)))
      .limit(1);
    if (!client) {
      throw notFound('Client organization not found');
    }
  }

  const passwordHash = await hashPassword(input.password);

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(users)
      .values({
        tenantId: auth.tenantId,
        clientId: input.clientId ?? null,
        name: input.name.trim(),
        email: emailLower,
        passwordHash,
        role: input.role,
        status: 'ACTIVE',
      })
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: row!.id,
      metadata: { role: row!.role, clientId: row!.clientId },
    });

    return row!;
  });

  return serializeUser(created);
}

export async function updateUser(
  auth: AuthContext,
  userId: string,
  input: {
    name?: string;
    role?: UserRole;
    status?: UserStatus;
    clientId?: string | null;
    password?: string;
  },
) {
  const [target] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.tenantId, auth.tenantId)))
    .limit(1);

  if (!target) {
    throw notFound('User not found');
  }

  const nextRole = input.role ?? (target.role as UserRole);
  const nextStatus = input.status ?? (target.status as UserStatus);
  const isClientRole = nextRole === 'CLIENT_ADMIN' || nextRole === 'CLIENT_REQUESTER';
  const nextClientId = isClientRole
    ? input.clientId !== undefined
      ? input.clientId
      : target.clientId
    : null;

  if (isClientRole && !nextClientId) {
    throw unprocessable('clientId is required for client portal roles');
  }

  if (nextClientId) {
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, nextClientId), eq(clients.tenantId, auth.tenantId)))
      .limit(1);
    if (!client) {
      throw notFound('Client organization not found');
    }
  }

  // Prevent deactivating or demoting the sole active MSP_OWNER
  if (target.role === 'MSP_OWNER' && (nextRole !== 'MSP_OWNER' || nextStatus !== 'ACTIVE')) {
    const [owners] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(
        and(
          eq(users.tenantId, auth.tenantId),
          eq(users.role, 'MSP_OWNER'),
          eq(users.status, 'ACTIVE'),
        ),
      );
    if ((owners?.count ?? 0) <= 1) {
      throw unprocessable('Cannot deactivate or demote the sole active MSP_OWNER');
    }
  }

  const passwordHash = input.password ? await hashPassword(input.password) : undefined;
  const shouldInvalidateSession =
    input.role !== undefined || input.status !== undefined || input.password !== undefined;

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(users)
      .set({
        name: input.name?.trim() ?? target.name,
        role: nextRole,
        status: nextStatus,
        clientId: nextClientId,
        ...(passwordHash ? { passwordHash } : {}),
        ...(shouldInvalidateSession ? { sessionVersion: target.sessionVersion + 1 } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, target.id), eq(users.tenantId, auth.tenantId)))
      .returning();

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'USER_UPDATED',
      entityType: 'USER',
      entityId: target.id,
      metadata: {
        previousRole: target.role,
        nextRole,
        previousStatus: target.status,
        nextStatus,
        sessionInvalidated: shouldInvalidateSession,
      },
    });

    return row!;
  });

  return serializeUser(updated);
}
