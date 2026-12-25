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
