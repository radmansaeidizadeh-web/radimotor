import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class ApiError extends Error {
  status: ContentfulStatusCode;
  code: string;
  details?: unknown;

  constructor(status: ContentfulStatusCode, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, 'bad_request', message, details);
export const unauthorized = (message = 'برای انجام این کار باید وارد حساب خود شوید.') =>
  new ApiError(401, 'unauthorized', message);
export const forbidden = (message = 'دسترسی به این بخش مجاز نیست.') => new ApiError(403, 'forbidden', message);
export const notFound = (message = 'موردی یافت نشد.') => new ApiError(404, 'not_found', message);
export const conflict = (message: string) => new ApiError(409, 'conflict', message);
export const tooMany = (message = 'تعداد درخواست‌ها زیاد است. لطفاً بعداً تلاش کنید.') =>
  new ApiError(429, 'rate_limited', message);

export function ok<T>(c: Context, data: T, status: ContentfulStatusCode = 200) {
  return c.json({ ok: true, data }, status);
}

export function fail(c: Context, error: ApiError) {
  return c.json(
    {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {})
      }
    },
    error.status
  );
}

export function clientIp(c: Context): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    '0.0.0.0'
  );
}
