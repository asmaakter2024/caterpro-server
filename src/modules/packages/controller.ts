import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import {
  createManagedPackage,
  deleteManagedPackage,
  getManagedPackages,
  getPublicPackage,
  getPublicPackages,
  updateManagedPackage,
} from './service.js';
import {
  parseCreatePackageBody,
  parsePackageIdParam,
  parsePackageListQuery,
  parseUpdatePackageBody,
} from './validation.js';
import { createPackageUploadSignature } from './upload.js';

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

/** GET /api/packages/:id — public detail (active packages only). */
export async function getPackageDetail(req: Request, res: Response): Promise<void> {
  const param = parsePackageIdParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  const packageDetail = await getPublicPackage(param.data.id);
  res.status(200).json({ success: true, package: packageDetail });
}

/** GET /api/manager/packages (admin: all, manager: own). */
export async function listManagerPackages(req: Request, res: Response): Promise<void> {
  const packages = await getManagedPackages(req.user!);
  res.status(200).json({ success: true, packages });
}

/** POST /api/manager/packages — 201 with the created package. */
export async function createPackage(req: Request, res: Response): Promise<void> {
  const parsed = parseCreatePackageBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const packageRecord = await createManagedPackage(req.user!, parsed.data);
  res.status(201).json({ success: true, package: packageRecord });
}

/** PATCH /api/manager/packages/:id — owner (or admin) partial update. */
export async function updatePackage(req: Request, res: Response): Promise<void> {
  const param = parsePackageIdParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  const parsed = parseUpdatePackageBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const packageRecord = await updateManagedPackage(req.user!, param.data.id, parsed.data);
  res.status(200).json({ success: true, package: packageRecord });
}

/** DELETE /api/manager/packages/:id — blocked (409) when bookings exist. */
export async function removePackage(req: Request, res: Response): Promise<void> {
  const param = parsePackageIdParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  await deleteManagedPackage(req.user!, param.data.id);
  res.status(200).json({ success: true, id: param.data.id });
}

/** POST /api/manager/packages/upload-signature — signed params for direct package-image upload (§11). */
export async function signPackageUpload(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ success: true, upload: createPackageUploadSignature() });
}
