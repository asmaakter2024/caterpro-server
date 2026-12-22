import { ObjectId, type Collection, type Document } from 'mongodb';
import { getCollection } from './index.js';

/** Category DTO — §3 `categories` (admin CRUD, referenced by packages). */
export interface Category {
  id: string;
  name: string;
  description: string;
  image: string;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
}

interface CategoryDoc extends Document {
  name?: string;
  description?: string;
  image?: string;
  isActive?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CategoryInput {
  name: string;
  description: string;
  image: string;
}

function toCategory(doc: CategoryDoc): Category {
  return {
    id: String(doc._id),
    name: (doc.name as string) ?? '',
    description: (doc.description as string) ?? '',
    image: (doc.image as string) ?? '',
    createdAt: (doc.createdAt as Date) ?? null,
    updatedAt: (doc.updatedAt as Date) ?? null,
  };
}

async function categories(): Promise<Collection<CategoryDoc>> {
  return getCollection<CategoryDoc>('categories');
}

/** Insert a new category (name uniqueness is checked by the service). */
export async function insertCategory(input: CategoryInput): Promise<Category> {
  const now = new Date();
  const doc = await (await categories()).insertOne({ ...input, isActive: true, createdAt: now, updatedAt: now });
  return { id: String(doc.insertedId), ...input, createdAt: now, updatedAt: now };
}

/** Public filter list: active only (a missing `isActive` counts as active), name asc. */
export async function findActiveCategories(): Promise<Category[]> {
  const docs = await (await categories())
    .find({ isActive: { $ne: false } })
    .project({ name: 1, description: 1, image: 1, createdAt: 1, updatedAt: 1 })
    .sort({ name: 1 })
    .toArray();
  return docs.map(toCategory);
}

export async function findCategoryById(id: string): Promise<Category | null> {
  if (!ObjectId.isValid(id)) return null;
  const doc = await (await categories()).findOne({ _id: new ObjectId(id) });
  return doc ? toCategory(doc) : null;
}

/** Uniqueness lookup for `name` (§3 — unique). */
export async function findCategoryByName(name: string): Promise<Category | null> {
  const doc = await (await categories()).findOne({ name });
  return doc ? toCategory(doc) : null;
}

/** Partial update — only the provided fields are written. */
export async function updateCategory(
  id: string,
  patch: Partial<CategoryInput>,
): Promise<Category | null> {
  if (!ObjectId.isValid(id)) return null;
  const result = await (await categories()).findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: { ...patch, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  return result ? toCategory(result) : null;
}

export async function deleteCategory(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const result = await (await categories()).deleteOne({ _id: new ObjectId(id) });
  return result.deletedCount === 1;
}
