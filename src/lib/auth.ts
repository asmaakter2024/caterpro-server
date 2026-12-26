import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { admin, createAccessControl, jwt } from 'better-auth/plugins';
import { toNodeHandler } from 'better-auth/node';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { env } from '../config/env.js';
import { getMongoClient } from '../config/db.js';
import { ApiError } from './apiError.js';

/**
 * Admin plugin access is limited to the single capability the app needs:
 * resetting a manager's password through Better Auth's supported API.
 */
const passwordResetAccess = createAccessControl({
  user: ['set-password'],
  session: [],
});
const passwordResetAdminRole = passwordResetAccess.newRole({
  user: ['set-password'],
  session: [],
});
const noPluginAccessRole = passwordResetAccess.newRole({
  user: [],
  session: [],
});

/**
 * Better Auth instance: MongoDB adapter + JWT plugin + profile schema extension
 * (PROJECT_ARCHITECTURE.md §3, §5). The `users` collection is owned by Better Auth —
 * we only register extra fields here, never a second competing schema.
 *
 * Built lazily on first use so the server can start without credentials.
 */
function createAuth() {
  const googleEnabled = Boolean(env.googleClientId && env.googleClientSecret);

  return betterAuth({
    appName: 'CaterPro',
    // Origin of this API; Better Auth appends its default basePath "/api/auth".
    baseURL: env.betterAuthUrl,
    // Origins allowed to make cross-origin auth calls (Better Auth origin/CSRF checks).
    // Built in config/env.ts: local frontend origin in dev, production URLs from env.
    trustedOrigins: env.betterAuthTrustedOrigins,
    // The Vercel frontend and API are cross-site, so browsers require these
    // attributes for the session cookie to be accepted and sent.
    ...(env.isProduction
      ? { advanced: { defaultCookieAttributes: { sameSite: 'none' as const, secure: true } } }
      : {}),
    // Falls back to the BETTER_AUTH_SECRET env var / better-auth's dev default when
    // empty. Production already failed fast in config/env.ts if the secret is missing.
    secret: env.betterAuthSecret || undefined,
    // `usePlural` aligns Better Auth's collections with the architecture:
    // users, sessions, accounts, verifications.
    database: mongodbAdapter(getMongoClient().db(), { usePlural: true }),
    emailAndPassword: { enabled: true },
    socialProviders: googleEnabled
      ? { google: { clientId: env.googleClientId, clientSecret: env.googleClientSecret } }
      : undefined,
    user: {
      // Profile fields from §3. `input: false` means clients can never set them —
      // role/isActive are backend-controlled only.
      additionalFields: {
        role: { type: 'string', required: false, defaultValue: 'CUSTOMER', input: false },
        isActive: { type: 'boolean', required: false, defaultValue: true, input: false },
        phone: { type: 'string', required: false },
        address: { type: 'string', required: false },
        businessName: { type: 'string', required: false },
        businessDescription: { type: 'string', required: false },
        businessPhone: { type: 'string', required: false },
        businessAddress: { type: 'string', required: false },
        businessImage: { type: 'string', required: false },
      },
    },
    // JWT plugin: issues the bearer tokens the frontend sends on API calls.
    // Admin plugin: exposes Better Auth's supported setUserPassword API for
    // the admin-only manager password reset. Only `set-password` is granted;
    // `defaultRole` keeps new registrations as CUSTOMER under the app's roles.
    plugins: [
      jwt(),
      admin({
        defaultRole: 'CUSTOMER',
        adminRoles: ['ADMIN'],
        roles: {
          ADMIN: passwordResetAdminRole,
          CUSTOMER: noPluginAccessRole,
          CATERING_MANAGER: noPluginAccessRole,
        },
      }),
    ],
  });
}

type AuthInstance = ReturnType<typeof createAuth>;

let authInstance: AuthInstance | null = null;
let nodeHandler: ((req: IncomingMessage, res: ServerResponse) => Promise<void>) | null = null;

/** Cached Better Auth instance (one per process / serverless instance). */
export function getAuth(): AuthInstance {
  if (authInstance) return authInstance;
  if (!env.mongodbUri) {
    throw new ApiError(503, 'Authentication is not configured (MONGODB_URI is missing)');
  }
  authInstance = createAuth();
  return authInstance;
}

/**
 * Express handler for all Better Auth routes (`/api/auth/*`).
 * Cached after the first call and mounted BEFORE `express.json()`,
 * because Better Auth reads the raw request stream itself.
 */
export async function authNodeHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  nodeHandler ??= toNodeHandler(getAuth());
  await nodeHandler(req, res);
}
