import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import { getPublicPackages } from './service.js';
import { parsePackageListQuery } from './validation.js';

/**
 * GET /api/packages — public list (no auth).
 * `validate({ query: packageListQuery })` already rejected bad input in
 * routes.ts; parsing here again yields the typed query without casts.
 */
export async function listPackages(req: Request, res: Response): Promise<void> {
  const parsed = parsePackageListQuery(req.query as Record<string, unknown>);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const result = await getPublicPackages(parsed.data);
  res.status(200).json({ success: true, ...result });
}
