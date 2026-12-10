import { and, eq, isNull, sql } from 'drizzle-orm';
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

  // MSPFlow links Google identities to existing accounts by email only when
  // Firebase confirms that the email address has been verified.
  if (decoded.email_verified !== true || !emailLower) {
    throw unauthorized('A verified Google email address is required');
  }

  const tenantFilter = input.tenantSlug ? eq(tenants.slug, input.tenantSlug) : undefined;
  // firebase_uid is globally unique in this schema, so resolve an existing link
  // globally first. A tenantSlug cannot redirect a linked identity to another user.
  const linkedRows = await db
    .select({ user: users, tenant: tenants })
    .from(users)
    .innerJoin(tenants, eq(users.tenantId, tenants.id))
    .where(eq(users.firebaseUid, decoded.uid))
    .limit(2);

  if (linkedRows.length > 1) {
    throw conflict(
      'TENANT_SELECTION_REQUIRED',
      'This Google identity is linked to multiple organizations; specify tenantSlug',
    );
  }

  let match = linkedRows[0];
  if (match && input.tenantSlug && match.tenant.slug !== input.tenantSlug) {
    throw unauthorized('This Google identity is linked to a different MSPFlow organization');
  }

  // First-time linking is allowed only through an exact, verified email match.
  // An existing Firebase UID is never silently replaced by a different identity.
  if (!match) {
    const emailRows = await db
      .select({ user: users, tenant: tenants })
      .from(users)
      .innerJoin(tenants, eq(users.tenantId, tenants.id))
      .where(
        tenantFilter
          ? and(sql`LOWER(${users.email}) = ${emailLower}`, tenantFilter)
          : sql`LOWER(${users.email}) = ${emailLower}`,
      )
      .limit(3);

    if (emailRows.length > 1) {
      throw conflict(
        'TENANT_SELECTION_REQUIRED',
        'Multiple organizations match this Google account; specify tenantSlug',
      );
    }
    match = emailRows[0];
    if (!match || (match.user.firebaseUid && match.user.firebaseUid !== decoded.uid)) {
      throw unauthorized('No MSPFlow account is linked to this Google account');
    }
  }

  if (!match) {
    throw unauthorized('No MSPFlow account is linked to this Google account');
  }
  if (match.user.status !== 'ACTIVE' || match.tenant.status !== 'ACTIVE') {
    throw forbidden('Account or organization is inactive');
  }

  if (!match.user.firebaseUid) {
    const [linked] = await db
      .update(users)
      .set({ firebaseUid: decoded.uid, lastLoginAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(users.id, match.user.id),
          eq(users.tenantId, match.tenant.id),
          isNull(users.firebaseUid),
        ),
      )
      .returning({ id: users.id });

    if (!linked) {
      throw unauthorized('This MSPFlow account is already linked to another Google identity');
    }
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
