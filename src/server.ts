import express from 'express';
import cors from 'cors';
import { pathToFileURL } from 'node:url';
import { env, envStatus } from './config/env.js';
import { corsOptions } from './config/cors.js';
import { authNodeHandler } from './lib/auth.js';
import { apiErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRoutes } from './modules/health/routes.js';

/**
 * Express application — used by the Vercel handler (api/index.ts)
 * and by local development (`npm run dev` / `npm start`).
 *
 * Middleware order matters:
 * 1. CORS
 * 2. raw body for the Stripe webhook (signature verification, §7)
 * 3. Better Auth (reads the raw stream itself) → before express.json()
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

// Better Auth routes (register / sign-in / Google / session / JWT).
app.all('/api/auth/*path', authNodeHandler);

app.use(express.json({ limit: '1mb' }));

// Feature modules — mounted here as they are implemented:
app.use('/api/health', healthRoutes);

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
