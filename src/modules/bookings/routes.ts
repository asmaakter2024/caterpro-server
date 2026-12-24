import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createBooking,
  listManagerBookings,
  listMyBookings,
  updateBookingStatus,
} from './controller.js';
import {
  bookingIdParam,
  createBookingBody,
  updateBookingStatusBody,
} from './validation.js';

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

/**
 * Manager booking routes, mounted at /api/manager/bookings:
 *
 *   GET   /       — CATERING_MANAGER only; bookings assigned to them.
 *   PATCH /:id/status — CATERING_MANAGER only; owner + valid workflow transition.
 */
export const bookingManageRoutes = Router();
bookingManageRoutes.use(requireAuth, requireRole('CATERING_MANAGER'));

bookingManageRoutes.get('/', asyncHandler(listManagerBookings));
bookingManageRoutes.patch(
  '/:id/status',
  validate({ params: bookingIdParam, body: updateBookingStatusBody }),
  asyncHandler(updateBookingStatus),
);
