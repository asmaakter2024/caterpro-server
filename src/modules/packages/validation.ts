import { ObjectId } from 'mongodb';
import type { ValidationResult, Validator } from '../../middleware/validate.js';

/** Validated query for GET /api/packages (§5 — all query logic backend-side). */
export interface PackageListQuery {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: 1 | -1;
  page: number;
  limit: number;
}

export const SORTS = { price_asc: 1, price_desc: -1 } as const;

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;

/** Reads a query value only when it is a plain string (Express allows arrays). */
function str(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() : null;
}

function num(value: unknown): number | null {
  const raw = str(value);
  if (raw === null || raw === '' || !Number.isFinite(Number(raw))) return null;
  return Number(raw);
}

/**
 * Parses GET /api/packages query params into a typed object.
 * Runs twice: `validate({ query: packageListQuery })` rejects bad input with
 * 400, then the controller calls this again on the validated originals.
 */
export function parsePackageListQuery(query: Record<string, unknown>): ValidationResult<PackageListQuery> {
  const errors: string[] = [];
  const parsed: Partial<PackageListQuery> = { sort: SORTS.price_asc, page: 1, limit: DEFAULT_LIMIT };

  const search = str(query.search);
  if (query.search !== undefined && search === null) errors.push('search must be a string');
  else if (search) {
    if (search.length > 100) errors.push('search must be at most 100 characters');
    else parsed.search = search;
  }

  const category = str(query.category);
  if (query.category !== undefined && category === null) errors.push('category must be a string');
  else if (category) {
    if (!ObjectId.isValid(category)) errors.push('category must be a valid id');
    else parsed.category = category;
  }

  for (const key of ['minPrice', 'maxPrice'] as const) {
    const raw = query[key];
    if (raw === undefined) continue;
    const value = num(raw);
    if (value === null) errors.push(`${key} must be a number`);
    else if (value < 0) errors.push(`${key} must be >= 0`);
    else parsed[key] = value;
  }
  if (parsed.minPrice !== undefined && parsed.maxPrice !== undefined && parsed.minPrice > parsed.maxPrice) {
    errors.push('minPrice must be <= maxPrice');
  }

  const sort = str(query.sort);
  if (query.sort !== undefined && sort === null) errors.push('sort must be a string');
  else if (sort !== null && sort !== '' && !Object.hasOwn(SORTS, sort)) {
    errors.push('sort must be price_asc or price_desc');
  } else if (sort === 'price_desc') parsed.sort = SORTS.price_desc;

  if (query.page !== undefined) {
    const page = num(query.page);
    if (page === null || !Number.isInteger(page) || page < 1) errors.push('page must be an integer >= 1');
    else parsed.page = page;
  }

  if (query.limit !== undefined) {
    const limit = num(query.limit);
    if (limit === null || !Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      errors.push(`limit must be an integer between 1 and ${MAX_LIMIT}`);
    } else parsed.limit = limit;
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: parsed as PackageListQuery };
}

/** Validator passed to `validate({ query: packageListQuery })` in routes.ts. */
export const packageListQuery: Validator = (value) =>
  parsePackageListQuery((value ?? {}) as Record<string, unknown>);
