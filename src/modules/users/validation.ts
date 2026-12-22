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
