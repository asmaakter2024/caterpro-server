import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { resetManagerPassword, createManager, updateMe, updateMyBusiness } from './controller.js';
import {
  createManagerBody,
  managerTargetParam,
  resetManagerPasswordBody,
  updateBusinessProfileBody,
  updateProfileBody,
} from './validation.js';

/**
 * Users feature module (§4, §5).
 *
 *   PATCH /api/users/me                          — any authenticated user; own
 *                                                  name/phone/address/image only
 *   PATCH /api/users/me/business                 — CATERING_MANAGER only; own
 *                                                  business profile fields only
 *   POST  /api/admin/users/managers              — admin creates a CATERING_MANAGER
 *   PATCH /api/admin/users/managers/:id/password — admin resets a manager password
 *
 * Roles are never accepted from clients: `requireRole('ADMIN')` gates the admin
 * routes and the service writes `role` only through the native driver.
 */
export const userRoutes = Router();
userRoutes.use(requireAuth);
userRoutes.patch(
  '/me',
  validate({ body: updateProfileBody }),
  asyncHandler(updateMe),
);
userRoutes.patch(
  '/me/business',
  requireRole('CATERING_MANAGER'),
  validate({ body: updateBusinessProfileBody }),
  asyncHandler(updateMyBusiness),
);

export const adminUserRoutes = Router();
adminUserRoutes.use(requireAuth, requireRole('ADMIN'));

adminUserRoutes.post('/managers', validate({ body: createManagerBody }), asyncHandler(createManager));
adminUserRoutes.patch(
  '/managers/:id/password',
  validate({ params: managerTargetParam, body: resetManagerPasswordBody }),
  asyncHandler(resetManagerPassword),
);
