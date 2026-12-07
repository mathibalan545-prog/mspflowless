import { Router } from 'express';
import { listAuditLogsQuerySchema } from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { getValidatedQuery, validateQuery } from '../../middleware/validate.ts';
import { listAuditLogs } from './audit.service.ts';

export const auditRouter = Router();

auditRouter.use(authenticate);

auditRouter.get(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER'),
  validateQuery(listAuditLogsQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listAuditLogs>[1]>(req);
      const result = await listAuditLogs(req.auth!, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);
