import { Hono } from 'hono';
import { ZodError } from 'zod';
import type { AppEnv } from './env';
import { ApiError, fail, notFound } from './lib/http';
import { loadUser } from './lib/session';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { cartRoutes } from './routes/cart';
import { favoriteRoutes } from './routes/favorites';
import { orderRoutes } from './routes/orders';
import { miscRoutes } from './routes/misc';
import { adminRoutes } from './routes/admin';

const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set('requestId', requestId);
  await next();
  c.header('X-Request-Id', requestId);
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'SAMEORIGIN');
  c.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
});

/** Reject cross-site state changing requests (CSRF defence in depth). */
app.use('/api/*', async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const origin = c.req.header('Origin');
    if (origin) {
      const requestUrl = new URL(c.req.url);
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = '';
      }
      const allowed = (c.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      const okOrigin = originHost === requestUrl.host || allowed.includes(origin) || allowed.includes(originHost);
      if (!okOrigin) return fail(c, new ApiError(403, 'csrf', 'منشأ درخواست مجاز نیست.'));
    }
  }
  await next();
});

app.use('/api/*', async (c, next) => {
  c.set('user', await loadUser(c));
  await next();
});

app.route('/api/auth', authRoutes);
app.route('/api', catalogRoutes);
app.route('/api/cart', cartRoutes);
app.route('/api/favorites', favoriteRoutes);
app.route('/api/orders', orderRoutes);
app.route('/api', miscRoutes);
app.route('/api/admin', adminRoutes);

app.get('/api/health', (c) => c.json({ ok: true, data: { status: 'healthy', time: new Date().toISOString() } }));

app.all('/api/*', () => {
  throw notFound('این مسیر API وجود ندارد.');
});

app.onError((error, c) => {
  if (error instanceof ApiError) return fail(c, error);
  if (error instanceof ZodError) {
    return fail(
      c,
      new ApiError(400, 'validation_error', 'داده‌های ورودی معتبر نیستند.', {
        issues: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
      })
    );
  }
  if (error instanceof SyntaxError) {
    return fail(c, new ApiError(400, 'invalid_json', 'بدنهٔ درخواست JSON معتبر نیست.'));
  }
  console.error('unhandled_error', c.get('requestId'), error);
  return fail(c, new ApiError(500, 'internal_error', 'خطای داخلی سرور. لطفاً بعداً تلاش کنید.'));
});

app.notFound((c) => {
  if (new URL(c.req.url).pathname.startsWith('/api/')) {
    return fail(c, notFound('این مسیر API وجود ندارد.'));
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
