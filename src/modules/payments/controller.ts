import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import {
  createCheckoutSessionForCustomer,
  getCustomerPayments,
  handleStripeWebhookEvent,
} from './service.js';
import { parseCheckoutBody } from './validation.js';

/**
 * GET /api/payments/me — authenticated CUSTOMER lists only their own payment
 * attempts, newest first.
 */
export async function listMyPayments(req: Request, res: Response): Promise<void> {
  const payments = await getCustomerPayments(req.user!);
  res.status(200).json({ success: true, payments });
}

/**
 * POST /api/payments/checkout — authenticated CUSTOMER starts payment for
 * their own COMPLETED booking (chain in routes.ts).
 */
export async function createCheckout(req: Request, res: Response): Promise<void> {
  const parsed = parseCheckoutBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const checkout = await createCheckoutSessionForCustomer(req.user!, parsed.data);
  res.status(201).json({ success: true, ...checkout });
}

/**
 * POST /api/webhooks/stripe — unauthenticated Stripe callback verified by
 * signature against the raw body (mounted in server.ts after express.raw).
 */
export async function handleStripeWebhook(req: Request, res: Response): Promise<void> {
  const header = req.headers['stripe-signature'];
  const signature = Array.isArray(header) ? header[0] : header;
  if (!signature || !signature.trim()) {
    throw new ApiError(400, 'Missing Stripe webhook signature');
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new ApiError(400, 'Invalid Stripe webhook payload');
  }

  await handleStripeWebhookEvent(req.body, signature);
  res.status(200).json({ success: true, received: true });
}
