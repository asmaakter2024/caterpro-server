import { ApiError } from '../../lib/apiError.js';
import { countPackagesByCategory } from '../../db/packages.js';
import {
  deleteCategory,
  findActiveCategories,
  findCategoryById,
  findCategoryByName,
  insertCategory,
  updateCategory,
} from '../../db/categories.js';
import type { Category, CategoryInput } from '../../db/categories.js';
import type { UpdateCategoryBody } from './validation.js';

/** Public list for filters (§5): active categories only. */
export async function listPublicCategories(): Promise<Category[]> {
  return findActiveCategories();
}

/** Admin create — rejects duplicate names (§3 `name` unique). */
export async function createCategory(input: CategoryInput): Promise<Category> {
  const existing = await findCategoryByName(input.name);
  if (existing) throw new ApiError(409, 'A category with this name already exists');
  return insertCategory(input);
}

/** Admin partial update — same unique-name rule, ignoring the record itself. */
export async function updateCategoryById(id: string, patch: UpdateCategoryBody): Promise<Category> {
  if (patch.name) {
    const existing = await findCategoryByName(patch.name);
    if (existing && existing.id !== id) {
      throw new ApiError(409, 'A category with this name already exists');
    }
  }
  const updated = await updateCategory(id, patch);
  if (!updated) throw new ApiError(404, 'Category not found');
  return updated;
}

/** Admin delete — blocked while packages still reference the category. */
export async function deleteCategoryById(id: string): Promise<void> {
  const existing = await findCategoryById(id);
  if (!existing) throw new ApiError(404, 'Category not found');

  const inUse = await countPackagesByCategory(id);
  if (inUse > 0) {
    throw new ApiError(409, 'Category is used by packages and cannot be deleted');
  }

  await deleteCategory(id);
}
