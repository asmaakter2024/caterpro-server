import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { createBooking, listMyBookings } from './controller.js';
import { createBookingBody } from './validation.js';

/**
 * Bookings feature module (§4 Bookings):
 *
 *   GET  /api/bookings — customer only; returns only their own bookings.
 *   POST /api/bookings — customer only; creates a PENDING booking request.
 *                        Totals, package snapshot and manager are resolved
 *                        server-side (never trusted from the client).
 */
export const bookingRoutes = Router();
bookingRoutes.use(requireAuth, requireRole('CUSTOMER'));

bookingRoutes.get('/', asyncHandler(listMyBookings));
bookingRoutes.post('/', validate({ body: createBookingBody }), asyncHandler(createBooking));
