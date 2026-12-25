import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { createCheckout, handleStripeWebhook, listMyPayments } from './controller.js';
import { checkoutBody } from './validation.js';

/**
 * Payments feature module (§4 Payments, §7 Stripe):
 *
 *   GET  /api/payments/me — customer only; returns only their own payment
 *   attempts, newest first.
 *   POST /api/payments/checkout — customer only; creates a PENDING payment
 *   attempt + Stripe-hosted Checkout Session for the customer's own
 *   COMPLETED booking. Amount and currency come only from server data.
 *
 * The Stripe webhook (signature verification) is a separate endpoint mounted
 * with raw-body handling; it does not live under this router.
 */
export const paymentRoutes = Router();
paymentRoutes.use(requireAuth, requireRole('CUSTOMER'));

paymentRoutes.get('/me', asyncHandler(listMyPayments));
paymentRoutes.post(
  '/checkout',
  validate({ body: checkoutBody }),
  asyncHandler(createCheckout),
);

/**
 * Stripe webhook router — mounted at /api/webhooks/stripe after the raw-body
 * middleware in server.ts. No auth/JSON middleware: authenticity comes only
 * from the Stripe signature over the exact raw body.
 */
export const stripeWebhookRoutes = Router();
stripeWebhookRoutes.post('/', asyncHandler(handleStripeWebhook));
