import { countPublicPackages, findPublicPackages } from '../../db/packages.js';
import type { PublicPackage } from '../../db/packages.js';
import type { PackageListQuery } from './validation.js';

export interface PackageListResult {
  packages: PublicPackage[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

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
