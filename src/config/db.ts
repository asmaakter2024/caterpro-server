import { MongoClient, type Db } from 'mongodb';
import { env } from './env.js';
import { ApiError } from '../lib/apiError.js';

/**
 * MongoDB native driver connection (no Mongoose / no ODM).
 *
 * The MongoClient is created lazily and cached on `globalThis` so serverless
 * invocations reuse one connection instead of reconnecting on every request.
 * Connecting is deferred until the first query, so the server can start
 * without credentials (dev) and report a clear 503 until `MONGODB_URI` exists.
 */
const store = globalThis as typeof globalThis & { __caterproMongoClient?: MongoClient };

export function getMongoClient(): MongoClient {
  if (!env.mongodbUri) {
    throw new ApiError(503, 'Database is not configured (MONGODB_URI is missing)');
  }
  store.__caterproMongoClient ??= new MongoClient(env.mongodbUri);
  return store.__caterproMongoClient;
}

/** Returns the application database (`Db` from the connection string). */
export async function getDb(): Promise<Db> {
  const client = getMongoClient();
  await client.connect(); // no-op once connected
  return client.db();
}
