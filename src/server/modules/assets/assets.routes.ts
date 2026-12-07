import { Router } from 'express';
import { z } from 'zod';
import {
  createAssetSchema,
  listAssetsQuerySchema,
  updateAssetSchema,
} from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { csrfProtection } from '../../middleware/csrf.ts';
import { getValidatedQuery, validateBody, validateParams, validateQuery } from '../../middleware/validate.ts';
import { createAsset, getAssetById, listAssets, updateAsset } from './assets.service.ts';

export const assetsRouter = Router();

assetsRouter.use(authenticate);

assetsRouter.get(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateQuery(listAssetsQuerySchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof listAssets>[1]>(req);
      const result = await listAssets(req.auth!, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

assetsRouter.post(
  '/',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateBody(createAssetSchema),
  async (req, res, next) => {
    try {
      const data = await createAsset(req.auth!, req.body);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },
);

assetsRouter.get(
  '/:assetId',
  requireRoles('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'),
  validateParams(z.object({ assetId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      const data = await getAssetById(req.auth!, req.params['assetId'] as string);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

assetsRouter.patch(
  '/:assetId',
  requireRoles('MSP_OWNER', 'MANAGER'),
  csrfProtection,
  validateParams(z.object({ assetId: z.string().uuid() })),
  validateBody(updateAssetSchema),
  async (req, res, next) => {
    try {
      const data = await updateAsset(req.auth!, req.params['assetId'] as string, req.body);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);
