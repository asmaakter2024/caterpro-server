import type { BookingStatus } from '../../db/bookings.js';
import { ObjectId } from 'mongodb';
import type { ValidationResult, Validator } from '../../middleware/validate.js';

/** Validated create body (POST /api/bookings — customer only). */
export interface CreateBookingBody {
  packageId: string;
  /** ISO/date string; validated to be in the future (converted to Date in the service). */
  eventDate: string;
  eventType: string;
  location: string;
  guestCount: number;
  specialInstructions: string;
}

const EVENT_TYPE_MAX = 100;
const LOCATION_MAX = 200;
const INSTRUCTIONS_MAX = 1000;

function requiredString(
  body: Record<string, unknown>,
  key: string,
  max: number,
  errors: string[],
): string | undefined {
  const raw = body[key];
  if (raw === undefined) {
    errors.push(`${key} is required`);
    return undefined;
  }
  if (typeof raw !== 'string') {
    errors.push(`${key} must be a string`);
    return undefined;
  }
  const value = raw.trim();
  if (value === '') {
    errors.push(`${key} is required`);
    return undefined;
  }
  if (value.length > max) {
    errors.push(`${key} must be at most ${max} characters`);
    return undefined;
  }
  return value;
}

/** Native TS validation (§5.6): body shape + future eventDate rules. */
export function parseCreateBookingBody(raw: unknown): ValidationResult<CreateBookingBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const body = raw as Record<string, unknown>;
  const errors: string[] = [];

  const packageId = typeof body.packageId === 'string' ? body.packageId.trim() : '';
  if (!packageId) errors.push('packageId is required');
  else if (!ObjectId.isValid(packageId)) errors.push('packageId must be a valid id');

  let eventDate = '';
  const rawEventDate = body.eventDate;
  if (rawEventDate === undefined || (typeof rawEventDate === 'string' && rawEventDate.trim() === '')) {
    errors.push('eventDate is required');
  } else if (typeof rawEventDate !== 'string') {
    errors.push('eventDate must be a date string');
  } else {
    const value = rawEventDate.trim();
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) errors.push('eventDate must be a valid date');
    else if (parsed.getTime() <= Date.now()) errors.push('eventDate must be in the future');
    else eventDate = value;
  }

  const eventType = requiredString(body, 'eventType', EVENT_TYPE_MAX, errors);
  const location = requiredString(body, 'location', LOCATION_MAX, errors);

  let guestCount: number | undefined;
  const rawGuestCount = body.guestCount;
  if (rawGuestCount === undefined) {
    errors.push('guestCount is required');
  } else if (
    typeof rawGuestCount !== 'number' ||
    !Number.isInteger(rawGuestCount) ||
    rawGuestCount < 1
  ) {
    errors.push('guestCount must be an integer >= 1');
  } else {
    guestCount = rawGuestCount;
  }

  let specialInstructions = '';
  const rawInstructions = body.specialInstructions;
  if (rawInstructions !== undefined) {
    if (typeof rawInstructions !== 'string') {
      errors.push('specialInstructions must be a string');
    } else {
      const value = rawInstructions.trim();
      if (value.length > INSTRUCTIONS_MAX) {
        errors.push(`specialInstructions must be at most ${INSTRUCTIONS_MAX} characters`);
      } else {
        specialInstructions = value;
      }
    }
  }

  if (
    errors.length > 0 ||
    packageId === '' ||
    eventDate === '' ||
    eventType === undefined ||
    location === undefined ||
    guestCount === undefined
  ) {
    return { ok: false, errors: errors.length > 0 ? errors : ['invalid input'] };
  }

  return {
    ok: true,
    data: { packageId, eventDate, eventType, location, guestCount, specialInstructions },
  };
}

export const createBookingBody: Validator = (value) => parseCreateBookingBody(value);

// ---------------------------------------------------------------------------
// Manager booking status updates (PATCH /api/manager/bookings/:id/status)
// ---------------------------------------------------------------------------

/** All workflow states accepted by the API; transition rules live in the service. */
export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'REJECTED',
  'PREPARATION',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
];

export interface UpdateBookingStatusBody {
  bookingStatus: BookingStatus;
}

/** `:id` params for booking routes (Express exposes them read-only — controller re-parses). */
export function parseBookingIdParam(raw: unknown): ValidationResult<{ id: string }> {
  const id =
    typeof (raw as { id?: unknown } | undefined)?.id === 'string'
      ? (raw as { id: string }).id
      : '';
  if (!ObjectId.isValid(id)) return { ok: false, errors: ['id must be a valid id'] };
  return { ok: true, data: { id } };
}

/**
 * PATCH body for manager status updates. Accepts `bookingStatus` (the schema
 * field name) and `status` as a convenience alias for the `/status` route.
 */
export function parseUpdateBookingStatusBody(
  raw: unknown,
): ValidationResult<UpdateBookingStatusBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const body = raw as Record<string, unknown>;
  const errors: string[] = [];

  const bookingStatus = body.bookingStatus;
  const statusAlias = body.status;
  if (bookingStatus !== undefined && statusAlias !== undefined && bookingStatus !== statusAlias) {
    errors.push('bookingStatus and status must match when both are provided');
  }

  const rawStatus = bookingStatus ?? statusAlias;
  let parsed: BookingStatus | undefined;
  if (rawStatus === undefined) {
    errors.push('bookingStatus is required');
  } else if (typeof rawStatus !== 'string') {
    errors.push('bookingStatus must be a string');
  } else {
    const value = rawStatus.trim();
    if (!BOOKING_STATUSES.includes(value as BookingStatus)) {
      errors.push(`bookingStatus must be one of: ${BOOKING_STATUSES.join(', ')}`);
    } else {
      parsed = value as BookingStatus;
    }
  }

  if (errors.length > 0 || parsed === undefined) {
    return { ok: false, errors: errors.length > 0 ? errors : ['invalid bookingStatus'] };
  }
  return { ok: true, data: { bookingStatus: parsed } };
}

export const bookingIdParam: Validator = (value) => parseBookingIdParam(value);
export const updateBookingStatusBody: Validator = (value) => parseUpdateBookingStatusBody(value);
