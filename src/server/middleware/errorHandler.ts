import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiResponse } from '../../shared/types/index';

export class AppError extends Error {
  readonly code: string;
  readonly status: ContentfulStatusCode;

  constructor(code: string, message: string, status: ContentfulStatusCode = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export const ok = <T>(
  c: Context,
  data: T,
  status: ContentfulStatusCode = 200
): Response => {
  return c.json<ApiResponse<T>>({ success: true, data }, status);
};

export const fail = (
  c: Context,
  code: string,
  message: string,
  status: ContentfulStatusCode = 400
): Response => {
  return c.json<ApiResponse<never>>(
    { success: false, error: { code, message } },
    status
  );
};

export const handleError = (c: Context, error: unknown): Response => {
  if (error instanceof AppError) {
    return fail(c, error.code, error.message, error.status);
  }
  console.error('[VIBE CLUB] Unhandled error:', error);
  return fail(c, 'INTERNAL_ERROR', 'Something went wrong. Please try again.', 500);
};
