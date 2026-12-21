import 'dotenv/config';

/**
 * Typed environment loading.
 *
 * - Reads `.env` in development (dotenv) and platform env vars in production.
 * - Fails fast in production when a required variable is missing.
 * - In development the server still starts without credentials; services that
 *   need a missing value are initialized lazily and answer with a clear 503.
 *
 * Secrets are never hardcoded here — only names and non-secret defaults.
 */

const REQUIRED_IN_PRODUCTION = [
  'MONGODB_URI',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'GEMINI_API_KEY',
  'CORS_ORIGIN',
] as const;

function read(name: string, fallback = ''): string {
  return process.env[name]?.trim() || fallback;
}

const nodeEnv = read('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';

if (isProduction) {
  const missing = REQUIRED_IN_PRODUCTION.filter((name) => !read(name));
  if (missing.length > 0) {
    throw new Error(`[env] Missing required environment variables in production: ${missing.join(', ')}`);
  }
}

const port = Number(read('PORT', '4000')) || 4000;

export const env = {
  nodeEnv,
  isProduction,
  port,

  // CORS
  corsOrigin: read('CORS_ORIGIN', 'http://localhost:3000'),

  // MongoDB Atlas (native driver)
  mongodbUri: read('MONGODB_URI'),

  // Better Auth
  betterAuthSecret: read('BETTER_AUTH_SECRET'),
  betterAuthUrl: read('BETTER_AUTH_URL', `http://localhost:${port}`),

  // Google OAuth (optional — social login stays disabled until both are set)
  googleClientId: read('GOOGLE_CLIENT_ID'),
  googleClientSecret: read('GOOGLE_CLIENT_SECRET'),

  // Stripe
  stripeSecretKey: read('STRIPE_SECRET_KEY'),
  stripeWebhookSecret: read('STRIPE_WEBHOOK_SECRET'),
  stripeCurrency: read('STRIPE_CURRENCY', 'BDT'),

  // Google Gemini
  geminiApiKey: read('GEMINI_API_KEY'),
} as const;

/** Non-secret status summary used by the startup log. */
export function envStatus(): Record<string, 'configured' | 'missing'> {
  return {
    mongo: env.mongodbUri ? 'configured' : 'missing',
    betterAuth: env.betterAuthSecret ? 'configured' : 'missing',
    stripe: env.stripeSecretKey ? 'configured' : 'missing',
    gemini: env.geminiApiKey ? 'configured' : 'missing',
  };
}
