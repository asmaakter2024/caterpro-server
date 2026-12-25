import type { Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { ApiError } from '../../lib/apiError.js';
import {
  createManagerAccount,
  resetManagerPasswordForAccount,
  updateOwnBusinessProfile,
  updateOwnProfile,
} from './service.js';
import {
  parseCreateManagerBody,
  parseManagerTargetParam,
  parseResetManagerPasswordBody,
  parseUpdateBusinessProfileBody,
  parseUpdateProfileBody,
} from './validation.js';

/** POST /api/admin/users/managers — admin only (chain in routes.ts). */
export async function createManager(req: Request, res: Response): Promise<void> {
  const parsed = parseCreateManagerBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const user = await createManagerAccount(parsed.data);
  res.status(201).json({ success: true, user });
}

/** PATCH /api/users/me — authenticated user updates only their own profile fields. */
export async function updateMe(req: Request, res: Response): Promise<void> {
  const parsed = parseUpdateProfileBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const user = await updateOwnProfile(req.user!.id, parsed.data);
  res.status(200).json({ success: true, user });
}

/** PATCH /api/users/me/business — authenticated manager updates own business profile. */
export async function updateMyBusiness(req: Request, res: Response): Promise<void> {
  const parsed = parseUpdateBusinessProfileBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const user = await updateOwnBusinessProfile(req.user!.id, parsed.data);
  res.status(200).json({ success: true, user });
}

/** PATCH /api/admin/users/managers/:id/password — admin only (chain in routes.ts). */
export async function resetManagerPassword(req: Request, res: Response): Promise<void> {
  const param = parseManagerTargetParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  const parsed = parseResetManagerPasswordBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const manager = await resetManagerPasswordForAccount(
    param.data.id,
    parsed.data.newPassword,
    fromNodeHeaders(req.headers),
  );
  res.status(200).json({ success: true, manager });
}
