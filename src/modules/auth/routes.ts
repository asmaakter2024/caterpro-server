import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { me } from './controller.js';

/**
 * Auth feature module (§4).
 *
 * Better Auth's own endpoints (register / sign-in / sign-out / Google / session)
 * are served by the Better Auth handler mounted in `server.ts`; this module only
 * adds CaterPro's custom auth endpoints.
 *
 * `GET /me` has no body/params/query input, so there is nothing for
 * `validation.ts` to validate.
 */
export const authRoutes = Router();

authRoutes.get('/me', requireAuth, asyncHandler(me));
