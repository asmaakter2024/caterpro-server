import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import { createManagerAccount } from './service.js';
import { parseCreateManagerBody } from './validation.js';

/** POST /api/admin/users/managers — admin only (chain in routes.ts). */
export async function createManager(req: Request, res: Response): Promise<void> {
  const parsed = parseCreateManagerBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const user = await createManagerAccount(parsed.data);
  res.status(201).json({ success: true, user });
}
