import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { createManager } from './controller.js';
import { createManagerBody } from './validation.js';

/**
 * Users feature module (§4, §5) — admin account management.
 *
 *   POST /api/admin/users/managers — create a CATERING_MANAGER account
 *
 * Roles are never accepted from clients: `requireRole('ADMIN')` gates the
 * route and the service writes `role` only through the native driver.
 */
export const adminUserRoutes = Router();
adminUserRoutes.use(requireAuth, requireRole('ADMIN'));

adminUserRoutes.post('/managers', validate({ body: createManagerBody }), asyncHandler(createManager));
