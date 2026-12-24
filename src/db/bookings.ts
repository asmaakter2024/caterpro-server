import { ObjectId, type Collection, type Document } from 'mongodb';
import { getCollection } from './index.js';

/** Booking lifecycle states (§3 `bookings.bookingStatus`; payment status lives on `payments`). */
export type BookingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'PREPARATION'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

/** Booking DTO returned by the API — §3 `bookings`. */
export interface BookingRecord {
  id: string;
  customer: string;
  package: string;
  /** Snapshot of the package at booking time (survives package edits/deletes). */
  packageName: string;
  pricePerPerson: number;
  eventDate: Date | string | null;
  eventType: string;
  location: string;
  guestCount: number;
  specialInstructions: string;
  /** Backend-computed minor units: pricePerPerson × guestCount (§7). */
  totalAmount: number;
  bookingStatus: BookingStatus;
  /** Set at creation from `package.manager`. */
  manager: string;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
}

/** Input for creating a booking (service computes snapshots + total, status starts PENDING). */
export interface BookingInput {
  customer: string;
  package: string;
  packageName: string;
  pricePerPerson: number;
  eventDate: Date;
  eventType: string;
  location: string;
  guestCount: number;
  specialInstructions: string;
  totalAmount: number;
  manager: string;
}

interface BookingDoc extends Document {
  customer?: unknown;
  package?: unknown;
  packageName?: string;
  pricePerPerson?: number;
  eventDate?: Date;
  eventType?: string;
  location?: string;
  guestCount?: number;
  specialInstructions?: string;
  totalAmount?: number;
  bookingStatus?: BookingStatus;
  manager?: unknown;
  createdAt?: Date;
  updatedAt?: Date;
}

async function bookings(): Promise<Collection<BookingDoc>> {
  return getCollection<BookingDoc>('bookings');
}

function mapBooking(doc: BookingDoc): BookingRecord {
  return {
    id: String(doc._id),
    customer: doc.customer ? String(doc.customer) : '',
    package: doc.package ? String(doc.package) : '',
    packageName: doc.packageName ?? '',
    pricePerPerson: doc.pricePerPerson ?? 0,
    eventDate: doc.eventDate ?? null,
    eventType: doc.eventType ?? '',
    location: doc.location ?? '',
    guestCount: doc.guestCount ?? 0,
    specialInstructions: doc.specialInstructions ?? '',
    totalAmount: doc.totalAmount ?? 0,
    bookingStatus: doc.bookingStatus ?? 'PENDING',
    manager: doc.manager ? String(doc.manager) : '',
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

/**
 * Insert a new booking with status PENDING (§4 Bookings). Customer, package
 * snapshot fields, totalAmount and manager are all resolved server-side.
 */
export async function insertBooking(input: BookingInput): Promise<BookingRecord> {
  const now = new Date();
  const doc: BookingDoc = {
    customer: input.customer,
    package: input.package,
    packageName: input.packageName,
    pricePerPerson: input.pricePerPerson,
    eventDate: input.eventDate,
    eventType: input.eventType,
    location: input.location,
    guestCount: input.guestCount,
    specialInstructions: input.specialInstructions,
    totalAmount: input.totalAmount,
    bookingStatus: 'PENDING',
    manager: input.manager,
    createdAt: now,
    updatedAt: now,
  };
  const result = await (await bookings()).insertOne(doc);
  return mapBooking({ ...doc, _id: result.insertedId });
}

/**
 * Customer's own bookings, newest first (§4 Bookings — ownership enforced in
 * the query). Matches both stored forms of `customer`: string id and ObjectId.
 */
export async function findBookingsByCustomer(customerId: string): Promise<BookingRecord[]> {
  if (!customerId) return [];
  const customerFilter = ObjectId.isValid(customerId)
    ? { $in: [customerId, new ObjectId(customerId)] }
    : customerId;
  const docs = await (await bookings())
    .find({ customer: customerFilter })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return docs.map(mapBooking);
}

/**
 * Manager's assigned bookings, newest first (§4 Bookings — ownership enforced
 * in the query). Matches both stored forms of `manager`: string id and ObjectId.
 */
export async function findBookingsByManager(managerId: string): Promise<BookingRecord[]> {
  if (!managerId) return [];
  const managerFilter = ObjectId.isValid(managerId)
    ? { $in: [managerId, new ObjectId(managerId)] }
    : managerId;
  const docs = await (await bookings())
    .find({ manager: managerFilter })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return docs.map(mapBooking);
}

/** Any booking by id — used for manager ownership checks before status updates. */
export async function findBookingById(id: string): Promise<BookingRecord | null> {
  if (!ObjectId.isValid(id)) return null;
  const doc = await (await bookings()).findOne({ _id: new ObjectId(id) });
  return doc ? mapBooking(doc) : null;
}

/** Update a booking's workflow status and return the updated record. */
export async function updateBookingStatusById(
  id: string,
  bookingStatus: BookingStatus,
): Promise<BookingRecord | null> {
  if (!ObjectId.isValid(id)) return null;
  const updated = await (await bookings()).findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: { bookingStatus, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  return updated ? mapBooking(updated) : null;
}

/**
 * How many bookings reference a package — §3: a package with bookings is
 * never hard-deleted (snapshots keep history intact).
 * Matches both stored forms: string id and ObjectId.
 */
export async function countBookingsByPackage(packageId: string): Promise<number> {
  if (!ObjectId.isValid(packageId)) return 0;
  return (await getCollection('bookings')).countDocuments({
    package: { $in: [packageId, new ObjectId(packageId)] },
  });
}
