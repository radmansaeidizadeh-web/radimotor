import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { clientIp, notFound, ok, tooMany } from '../lib/http';
import { enforceRateLimit } from '../lib/rate-limit';
import { mapProduct, mapReview, parseJson, type ProductRow, type ReviewRow } from '../lib/db';
import { reviewSchema } from '../lib/validate';
import { currentUser } from '../lib/session';
import { randomId } from '../lib/crypto';
import { writeAudit } from '../lib/audit';

const listQuery = z.object({
  q: z.string().trim().max(80).optional(),
  brand: z.string().trim().max(60).optional(),
  category: z.string().trim().max(40).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  featured: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'model']).default('newest'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24)
});

export const catalogRoutes = new Hono<AppEnv>();

catalogRoutes.get('/products', async (c) => {
  const parsed = listQuery.parse(c.req.query());
  const where: string[] = ['1 = 1'];
  const params: unknown[] = [];

  if (parsed.q) {
    const like = `%${parsed.q.replace(/[%_]/g, '')}%`;
    where.push('(model LIKE ? OR brand LIKE ? OR description LIKE ? OR ref LIKE ?)');
    params.push(like, like, like, like);
  }
  if (parsed.brand) {
    where.push('brand_slug = ?');
    params.push(parsed.brand);
  }
  if (parsed.category) {
    where.push('category = ?');
    params.push(parsed.category);
  }
  if (parsed.minPrice !== undefined) {
    where.push('price >= ?');
    params.push(parsed.minPrice);
  }
  if (parsed.maxPrice !== undefined) {
    where.push('price <= ?');
    params.push(parsed.maxPrice);
  }
  if (parsed.featured === 'true') where.push('featured = 1');

  const orderBy =
    parsed.sort === 'price-asc'
      ? 'price ASC'
      : parsed.sort === 'price-desc'
        ? 'price DESC'
        : parsed.sort === 'model'
          ? 'model ASC'
          : 'created_at DESC';

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const offset = (parsed.page - 1) * parsed.limit;
  const [rows, count] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM products ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .bind(...params, parsed.limit, offset)
      .all<ProductRow>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS total FROM products ${whereSql}`)
      .bind(...params)
      .first<{ total: number }>()
  ]);

  const total = count?.total ?? 0;
  return ok(c, {
    items: (rows.results ?? []).map(mapProduct),
    total,
    page: parsed.page,
    limit: parsed.limit,
    pages: Math.max(1, Math.ceil(total / parsed.limit))
  });
});

catalogRoutes.get('/products/:slug', async (c) => {
  const slug = c.req.param('slug');
  const row = await c.env.DB.prepare('SELECT * FROM products WHERE slug = ? OR id = ?')
    .bind(slug, slug)
    .first<ProductRow>();
  if (!row) throw notFound('محصول یافت نشد.');
  return ok(c, { product: mapProduct(row) });
});

catalogRoutes.get('/products/:slug/reviews', async (c) => {
  const slug = c.req.param('slug');
  const product = await c.env.DB.prepare('SELECT id FROM products WHERE slug = ? OR id = ?')
    .bind(slug, slug)
    .first<{ id: string }>();
  if (!product) throw notFound('محصول یافت نشد.');
  const rows = await c.env.DB.prepare(
    "SELECT * FROM reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 100"
  )
    .bind(product.id)
    .all<ReviewRow>();
  return ok(c, { reviews: (rows.results ?? []).map(mapReview) });
});

catalogRoutes.post('/products/:slug/reviews', async (c) => {
  const body = reviewSchema.parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await enforceRateLimit(c.env.DB, `review:${ip}`, 10, 3600))) throw tooMany();

  const product = await c.env.DB.prepare('SELECT id FROM products WHERE slug = ? OR id = ?')
    .bind(c.req.param('slug'), c.req.param('slug'))
    .first<{ id: string }>();
  if (!product) throw notFound('محصول یافت نشد.');

  const user = currentUser(c);
  const id = randomId('rev');
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO reviews (id, product_id, user_id, author, rating, text, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  )
    .bind(id, product.id, user?.id ?? null, body.author || user?.name || 'کاربر مهمان', body.rating, body.text, now, now)
    .run();

  await writeAudit(c.env.DB, {
    actorId: user?.id ?? null,
    actorEmail: user?.email ?? null,
    action: 'review.submit',
    entity: 'review',
    entityId: id,
    ip
  });
  return ok(c, { review: { id, status: 'pending' } }, 201);
});

catalogRoutes.get('/categories', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT c.id, c.slug, c.name_fa, c.name_en, COUNT(p.id) AS product_count
     FROM categories c LEFT JOIN products p ON p.category = c.slug
     GROUP BY c.id ORDER BY c.sort_order ASC`
  ).all();
  return ok(c, { categories: rows.results ?? [] });
});

catalogRoutes.get('/brands', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT b.id, b.slug, b.name_fa, b.name_en, COUNT(p.id) AS product_count
     FROM brands b LEFT JOIN products p ON p.brand_slug = b.slug
     GROUP BY b.id ORDER BY b.name_en ASC`
  ).all();
  return ok(c, { brands: rows.results ?? [] });
});

catalogRoutes.get('/content', async (c) => {
  const rows = await c.env.DB.prepare('SELECT key, value FROM site_content').all<{ key: string; value: string }>();
  const content: Record<string, unknown> = {};
  for (const row of rows.results ?? []) content[row.key] = parseJson(row.value, null);
  return ok(c, { content });
});

/** Everything the storefront needs for a first paint. */
catalogRoutes.get('/bootstrap', async (c) => {
  const [products, reviews, contentRows, categories, brands] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM products ORDER BY created_at DESC').all<ProductRow>(),
    c.env.DB.prepare("SELECT * FROM reviews WHERE status = 'approved' ORDER BY created_at DESC LIMIT 500").all<ReviewRow>(),
    c.env.DB.prepare('SELECT key, value FROM site_content').all<{ key: string; value: string }>(),
    c.env.DB.prepare('SELECT id, slug, name_fa, name_en FROM categories ORDER BY sort_order ASC').all(),
    c.env.DB.prepare('SELECT id, slug, name_fa, name_en FROM brands ORDER BY name_en ASC').all()
  ]);

  const content: Record<string, unknown> = {};
  for (const row of contentRows.results ?? []) content[row.key] = parseJson(row.value, null);

  return ok(c, {
    products: (products.results ?? []).map(mapProduct),
    reviews: (reviews.results ?? []).map(mapReview),
    content,
    categories: categories.results ?? [],
    brands: brands.results ?? []
  });
});
