import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { sessions, tenants, users } from '../../../db/schema.ts';
import { conflict, forbidden, unauthorized } from '../../lib/errors.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { verifyPassword } from '../../lib/password.ts';
import { createServerSession } from '../../middleware/authenticate.ts';
import { recordAuditEvent } from '../audit/audit.service.ts';

export async function loginWithPassword(input: {
  email: string;
  password: string;
  tenantSlug?: string;
}) {
  const emailLower = input.email.trim().toLowerCase();

  const rows = await db
    .select({
      user: users,
      tenant: tenants,
    })
    .from(users)
    .innerJoin(tenants, eq(users.tenantId, tenants.id))
    .where(
      input.tenantSlug
        ? and(sql`LOWER(${users.email}) = ${emailLower}`, eq(tenants.slug, input.tenantSlug))
        : sql`LOWER(${users.email}) = ${emailLower}`,
    );

  if (rows.length === 0) {
    throw unauthorized('Invalid email or password');
  }

  const verifiedMatches: typeof rows = [];
  for (const row of rows) {
    if (await verifyPassword(input.password, row.user.passwordHash)) {
      verifiedMatches.push(row);
    }
  }

  if (verifiedMatches.length === 0) {
    throw unauthorized('Invalid email or password');
  }

  if (verifiedMatches.length > 1) {
    throw conflict(
      'TENANT_SELECTION_REQUIRED',
      'Multiple organizations match this account; specify tenantSlug',
    );
  }

  const match = verifiedMatches[0]!;
  if (match.user.status !== 'ACTIVE' || match.tenant.status !== 'ACTIVE') {
    throw forbidden('Account or organization is inactive');
  }

  const { sid, csrfToken } = await createServerSession(
    match.user.id,
    match.tenant.id,
    match.user.sessionVersion,
  );

  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(and(eq(users.id, match.user.id), eq(users.tenantId, match.tenant.id)));

  await recordAuditEvent(db, {
    tenantId: match.tenant.id,
    actorId: match.user.id,
    action: 'USER_LOGIN',
    entityType: 'USER',
    entityId: match.user.id,
    metadata: { method: 'password' },
  });

  return {
    sid,
    csrfToken,
    user: {
      id: match.user.id,
      tenantId: match.user.tenantId,
      clientId: match.user.clientId,
      name: match.user.name,
      email: match.user.email,
      role: match.user.role,
    },
    tenant: {
      id: match.tenant.id,
      name: match.tenant.name,
      slug: match.tenant.slug,
      ticketPrefix: match.tenant.ticketPrefix,
      timezone: match.tenant.timezone,
    },
  };
}

export async function loginWithFirebase(input: { idToken: string; tenantSlug?: string }) {
  const decoded = await adminAuth.verifyIdToken(input.idToken);
  const emailLower = (decoded.email ?? '').trim().toLowerCase();

  const rows = await db
    .select({ user: users, tenant: tenants })
    .from(users)
    .innerJoin(tenants, eq(users.tenantId, tenants.id))
    .where(
      input.tenantSlug
        ? and(
            emailLower
              ? sql`(${users.firebaseUid} = ${decoded.uid} OR LOWER(${users.email}) = ${emailLower})`
              : eq(users.firebaseUid, decoded.uid),
            eq(tenants.slug, input.tenantSlug),
          )
        : emailLower
          ? sql`(${users.firebaseUid} = ${decoded.uid} OR LOWER(${users.email}) = ${emailLower})`
          : eq(users.firebaseUid, decoded.uid),
    );

  if (rows.length === 0) {
    throw unauthorized('No MSPFlow account is linked to this Google account');
  }
  if (rows.length > 1) {
    throw conflict(
      'TENANT_SELECTION_REQUIRED',
      'Multiple organizations match this account; specify tenantSlug',
    );
  }

  const match = rows[0]!;
  if (match.user.status !== 'ACTIVE' || match.tenant.status !== 'ACTIVE') {
    throw forbidden('Account or organization is inactive');
  }

  if (!match.user.firebaseUid) {
    await db
      .update(users)
      .set({ firebaseUid: decoded.uid, lastLoginAt: new Date(), updatedAt: new Date() })
      .where(and(eq(users.id, match.user.id), eq(users.tenantId, match.tenant.id)));
  } else {
    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(and(eq(users.id, match.user.id), eq(users.tenantId, match.tenant.id)));
  }

  const { sid, csrfToken } = await createServerSession(
    match.user.id,
    match.tenant.id,
    match.user.sessionVersion,
  );

  await recordAuditEvent(db, {
    tenantId: match.tenant.id,
    actorId: match.user.id,
    action: 'USER_LOGIN',
    entityType: 'USER',
    entityId: match.user.id,
    metadata: { method: 'firebase' },
  });

  return {
    sid,
    csrfToken,
    user: {
      id: match.user.id,
      tenantId: match.user.tenantId,
      clientId: match.user.clientId,
      name: match.user.name,
      email: match.user.email,
      role: match.user.role,
    },
    tenant: {
      id: match.tenant.id,
      name: match.tenant.name,
      slug: match.tenant.slug,
      ticketPrefix: match.tenant.ticketPrefix,
      timezone: match.tenant.timezone,
    },
  };
}

export async function logoutSession(sid: string | undefined): Promise<void> {
  if (sid) {
    await db.delete(sessions).where(eq(sessions.sid, sid));
  }
}
