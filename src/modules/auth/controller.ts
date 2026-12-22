import type { Request, Response } from 'express';
import { getOwnProfile } from './service.js';

/**
 * GET /api/auth/me — currently authenticated user's profile + role.
 * Reads the user id exclusively from `req.user` (set by `requireAuth`).
 */
export async function me(req: Request, res: Response): Promise<void> {
  const user = await getOwnProfile(req.user!.id);
  res.status(200).json({ success: true, user });
}
