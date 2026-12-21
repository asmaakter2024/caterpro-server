import type { Request, RequestHandler, Response } from 'express';

/**
 * Wraps an async route handler so rejected promises reach the
 * centralized error handler instead of hanging the request.
 *
 *   router.get('/', asyncHandler(async (req, res) => { ... }));
 */
export function asyncHandler(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}
