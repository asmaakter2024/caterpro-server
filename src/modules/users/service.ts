import { ApiError } from '../../lib/apiError.js';
import { getMongoClient } from '../../config/db.js';
import { getAuth } from '../../lib/auth.js';
import type { CreateManagerBody } from './validation.js';

export interface CreatedManager {
  id: string;
  name: string;
  email: string;
  role: string;
}

/**
 * Admin-only manager account creation (§5.3 — only Admin grants roles;
 * self-assignment is impossible because clients can never set `role`).
 *
 * 1. duplicate-email guard (native driver, case-insensitive),
 * 2. account created through Better Auth's supported server API,
 * 3. `CATERING_MANAGER` assigned server-side with the native driver
 *    (`role` is `input: false` in the Better Auth schema extension).
 */
export async function createManagerAccount(input: CreateManagerBody): Promise<CreatedManager> {
  const users = getMongoClient().db().collection('users');

  const safe = input.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await users.findOne({ email: new RegExp(`^${safe}$`, 'i') });
  if (existing) throw new ApiError(409, 'An account with this email already exists', ['email']);

  let created: { user: { id: string } };
  try {
    created = await getAuth().api.signUpEmail({
      body: { name: input.name, email: input.email, password: input.password },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not create the account';
    // Race with another registration between our check and Better Auth's write.
    if (/exist/i.test(message)) throw new ApiError(409, 'An account with this email already exists', ['email']);
    throw new ApiError(400, message);
  }

  const update = await users.updateOne({ email: input.email }, { $set: { role: 'CATERING_MANAGER' } });
  if (update.matchedCount === 0) {
    throw new ApiError(500, 'Account created but the CATERING_MANAGER role could not be assigned');
  }

  return { id: created.user.id, name: input.name, email: input.email, role: 'CATERING_MANAGER' };
}
