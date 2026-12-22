import { ObjectId } from 'mongodb';
import { getCollection } from './index.js';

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
