import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import { createBookingForCustomer } from './service.js';
import { parseCreateBookingBody } from './validation.js';

/** POST /api/bookings — authenticated CUSTOMER creates a PENDING booking request. */
export async function createBooking(req: Request, res: Response): Promise<void> {
  // Re-parsing the already validated body yields a typed value without casts.
  const parsed = parseCreateBookingBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const booking = await createBookingForCustomer(req.user!, parsed.data);
  res.status(201).json({ success: true, booking });
}
