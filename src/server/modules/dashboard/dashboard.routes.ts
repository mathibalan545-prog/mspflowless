import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.ts';
import { getDashboardSummary } from './dashboard.service.ts';

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get('/summary', async (req, res, next) => {
  try {
    const data = await getDashboardSummary(req.auth!);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});
