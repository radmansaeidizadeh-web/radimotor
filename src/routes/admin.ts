import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { badRequest, clientIp, conflict, notFound, ok } from '../lib/http';
import { requireAdmin } from '../lib/session';
import { mapProduct, mapReview, parseJson, type ProductRow, type ReviewRow } from '../lib/db';
import {
  contentSchema,
  orderStatusSchema,
  productInputSchema,
  productPatchSchema,
  requestStatusSchema,
  reviewStatusSchema
} from '../lib/validate';
import { randomId } from '../lib/crypto';
import { writeAudit } from '../lib/audit';

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use('*', async (c, next) => {
  requireAdmin(c);
  await next();
});

adminRoutes.get('/stats', async (c) => {
  const [products, orders, users, revenue, pendingReviews, newRequests] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM products').first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM orders').first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'").first<{ n: number }>(),
    c.env.DB.prepare("SELECT COALESCE(SUM(total), 0) AS n FROM orders WHERE status != 'cancelled'").first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM reviews WHERE status = 'pending'").first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM customer_requests WHERE status = 'new'").first<{ n: number }>()
  ]);
  return ok(c, {
    products: products?.n ?? 0,
    orders: orders?.n ?? 0,
    customers: users?.n ?? 0,
    revenue: revenue?.n ?? 0,
    pendingReviews: pendingReviews?.n ?? 0,
    newRequests: newRequests?.n ?? 0
  });
});

adminRoutes.get('/products', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM products ORDER BY created_at DESC LIMIT 500').all<ProductRow>();
  return ok(c, { products: (rows.results ?? []).map(mapProduct) });
});

adminRoutes.post('/products', async (c) => {
  const body = productInputSchema.parse(await c.req.json());
  const admin = requireAdmin(c);
  const now = new Date().toISOString();
  const id = randomId('prd');
  try {
    await c.env.DB.prepare(
      `INSERT INTO products (id, slug, brand, brand_slug, model, year, category, price, stock, condition, color,
        color_group, availability, images, description, highlights, featured, ref, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id, body.slug, body.brand, body.brandSlug, body.model, body.year, body.category, body.price, body.stock,
        body.condition, body.color, body.colorGroup, body.availability, JSON.stringify(body.images),
        body.description, JSON.stringify(body.highlights), body.featured ? 1 : 0, body.ref, now, now
      )
      .run();
  } catch (error) {
    throw conflict('ساخت محصول ناموفق بود؛ احتمالاً نامک یا کد مرجع تکراری است.');
  }
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.product_create', entity: 'product', entityId: id,
    meta: { slug: body.slug }, ip: clientIp(c)
  });
  return ok(c, { id }, 201);
});

adminRoutes.patch('/products/:id', async (c) => {
  const body = productPatchSchema.parse(await c.req.json());
  const admin = requireAdmin(c);
  const existing = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(c.req.param('id')).first<ProductRow>();
  if (!existing) throw notFound('محصول یافت نشد.');

  const columns: Record<string, unknown> = {
    slug: body.slug, brand: body.brand, brand_slug: body.brandSlug, model: body.model, year: body.year,
    category: body.category, price: body.price, stock: body.stock, condition: body.condition, color: body.color,
    color_group: body.colorGroup, availability: body.availability,
    images: body.images ? JSON.stringify(body.images) : undefined,
    description: body.description,
    highlights: body.highlights ? JSON.stringify(body.highlights) : undefined,
    featured: body.featured === undefined ? undefined : body.featured ? 1 : 0,
    ref: body.ref
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [column, value] of Object.entries(columns)) {
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      values.push(value);
    }
  }
  if (!sets.length) return ok(c, { updated: false });
  sets.push('updated_at = ?');
  values.push(new Date().toISOString(), existing.id);
  try {
    await c.env.DB.prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`).bind(...values).run();
  } catch {
    throw conflict('به‌روزرسانی ناموفق بود؛ احتمالاً نامک یا کد مرجع تکراری است.');
  }
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.product_update', entity: 'product', entityId: existing.id,
    ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.delete('/products/:id', async (c) => {
  const admin = requireAdmin(c);
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(id).first();
  if (!existing) throw notFound('محصول یافت نشد.');
  await c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.product_delete', entity: 'product', entityId: id,
    ip: clientIp(c)
  });
  return ok(c, { deleted: true });
});

adminRoutes.get('/orders', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200').all();
  return ok(c, { orders: rows.results ?? [] });
});

adminRoutes.patch('/orders/:id', async (c) => {
  const body = orderStatusSchema.parse(await c.req.json());
  const admin = requireAdmin(c);
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first();
  if (!existing) throw notFound('سفارش یافت نشد.');
  await c.env.DB.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
    .bind(body.status, new Date().toISOString(), id)
    .run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.order_status', entity: 'order', entityId: id,
    meta: { status: body.status }, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.get('/users', async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT id, email, name, role, status, city, created_at FROM users ORDER BY created_at DESC LIMIT 200'
  ).all();
  return ok(c, { users: rows.results ?? [] });
});

adminRoutes.patch('/users/:id', async (c) => {
  const body = z.object({
    role: z.enum(['customer', 'admin']).optional(),
    status: z.enum(['active', 'suspended']).optional()
  }).parse(await c.req.json());
  const admin = requireAdmin(c);
  const id = c.req.param('id');
  if (id === admin.id && body.role === 'customer') throw badRequest('نمی‌توانید نقش حساب خودتان را تغییر دهید.');
  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(id).first();
  if (!existing) throw notFound('کاربر یافت نشد.');
  if (body.role) await c.env.DB.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').bind(body.role, new Date().toISOString(), id).run();
  if (body.status) await c.env.DB.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').bind(body.status, new Date().toISOString(), id).run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.user_update', entity: 'user', entityId: id,
    meta: body, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.get('/reviews', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM reviews ORDER BY created_at DESC LIMIT 300').all<ReviewRow>();
  return ok(c, { reviews: (rows.results ?? []).map(mapReview) });
});

adminRoutes.patch('/reviews/:id', async (c) => {
  const body = reviewStatusSchema.parse(await c.req.json());
  const admin = requireAdmin(c);
  await c.env.DB.prepare('UPDATE reviews SET status = ?, updated_at = ? WHERE id = ?')
    .bind(body.status, new Date().toISOString(), c.req.param('id'))
    .run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.review_status', entity: 'review',
    entityId: c.req.param('id'), meta: { status: body.status }, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.patch('/reviews/:id/reply', async (c) => {
  const body = z.object({ reply: z.string().max(2000) }).parse(await c.req.json());
  const admin = requireAdmin(c);
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM reviews WHERE id = ?').bind(id).first<{ id: string }>();
  if (!existing) throw notFound('نظر یافت نشد.');
  await c.env.DB.prepare('UPDATE reviews SET admin_reply = ?, updated_at = ? WHERE id = ?')
    .bind(body.reply, new Date().toISOString(), id)
    .run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.review_reply', entity: 'review',
    entityId: id, meta: { length: body.reply.length }, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.delete('/reviews/:id', async (c) => {
  const admin = requireAdmin(c);
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM reviews WHERE id = ?').bind(id).first<{ id: string }>();
  if (!existing) throw notFound('نظر یافت نشد.');
  await c.env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.review_delete', entity: 'review',
    entityId: id, meta: {}, ip: clientIp(c)
  });
  return ok(c, { deleted: true });
});

adminRoutes.get('/requests', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM customer_requests ORDER BY created_at DESC LIMIT 300').all();
  return ok(c, { requests: rows.results ?? [] });
});

adminRoutes.patch('/requests/:id', async (c) => {
  const body = requestStatusSchema.parse(await c.req.json());
  const admin = requireAdmin(c);
  await c.env.DB.prepare('UPDATE customer_requests SET status = ? WHERE id = ?')
    .bind(body.status, c.req.param('id'))
    .run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.request_status', entity: 'customer_request',
    entityId: c.req.param('id'), meta: { status: body.status }, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.patch('/requests/:id/notes', async (c) => {
  const body = z.object({ notes: z.string().max(4000) }).parse(await c.req.json());
  const admin = requireAdmin(c);
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM customer_requests WHERE id = ?').bind(id).first<{ id: string }>();
  if (!existing) throw notFound('درخواست یافت نشد.');
  await c.env.DB.prepare('UPDATE customer_requests SET notes = ? WHERE id = ?').bind(body.notes, id).run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.request_notes', entity: 'customer_request',
    entityId: id, meta: { length: body.notes.length }, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.get('/newsletter', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 500').all();
  return ok(c, { subscribers: rows.results ?? [] });
});

adminRoutes.get('/content', async (c) => {
  const rows = await c.env.DB.prepare('SELECT key, value FROM site_content').all<{ key: string; value: string }>();
  const content: Record<string, unknown> = {};
  for (const row of rows.results ?? []) content[row.key] = parseJson(row.value, null);
  return ok(c, { content });
});

adminRoutes.put('/content', async (c) => {
  const body = contentSchema.parse(await c.req.json());
  const admin = requireAdmin(c);
  await c.env.DB.prepare(
    `INSERT INTO site_content (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  )
    .bind(body.key, JSON.stringify(body.value), new Date().toISOString())
    .run();
  await writeAudit(c.env.DB, {
    actorId: admin.id, actorEmail: admin.email, action: 'admin.content_update', entity: 'site_content',
    entityId: body.key, ip: clientIp(c)
  });
  return ok(c, { updated: true });
});

adminRoutes.get('/audit-logs', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300').all();
  return ok(c, { logs: rows.results ?? [] });
});
