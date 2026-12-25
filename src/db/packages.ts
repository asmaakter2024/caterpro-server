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

/** Embedded menu item (§3 `menuItems[]` — stored inside the package document). */
export interface MenuItem {
  id: string;
  name: string;
  image: string;
  description: string;
  foodCategory: string;
}

/** Full package record (detail / manager views) — includes owner and flags. */
export interface PackageRecord extends PublicPackage {
  manager: string;
  menuItems: MenuItem[];
  isActive: boolean;
  visibility: boolean;
}

/** Published package details used as live grounding data for the AI assistant (§8). */
export interface PublishedPackageData {
  id: string;
  name: string;
  description: string;
  category: string | null;
  pricePerPerson: number;
  minGuestCount: number;
  additionalInfo: string;
  manager: string;
  menuItems: MenuItem[];
}

interface PackageDoc extends Document {
  name?: string;
  description?: string;
  image?: string;
  category?: unknown;
  pricePerPerson?: number;
  minGuestCount?: number;
  additionalInfo?: string;
  manager?: unknown;
  menuItems?: unknown;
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

/** Input for creating a package (service resolves `manager` and `category`). */
export interface MenuItemInput {
  name: string;
  image?: string;
  description?: string;
  foodCategory: string;
}

export interface PackageInput {
  name: string;
  description: string;
  image: string;
  category: string;
  pricePerPerson: number;
  minGuestCount: number;
  additionalInfo: string;
  manager: string;
  menuItems: MenuItemInput[];
}

/** Partial update — `manager` is never editable (ownership is fixed at creation). */
export type PackagePatch = Partial<Omit<PackageInput, 'manager'>> & {
  isActive?: boolean;
  visibility?: boolean;
};

/**
 * Public visibility: only active packages that the admin has not hidden
 * (§3 `isActive` / `visibility` — a missing `visibility` means visible).
 * Search is regex-escaped: the pattern comes from the client.
 */
function buildFilter(filter: PackageListFilter): Document {
  const query: Document = { isActive: true, visibility: { $ne: false } };

  if (filter.category && ObjectId.isValid(filter.category)) {
    // Match either stored form: string id or ObjectId.
    query.category = { $in: [filter.category, new ObjectId(filter.category)] };
  }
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

function mapPublic(doc: PackageDoc): PublicPackage {
  return {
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
  };
}

function mapMenuItems(raw: unknown): MenuItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const doc = (item ?? {}) as { _id?: unknown; name?: string; image?: string; description?: string; foodCategory?: string };
    return {
      id: doc._id ? String(doc._id) : '',
      name: doc.name ?? '',
      image: doc.image ?? '',
      description: doc.description ?? '',
      foodCategory: doc.foodCategory ?? '',
    };
  });
}

function mapRecord(doc: PackageDoc): PackageRecord {
  return {
    ...mapPublic(doc),
    manager: doc.manager ? String(doc.manager) : '',
    menuItems: mapMenuItems(doc.menuItems),
    isActive: doc.isActive !== false,
    visibility: doc.visibility !== false,
  };
}

function mapPublished(doc: PackageDoc): PublishedPackageData {
  return {
    id: String(doc._id),
    name: (doc.name as string) ?? '',
    description: (doc.description as string) ?? '',
    category: doc.category ? String(doc.category) : null,
    pricePerPerson: (doc.pricePerPerson as number) ?? 0,
    minGuestCount: (doc.minGuestCount as number) ?? 0,
    additionalInfo: (doc.additionalInfo as string) ?? '',
    manager: doc.manager ? String(doc.manager) : '',
    menuItems: mapMenuItems(doc.menuItems),
  };
}

function toStoredMenuItems(items: MenuItemInput[]): Document[] {
  return items.map((item) => ({
    _id: new ObjectId(),
    name: item.name,
    image: item.image ?? '',
    description: item.description ?? '',
    foodCategory: item.foodCategory,
  }));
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

  return docs.map(mapPublic);
}

/** Public detail — active and not admin-hidden only (§5). */
export async function findPublicPackageById(id: string): Promise<PackageRecord | null> {
  if (!ObjectId.isValid(id)) return null;
  const doc = await (await packages()).findOne({
    _id: new ObjectId(id),
    isActive: true,
    visibility: { $ne: false },
  });
  return doc ? mapRecord(doc) : null;
}

/**
 * Every published package (active and not admin-hidden) with its embedded
 * menu items — read-only grounding data for the AI assistant (§8).
 */
export async function findPublishedPackages(): Promise<PublishedPackageData[]> {
  const docs = await (await packages())
    .find({ isActive: true, visibility: { $ne: false } })
    .project({
      name: 1,
      description: 1,
      category: 1,
      pricePerPerson: 1,
      minGuestCount: 1,
      additionalInfo: 1,
      manager: 1,
      menuItems: 1,
    })
    .sort({ name: 1, _id: 1 })
    .toArray();
  return docs.map(mapPublished);
}

/** Any package by id — ownership checks before manager edits/deletes (§5). */
export async function findPackageById(id: string): Promise<PackageRecord | null> {
  if (!ObjectId.isValid(id)) return null;
  const doc = await (await packages()).findOne({ _id: new ObjectId(id) });
  return doc ? mapRecord(doc) : null;
}

/** Manager view: every package owned by one manager (any status). */
export async function findPackagesByManager(managerId: string): Promise<PackageRecord[]> {
  const docs = await (await packages()).find({ manager: managerId }).sort({ createdAt: -1 }).toArray();
  return docs.map(mapRecord);
}

/** Admin view: every package, newest first. */
export async function findAllPackages(): Promise<PackageRecord[]> {
  const docs = await (await packages()).find({}).sort({ createdAt: -1 }).toArray();
  return docs.map(mapRecord);
}

/** Insert a new package — flags default to visible/active, menu ids generated. */
export async function insertPackage(input: PackageInput): Promise<PackageRecord> {
  const now = new Date();
  const doc = {
    name: input.name,
    description: input.description,
    image: input.image,
    category: input.category,
    pricePerPerson: input.pricePerPerson,
    minGuestCount: input.minGuestCount,
    additionalInfo: input.additionalInfo,
    manager: input.manager,
    menuItems: toStoredMenuItems(input.menuItems),
    isActive: true,
    visibility: true,
    createdAt: now,
    updatedAt: now,
  };
  const result = await (await packages()).insertOne(doc);
  return mapRecord({ ...doc, _id: result.insertedId } as PackageDoc);
}

/** Partial update; a provided `menuItems` array replaces the whole list (§3). */
export async function updatePackageById(
  id: string,
  patch: PackagePatch,
): Promise<PackageRecord | null> {
  if (!ObjectId.isValid(id)) return null;

  const { menuItems, ...rest } = patch;
  const $set: Document = { ...rest, updatedAt: new Date() };
  if (menuItems) $set.menuItems = toStoredMenuItems(menuItems);

  const updated = await (await packages()).findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set },
    { returnDocument: 'after' },
  );
  return updated ? mapRecord(updated) : null;
}

export async function deletePackageById(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const result = await (await packages()).deleteOne({ _id: new ObjectId(id) });
  return result.deletedCount === 1;
}
