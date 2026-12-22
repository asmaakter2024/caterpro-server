import { ObjectId } from 'mongodb';
import type { ValidationResult, Validator } from '../../middleware/validate.js';

/** Validated create body (POST /api/admin/categories). */
export interface CreateCategoryBody {
  name: string;
  description?: string;
  image?: string;
}

/** Validated update body (PATCH /api/admin/categories/:id) — at least one field. */
export type UpdateCategoryBody = Partial<CreateCategoryBody>;

const NAME_MAX = 80;
const TEXT_MAX = 500;

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

/**
 * Shared native field parsing (§5.6 — no validation library).
 * `partial: false` requires `name`; `partial: true` requires ≥1 known field.
 */
function parseBody(raw: unknown, partial: boolean): ValidationResult<UpdateCategoryBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const body = raw as Record<string, unknown>;
  const errors: string[] = [];
  const data: UpdateCategoryBody = {};

  if (!partial && body.name === undefined) {
    errors.push('name is required');
  } else if (body.name !== undefined) {
    const name = asString(body.name);
    if (name === null) errors.push('name must be a string');
    else if (name.length === 0) errors.push('name is required');
    else if (name.length > NAME_MAX) errors.push(`name must be at most ${NAME_MAX} characters`);
    else data.name = name;
  }

  for (const key of ['description', 'image'] as const) {
    if (body[key] === undefined) continue;
    const value = asString(body[key]);
    if (value === null) errors.push(`${key} must be a string`);
    else if (value.length > TEXT_MAX) errors.push(`${key} must be at most ${TEXT_MAX} characters`);
    else data[key] = value;
  }

  if (partial && errors.length === 0 && Object.keys(data).length === 0) {
    errors.push('at least one of name, description or image is required');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, data };
}

export function parseCreateCategoryBody(raw: unknown): ValidationResult<CreateCategoryBody> {
  const result = parseBody(raw, false);
  if (!result.ok) return result;
  const { name } = result.data;
  if (!name) return { ok: false, errors: ['name is required'] };
  return { ok: true, data: { name, description: result.data.description, image: result.data.image } };
}

export const parseUpdateCategoryBody = (raw: unknown): ValidationResult<UpdateCategoryBody> =>
  parseBody(raw, true);

/** Validates `:id` params (Express exposes them read-only — controller re-parses). */
export function parseCategoryIdParam(raw: unknown): ValidationResult<{ id: string }> {
  const id = typeof (raw as { id?: unknown } | undefined)?.id === 'string'
    ? (raw as { id: string }).id
    : '';
  if (!ObjectId.isValid(id)) return { ok: false, errors: ['id must be a valid id'] };
  return { ok: true, data: { id } };
}

export const createCategoryBody: Validator = (value) => parseCreateCategoryBody(value);
export const updateCategoryBody: Validator = (value) => parseUpdateCategoryBody(value);
export const categoryIdParam: Validator = (value) => parseCategoryIdParam(value);
