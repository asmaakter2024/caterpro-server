import { ApiError } from '../../lib/apiError.js';
import { findUserProfileById, type UserProfile } from '../../db/users.js';

/**
 * Profile of the authenticated user (`GET /api/auth/me`, §4).
 *
 * `requireAuth` has already verified the Better Auth JWT and re-read the user,
 * so this service only fetches the full profile — no credentials are ever
 * accepted from the client.
 */
export async function getOwnProfile(userId: string): Promise<UserProfile> {
  const profile = await findUserProfileById(userId);
  if (!profile) throw new ApiError(404, 'Account no longer exists');
  return profile;
}
