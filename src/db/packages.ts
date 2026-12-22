import { ObjectId, type Collection, type Document } from 'mongodb';
import { getCollection } from './index.js';

/** Public package DTO — §3 `packages`, returned by the public list endpoint. */
export interface PublicPackage {
  id: string;
  name: string;
  description: string;
  image: string;
  category: string | null;
  pricePerPerson: number;
  minGuestCount: number;
  additionalInfo: string;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
}

/** Native driver document shape (§3 `packages`; embedded menuItems are not listed). */
interface PackageDoc extends Document {
  name?: string;
  description?: string;
  image?: string;
  category?: unknown;
  pricePerPerson?: number;
  minGuestCount?: number;
  additionalInfo?: string;
  isActive?: boolean;
  visibility?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

/** Already-validated list filters built by the packages service. */
export interface PackageListFilter {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
}

/**
 * Public visibility: only active packages that the admin has not hidden
 * (§3 `isActive` / `visibility` — a missing `visibility` means visible).
 * Search is regex-escaped: the pattern comes from the client.
 */
function buildFilter(filter: PackageListFilter): Document {
  const query: Document = { isActive: true, visibility: { $ne: false } };

  if (filter.category) query.category = filter.category;
  if (filter.search) {
    const safe = filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.name = { $regex: safe, $options: 'i' };
  }
  if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
    query.pricePerPerson = {
      ...(filter.minPrice !== undefined ? { $gte: filter.minPrice } : {}),
      ...(filter.maxPrice !== undefined ? { $lte: filter.maxPrice } : {}),
    };
  }

  return query;
}

async function packages(): Promise<Collection<PackageDoc>> {
  return getCollection<PackageDoc>('packages');
}

/** Total number of public packages matching the filter (drives pagination). */
export async function countPublicPackages(filter: PackageListFilter): Promise<number> {
  return (await packages()).countDocuments(buildFilter(filter));
}

/**
 * How many packages reference a category — lets the categories service block
 * deleting a category that is still in use. Matches string and ObjectId forms.
 */
export async function countPackagesByCategory(categoryId: string): Promise<number> {
  if (!ObjectId.isValid(categoryId)) return 0;
  return (await packages()).countDocuments({
    category: { $in: [categoryId, new ObjectId(categoryId)] },
  });
}

/** One page of public packages, sorted by price; menuItems excluded from lists. */
export async function findPublicPackages(
  filter: PackageListFilter,
  options: { skip: number; limit: number; sort: 1 | -1 },
): Promise<PublicPackage[]> {
  const docs = await (await packages())
    .find(buildFilter(filter))
    .project({
      name: 1,
      description: 1,
      image: 1,
      category: 1,
      pricePerPerson: 1,
      minGuestCount: 1,
      additionalInfo: 1,
      createdAt: 1,
      updatedAt: 1,
    })
    // `_id` tiebreak keeps pagination stable when prices are equal.
    .sort({ pricePerPerson: options.sort, _id: -1 })
    .skip(options.skip)
    .limit(options.limit)
    .toArray();

  return docs.map((doc) => ({
    id: String(doc._id),
    name: (doc.name as string) ?? '',
    description: (doc.description as string) ?? '',
    image: (doc.image as string) ?? '',
    category: doc.category ? String(doc.category) : null,
    pricePerPerson: (doc.pricePerPerson as number) ?? 0,
    minGuestCount: (doc.minGuestCount as number) ?? 0,
    additionalInfo: (doc.additionalInfo as string) ?? '',
    createdAt: (doc.createdAt as Date) ?? null,
    updatedAt: (doc.updatedAt as Date) ?? null,
  }));
}
