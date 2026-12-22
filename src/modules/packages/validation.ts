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

// ---------------------------------------------------------------------------
// Package bodies (POST / PATCH, §3 field rules)
// ---------------------------------------------------------------------------

/** Validated create body (POST /api/manager/packages). */
export interface CreatePackageBody {
  name: string;
  description: string;
  image: string;
  category: string;
  pricePerPerson: number;
  minGuestCount: number;
  additionalInfo: string;
  menuItems: MenuItemBody[];
  /** Admin only — managers always create packages owned by themselves. */
  manager?: string;
}

/** Validated update body — at least one editable field. */
export type UpdatePackageBody = Partial<Omit<CreatePackageBody, 'manager'>> & {
  isActive?: boolean;
  visibility?: boolean;
};

export interface MenuItemBody {
  name: string;
  image: string;
  description: string;
  foodCategory: string;
}

const NAME_MAX = 100;
const TEXT_MAX = 1000;
const SHORT_MAX = 500;
const IMAGE_MAX = 500;
const MENU_MAX = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Optional/required trimmed string field with length rules. */
function readString(
  body: Record<string, unknown>,
  key: string,
  opts: { required: boolean; max: number },
  errors: string[],
): string | undefined {
  const raw = body[key];
  if (raw === undefined) {
    if (opts.required) errors.push(`${key} is required`);
    return undefined;
  }
  if (typeof raw !== 'string') {
    errors.push(`${key} must be a string`);
    return undefined;
  }
  const value = raw.trim();
  if (opts.required && value === '') {
    errors.push(`${key} is required`);
    return undefined;
  }
  if (value.length > opts.max) {
    errors.push(`${key} must be at most ${opts.max} characters`);
    return undefined;
  }
  // Empty optional strings mean "not provided".
  return value === '' ? undefined : value;
}

/** Integer field (prices are integer minor units, §7; counts ≥ min). */
function readInt(
  body: Record<string, unknown>,
  key: string,
  opts: { required: boolean; min: number },
  errors: string[],
): number | undefined {
  const raw = body[key];
  if (raw === undefined) {
    if (opts.required) errors.push(`${key} is required`);
    return undefined;
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < opts.min) {
    errors.push(`${key} must be an integer >= ${opts.min}`);
    return undefined;
  }
  return raw;
}

function readBoolean(body: Record<string, unknown>, key: string, errors: string[]): boolean | undefined {
  const raw = body[key];
  if (raw === undefined) return undefined;
  if (typeof raw !== 'boolean') {
    errors.push(`${key} must be a boolean`);
    return undefined;
  }
  return raw;
}

/** Embedded menu items (§3): name + foodCategory required per item. */
function readMenuItems(body: Record<string, unknown>, errors: string[]): MenuItemBody[] | undefined {
  const raw = body.menuItems;
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    errors.push('menuItems must be an array');
    return undefined;
  }
  if (raw.length > MENU_MAX) {
    errors.push(`menuItems must contain at most ${MENU_MAX} items`);
    return undefined;
  }

  const items: MenuItemBody[] = [];
  raw.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push(`menuItems[${index}] must be an object`);
      return;
    }
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const foodCategory = typeof item.foodCategory === 'string' ? item.foodCategory.trim() : '';
    const image = typeof item.image === 'string' ? item.image.trim() : '';
    const description = typeof item.description === 'string' ? item.description.trim() : '';

    if (!name) errors.push(`menuItems[${index}].name is required`);
    else if (name.length > NAME_MAX) errors.push(`menuItems[${index}].name must be at most ${NAME_MAX} characters`);
    if (!foodCategory) errors.push(`menuItems[${index}].foodCategory is required`);
    else if (foodCategory.length > SHORT_MAX) errors.push(`menuItems[${index}].foodCategory must be at most ${SHORT_MAX} characters`);
    if (image.length > IMAGE_MAX) errors.push(`menuItems[${index}].image must be at most ${IMAGE_MAX} characters`);
    if (description.length > SHORT_MAX) errors.push(`menuItems[${index}].description must be at most ${SHORT_MAX} characters`);

    if (name && foodCategory && name.length <= NAME_MAX && image.length <= IMAGE_MAX && description.length <= SHORT_MAX) {
      items.push({ name, foodCategory, image, description });
    }
  });
  return items;
}

/** POST body — required: name, description, category, pricePerPerson, minGuestCount. */
export function parseCreatePackageBody(raw: unknown): ValidationResult<CreatePackageBody> {
  if (!isRecord(raw)) return { ok: false, errors: ['body must be an object'] };

  const errors: string[] = [];
  const name = readString(raw, 'name', { required: true, max: NAME_MAX }, errors);
  const description = readString(raw, 'description', { required: true, max: TEXT_MAX }, errors);
  const image = readString(raw, 'image', { required: false, max: IMAGE_MAX }, errors) ?? '';
  const category = readString(raw, 'category', { required: true, max: 64 }, errors);
  if (category !== undefined && !ObjectId.isValid(category)) errors.push('category must be a valid id');
  const pricePerPerson = readInt(raw, 'pricePerPerson', { required: true, min: 0 }, errors);
  const minGuestCount = readInt(raw, 'minGuestCount', { required: true, min: 1 }, errors);
  const additionalInfo = readString(raw, 'additionalInfo', { required: false, max: TEXT_MAX }, errors) ?? '';
  const menuItems = readMenuItems(raw, errors) ?? [];
  const manager = readString(raw, 'manager', { required: false, max: 64 }, errors);
  if (manager !== undefined && !ObjectId.isValid(manager)) errors.push('manager must be a valid id');

  if (
    errors.length > 0 ||
    name === undefined ||
    description === undefined ||
    category === undefined ||
    pricePerPerson === undefined ||
    minGuestCount === undefined
  ) {
    return { ok: false, errors: errors.length > 0 ? errors : ['invalid input'] };
  }

  return {
    ok: true,
    data: { name, description, image, category, pricePerPerson, minGuestCount, additionalInfo, menuItems, manager },
  };
}

/** PATCH body — every field optional, but at least one must be present. */
export function parseUpdatePackageBody(raw: unknown): ValidationResult<UpdatePackageBody> {
  if (!isRecord(raw)) return { ok: false, errors: ['body must be an object'] };

  const errors: string[] = [];
  const data: UpdatePackageBody = {};

  const name = readString(raw, 'name', { required: false, max: NAME_MAX }, errors);
  if (name !== undefined) data.name = name;
  const description = readString(raw, 'description', { required: false, max: TEXT_MAX }, errors);
  if (description !== undefined) data.description = description;
  const image = readString(raw, 'image', { required: false, max: IMAGE_MAX }, errors);
  if (image !== undefined) data.image = image;
  const category = readString(raw, 'category', { required: false, max: 64 }, errors);
  if (category !== undefined) {
    if (!ObjectId.isValid(category)) errors.push('category must be a valid id');
    else data.category = category;
  }
  const pricePerPerson = readInt(raw, 'pricePerPerson', { required: false, min: 0 }, errors);
  if (pricePerPerson !== undefined) data.pricePerPerson = pricePerPerson;
  const minGuestCount = readInt(raw, 'minGuestCount', { required: false, min: 1 }, errors);
  if (minGuestCount !== undefined) data.minGuestCount = minGuestCount;
  const additionalInfo = readString(raw, 'additionalInfo', { required: false, max: TEXT_MAX }, errors);
  if (additionalInfo !== undefined) data.additionalInfo = additionalInfo;
  const menuItems = readMenuItems(raw, errors);
  if (menuItems !== undefined) data.menuItems = menuItems;
  const isActive = readBoolean(raw, 'isActive', errors);
  if (isActive !== undefined) data.isActive = isActive;
  const visibility = readBoolean(raw, 'visibility', errors);
  if (visibility !== undefined) data.visibility = visibility;

  if (errors.length > 0) return { ok: false, errors };
  if (Object.keys(data).length === 0) {
    return { ok: false, errors: ['at least one field is required'] };
  }
  return { ok: true, data };
}

/** `:id` params (Express exposes them read-only — controller re-parses). */
export function parsePackageIdParam(raw: unknown): ValidationResult<{ id: string }> {
  const id = typeof (raw as { id?: unknown } | undefined)?.id === 'string'
    ? (raw as { id: string }).id
    : '';
  if (!ObjectId.isValid(id)) return { ok: false, errors: ['id must be a valid id'] };
  return { ok: true, data: { id } };
}

export const createPackageBody: Validator = (value) => parseCreatePackageBody(value);
export const updatePackageBody: Validator = (value) => parseUpdatePackageBody(value);
export const packageIdParam: Validator = (value) => parsePackageIdParam(value);
