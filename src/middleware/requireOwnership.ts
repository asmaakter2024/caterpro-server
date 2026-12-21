import type { Request, RequestHandler } from 'express';
import { ApiError } from '../lib/apiError.js';

/** Resolves the owning user id of the requested resource, or null if it does not exist. */
export type OwnerResolver = (
  req: Request,
) => Promise<string | null | undefined> | string | null | undefined;

/**
 * Resource-level ownership check (§5.4).
 *
 * The resolver loads the resource (and returns 404 from its service when missing),
 * then this middleware compares the owner with the authenticated user.
 * Admins bypass ownership — never payment rules.
 *
 *   router.patch(
 *     '/bookings/:id/cancel',
 *     requireAuth,
 *     requireOwnership((req) => bookingService.getOwnerId(req.params.id)),
 *     controller,
 *   );
 */
export function requireOwnership(resolveOwnerId: OwnerResolver): RequestHandler {
  return async (req, _res, next) => {
    try {
      if (!req.user) throw new ApiError(401, 'Authentication required');

      const ownerId = await resolveOwnerId(req);
      if (!ownerId) throw new ApiError(404, 'Resource not found');

      const isAdmin = req.user.role === 'ADMIN';
      if (!isAdmin && String(ownerId) !== req.user.id) {
        throw new ApiError(403, 'You do not own this resource');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
