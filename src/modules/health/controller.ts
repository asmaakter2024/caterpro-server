import type { Request, Response } from 'express';
import { getDb } from '../../config/db.js';

/** Upper bound for the readiness probe — a hung DB must not hang the probe. */
const PING_TIMEOUT_MS = 3000;

/** Reachability check: a single `ping` command against the application database. */
async function pingMongo(): Promise<void> {
  const db = await getDb();
  await db.command({ ping: 1 }, { timeoutMS: PING_TIMEOUT_MS });
}

/**
 * Health check used for startup/readiness verification.
 * - 200 when MongoDB answers `ping` (reachable).
 * - 503 when the database is missing, unreachable, or too slow.
 * Reports process status only — no business data, no secrets.
 */
export async function health(_req: Request, res: Response): Promise<void> {
  const body = {
    service: 'caterpro-api',
    timestamp: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
  };

  try {
    await Promise.race([
      pingMongo(),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error('MongoDB ping timed out')),
          PING_TIMEOUT_MS,
        );
        timer.unref();
      }),
    ]);
    res.status(200).json({ status: 'ok', ...body });
  } catch {
    res.status(503).json({ status: 'unavailable', ...body });
  }
}
