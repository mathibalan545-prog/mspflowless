import type { NextFunction, Request, Response } from 'express';
import { forbidden, unauthorized } from '../lib/errors.ts';
import type { UserRole } from '../../shared/enums.ts';

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(unauthorized());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(forbidden('You do not have permission to perform this action'));
    }
    return next();
  };
}
