import { Router } from 'express';
import { updateSlaPoliciesSchema } from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { validateBody } from '../../middleware/validate.ts';
import { listSlaPolicies, updateSlaPolicies } from './sla.service.ts';

export const slaRouter = Router();

slaRouter.use(authenticate);

slaRouter.get(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN'),
  async (req, res, next) => {
    try {
      const data = await listSlaPolicies(req.auth!);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

slaRouter.put(
  '/',
  requireRoles('MSP_OWNER'),
  csrfProtection,
  validateBody(updateSlaPoliciesSchema),
  async (req, res, next) => {
    try {
      const data = await updateSlaPolicies(req.auth!, req.body.policies);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);
