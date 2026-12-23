import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createPackage,
  getPackageDetail,
  listManagerPackages,
  listPackages,
  removePackage,
  signPackageUpload,
  updatePackage,
} from './controller.js';
import {
  createPackageBody,
  packageIdParam,
  packageListQuery,
  updatePackageBody,
} from './validation.js';

/**
 * Packages feature module (§4, §5):
 *
 *   GET   /api/packages?search=&category=&minPrice=&maxPrice=&sort=&page=&limit=
 *   GET   /api/packages/:id                              — public (active only)
 *   GET   /api/manager/packages                          — manager: own, admin: all
 *   POST   /api/manager/packages
 *   PATCH  /api/manager/packages/:id                     — owner or admin
 *   DELETE /api/manager/packages/:id                     — owner or admin, blocked if booked
 *
 * The manage router is also mounted at /api/admin/packages (see server.ts);
 * handlers are role-aware, so the path never grants extra privileges.
 */
export const packageRoutes = Router();

packageRoutes.get('/', validate({ query: packageListQuery }), asyncHandler(listPackages));
packageRoutes.get('/:id', validate({ params: packageIdParam }), asyncHandler(getPackageDetail));

export const packageManageRoutes = Router();
packageManageRoutes.use(requireAuth, requireRole('ADMIN', 'CATERING_MANAGER'));

packageManageRoutes.get('/', asyncHandler(listManagerPackages));
packageManageRoutes.post('/', validate({ body: createPackageBody }), asyncHandler(createPackage));
// Signed Cloudinary upload params for package images (§11 — secret stays server-side).
packageManageRoutes.post('/upload-signature', asyncHandler(signPackageUpload));
packageManageRoutes.patch(
  '/:id',
  validate({ params: packageIdParam, body: updatePackageBody }),
  asyncHandler(updatePackage),
);
packageManageRoutes.delete('/:id', validate({ params: packageIdParam }), asyncHandler(removePackage));
