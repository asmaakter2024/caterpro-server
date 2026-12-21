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
