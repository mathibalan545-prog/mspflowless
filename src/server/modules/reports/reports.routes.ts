import { Router } from 'express';
import { exportCsvQuerySchema, reportDateRangeSchema } from '../../../shared/schemas.ts';
import { authenticate } from '../../middleware/authenticate.ts';
import { requireRoles } from '../../middleware/authorize.ts';
import { getValidatedQuery, validateQuery } from '../../middleware/validate.ts';
import {
  exportReportCsv,
  getClientSummaryReport,
  getTicketReport,
  getTimeEntriesReport,
} from './reports.service.ts';

export const reportsRouter = Router();

reportsRouter.use(authenticate);
reportsRouter.use(requireRoles('MSP_OWNER', 'MANAGER'));

reportsRouter.get('/tickets', validateQuery(reportDateRangeSchema), async (req, res, next) => {
  try {
    const query = getValidatedQuery<Parameters<typeof getTicketReport>[1]>(req);
    const data = await getTicketReport(req.auth!, query);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/time-entries', validateQuery(reportDateRangeSchema), async (req, res, next) => {
  try {
    const query = getValidatedQuery<Parameters<typeof getTimeEntriesReport>[1]>(req);
    const data = await getTimeEntriesReport(req.auth!, query);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get(
  '/client-summary',
  validateQuery(reportDateRangeSchema),
  async (req, res, next) => {
    try {
      const query = getValidatedQuery<Parameters<typeof getClientSummaryReport>[1]>(req);
      const data = await getClientSummaryReport(req.auth!, query);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

reportsRouter.get('/export.csv', validateQuery(exportCsvQuerySchema), async (req, res, next) => {
  try {
    const query = getValidatedQuery<Parameters<typeof exportReportCsv>[1]>(req);
    const { filename, csv } = await exportReportCsv(req.auth!, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
});
