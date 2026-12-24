import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createCategory,
  listCategories,
  removeCategory,
  signCategoryUpload,
  updateCategory,
} from './controller.js';
import { categoryIdParam, createCategoryBody, updateCategoryBody } from './validation.js';

/**
 * Categories feature module (§4, §5):
 *
 *   GET    /api/categories                 — public (filters)
 *   POST   /api/admin/categories           — admin only
 *   PATCH  /api/admin/categories/:id       — admin only
 *   DELETE /api/admin/categories/:id       — admin only
 *
 * Public and admin routers are separate so the admin chain
 * (requireAuth + requireRole('ADMIN')) only guards admin paths.
 */
export const categoryRoutes = Router();
categoryRoutes.get('/', asyncHandler(listCategories));

export const adminCategoryRoutes = Router();
adminCategoryRoutes.use(requireAuth, requireRole('ADMIN'));

adminCategoryRoutes.post('/', validate({ body: createCategoryBody }), asyncHandler(createCategory));
// Signed Cloudinary upload params for category images (secret stays server-side).
adminCategoryRoutes.post('/upload-signature', asyncHandler(signCategoryUpload));
adminCategoryRoutes.patch(
  '/:id',
  validate({ params: categoryIdParam, body: updateCategoryBody }),
  asyncHandler(updateCategory),
);
adminCategoryRoutes.delete('/:id', validate({ params: categoryIdParam }), asyncHandler(removeCategory));
