import type { RequestHandler } from 'express';
import { ApiError } from '../lib/apiError.js';

/** Result of a single native validator — success carries the parsed value. */
export type ValidationResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

export type Validator<T = unknown> = (value: unknown) => ValidationResult<T>;

export interface ValidationSchemas {
  body?: Validator;
  params?: Validator;
  query?: Validator;
}

/**
 * Generic request validation middleware — native TypeScript/JavaScript only,
 * no validation library (§5.6). Every module owns its validators in
 * `validation.ts` and passes them in:
 *
 *   validate({ body: createBookingBody, params: idParam, query: packageListQuery })
 *
 * - Fails with 400 and a list of field errors when any part is invalid.
 * - The parsed body replaces `req.body`, so controllers only ever see
 *   validated data.
 * - `params`/`query` are validated for rejection; Express exposes them
 *   read-only, so controllers read the (already validated) originals and
 *   parse individual values as needed.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    try {
      const errors: string[] = [];

      if (schemas.body) {
        const result = schemas.body(req.body);
        if (result.ok) req.body = result.data;
        else errors.push(...result.errors);
      }
      if (schemas.params) {
        const result = schemas.params(req.params);
        if (!result.ok) errors.push(...result.errors);
      }
      if (schemas.query) {
        const result = schemas.query(req.query);
        if (!result.ok) errors.push(...result.errors);
      }

      if (errors.length > 0) throw new ApiError(400, 'Validation failed', errors);
      next();
    } catch (error) {
      next(error);
    }
  };
}
