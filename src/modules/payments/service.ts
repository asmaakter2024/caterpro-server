import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { env } from '../../config/env.js';
import { findBookingById } from '../../db/bookings.js';
import {
  attachStripeSession,
  findPaidPaymentByBooking,
  findPaymentAttemptByStripeRefs,
  findPaymentsByCustomer,
  insertPaymentAttempt,
  markPaymentFailed,
  markPaymentPaid,
} from '../../db/payments.js';
import type { PaymentRecord, PaymentStatus, StripePaymentLookup } from '../../db/payments.js';
import { ApiError } from '../../lib/apiError.js';
import { getStripe } from '../../lib/stripe.js';
import type { AuthUser } from '../../types/index.js';
import type { CheckoutBody } from './validation.js';

export interface CheckoutSessionResult {
  payment: {
    transactionId: string;
    status: PaymentStatus;
  };
  checkoutUrl: string;
}

/**
 * Customer payment history (§4 Payments): only the authenticated customer's
 * own payment attempts, newest first. Ownership is enforced in the database
 * query; no client-supplied customer identifier is accepted.
 */
export async function getCustomerPayments(user: AuthUser): Promise<PaymentRecord[]> {
  return findPaymentsByCustomer(user.id);
}

/**
 * A 4xx Stripe API response is a definitive rejection (no session created).
 * Connection errors and 5xx responses are ambiguous and leave the attempt
 * PENDING — the webhook remains the source of truth.
 */
function isDefinitiveStripeRejection(error: unknown): boolean {
  return (
    error instanceof Stripe.errors.StripeError &&
    typeof error.statusCode === 'number' &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  );
}

/**
 * Create a Stripe-hosted Checkout Session for the authenticated customer's
 * own COMPLETED booking (§4 Payments, §7).
 *
 * - Ownership, booking status and any existing PAID attempt are checked
 *   server-side from MongoDB.
 * - Amount/currency come only from `booking.totalAmount` (minor units) and
 *   `env.stripeCurrency`; client body only supplies `bookingId`.
 * - A new PENDING attempt is recorded before the Checkout Session is created;
 *   multiple attempts are allowed and the partial unique index guarantees at
 *   most one PAID attempt per booking.
 * - Booking status is never modified here.
 */
export async function createCheckoutSessionForCustomer(
  user: AuthUser,
  body: CheckoutBody,
): Promise<CheckoutSessionResult> {
  const booking = await findBookingById(body.bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (booking.customer !== user.id) {
    throw new ApiError(403, 'You can only pay for your own bookings');
  }
  if (booking.bookingStatus !== 'COMPLETED') {
    throw new ApiError(409, 'Payment is available only for completed bookings');
  }

  const existingPaid = await findPaidPaymentByBooking(booking.id);
  if (existingPaid) {
    throw new ApiError(409, 'This booking has already been paid');
  }

  if (!Number.isInteger(booking.totalAmount) || booking.totalAmount <= 0) {
    throw new ApiError(409, 'Booking amount is not payable');
  }

  // Resolve the Stripe client before recording an attempt so a missing key
  // returns 503 without leaving a stray PENDING payment.
  const stripe = getStripe();
  const transactionId = `pay_${randomUUID()}`;
  const currency = env.stripeCurrency;
  const frontendUrl = env.frontendUrl;

  await insertPaymentAttempt({
    transactionId,
    booking: booking.id,
    customer: user.id,
    manager: booking.manager,
    amount: booking.totalAmount,
    currency,
  });

  const metadata = {
    bookingId: booking.id,
    transactionId,
    managerId: booking.manager,
  };

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: currency.toLowerCase(),
              unit_amount: booking.totalAmount,
              product_data: {
                name: `CaterPro booking ${booking.packageName || booking.id}`,
              },
            },
          },
        ],
        success_url: `${frontendUrl}/dashboard/bookings?payment=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${frontendUrl}/dashboard/bookings?payment=cancelled`,
        client_reference_id: booking.id,
        metadata,
        // Copy correlation metadata onto the PaymentIntent so success/failure
        // webhook events for the intent can still be matched to this attempt.
        payment_intent_data: { metadata },
      },
      { idempotencyKey: transactionId },
    );
  } catch (error) {
    console.error('[payments] Stripe Checkout Session creation failed', {
      transactionId,
      message: error instanceof Error ? error.message : 'Unknown error',
    });

    if (isDefinitiveStripeRejection(error)) {
      try {
        await markPaymentFailed(transactionId);
      } catch (markError) {
        console.error('[payments] Could not mark payment attempt FAILED', {
          transactionId,
          message: markError instanceof Error ? markError.message : 'Unknown error',
        });
      }
    }
    throw new ApiError(502, 'Could not start checkout. Please try again.');
  }

  if (!session.url) {
    try {
      await markPaymentFailed(transactionId);
    } catch (markError) {
      console.error('[payments] Could not mark payment attempt FAILED', {
        transactionId,
        message: markError instanceof Error ? markError.message : 'Unknown error',
      });
    }
    throw new ApiError(502, 'Stripe did not return a checkout URL');
  }

  const attached = await attachStripeSession(transactionId, session.id);
  if (!attached) {
    throw new ApiError(500, 'Payment attempt could not be updated');
  }

  return {
    payment: { transactionId, status: 'PENDING' },
    checkoutUrl: session.url,
  };
}

function paymentIntentId(
  value: string | Stripe.PaymentIntent | null | undefined,
): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id ?? null;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Webhook success transition: PENDING/FAILED → PAID (idempotent).
 * Already-PAID attempts are a no-op. The partial unique index is the final
 * guard against a second PAID attempt for the same booking; booking status is
 * never modified.
 */
async function markAttemptPaid(refs: StripePaymentLookup): Promise<void> {
  const attempt = await findPaymentAttemptByStripeRefs(refs);
  if (!attempt) {
    console.warn('[payments] Stripe success event references an unknown payment attempt');
    return;
  }
  if (attempt.status === 'PAID') return;
  if (attempt.status === 'REFUNDED') {
    console.warn('[payments] Ignoring success event for refunded payment attempt', {
      transactionId: attempt.transactionId,
    });
    return;
  }

  // Payments are only valid for terminal COMPLETED bookings (§6/§7).
  const booking = await findBookingById(attempt.booking);
  if (!booking || booking.bookingStatus !== 'COMPLETED') {
    console.warn('[payments] Ignoring success event for non-completed booking', {
      transactionId: attempt.transactionId,
      bookingId: attempt.booking,
    });
    return;
  }

  try {
    const updated = await markPaymentPaid(
      attempt.transactionId,
      refs.stripePaymentIntentId ?? null,
    );
    if (!updated) {
      // A concurrent webhook likely changed the status first; re-read to
      // confirm idempotent no-op on PAID (do not retry forever otherwise).
      const latest = await findPaymentAttemptByStripeRefs({
        transactionId: attempt.transactionId,
      });
      if (latest?.status !== 'PAID') {
        console.warn('[payments] Payment attempt was not updated to PAID', {
          transactionId: attempt.transactionId,
          status: latest?.status ?? null,
        });
      }
    }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      // Another attempt for this booking already won the PAID slot; leave it
      // untouched and acknowledge the event so Stripe does not retry forever.
      console.warn('[payments] Duplicate PAID attempt rejected by unique index', {
        transactionId: attempt.transactionId,
        bookingId: attempt.booking,
      });
      return;
    }
    throw error;
  }
}

/**
 * Webhook failure transition: PENDING → FAILED (idempotent). Never downgrades
 * an already-PAID attempt. A later checkout creates a fresh attempt.
 */
async function markAttemptFailed(refs: StripePaymentLookup): Promise<void> {
  const attempt = await findPaymentAttemptByStripeRefs(refs);
  if (!attempt) {
    console.warn('[payments] Stripe failure event references an unknown payment attempt');
    return;
  }
  if (attempt.status !== 'PENDING') return;

  await markPaymentFailed(attempt.transactionId);
}

/**
 * Verify the Stripe signature against the raw request body and apply only the
 * successful/failed payment events (§7). Unhandled event types are acknowledged
 * with no changes. Business/DB errors propagate so Stripe retries delivery.
 */
export async function handleStripeWebhookEvent(
  rawBody: Buffer,
  signature: string,
): Promise<void> {
  if (!env.stripeWebhookSecret) {
    throw new ApiError(503, 'Stripe webhook is not configured (STRIPE_WEBHOOK_SECRET is missing)');
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      rawBody,
      signature,
      env.stripeWebhookSecret,
    );
  } catch {
    throw new ApiError(400, 'Invalid Stripe webhook signature');
  }

  // Compare as string so the documented `payment_intent.failed` alias is
  // accepted alongside Stripe's actual `payment_intent.payment_failed` event.
  const eventType: string = event.type;
  switch (eventType) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session;
      // Delayed payment methods can complete with payment still unpaid;
      // wait for the async_payment_succeeded event in that case.
      if (
        session.payment_status &&
        session.payment_status !== 'paid' &&
        session.payment_status !== 'no_payment_required'
      ) {
        return;
      }
      await markAttemptPaid({
        stripeSessionId: session.id,
        transactionId: session.metadata?.transactionId ?? null,
        stripePaymentIntentId: paymentIntentId(session.payment_intent),
      });
      return;
    }

    case 'payment_intent.succeeded': {
      const intent = event.data.object as Stripe.PaymentIntent;
      await markAttemptPaid({
        transactionId: intent.metadata?.transactionId ?? null,
        stripePaymentIntentId: intent.id,
      });
      return;
    }

    case 'payment_intent.payment_failed':
    case 'payment_intent.failed': {
      const intent = event.data.object as Stripe.PaymentIntent;
      await markAttemptFailed({
        transactionId: intent.metadata?.transactionId ?? null,
        stripePaymentIntentId: intent.id,
      });
      return;
    }

    case 'checkout.session.async_payment_failed': {
      const session = event.data.object as Stripe.Checkout.Session;
      await markAttemptFailed({
        stripeSessionId: session.id,
        transactionId: session.metadata?.transactionId ?? null,
        stripePaymentIntentId: paymentIntentId(session.payment_intent),
      });
      return;
    }

    default:
      // Only successful and failed payment events are handled.
      return;
  }
}
