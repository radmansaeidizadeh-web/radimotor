import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { badRequest, notFound, ok } from '../lib/http';
import { requireUser } from '../lib/session';
import { cartItemSchema, cartReplaceSchema } from '../lib/validate';
import { mapProduct, type ProductRow } from '../lib/db';

export const cartRoutes = new Hono<AppEnv>();

async function cartPayload(db: D1Database, userId: string) {
  const rows = await db
    .prepare(
      `SELECT ci.qty, p.* FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ? ORDER BY ci.created_at ASC`
    )
    .bind(userId)
    .all<ProductRow & { qty: number }>();
  const items = (rows.results ?? []).map((row) => ({
    productId: row.id,
    qty: row.qty,
    product: mapProduct(row)
  }));
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  return { items, subtotal, count: items.reduce((sum, item) => sum + item.qty, 0) };
}

async function assertProducts(db: D1Database, ids: string[]) {
  if (!ids.length) return;
  const placeholders = ids.map(() => '?').join(',');
  const rows = await db
    .prepare(`SELECT id FROM products WHERE id IN (${placeholders}) AND availability != 'Sold'`)
    .bind(...ids)
    .all<{ id: string }>();
  const found = new Set((rows.results ?? []).map((row) => row.id));
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length) throw badRequest('برخی محصولات در دسترس نیستند.', { missing });
}

cartRoutes.get('/', async (c) => {
  const user = requireUser(c);
  return ok(c, await cartPayload(c.env.DB, user.id));
});

cartRoutes.put('/', async (c) => {
  const user = requireUser(c);
  const body = cartReplaceSchema.parse(await c.req.json());
  const ids = [...new Set(body.items.map((item) => item.productId))];
  await assertProducts(c.env.DB, ids);
  const now = new Date().toISOString();
  const statements = [c.env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(user.id)];
  for (const item of body.items) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO cart_items (id, user_id, product_id, qty, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(crypto.randomUUID(), user.id, item.productId, item.qty, now, now)
    );
  }
  await c.env.DB.batch(statements);
  return ok(c, await cartPayload(c.env.DB, user.id));
});

cartRoutes.post('/items', async (c) => {
  const user = requireUser(c);
  const body = cartItemSchema.parse(await c.req.json());
  await assertProducts(c.env.DB, [body.productId]);
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO cart_items (id, user_id, product_id, qty, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, product_id) DO UPDATE SET qty = MIN(cart_items.qty + excluded.qty, 20), updated_at = excluded.updated_at`
  )
    .bind(crypto.randomUUID(), user.id, body.productId, body.qty, now, now)
    .run();
  return ok(c, await cartPayload(c.env.DB, user.id), 201);
});

cartRoutes.patch('/items/:productId', async (c) => {
  const user = requireUser(c);
  const body = z.object({ qty: z.number().int().min(1).max(20) }).parse(await c.req.json());
  const result = await c.env.DB.prepare('UPDATE cart_items SET qty = ?, updated_at = ? WHERE user_id = ? AND product_id = ?')
    .bind(body.qty, new Date().toISOString(), user.id, c.req.param('productId'))
    .run();
  if (!result.meta.changes) throw notFound('این محصول در سبد خرید نیست.');
  return ok(c, await cartPayload(c.env.DB, user.id));
});

cartRoutes.delete('/items/:productId', async (c) => {
  const user = requireUser(c);
  await c.env.DB.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?')
    .bind(user.id, c.req.param('productId'))
    .run();
  return ok(c, await cartPayload(c.env.DB, user.id));
});

cartRoutes.delete('/', async (c) => {
  const user = requireUser(c);
  await c.env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(user.id).run();
  return ok(c, await cartPayload(c.env.DB, user.id));
});
