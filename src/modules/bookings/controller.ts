import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import { createBookingForCustomer, getCustomerBookings } from './service.js';
import { parseCreateBookingBody } from './validation.js';

/** GET /api/bookings — authenticated CUSTOMER lists only their own bookings. */
export async function listMyBookings(req: Request, res: Response): Promise<void> {
  const bookings = await getCustomerBookings(req.user!);
  res.status(200).json({ success: true, bookings });
}

/** POST /api/bookings — authenticated CUSTOMER creates a PENDING booking request. */
export async function createBooking(req: Request, res: Response): Promise<void> {
  // Re-parsing the already validated body yields a typed value without casts.
  const parsed = parseCreateBookingBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const booking = await createBookingForCustomer(req.user!, parsed.data);
  res.status(201).json({ success: true, booking });
}
