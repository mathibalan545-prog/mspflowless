import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { sessions, tenants, users } from '../../db/schema.ts';
import { unauthorized } from '../lib/errors.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { AuthContext } from '../lib/permissions.ts';
import type { UserRole } from '../../shared/enums.ts';

export const SESSION_COOKIE_NAME = 'mspflow.sid';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SessionData {
  userId: string;
  tenantId: string;
  sessionVersion: number;
  csrfToken: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      sessionId?: string;
    }
  }
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

export function setSessionCookie(req: Request, res: Response, sid: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  if (isHttpsRequest(req)) {
    res.append(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  } else {
    res.append(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Lax`,
    );
  }
}

export function clearSessionCookie(req: Request, res: Response): void {
  if (isHttpsRequest(req)) {
    res.append(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  } else {
    res.append(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
  }
}

export async function createServerSession(
  userId: string,
  tenantId: string,
  sessionVersion: number,
): Promise<{ sid: string; csrfToken: string }> {
  const sid = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const expire = new Date(Date.now() + SESSION_TTL_MS);

  const sess: SessionData = {
    userId,
    tenantId,
    sessionVersion,
    csrfToken,
  };

  await db.insert(sessions).values({ sid, sess, expire });
  return { sid, csrfToken };
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (sid) {
      const now = new Date();
      const [sessionRow] = await db
        .select()
        .from(sessions)
        .where(and(eq(sessions.sid, sid), gt(sessions.expire, now)))
        .limit(1);

      if (!sessionRow) {
        return next(unauthorized('Session expired or invalid'));
      }

      const sess = sessionRow.sess as SessionData;
      const [row] = await db
        .select({
          userId: users.id,
          tenantId: users.tenantId,
          role: users.role,
          clientId: users.clientId,
          userName: users.name,
          userEmail: users.email,
          userStatus: users.status,
          sessionVersion: users.sessionVersion,
          tenantName: tenants.name,
          tenantSlug: tenants.slug,
          tenantTicketPrefix: tenants.ticketPrefix,
          tenantTimezone: tenants.timezone,
          tenantStatus: tenants.status,
        })
        .from(users)
        .innerJoin(tenants, eq(users.tenantId, tenants.id))
        .where(and(eq(users.id, sess.userId), eq(users.tenantId, sess.tenantId)))
        .limit(1);

      if (
        !row ||
        row.userStatus !== 'ACTIVE' ||
        row.tenantStatus !== 'ACTIVE' ||
        row.sessionVersion !== sess.sessionVersion
      ) {
        await db.delete(sessions).where(eq(sessions.sid, sid));
        return next(unauthorized('Session invalidated'));
      }

      req.sessionId = sid;
      req.auth = {
        userId: row.userId,
        tenantId: row.tenantId,
        role: row.role as UserRole,
        clientId: row.clientId,
        userName: row.userName,
        userEmail: row.userEmail,
        tenantName: row.tenantName,
        tenantSlug: row.tenantSlug,
        tenantTicketPrefix: row.tenantTicketPrefix,
        tenantTimezone: row.tenantTimezone,
        csrfToken: sess.csrfToken,
        authMethod: 'session',
      };
      return next();
    }

    // Fallback: Firebase ID token via Authorization: Bearer <token>
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        return next(unauthorized('Missing bearer token'));
      }
      const decoded = await adminAuth.verifyIdToken(token);
      if (decoded.email_verified !== true) {
        return next(unauthorized('A verified Google email address is required'));
      }

      const rows = await db
        .select({
          userId: users.id,
          tenantId: users.tenantId,
          role: users.role,
          clientId: users.clientId,
          userName: users.name,
          userEmail: users.email,
          userStatus: users.status,
          tenantName: tenants.name,
          tenantSlug: tenants.slug,
          tenantTicketPrefix: tenants.ticketPrefix,
          tenantTimezone: tenants.timezone,
          tenantStatus: tenants.status,
        })
        .from(users)
        .innerJoin(tenants, eq(users.tenantId, tenants.id))
        .where(eq(users.firebaseUid, decoded.uid))
        .limit(2);

      if (
        rows.length !== 1 ||
        rows[0]!.userStatus !== 'ACTIVE' ||
        rows[0]!.tenantStatus !== 'ACTIVE'
      ) {
        return next(unauthorized('No unique active MSPFlow account is linked to this credential'));
      }
      const row = rows[0]!;

      req.auth = {
        userId: row.userId,
        tenantId: row.tenantId,
        role: row.role as UserRole,
        clientId: row.clientId,
        userName: row.userName,
        userEmail: row.userEmail,
        tenantName: row.tenantName,
        tenantSlug: row.tenantSlug,
        tenantTicketPrefix: row.tenantTicketPrefix,
        tenantTimezone: row.tenantTimezone,
        csrfToken: '',
        authMethod: 'firebase',
      };
      return next();
    }

    return next(unauthorized('Authentication required'));
  } catch {
    return next(unauthorized('Authentication failed'));
  }
}
