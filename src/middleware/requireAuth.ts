import type { RequestHandler } from 'express';
import { ApiError } from '../lib/apiError.js';
import { getAuth } from '../lib/auth.js';
import { findUserById } from '../db/users.js';

/**
 * JWT verification middleware (§5.2).
 *
 * 1. Reads `Authorization: Bearer <token>`.
 * 2. Verifies it with Better Auth's JWT plugin.
 * 3. Re-reads the user from the DB — the role always comes from the server side,
 *    never from client-supplied claims.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new ApiError(401, 'Missing or malformed Authorization header');
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) throw new ApiError(401, 'Missing access token');

    const { payload } = await getAuth().api.verifyJWT({ body: { token } });
    if (!payload?.sub) throw new ApiError(401, 'Invalid or expired access token');

    const user = await findUserById(payload.sub);
    if (!user) throw new ApiError(401, 'Account no longer exists');
    if (!user.isActive) throw new ApiError(403, 'This account has been deactivated');

    req.user = { id: user.id, role: user.role, email: user.email, name: user.name };
    next();
  } catch (error) {
    next(error);
  }
};
