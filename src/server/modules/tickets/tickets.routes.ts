import { Router } from 'express';
import { z } from 'zod';
import {
  assignTicketSchema,
  createCommentSchema,
  createTicketSchema,
  createTimeEntrySchema,
  listTicketsQuerySchema,
  paginationQuerySchema,
  transitionTicketStatusSchema,
  updateTicketSchema,
} from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateBody, validateParams, validateQuery } from '../../middleware/validate.ts';
import { createTimeEntry, listTimeEntries } from '../time-entries/time-entries.service.ts';
import {
  addTicketComment,
  assignTicket,
  createTicket,
  getTicketById,
  listTicketComments,
  listTicketHistory,
  listTickets,
  transitionTicketStatus,
  updateTicket,
} from './tickets.service.ts';

export const ticketsRouter = Router();

ticketsRouter.use(authenticate);

ticketsRouter.get('/', validateQuery(listTicketsQuerySchema), async (req, res, next) => {
  try {
    const query = getValidatedQuery<Parameters<typeof listTickets>[1]>(req);
    const result = await listTickets(req.auth!, query);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

ticketsRouter.post(
  '/',
  csrfProtection,
  validateBody(createTicketSchema),
  async (req, res, next) => {
    try {
      const data = await createTicket(req.auth!, req.body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.get(
  '/:ticketId',
  validateParams(z.object({ ticketId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      const data = await getTicketById(req.auth!, req.params['ticketId'] as string);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.patch(
  '/:ticketId',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  csrfProtection,
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateBody(updateTicketSchema),
  async (req, res, next) => {
    try {
      const data = await updateTicket(req.auth!, req.params['ticketId'] as string, req.body);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.post(
  '/:ticketId/assign',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateBody(assignTicketSchema),
  async (req, res, next) => {
    try {
      const data = await assignTicket(
        req.auth!,
        req.params['ticketId'] as string,
        req.body.assigneeId,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.post(
  '/:ticketId/status',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  csrfProtection,
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateBody(transitionTicketStatusSchema),
  async (req, res, next) => {
    try {
      const data = await transitionTicketStatus(
        req.auth!,
        req.params['ticketId'] as string,
        req.body,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.get(
  '/:ticketId/comments',
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateQuery(paginationQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<{ page: number; pageSize: number }>(req);
      const result = await listTicketComments(req.auth!, req.params['ticketId'] as string, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.post(
  '/:ticketId/comments',
  csrfProtection,
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateBody(createCommentSchema),
  async (req, res, next) => {
    try {
      const data = await addTicketComment(req.auth!, req.params['ticketId'] as string, req.body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.get(
  '/:ticketId/history',
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateQuery(paginationQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<{ page: number; pageSize: number }>(req);
      const result = await listTicketHistory(req.auth!, req.params['ticketId'] as string, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.get(
  '/:ticketId/time-entries',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateQuery(paginationQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<{ page: number; pageSize: number }>(req);
      const result = await listTimeEntries(req.auth!, {
        ...query,
        ticketId: req.params['ticketId'] as string,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

ticketsRouter.post(
  '/:ticketId/time-entries',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  csrfProtection,
  validateParams(z.object({ ticketId: z.string().uuid() })),
  validateBody(createTimeEntrySchema),
  async (req, res, next) => {
    try {
      const data = await createTimeEntry(req.auth!, req.params['ticketId'] as string, req.body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },
);
