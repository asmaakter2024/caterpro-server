import { app } from '../src/server.js';

/**
 * Vercel serverless entry → the shared Express app.
 * vercel.json rewrites `/api/*` to this function; Express routes keep
 * their full paths (`/api/...`).
 */
export default app;
