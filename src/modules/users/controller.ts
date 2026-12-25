import type { Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { ApiError } from '../../lib/apiError.js';
import { createManagerAccount, resetManagerPasswordForAccount } from './service.js';
import {
  parseCreateManagerBody,
  parseManagerTargetParam,
  parseResetManagerPasswordBody,
} from './validation.js';

/** POST /api/admin/users/managers — admin only (chain in routes.ts). */
export async function createManager(req: Request, res: Response): Promise<void> {
  const parsed = parseCreateManagerBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const user = await createManagerAccount(parsed.data);
  res.status(201).json({ success: true, user });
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
