import { Router } from 'express';
import { z } from 'zod';
import { createUserSchema, listUsersQuerySchema, updateUserSchema } from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateBody, validateParams, validateQuery } from '../../middleware/validate.ts';
import { createUser, getUserById, listUsers, updateUser } from './users.service.ts';

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  validateQuery(listUsersQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listUsers>[1]>(req);
      const result = await listUsers(req.auth!, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.post(
  '/',
  requireRoles('MSP_OWNER'),
  csrfProtection,
  validateBody(createUserSchema),
  async (req, res, next) => {
    try {
      const user = await createUser(req.auth!, req.body);
      res.status(201).json({ data: user });
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.get(
  '/:userId',
  validateParams(z.object({ userId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      const user = await getUserById(req.auth!, req.params['userId'] as string);
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.patch(
  '/:userId',
  requireRoles('MSP_OWNER'),
  csrfProtection,
  validateParams(z.object({ userId: z.string().uuid() })),
  validateBody(updateUserSchema),
  async (req, res, next) => {
    try {
      const user = await updateUser(req.auth!, req.params['userId'] as string, req.body);
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  },
);
