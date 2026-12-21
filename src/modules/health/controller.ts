import type { Request, Response } from 'express';

/**
 * Health check used for startup/readiness verification.
 * Reports process status only — no business data, no secrets.
 */
export function health(_req: Request, res: Response): void {
  res.status(200).json({
    status: 'ok',
    service: 'caterpro-api',
    timestamp: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
  });
}
