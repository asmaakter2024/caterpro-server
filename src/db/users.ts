import { ObjectId } from 'mongodb';
import { getDb } from '../config/db.js';
import type { Role } from '../types/index.js';

/** Minimal user shape needed by the auth/RBAC middleware. */
export interface UserRecord {
  id: string;
  role: Role;
  email: string;
  name: string;
  isActive: boolean;
}

/** Full profile returned by `GET /api/auth/me` (§4) — includes §3 extension fields. */
export interface UserProfile {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
  isActive: boolean;
  phone: string;
  address: string;
  businessName: string;
  businessDescription: string;
  businessPhone: string;
  businessAddress: string;
  businessImage: string;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
}

/**
 * Read-only access to Better Auth's `users` collection (§3).
 * Writes always go through Better Auth or explicit `$set` updates — never here.
 */
export async function findUserById(id: string): Promise<UserRecord | null> {
  if (!ObjectId.isValid(id)) return null;

  const db = await getDb();
  const doc = await db.collection('users').findOne({ _id: new ObjectId(id) });
  if (!doc) return null;

  return {
    id: String(doc._id),
    role: (doc.role as Role) ?? 'CUSTOMER',
    email: (doc.email as string) ?? '',
    name: (doc.name as string) ?? '',
    isActive: doc.isActive !== false,
  };
}

/**
 * Full profile for the authenticated user (`GET /api/auth/me`).
 * Extension fields (§3) default to empty values when never set.
 */
export async function findUserProfileById(id: string): Promise<UserProfile | null> {
  if (!ObjectId.isValid(id)) return null;

  const db = await getDb();
  const doc = await db.collection('users').findOne({ _id: new ObjectId(id) });
  if (!doc) return null;

  return {
    id: String(doc._id),
    name: (doc.name as string) ?? '',
    email: (doc.email as string) ?? '',
    image: (doc.image as string | null) ?? null,
    role: (doc.role as Role) ?? 'CUSTOMER',
    isActive: doc.isActive !== false,
    phone: (doc.phone as string) ?? '',
    address: (doc.address as string) ?? '',
    businessName: (doc.businessName as string) ?? '',
    businessDescription: (doc.businessDescription as string) ?? '',
    businessPhone: (doc.businessPhone as string) ?? '',
    businessAddress: (doc.businessAddress as string) ?? '',
    businessImage: (doc.businessImage as string) ?? '',
    createdAt: (doc.createdAt as Date | string) ?? null,
    updatedAt: (doc.updatedAt as Date | string) ?? null,
  };
}
