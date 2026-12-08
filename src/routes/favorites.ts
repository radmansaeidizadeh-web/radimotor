import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { badRequest, ok } from '../lib/http';
import { requireUser } from '../lib/session';
import { z } from 'zod';

export const favoriteRoutes = new Hono<AppEnv>();

async function list(db: D1Database, userId: string) {
  const rows = await db
    .prepare('SELECT product_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC')
    .bind(userId)
    .all<{ product_id: string }>();
  return (rows.results ?? []).map((row) => row.product_id);
}

favoriteRoutes.get('/', async (c) => {
  const user = requireUser(c);
  return ok(c, { productIds: await list(c.env.DB, user.id) });
});

favoriteRoutes.put('/', async (c) => {
  const user = requireUser(c);
  const body = z.object({ productIds: z.array(z.string().min(1).max(60)).max(200) }).parse(await c.req.json());
  const ids = [...new Set(body.productIds)];
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const rows = await c.env.DB.prepare(`SELECT id FROM products WHERE id IN (${placeholders})`)
      .bind(...ids)
      .all<{ id: string }>();
    if ((rows.results ?? []).length !== ids.length) throw badRequest('برخی محصولات یافت نشدند.');
  }
  const now = new Date().toISOString();
  const statements = [c.env.DB.prepare('DELETE FROM favorites WHERE user_id = ?').bind(user.id)];
  for (const id of ids) {
    statements.push(
      c.env.DB.prepare('INSERT INTO favorites (user_id, product_id, created_at) VALUES (?, ?, ?)').bind(user.id, id, now)
    );
  }
  await c.env.DB.batch(statements);
  return ok(c, { productIds: ids });
});

favoriteRoutes.post('/:productId', async (c) => {
  const user = requireUser(c);
  const productId = c.req.param('productId');
  const product = await c.env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first();
  if (!product) throw badRequest('محصول یافت نشد.');
  await c.env.DB.prepare('INSERT OR IGNORE INTO favorites (user_id, product_id, created_at) VALUES (?, ?, ?)')
    .bind(user.id, productId, new Date().toISOString())
    .run();
  return ok(c, { productIds: await list(c.env.DB, user.id) }, 201);
});

favoriteRoutes.delete('/:productId', async (c) => {
  const user = requireUser(c);
  await c.env.DB.prepare('DELETE FROM favorites WHERE user_id = ? AND product_id = ?')
    .bind(user.id, c.req.param('productId'))
    .run();
  return ok(c, { productIds: await list(c.env.DB, user.id) });
});
