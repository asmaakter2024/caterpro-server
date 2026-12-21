import type { CorsOptions } from 'cors';
import { env } from './env.js';
import { ApiError } from '../lib/apiError.js';

/** Allowed frontend origins, comma-separated in `CORS_ORIGIN`. */
const allowedOrigins = env.corsOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // No Origin header → same-origin requests, server-to-server calls, curl.
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new ApiError(403, `CORS origin not allowed: ${origin}`));
  },
  credentials: true, // Better Auth session cookies
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
