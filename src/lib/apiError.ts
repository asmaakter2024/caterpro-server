/**
 * Small error type used across the API.
 * Anything thrown as an ApiError is rendered with its own status code
 * by the centralized error handler; everything else becomes a 500.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: string[];

  constructor(status: number, message: string, details?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}
