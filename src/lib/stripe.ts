import Stripe from 'stripe';
import { env } from '../config/env.js';
import { ApiError } from './apiError.js';

/**
 * Stripe client (hosted Checkout + webhook verification).
 * Initialized on first use so the server starts without keys (dev).
 * Key material comes only from env — never hardcoded (§7).
 */
let stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!env.stripeSecretKey) {
    throw new ApiError(503, 'Stripe is not configured (STRIPE_SECRET_KEY is missing)');
  }
  stripe ??= new Stripe(env.stripeSecretKey);
  return stripe;
}
