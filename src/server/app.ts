import cookieParser from 'cookie-parser';
import express, { Router } from 'express';
import { errorHandler } from './middleware/error-handler.ts';
import { assetsRouter } from './modules/assets/assets.routes.ts';
import { auditRouter } from './modules/audit/audit.routes.ts';
import { authRouter } from './modules/auth/auth.routes.ts';
import { clientsRouter } from './modules/clients/clients.routes.ts';
import { contractsRouter } from './modules/contracts/contracts.routes.ts';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.ts';
import { notificationsRouter } from './modules/notifications/notifications.routes.ts';
import { reportsRouter } from './modules/reports/reports.routes.ts';
import { slaRouter } from './modules/sla/sla.routes.ts';
import { ticketsRouter } from './modules/tickets/tickets.routes.ts';
import { timeEntriesRouter } from './modules/time-entries/time-entries.routes.ts';
import { usersRouter } from './modules/users/users.routes.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.json({
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  const v1 = Router();
  v1.use('/auth', authRouter);
  v1.use('/users', usersRouter);
  v1.use('/clients', clientsRouter);
  v1.use('/tickets', ticketsRouter);
  v1.use('/time-entries', timeEntriesRouter);
  v1.use('/contracts', contractsRouter);
  v1.use('/sla-policies', slaRouter);
  v1.use('/assets', assetsRouter);
  v1.use('/dashboard', dashboardRouter);
  v1.use('/reports', reportsRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/audit-logs', auditRouter);

  app.use('/api/v1', v1);

  // Unknown API route returns JSON 404 instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found',
      },
    });
  });

  app.use(errorHandler);
  return app;
}
