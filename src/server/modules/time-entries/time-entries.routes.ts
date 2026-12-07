import { Router } from 'express';
import { z } from 'zod';
import { listTimeEntriesQuerySchema, updateTimeEntrySchema } from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateBody, validateParams, validateQuery } from '../../middleware/validate.ts';
import { listTimeEntries, updateTimeEntry } from './time-entries.service.ts';

export const timeEntriesRouter = Router();

timeEntriesRouter.use(authenticate);
timeEntriesRouter.use(requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'));

timeEntriesRouter.get('/', validateQuery(listTimeEntriesQuerySchema), async (req, res, next) => {
  try {
    const query = getValidatedQuery<Parameters<typeof listTimeEntries>[1]>(req);
    const result = await listTimeEntries(req.auth!, query);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

timeEntriesRouter.patch(
  '/:timeEntryId',
  csrfProtection,
  validateParams(z.object({ timeEntryId: z.string().uuid() })),
  validateBody(updateTimeEntrySchema),
  async (req, res, next) => {
    try {
      const data = await updateTimeEntry(
        req.auth!,
        req.params['timeEntryId'] as string,
        req.body,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);
