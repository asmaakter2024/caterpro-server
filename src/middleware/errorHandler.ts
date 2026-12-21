import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ApiError } from '../lib/apiError.js';
import { env } from '../config/env.js';

/** 404 for any route that reached the end of the router. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

interface ErrorLike {
  status?: unknown;
  statusCode?: unknown;
  message?: unknown;
}

/**
 * Centralized error handler (§5.8).
 * - ApiError → its status code + message + field details.
 * - Anything else → 500 with a generic message in production
 *   (no stack traces leaked); full detail only in development.
 */
export const apiErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  // Response already started — delegate to Express's default handler.
  if (res.headersSent) return next(error);

  const err = error as ErrorLike;
  const isApiError = error instanceof ApiError;

  const status =
    (isApiError && error.status) ||
    (typeof err?.status === 'number' && err.status) ||
    (typeof err?.statusCode === 'number' && err.statusCode) ||
    500;

  if (status >= 500) {
    console.error('[caterpro-api] unhandled error:', error);
  }

  const message = isApiError
    ? error.message
    : status < 500
      ? typeof err?.message === 'string' && err.message
        ? err.message
        : 'Bad request'
      : env.isProduction
        ? 'Internal server error'
        : err instanceof Error
          ? err.message
          : String(err ?? 'Internal server error');

  const body: Record<string, unknown> = { success: false, message };
  if (isApiError && error.details?.length) body.errors = error.details;
  if (!env.isProduction && error instanceof Error && error.stack) body.stack = error.stack;

  res.status(status).json(body);
};
