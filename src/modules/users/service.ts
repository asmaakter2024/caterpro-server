import { ObjectId } from 'mongodb';
import { ApiError } from '../../lib/apiError.js';
import { getMongoClient } from '../../config/db.js';
import { getAuth } from '../../lib/auth.js';
import { findUserProfileById, type UserProfile } from '../../db/users.js';
import type { CreateManagerBody, UpdateBusinessProfileBody, UpdateProfileBody } from './validation.js';

export interface CreatedManager {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface ResetManagerPasswordResult {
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

/**
 * Admin-only password reset for an existing CATERING_MANAGER account.
 * The password hash is changed only through Better Auth's supported
 * `setUserPassword` admin API (no direct writes to `accounts.password`).
 */
export async function resetManagerPasswordForAccount(
  target: string,
  newPassword: string,
  headers: Headers,
): Promise<ResetManagerPasswordResult> {
  const users = getMongoClient().db().collection('users');

  let manager;
  if (ObjectId.isValid(target)) {
    manager = await users.findOne({ _id: new ObjectId(target) });
  } else {
    const safe = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    manager = await users.findOne({ email: new RegExp(`^${safe}$`, 'i') });
  }

  if (!manager || manager.role !== 'CATERING_MANAGER') {
    throw new ApiError(404, 'CATERING_MANAGER account not found');
  }

  const userId = String(manager._id);
  await getAuth().api.setUserPassword({
    body: { userId, newPassword },
    headers,
  });

  return {
    id: userId,
    name: typeof manager.name === 'string' ? manager.name : '',
    email: typeof manager.email === 'string' ? manager.email : '',
    role: 'CATERING_MANAGER',
  };
}

/**
 * Update the authenticated user's own editable profile fields only (§4/§5).
 * The user id comes exclusively from `req.user` (JWT + DB re-read); role,
 * email and isActive are never in the update object even if supplied.
 */
export async function updateOwnProfile(
  userId: string,
  patch: UpdateProfileBody,
): Promise<UserProfile> {
  if (!ObjectId.isValid(userId)) throw new ApiError(404, 'Account no longer exists');

  const fields: {
    name?: string;
    phone?: string;
    address?: string;
    image?: string;
    updatedAt: Date;
  } = { updatedAt: new Date() };

  if (patch.name !== undefined) fields.name = patch.name;
  if (patch.phone !== undefined) fields.phone = patch.phone;
  if (patch.address !== undefined) fields.address = patch.address;
  if (patch.image !== undefined) fields.image = patch.image;

  const result = await getMongoClient()
    .db()
    .collection('users')
    .updateOne({ _id: new ObjectId(userId) }, { $set: fields });
  if (result.matchedCount === 0) throw new ApiError(404, 'Account no longer exists');

  const profile = await findUserProfileById(userId);
  if (!profile) throw new ApiError(404, 'Account no longer exists');
  return profile;
}

/**
 * Update a CATERING_MANAGER's own business profile fields (§4 manager profile).
 * The user id comes only from `req.user`; the route's role middleware restricts
 * access to managers and validation whitelists business fields only.
 */
export async function updateOwnBusinessProfile(
  userId: string,
  patch: UpdateBusinessProfileBody,
): Promise<UserProfile> {
  if (!ObjectId.isValid(userId)) throw new ApiError(404, 'Account no longer exists');

  const fields: {
    businessName?: string;
    businessDescription?: string;
    businessPhone?: string;
    businessAddress?: string;
    businessImage?: string;
    updatedAt: Date;
  } = { updatedAt: new Date() };

  if (patch.businessName !== undefined) fields.businessName = patch.businessName;
  if (patch.businessDescription !== undefined) {
    fields.businessDescription = patch.businessDescription;
  }
  if (patch.businessPhone !== undefined) fields.businessPhone = patch.businessPhone;
  if (patch.businessAddress !== undefined) fields.businessAddress = patch.businessAddress;
  if (patch.businessImage !== undefined) fields.businessImage = patch.businessImage;

  const result = await getMongoClient()
    .db()
    .collection('users')
    .updateOne({ _id: new ObjectId(userId) }, { $set: fields });
  if (result.matchedCount === 0) throw new ApiError(404, 'Account no longer exists');

  const profile = await findUserProfileById(userId);
  if (!profile) throw new ApiError(404, 'Account no longer exists');
  return profile;
}
