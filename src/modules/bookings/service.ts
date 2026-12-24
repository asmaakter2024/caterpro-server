import { ApiError } from '../../lib/apiError.js';
import { findBookingsByCustomer, insertBooking } from '../../db/bookings.js';
import type { BookingInput, BookingRecord } from '../../db/bookings.js';
import { findPublicPackageById } from '../../db/packages.js';
import type { AuthUser } from '../../types/index.js';
import type { CreateBookingBody } from './validation.js';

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
