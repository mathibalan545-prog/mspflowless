import { Router } from 'express';
import { z } from 'zod';
import {
  contractUsageQuerySchema,
  createContractSchema,
  listContractsQuerySchema,
  updateContractSchema,
} from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateBody, validateParams, validateQuery } from '../../middleware/validate.ts';
import {
  createContract,
  getContractById,
  getContractUsage,
  listContracts,
  updateContract,
} from './contracts.service.ts';

export const contractsRouter = Router();

contractsRouter.use(authenticate);

contractsRouter.get(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateQuery(listContractsQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listContracts>[1]>(req);
      const result = await listContracts(req.auth!, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

contractsRouter.post(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateBody(createContractSchema),
  async (req, res, next) => {
    try {
      const data = await createContract(req.auth!, req.body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },
);

contractsRouter.get(
  '/:contractId',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateParams(z.object({ contractId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      const data = await getContractById(req.auth!, req.params['contractId'] as string);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

contractsRouter.patch(
  '/:contractId',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateParams(z.object({ contractId: z.string().uuid() })),
  validateBody(updateContractSchema),
  async (req, res, next) => {
    try {
      const data = await updateContract(req.auth!, req.params['contractId'] as string, req.body);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

contractsRouter.get(
  '/:contractId/usage',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateParams(z.object({ contractId: z.string().uuid() })),
  validateQuery(contractUsageQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<{ period?: string }>(req);
      const data = await getContractUsage(req.auth!, req.params['contractId'] as string, query.period);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);
