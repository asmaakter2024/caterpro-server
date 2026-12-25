import { ObjectId } from 'mongodb';
import type { ValidationResult, Validator } from '../../middleware/validate.js';

/** Validated body for POST /api/payments/checkout — bookingId only (never amounts). */
export interface CheckoutBody {
  bookingId: string;
}

/** Native TS validation (§5.6): plain object + valid booking ObjectId. */
export function parseCheckoutBody(raw: unknown): ValidationResult<CheckoutBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const body = raw as Record<string, unknown>;
  const bookingId = typeof body.bookingId === 'string' ? body.bookingId.trim() : '';

  if (!bookingId) return { ok: false, errors: ['bookingId is required'] };
  if (!ObjectId.isValid(bookingId)) {
    return { ok: false, errors: ['bookingId must be a valid id'] };
  }
  return { ok: true, data: { bookingId } };
}

export const checkoutBody: Validator = (value) => parseCheckoutBody(value);
