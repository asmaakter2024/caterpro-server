import type { Collection, Document } from 'mongodb';
import { getDb } from '../config/db.js';

export { getDb } from '../config/db.js';

/**
 * Shared collection accessor for feature modules (native driver, no ODM).
 * Feature modules must not build their own clients — they go through `db/`.
 *
 * Better Auth's own collections (with `usePlural`) are:
 * users, sessions, accounts, verifications, jwks.
 */
export async function getCollection<T extends Document = Document>(name: string): Promise<Collection<T>> {
  const db = await getDb();
  return db.collection<T>(name);
}
