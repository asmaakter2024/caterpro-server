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
