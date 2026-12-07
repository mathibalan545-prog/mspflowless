import { Router } from 'express';
import { z } from 'zod';
import {
  createClientContactSchema,
  createClientSchema,
  listClientsQuerySchema,
  listContactsQuerySchema,
  updateClientContactSchema,
  updateClientSchema,
} from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateBody, validateParams, validateQuery } from '../../middleware/validate.ts';
import {
  createClient,
  createClientContact,
  getClientById,
  listClientContacts,
  listClients,
  updateClient,
  updateClientContact,
} from './clients.service.ts';

export const clientsRouter = Router();

clientsRouter.use(authenticate);

clientsRouter.get(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  validateQuery(listClientsQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listClients>[1]>(req);
      const result = await listClients(req.auth!, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

clientsRouter.post(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateBody(createClientSchema),
  async (req, res, next) => {
    try {
      const client = await createClient(req.auth!, req.body);
      res.status(201).json({ data: client });
    } catch (err) {
      next(err);
    }
  },
);

clientsRouter.get(
  '/:clientId',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateParams(z.object({ clientId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      const client = await getClientById(req.auth!, req.params['clientId'] as string);
      res.json({ data: client });
    } catch (err) {
      next(err);
    }
  },
);

clientsRouter.patch(
  '/:clientId',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateParams(z.object({ clientId: z.string().uuid() })),
  validateBody(updateClientSchema),
  async (req, res, next) => {
    try {
      const client = await updateClient(req.auth!, req.params['clientId'] as string, req.body);
      res.json({ data: client });
    } catch (err) {
      next(err);
    }
  },
);

clientsRouter.get(
  '/:clientId/contacts',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateParams(z.object({ clientId: z.string().uuid() })),
  validateQuery(listContactsQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listClientContacts>[2]>(req);
      const result = await listClientContacts(req.auth!, req.params['clientId'] as string, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

clientsRouter.post(
  '/:clientId/contacts',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateParams(z.object({ clientId: z.string().uuid() })),
  validateBody(createClientContactSchema),
  async (req, res, next) => {
    try {
      const contact = await createClientContact(
        req.auth!,
        req.params['clientId'] as string,
        req.body,
      );
      res.status(201).json({ data: contact });
    } catch (err) {
      next(err);
    }
  },
);

clientsRouter.patch(
  '/:clientId/contacts/:contactId',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateParams(z.object({ clientId: z.string().uuid(), contactId: z.string().uuid() })),
  validateBody(updateClientContactSchema),
  async (req, res, next) => {
    try {
      const contact = await updateClientContact(
        req.auth!,
        req.params['clientId'] as string,
        req.params['contactId'] as string,
        req.body,
      );
      res.json({ data: contact });
    } catch (err) {
      next(err);
    }
  },
);
