import express from 'express';
import cors from 'cors';
import { pathToFileURL } from 'node:url';
import { env, envStatus } from './config/env.js';
import { corsOptions } from './config/cors.js';
import { authNodeHandler } from './lib/auth.js';
import { apiErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRoutes } from './modules/health/routes.js';
import { authRoutes } from './modules/auth/routes.js';
import { packageRoutes, packageManageRoutes } from './modules/packages/routes.js';
import { adminCategoryRoutes, categoryRoutes } from './modules/categories/routes.js';
import { adminUserRoutes, userRoutes } from './modules/users/routes.js';
import { bookingManageRoutes, bookingRoutes } from './modules/bookings/routes.js';
import { paymentRoutes, stripeWebhookRoutes } from './modules/payments/routes.js';
import { chatbotRoutes } from './modules/chatbot/routes.js';

/**
 * Express application — used by the Vercel handler (api/index.ts)
 * and by local development (`npm run dev` / `npm start`).
 *
 * Middleware order matters:
 * 1. CORS
 * 2. raw body for the Stripe webhook (signature verification, §7)
 * 3. CaterPro auth module (GET /api/auth/me) → then Better Auth handler
 *    (reads the raw stream itself) → before express.json()
 * 4. express.json() for every other route
 * 5. feature modules (added per stage)
 * 6. 404 + centralized error handler
 */
export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // Vercel runs behind a proxy

app.use(cors(corsOptions));

// Stripe webhooks need the RAW body for signature verification.
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }));
app.use('/api/webhooks/stripe', stripeWebhookRoutes);

// CaterPro's custom auth endpoints (e.g. GET /api/auth/me) must be matched
// BEFORE Better Auth's catch-all /api/auth/* handler; unmatched paths inside
// this router fall through to Better Auth as before.
app.use('/api/auth', authRoutes);

// Better Auth routes (register / sign-in / Google / session / JWT).
app.all('/api/auth/*path', authNodeHandler);

app.use(express.json({ limit: '1mb' }));

// Feature modules — mounted here as they are implemented:
app.use('/api/health', healthRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/admin/categories', adminCategoryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/manager/packages', packageManageRoutes);
// Admin alias — same role-aware handlers (admin sees/edits everything).
app.use('/api/admin/packages', packageManageRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/manager/bookings', bookingManageRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/ai', chatbotRoutes);

app.use(notFoundHandler);
app.use(apiErrorHandler);

// Local dev entry point. Vercel imports this app through api/index.ts and
// invokes it per request — it never calls listen().
const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  app.listen(env.port, () => {
    console.log(`[caterpro-api] listening on http://localhost:${env.port} (${env.nodeEnv})`);
    console.log(`[caterpro-api] services: ${JSON.stringify(envStatus())}`);
    console.log('[caterpro-api] health check: http://localhost:' + env.port + '/api/health');
  });
}
