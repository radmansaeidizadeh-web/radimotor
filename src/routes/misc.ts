import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { clientIp, ok, tooMany } from '../lib/http';
import { enforceRateLimit } from '../lib/rate-limit';
import { newsletterSchema, requestSchema } from '../lib/validate';
import { randomId } from '../lib/crypto';
import { currentUser } from '../lib/session';
import { writeAudit } from '../lib/audit';

export const miscRoutes = new Hono<AppEnv>();

miscRoutes.post('/requests', async (c) => {
  const body = requestSchema.parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await enforceRateLimit(c.env.DB, `request:${ip}`, 5, 3600))) throw tooMany();
  const user = currentUser(c);
  const id = randomId('req');
  await c.env.DB.prepare(
    `INSERT INTO customer_requests (id, user_id, name, email, phone, subject, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?)`
  )
    .bind(id, user?.id ?? null, body.name, body.email, body.phone || null, body.subject, body.message, new Date().toISOString())
    .run();
  await writeAudit(c.env.DB, {
    actorId: user?.id ?? null,
    actorEmail: user?.email ?? body.email,
    action: 'request.create',
    entity: 'customer_request',
    entityId: id,
    ip
  });
  return ok(c, { request: { id, status: 'new' } }, 201);
});

miscRoutes.post('/newsletter', async (c) => {
  const body = newsletterSchema.parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await enforceRateLimit(c.env.DB, `newsletter:${ip}`, 5, 3600))) throw tooMany();
  await c.env.DB.prepare(
    `INSERT INTO newsletter_subscribers (id, email, status, created_at) VALUES (?, ?, 'subscribed', ?)
     ON CONFLICT(email) DO UPDATE SET status = 'subscribed'`
  )
    .bind(randomId('nws'), body.email, new Date().toISOString())
    .run();
  return ok(c, { subscribed: true }, 201);
});
