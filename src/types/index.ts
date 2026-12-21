/**
 * Shared backend types: enums, DTOs and Express request augmentation.
 * Business DTOs are added here as feature modules are implemented.
 */

/** Application roles (stored on the Better Auth `users` document). */
export type Role = 'CUSTOMER' | 'CATERING_MANAGER' | 'ADMIN';

/** The authenticated user attached to the request by `requireAuth`. */
export interface AuthUser {
  id: string;
  role: Role;
  email: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAuth` after the Better Auth JWT is verified. Never trust a client-supplied role. */
      user?: AuthUser;
    }
  }
}
