import { ObjectId, type Collection, type Document, type IndexDescription } from 'mongodb';
import { getCollection } from './index.js';

/** Payment attempt lifecycle (§3 `payments.status`) — separate from bookingStatus. */
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export type PaymentMethod = 'stripe';

/**
 * Payment attempt DTO — §3 `payments` (one document per attempt; at most one
 * `PAID` per booking). Payment status never alters the booking's status.
 */
export interface PaymentRecord {
  id: string;
  transactionId: string;
  booking: string;
  customer: string;
  manager: string;
  /** Minor units, copied from `booking.totalAmount` server-side. */
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
}

interface PaymentDoc extends Document {
  transactionId?: string;
  booking?: unknown;
  customer?: unknown;
  manager?: unknown;
  amount?: number;
  currency?: string;
  method?: PaymentMethod;
  status?: PaymentStatus;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

/** Input for creating a `PENDING` attempt before the Checkout Session exists. */
export interface PaymentAttemptInput {
  transactionId: string;
  booking: string;
  customer: string;
  manager: string;
  amount: number;
  currency: string;
}

function mapPayment(doc: PaymentDoc): PaymentRecord {
  return {
    id: String(doc._id),
    transactionId: doc.transactionId ?? '',
    booking: doc.booking ? String(doc.booking) : '',
    customer: doc.customer ? String(doc.customer) : '',
    manager: doc.manager ? String(doc.manager) : '',
    amount: doc.amount ?? 0,
    currency: doc.currency ?? '',
    method: doc.method ?? 'stripe',
    status: doc.status ?? 'PENDING',
    stripeSessionId: doc.stripeSessionId ? String(doc.stripeSessionId) : null,
    stripePaymentIntentId: doc.stripePaymentIntentId
      ? String(doc.stripePaymentIntentId)
      : null,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

function toObjectId(value: string, field: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new Error(`Invalid ${field} id`);
  }
  return new ObjectId(value);
}

async function payments(): Promise<Collection<PaymentDoc>> {
  return getCollection<PaymentDoc>('payments');
}

/**
 * Indexes enforcing §3/§7 payment invariants:
 * - unique backend-generated `transactionId` per attempt;
 * - partial unique index → at most one `PAID` attempt per booking while any
 *   number of `PENDING`/`FAILED` attempts remain allowed;
 * - unique sparse Stripe ids for webhook lookup/idempotency.
 */
const PAYMENT_INDEXES: IndexDescription[] = [
  {
    key: { transactionId: 1 },
    name: 'uniq_transactionId',
    unique: true,
  },
  {
    key: { booking: 1 },
    name: 'uniq_paid_booking',
    unique: true,
    partialFilterExpression: { status: 'PAID' },
  },
  {
    key: { stripeSessionId: 1 },
    name: 'uniq_stripeSessionId',
    unique: true,
    sparse: true,
  },
  {
    key: { stripePaymentIntentId: 1 },
    name: 'uniq_stripePaymentIntentId',
    unique: true,
    sparse: true,
  },
];

let indexesReady: Promise<void> | null = null;

/** Idempotently creates the payment indexes once per process (retried on failure). */
export async function ensurePaymentIndexes(): Promise<void> {
  if (!indexesReady) {
    indexesReady = (async () => {
      const collection = await payments();
      await collection.createIndexes(PAYMENT_INDEXES);
    })().catch((error: unknown) => {
      indexesReady = null;
      throw error;
    });
  }
  await indexesReady;
}

/** Insert a new `PENDING` payment attempt (called before Checkout Session creation). */
export async function insertPaymentAttempt(
  input: PaymentAttemptInput,
): Promise<PaymentRecord> {
  await ensurePaymentIndexes();

  const now = new Date();
  const doc: PaymentDoc = {
    transactionId: input.transactionId,
    booking: toObjectId(input.booking, 'booking'),
    customer: toObjectId(input.customer, 'customer'),
    manager: toObjectId(input.manager, 'manager'),
    amount: input.amount,
    currency: input.currency,
    method: 'stripe',
    status: 'PENDING',
    createdAt: now,
    updatedAt: now,
  };

  const result = await (await payments()).insertOne(doc);
  return mapPayment({ ...doc, _id: result.insertedId });
}

/** Return the booking's `PAID` attempt, if any (guarded by `uniq_paid_booking`). */
export async function findPaidPaymentByBooking(
  bookingId: string,
): Promise<PaymentRecord | null> {
  if (!ObjectId.isValid(bookingId)) return null;

  const doc = await (await payments()).findOne({
    booking: new ObjectId(bookingId),
    status: 'PAID',
  });
  return doc ? mapPayment(doc) : null;
}

/** Store the Stripe Checkout Session id on the attempt created for `transactionId`. */
export async function attachStripeSession(
  transactionId: string,
  stripeSessionId: string,
): Promise<PaymentRecord | null> {
  const updated = await (await payments()).findOneAndUpdate(
    { transactionId },
    { $set: { stripeSessionId, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  return updated ? mapPayment(updated) : null;
}

/** Stripe references used to correlate webhook events with an attempt. */
export interface StripePaymentLookup {
  stripeSessionId?: string | null;
  transactionId?: string | null;
  stripePaymentIntentId?: string | null;
}

/** Find a payment attempt by any server-recorded Stripe/transaction reference. */
export async function findPaymentAttemptByStripeRefs(
  refs: StripePaymentLookup,
): Promise<PaymentRecord | null> {
  const or: Record<string, unknown>[] = [];
  if (refs.stripeSessionId) or.push({ stripeSessionId: refs.stripeSessionId });
  if (refs.transactionId) or.push({ transactionId: refs.transactionId });
  if (refs.stripePaymentIntentId) {
    or.push({ stripePaymentIntentId: refs.stripePaymentIntentId });
  }
  if (or.length === 0) return null;

  const doc = await (await payments()).findOne({ $or: or });
  return doc ? mapPayment(doc) : null;
}

/**
 * Customer's payment attempts, newest first (§4 Payments — ownership enforced
 * in the query). Matches both stored forms of `customer`: string id and ObjectId.
 */
export async function findPaymentsByCustomer(customerId: string): Promise<PaymentRecord[]> {
  if (!customerId) return [];
  const customerFilter = ObjectId.isValid(customerId)
    ? { $in: [customerId, new ObjectId(customerId)] }
    : customerId;
  const docs = await (await payments())
    .find({ customer: customerFilter })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return docs.map(mapPayment);
}

/**
 * Mark a `PENDING`/`FAILED` attempt as `PAID` (idempotent webhook update).
 * `PAID`/`REFUNDED` attempts are never overwritten, and the partial unique
 * index on `{ booking }` where `status='PAID'` rejects a second `PAID` attempt
 * for the same booking at the database level.
 */
export async function markPaymentPaid(
  transactionId: string,
  stripePaymentIntentId?: string | null,
): Promise<PaymentRecord | null> {
  const update: Partial<PaymentDoc> = { status: 'PAID', updatedAt: new Date() };
  if (stripePaymentIntentId) update.stripePaymentIntentId = stripePaymentIntentId;

  const fromStatuses: PaymentStatus[] = ['PENDING', 'FAILED'];
  const updated = await (await payments()).findOneAndUpdate(
    { transactionId, status: { $in: fromStatuses } },
    { $set: update },
    { returnDocument: 'after' },
  );
  return updated ? mapPayment(updated) : null;
}

/**
 * Mark a `PENDING` attempt as `FAILED` (e.g. Stripe rejected session creation
 * or a failed-payment webhook). The status filter ensures an already-verified
 * `PAID` attempt is never downgraded.
 */
export async function markPaymentFailed(
  transactionId: string,
): Promise<PaymentRecord | null> {
  const updated = await (await payments()).findOneAndUpdate(
    { transactionId, status: 'PENDING' },
    { $set: { status: 'FAILED', updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  return updated ? mapPayment(updated) : null;
}
