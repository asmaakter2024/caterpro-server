import { ObjectId } from 'mongodb';
import type { ValidationResult, Validator } from '../../middleware/validate.js';

/** Validated body for POST /api/admin/users/managers (admin-created account). */
export interface CreateManagerBody {
  name: string;
  email: string;
  password: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_MAX = 80;

/** Native TS validation (§5.6) — password matches Better Auth's minimum of 8. */
export function parseCreateManagerBody(raw: unknown): ValidationResult<CreateManagerBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const body = raw as Record<string, unknown>;
  const errors: string[] = [];

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name) errors.push('name is required');
  else if (name.length > NAME_MAX) errors.push(`name must be at most ${NAME_MAX} characters`);

  if (!email) errors.push('email is required');
  else if (email.length > 254 || !EMAIL_RE.test(email)) errors.push('email must be a valid email address');

  if (!password) errors.push('password is required');
  else if (password.length < 8) errors.push('password must be at least 8 characters');
  else if (password.length > 128) errors.push('password must be at most 128 characters');

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: { name, email, password } };
}

export const createManagerBody: Validator = (value) => parseCreateManagerBody(value);

/** Validated body for PATCH /api/admin/users/managers/:id/password. */
export interface ResetManagerPasswordBody {
  newPassword: string;
}

export function parseResetManagerPasswordBody(
  raw: unknown,
): ValidationResult<ResetManagerPasswordBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const body = raw as Record<string, unknown>;
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!newPassword) return { ok: false, errors: ['newPassword is required'] };
  if (newPassword.length < 8) {
    return { ok: false, errors: ['newPassword must be at least 8 characters'] };
  }
  if (newPassword.length > 128) {
    return { ok: false, errors: ['newPassword must be at most 128 characters'] };
  }
  return { ok: true, data: { newPassword } };
}

export const resetManagerPasswordBody: Validator = (value) =>
  parseResetManagerPasswordBody(value);

/**
 * `:id` for manager password reset accepts the manager's user ID or email so
 * admins can target an existing account without an extra lookup endpoint.
 */
export function parseManagerTargetParam(raw: unknown): ValidationResult<{ id: string }> {
  const id =
    typeof (raw as { id?: unknown } | undefined)?.id === 'string'
      ? (raw as { id: string }).id.trim()
      : '';
  if (!id) return { ok: false, errors: ['id is required'] };
  if (!ObjectId.isValid(id) && !(id.length <= 254 && EMAIL_RE.test(id))) {
    return { ok: false, errors: ['id must be a valid manager id or email'] };
  }
  return { ok: true, data: { id } };
}

export const managerTargetParam: Validator = (value) => parseManagerTargetParam(value);

// ---------------------------------------------------------------------------
// Own profile update (PATCH /api/users/me)
// ---------------------------------------------------------------------------

/** Only these self-service profile fields may ever be updated by a user. */
export interface UpdateProfileBody {
  name?: string;
  phone?: string;
  address?: string;
  image?: string;
}

const PROFILE_FIELDS = new Set(['name', 'phone', 'address', 'image']);
const PHONE_MAX = 40;
const ADDRESS_MAX = 500;
const IMAGE_MAX = 1000;

function readProfileString(
  body: Record<string, unknown>,
  key: 'name' | 'phone' | 'address' | 'image',
  opts: { required: boolean; max: number },
  errors: string[],
): string | undefined {
  const raw = body[key];
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') {
    errors.push(`${key} must be a string`);
    return undefined;
  }
  const value = raw.trim();
  if (opts.required && value === '') {
    errors.push(`${key} must not be empty`);
    return undefined;
  }
  if (value.length > opts.max) {
    errors.push(`${key} must be at most ${opts.max} characters`);
    return undefined;
  }
  return value;
}

/**
 * Native TS validation for PATCH /api/users/me (§5.6).
 * Whitelists only name/phone/address/image; forbidden or unknown fields
 * (notably role, email, isActive) are rejected outright.
 */
export function parseUpdateProfileBody(raw: unknown): ValidationResult<UpdateProfileBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }

  const body = raw as Record<string, unknown>;
  const errors: string[] = [];

  for (const key of Object.keys(body)) {
    if (!PROFILE_FIELDS.has(key)) errors.push(`${key} cannot be updated`);
  }

  const data: UpdateProfileBody = {};
  const name = readProfileString(body, 'name', { required: true, max: NAME_MAX }, errors);
  if (name !== undefined) data.name = name;
  const phone = readProfileString(body, 'phone', { required: false, max: PHONE_MAX }, errors);
  if (phone !== undefined) data.phone = phone;
  const address = readProfileString(body, 'address', { required: false, max: ADDRESS_MAX }, errors);
  if (address !== undefined) data.address = address;
  const image = readProfileString(body, 'image', { required: false, max: IMAGE_MAX }, errors);
  if (image !== undefined) data.image = image;

  if (errors.length > 0) return { ok: false, errors };
  if (Object.keys(data).length === 0) {
    return { ok: false, errors: ['at least one of name, phone, address or image is required'] };
  }
  return { ok: true, data };
}

export const updateProfileBody: Validator = (value) => parseUpdateProfileBody(value);

// ---------------------------------------------------------------------------
// Own business profile update (PATCH /api/users/me/business — managers only)
// ---------------------------------------------------------------------------

/** Only these business fields may be updated by a CATERING_MANAGER. */
export interface UpdateBusinessProfileBody {
  businessName?: string;
  businessDescription?: string;
  businessPhone?: string;
  businessAddress?: string;
  businessImage?: string;
}

const BUSINESS_FIELDS = new Set([
  'businessName',
  'businessDescription',
  'businessPhone',
  'businessAddress',
  'businessImage',
]);
const BUSINESS_NAME_MAX = 120;
const BUSINESS_DESCRIPTION_MAX = 1000;
const BUSINESS_PHONE_MAX = 40;
const BUSINESS_ADDRESS_MAX = 500;
const BUSINESS_IMAGE_MAX = 1000;

function readBusinessField(
  body: Record<string, unknown>,
  key: keyof UpdateBusinessProfileBody,
  max: number,
  errors: string[],
): string | undefined {
  const raw = body[key];
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') {
    errors.push(`${key} must be a string`);
    return undefined;
  }
  const value = raw.trim();
  if (value.length > max) {
    errors.push(`${key} must be at most ${max} characters`);
    return undefined;
  }
  return value;
}

/**
 * Native TS validation for PATCH /api/users/me/business (§5.6).
 * Whitelists only the five manager business fields; every other field
 * (including role, email, isActive and personal profile fields) is rejected.
 */
export function parseUpdateBusinessProfileBody(
  raw: unknown,
): ValidationResult<UpdateBusinessProfileBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }

  const body = raw as Record<string, unknown>;
  const errors: string[] = [];

  for (const key of Object.keys(body)) {
    if (!BUSINESS_FIELDS.has(key)) errors.push(`${key} cannot be updated`);
  }

  const data: UpdateBusinessProfileBody = {};
  const limits: Array<[keyof UpdateBusinessProfileBody, number]> = [
    ['businessName', BUSINESS_NAME_MAX],
    ['businessDescription', BUSINESS_DESCRIPTION_MAX],
    ['businessPhone', BUSINESS_PHONE_MAX],
    ['businessAddress', BUSINESS_ADDRESS_MAX],
    ['businessImage', BUSINESS_IMAGE_MAX],
  ];
  for (const [key, max] of limits) {
    const value = readBusinessField(body, key, max, errors);
    if (value !== undefined) data[key] = value;
  }

  if (errors.length > 0) return { ok: false, errors };
  if (Object.keys(data).length === 0) {
    return {
      ok: false,
      errors: [
        'at least one of businessName, businessDescription, businessPhone, businessAddress or businessImage is required',
      ],
    };
  }
  return { ok: true, data };
}

export const updateBusinessProfileBody: Validator = (value) =>
  parseUpdateBusinessProfileBody(value);
