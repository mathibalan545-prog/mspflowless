import { Router } from 'express';
import { z } from 'zod';
import { listNotificationsQuerySchema } from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateParams, validateQuery } from '../../middleware/validate.ts';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service.ts';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get(
  '/',
  validateQuery(listNotificationsQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listNotifications>[1]>(req);
      const result = await listNotifications(req.auth!, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

notificationsRouter.post('/read-all', csrfProtection, async (req, res, next) => {
  try {
    const data = await markAllNotificationsRead(req.auth!);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post(
  '/:notificationId/read',
  csrfProtection,
  validateParams(z.object({ notificationId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      const data = await markNotificationRead(req.auth!, req.params['notificationId'] as string);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);
