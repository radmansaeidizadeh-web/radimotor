import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { badRequest, forbidden, notFound, ok } from '../lib/http';
import { requireUser } from '../lib/session';
import { mapOrder, type OrderItemRow, type OrderRow } from '../lib/db';
import { orderSchema } from '../lib/validate';
import { randomId } from '../lib/crypto';
import { writeAudit } from '../lib/audit';
import { clientIp } from '../lib/http';

export const orderRoutes = new Hono<AppEnv>();

async function loadOrder(db: D1Database, id: string) {
  const order = await db.prepare('SELECT * FROM orders WHERE id = ? OR reference = ?').bind(id, id).first<OrderRow>();
  if (!order) return null;
  const items = await db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid ASC').bind(order.id).all<OrderItemRow>();
  return mapOrder(order, items.results ?? []);
}

orderRoutes.get('/', async (c) => {
  const user = requireUser(c);
  const rows = await c.env.DB.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
    .bind(user.id)
    .all<OrderRow>();
  const orders = [];
  for (const row of rows.results ?? []) {
    const items = await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(row.id).all<OrderItemRow>();
    orders.push(mapOrder(row, items.results ?? []));
  }
  return ok(c, { orders });
});

orderRoutes.get('/:id', async (c) => {
  const user = requireUser(c);
  const order = await loadOrder(c.env.DB, c.req.param('id'));
  if (!order) throw notFound('سفارش یافت نشد.');
  const owner = await c.env.DB.prepare('SELECT user_id FROM orders WHERE id = ?').bind(order.id).first<{ user_id: string }>();
  if (user.role !== 'admin' && owner?.user_id !== user.id) throw forbidden();
  return ok(c, { order });
});

orderRoutes.post('/', async (c) => {
  const user = requireUser(c);
  const body = orderSchema.parse(await c.req.json());
  const idempotencyKey = c.req.header('Idempotency-Key')?.slice(0, 100) || null;

  if (idempotencyKey) {
    const existing = await c.env.DB.prepare('SELECT id FROM orders WHERE idempotency_key = ? AND user_id = ?')
      .bind(idempotencyKey, user.id)
      .first<{ id: string }>();
    if (existing) {
      const order = await loadOrder(c.env.DB, existing.id);
      return ok(c, { order, idempotent: true });
    }
  }

  const ids = [...new Set(body.items.map((item) => item.productId))];
  const placeholders = ids.map(() => '?').join(',');
  const rows = await c.env.DB.prepare(`SELECT id, model, brand, price, stock, availability FROM products WHERE id IN (${placeholders})`)
    .bind(...ids)
    .all<{ id: string; model: string; brand: string; price: number; stock: number; availability: string }>();
  const products = new Map((rows.results ?? []).map((row) => [row.id, row]));

  const lines: { productId: string; name: string; unitPrice: number; qty: number }[] = [];
  for (const item of body.items) {
    const product = products.get(item.productId);
    if (!product) throw badRequest('یکی از محصولات سبد خرید دیگر موجود نیست.');
    if (product.availability === 'Sold') throw badRequest('یکی از محصولات سبد خرید فروخته شده است.');
    if (product.stock > 0 && product.stock < item.qty) throw badRequest('موجودی کافی برای یکی از محصولات وجود ندارد.');
    lines.push({
      productId: product.id,
      name: `${product.brand} — ${product.model}`,
      unitPrice: product.price,
      qty: item.qty
    });
  }

  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.qty, 0);
  const total = subtotal;
  const now = new Date().toISOString();
  const orderId = randomId('ord');
  const reference = `RM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO orders (id, reference, user_id, status, subtotal, total, currency, plan, idempotency_key, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?, 'EUR', ?, ?, ?, ?)`
    ).bind(orderId, reference, user.id, subtotal, total, body.plan ?? null, idempotencyKey, now, now),
    ...lines.map((line) =>
      c.env.DB.prepare(
        `INSERT INTO order_items (id, order_id, product_id, name, unit_price, qty, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(randomId('oit'), orderId, line.productId, line.name, line.unitPrice, line.qty, line.unitPrice * line.qty)
    ),
    c.env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(user.id)
  ]);

  await writeAudit(c.env.DB, {
    actorId: user.id,
    actorEmail: user.email,
    action: 'order.create',
    entity: 'order',
    entityId: orderId,
    meta: { total, reference, items: lines.length },
    ip: clientIp(c)
  });

  const order = await loadOrder(c.env.DB, orderId);
  return ok(c, { order }, 201);
});
