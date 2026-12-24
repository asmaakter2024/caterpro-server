import { ApiError } from '../../lib/apiError.js';
import {
  findBookingById,
  findBookingsByCustomer,
  findBookingsByManager,
  insertBooking,
  updateBookingStatusById,
} from '../../db/bookings.js';
import type { BookingInput, BookingRecord, BookingStatus } from '../../db/bookings.js';
import { findPublicPackageById } from '../../db/packages.js';
import type { AuthUser } from '../../types/index.js';
import type { CreateBookingBody, UpdateBookingStatusBody } from './validation.js';

/**
 * Customer booking creation (§4 Bookings):
 * - only published/active packages are bookable;
 * - guestCount must meet the package minimum;
 * - package info + price are snapshotted from MongoDB;
 * - totalAmount = pricePerPerson × guestCount (minor units, §7);
 * - manager is copied from the package at creation and status starts PENDING.
 */
export async function createBookingForCustomer(
  user: AuthUser,
  body: CreateBookingBody,
): Promise<BookingRecord> {
  const pkg = await findPublicPackageById(body.packageId);
  if (!pkg) throw new ApiError(404, 'Package not found', ['packageId']);

  if (body.guestCount < pkg.minGuestCount) {
    throw new ApiError(
      400,
      `guestCount must be at least ${pkg.minGuestCount} for this package`,
      ['guestCount'],
    );
  }

  const input: BookingInput = {
    customer: user.id,
    package: pkg.id,
    packageName: pkg.name,
    pricePerPerson: pkg.pricePerPerson,
    eventDate: new Date(body.eventDate),
    eventType: body.eventType,
    location: body.location,
    guestCount: body.guestCount,
    specialInstructions: body.specialInstructions,
    totalAmount: pkg.pricePerPerson * body.guestCount,
    manager: pkg.manager,
  };

  return insertBooking(input);
}

/**
 * Customer booking list (§4 Bookings): only the authenticated customer's own
 * bookings — ownership is part of the database query, never a client filter.
 */
export async function getCustomerBookings(user: AuthUser): Promise<BookingRecord[]> {
  return findBookingsByCustomer(user.id);
}

/**
 * Manager booking list (§4 Bookings): only bookings assigned to the signed-in
 * manager — ownership is enforced in the database query, never client-side.
 */
export async function getManagerBookings(user: AuthUser): Promise<BookingRecord[]> {
  return findBookingsByManager(user.id);
}

/**
 * Manager workflow transitions (§6 state machine):
 * PENDING → CONFIRMED | REJECTED; CONFIRMED → PREPARATION →
 * IN_PROGRESS → COMPLETED. Terminal states cannot change.
 */
const MANAGER_STATUS_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: ['CONFIRMED', 'REJECTED'],
  CONFIRMED: ['PREPARATION'],
  PREPARATION: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

/**
 * Manager status update: only the manager assigned to the booking may change
 * it, and only along a valid forward workflow transition.
 */
export async function updateManagedBookingStatus(
  user: AuthUser,
  id: string,
  body: UpdateBookingStatusBody,
): Promise<BookingRecord> {
  const booking = await findBookingById(id);
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (booking.manager !== user.id) {
    throw new ApiError(403, 'You can only manage your own bookings');
  }

  const nextStatus = body.bookingStatus;
  if (!MANAGER_STATUS_TRANSITIONS[booking.bookingStatus].includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from ${booking.bookingStatus} to ${nextStatus}`,
    );
  }

  const updated = await updateBookingStatusById(id, nextStatus);
  if (!updated) throw new ApiError(404, 'Booking not found');
  return updated;
}
