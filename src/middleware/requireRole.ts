import type { RequestHandler } from 'express';
import { ApiError } from '../lib/apiError.js';
import type { Role } from '../types/index.js';

/**
 * RBAC middleware (§5.3). Always composed after `requireAuth`:
 *
 *   router.get('/admin/users', requireAuth, requireRole('ADMIN'), controller)
 */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action'));
    }
    next();
  };
}
