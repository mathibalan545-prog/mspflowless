import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../lib/errors.ts';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return next();
  }
  if (!req.auth || req.auth.authMethod !== 'session') {
    return next();
  }

  const headerToken = req.headers['x-csrf-token'];
  if (typeof headerToken !== 'string' || !headerToken || !req.auth.csrfToken) {
    return next(forbidden('Invalid or missing CSRF token'));
  }

  const a = Buffer.from(headerToken, 'utf8');
  const b = Buffer.from(req.auth.csrfToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(forbidden('Invalid or missing CSRF token'));
  }

  return next();
}
