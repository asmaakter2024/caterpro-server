import { ApiError } from '../../lib/apiError.js';
import { findCategoryById } from '../../db/categories.js';
import { countBookingsByPackage } from '../../db/bookings.js';
import { findUserById } from '../../db/users.js';
import {
  countPublicPackages,
  deletePackageById,
  findAllPackages,
  findPackageById,
  findPackagesByManager,
  findPublicPackageById,
  findPublicPackages,
  insertPackage,
  updatePackageById,
} from '../../db/packages.js';
import type { PackageInput, PackagePatch, PackageRecord, PublicPackage } from '../../db/packages.js';
import type { AuthUser } from '../../types/index.js';
import type { CreatePackageBody, PackageListQuery, UpdatePackageBody } from './validation.js';

export interface PackageListResult {
  packages: PublicPackage[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/** Public detail adds the owning manager's display info (§5). */
export interface ManagerRef {
  id: string;
  name: string;
}
export type PackageDetail = Omit<PackageRecord, 'manager'> & { manager: ManagerRef | null };

/**
 * Public package listing (§5): active + not admin-hidden only, with
 * search / category / price-range filters and price sorting — all query
 * logic stays server-side (Challenge 1).
 */
export async function getPublicPackages(query: PackageListQuery): Promise<PackageListResult> {
  const filter = {
    search: query.search,
    category: query.category,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
  };

  const [total, packages] = await Promise.all([
    countPublicPackages(filter),
    findPublicPackages(filter, {
      skip: (query.page - 1) * query.limit,
      limit: query.limit,
      sort: query.sort,
    }),
  ]);

  return {
    packages,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

/** Public detail (§5): active packages only, with menuItems + manager info. */
export async function getPublicPackage(id: string): Promise<PackageDetail> {
  const record = await findPublicPackageById(id);
  if (!record) throw new ApiError(404, 'Package not found');

  const manager = await findUserById(record.manager);
  return {
    ...record,
    manager: manager ? { id: manager.id, name: manager.name } : null,
  };
}

/** Manager list (§5): own packages; admins see every package. */
export async function getManagedPackages(user: AuthUser): Promise<PackageRecord[]> {
  return user.role === 'ADMIN' ? findAllPackages() : findPackagesByManager(user.id);
}

/** Admin create — target manager must be an active CATERING_MANAGER. */
async function resolveManager(user: AuthUser, requested?: string): Promise<string> {
  if (user.role !== 'ADMIN') return user.id; // managers always own their packages

  if (!requested) throw new ApiError(400, 'manager is required when creating a package as admin', ['manager']);
  const manager = await findUserById(requested);
  if (!manager) throw new ApiError(404, 'Manager not found', ['manager']);
  if (manager.role !== 'CATERING_MANAGER') {
    throw new ApiError(400, 'manager must be a catering manager', ['manager']);
  }
  return manager.id;
}

/** Create — validates the category reference (§3) before writing. */
export async function createManagedPackage(
  user: AuthUser,
  body: CreatePackageBody,
): Promise<PackageRecord> {
  const manager = await resolveManager(user, body.manager);
  const category = await findCategoryById(body.category);
  if (!category) throw new ApiError(400, 'category does not exist', ['category']);

  const input: PackageInput = { ...body, manager };
  return insertPackage(input);
}

/**
 * Update — ownership (§5: managers only their own; admins any) and
 * category reference checks. `visibility` is admin-only moderation.
 */
export async function updateManagedPackage(
  user: AuthUser,
  id: string,
  patch: UpdatePackageBody,
): Promise<PackageRecord> {
  const record = await findPackageById(id);
  if (!record) throw new ApiError(404, 'Package not found');
  if (user.role !== 'ADMIN' && record.manager !== user.id) {
    throw new ApiError(403, 'You can only manage your own packages');
  }
  if (patch.visibility !== undefined && user.role !== 'ADMIN') {
    throw new ApiError(403, 'Only an admin can change package visibility');
  }
  if (patch.category) {
    const category = await findCategoryById(patch.category);
    if (!category) throw new ApiError(400, 'category does not exist', ['category']);
  }

  const updated = await updatePackageById(id, patch);
  if (!updated) throw new ApiError(404, 'Package not found');
  return updated;
}

/**
 * Delete — ownership as above; §3: a package referenced by bookings is
 * never deleted (snapshots keep booking history intact).
 */
export async function deleteManagedPackage(user: AuthUser, id: string): Promise<void> {
  const record = await findPackageById(id);
  if (!record) throw new ApiError(404, 'Package not found');
  if (user.role !== 'ADMIN' && record.manager !== user.id) {
    throw new ApiError(403, 'You can only manage your own packages');
  }

  const bookings = await countBookingsByPackage(id);
  if (bookings > 0) {
    throw new ApiError(409, 'Package has bookings and cannot be deleted');
  }

  await deletePackageById(id);
}
