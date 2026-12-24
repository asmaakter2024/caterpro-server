import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import { createUploadSignature } from '../../lib/cloudinary.js';
import {
  createCategory as createCategoryService,
  deleteCategoryById,
  listPublicCategories,
  updateCategoryById,
} from './service.js';
import {
  parseCreateCategoryBody,
  parseCategoryIdParam,
  parseUpdateCategoryBody,
} from './validation.js';

/** GET /api/categories — public list for filters (no auth). */
export async function listCategories(_req: Request, res: Response): Promise<void> {
  const categories = await listPublicCategories();
  res.status(200).json({ success: true, categories });
}

/** POST /api/admin/categories — admin only (chain in routes.ts). */
export async function createCategory(req: Request, res: Response): Promise<void> {
  // Re-parsing the already validated body gives a typed value without casts.
  const parsed = parseCreateCategoryBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const category = await createCategoryService({
    name: parsed.data.name,
    description: parsed.data.description ?? '',
    image: parsed.data.image ?? '',
  });
  res.status(201).json({ success: true, category });
}

/** PATCH /api/admin/categories/:id — admin only. */
export async function updateCategory(req: Request, res: Response): Promise<void> {
  const param = parseCategoryIdParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  const parsed = parseUpdateCategoryBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const category = await updateCategoryById(param.data.id, parsed.data);
  res.status(200).json({ success: true, category });
}

/** DELETE /api/admin/categories/:id — admin only. */
export async function removeCategory(req: Request, res: Response): Promise<void> {
  const param = parseCategoryIdParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  await deleteCategoryById(param.data.id);
  res.status(200).json({ success: true, id: param.data.id });
}

/** POST /api/admin/categories/upload-signature — signed params for direct category-image upload. */
export async function signCategoryUpload(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ success: true, upload: createUploadSignature('categories') });
}
