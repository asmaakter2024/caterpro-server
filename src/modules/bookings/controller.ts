import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import {
  createBookingForCustomer,
  getCustomerBookings,
  getManagerBookings,
  updateManagedBookingStatus,
} from './service.js';
import {
  parseBookingIdParam,
  parseCreateBookingBody,
  parseUpdateBookingStatusBody,
} from './validation.js';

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

/** GET /api/manager/bookings — CATERING_MANAGER lists only their assigned bookings. */
export async function listManagerBookings(req: Request, res: Response): Promise<void> {
  const bookings = await getManagerBookings(req.user!);
  res.status(200).json({ success: true, bookings });
}

/** PATCH /api/manager/bookings/:id/status — manager updates own booking status along the workflow. */
export async function updateBookingStatus(req: Request, res: Response): Promise<void> {
  const param = parseBookingIdParam(req.params);
  if (!param.ok) throw new ApiError(400, 'Validation failed', param.errors);

  const parsed = parseUpdateBookingStatusBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const booking = await updateManagedBookingStatus(req.user!, param.data.id, parsed.data);
  res.status(200).json({ success: true, booking });
}
