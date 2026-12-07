import crypto from 'node:crypto';
import { Router } from 'express';
import { ensureDemoSeeded } from '../../../db/seed.ts';
import { firebaseLoginSchema, loginSchema } from '../../../shared/schemas.ts';
import {
  authenticate,
  clearSessionCookie,
  setSessionCookie,
} from '../../middleware/authenticate.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { validateBody } from '../../middleware/validate.ts';
import { loginWithFirebase, loginWithPassword, logoutSession } from './auth.service.ts';

export const authRouter = Router();

authRouter.get('/csrf', async (req, res, next) => {
  try {
    await ensureDemoSeeded();
    const token = req.auth?.csrfToken || crypto.randomBytes(32).toString('hex');
    res.json({ data: { csrfToken: token } });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    await ensureDemoSeeded();
    const result = await loginWithPassword(req.body);
    setSessionCookie(req, res, result.sid);
    res.json({
      data: {
        user: result.user,
        tenant: result.tenant,
        csrfToken: result.csrfToken,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/firebase', validateBody(firebaseLoginSchema), async (req, res, next) => {
  try {
    await ensureDemoSeeded();
    const result = await loginWithFirebase(req.body);
    setSessionCookie(req, res, result.sid);
    res.json({
      data: {
        user: result.user,
        tenant: result.tenant,
        csrfToken: result.csrfToken,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, csrfProtection, async (req, res, next) => {
  try {
    await logoutSession(req.sessionId);
    clearSessionCookie(req, res);
    res.json({ data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, (req, res) => {
  const auth = req.auth!;
  res.json({
    data: {
      user: {
        id: auth.userId,
        tenantId: auth.tenantId,
        clientId: auth.clientId,
        name: auth.userName,
        email: auth.userEmail,
        role: auth.role,
      },
      tenant: {
        id: auth.tenantId,
        name: auth.tenantName,
        slug: auth.tenantSlug,
        ticketPrefix: auth.tenantTicketPrefix,
        timezone: auth.tenantTimezone,
      },
      csrfToken: auth.csrfToken,
    },
  });
});
