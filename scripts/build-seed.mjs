/**
 * Builds migrations/0002_seed.sql from the storefront's demo catalogue.
 * The storefront files are only read, never modified.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

function extractBlock(marker) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`marker not found: ${marker}`);
  const open = source.indexOf(marker.includes('{') ? '{' : '[', start);
  const openChar = source[open];
  const closeChar = openChar === '{' ? '}' : ']';
  let depth = 0;
  let inString = null;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (ch === '\\') i += 1;
      else if (ch === inString) inString = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') inString = ch;
    else if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  throw new Error(`unbalanced block for ${marker}`);
}

const imageMap = new Map();
for (const match of source.matchAll(/const (\w+) = "" \+ new URL\("([^"]+)"/g)) {
  imageMap.set(match[1], match[2]);
}

function evaluate(marker) {
  let code = extractBlock(marker);
  code = code.replace(/\bimg\.(\w+)/g, (_m, key) => JSON.stringify(imageMap.get(key) ?? `${key}.webp`));
  return runInNewContext(`(${code})`, {});
}

const products = evaluate('const products = [');
const reviews = evaluate('const seedReviews = [');
const requests = evaluate('const seedRequests = [');
const content = evaluate('const seedContent = {');

const q = (value) => `'${String(value ?? '').replace(/'/g, "''")}'`;

const categories = [
  ['sport', 'اسپرت', 'Sport', 1],
  ['urban', 'شهری', 'Urban', 2],
  ['scooter', 'اسکوتر', 'Scooter', 3],
  ['racing', 'مسابقه‌ای', 'Racing', 4]
];

const brandNames = {
  kawasaki: ['کاواساکی', 'Kawasaki'],
  honda: ['هوندا', 'Honda'],
  yamaha: ['یاماها', 'Yamaha'],
  ducati: ['دوکاتی', 'Ducati'],
  ktm: ['KTM', 'KTM'],
  aprilia: ['آپریلیا', 'Aprilia'],
  suzuki: ['سوزوکی', 'Suzuki'],
  'mv-agusta': ['ام‌وی آگوستا', 'MV Agusta'],
  triumph: ['تریومف', 'Triumph'],
  benelli: ['بنلی', 'Benelli'],
  vespa: ['وسپا', 'Vespa'],
  piaggio: ['پیاجیو', 'Piaggio'],
  bmw: ['بامو', 'BMW'],
  'royal-enfield': ['رویال انفیلد', 'Royal Enfield']
};

const slugOf = (brand) =>
  brand
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const usedBrands = new Map();
for (const product of products) {
  const slug = slugOf(product.brand);
  if (!usedBrands.has(slug)) usedBrands.set(slug, product.brand);
}
for (const slug of usedBrands.keys()) {
  if (!brandNames[slug]) brandNames[slug] = [usedBrands.get(slug), usedBrands.get(slug)];
}

const lines = [];
lines.push('-- RAMIR MOTOR — seed data generated from the storefront catalogue');
lines.push('PRAGMA foreign_keys = ON;');
lines.push('');

for (const [slug, fa, en, order] of categories) {
  lines.push(
    `INSERT OR IGNORE INTO categories (id, slug, name_fa, name_en, sort_order, created_at) VALUES (${q(`cat-${slug}`)}, ${q(slug)}, ${q(fa)}, ${q(en)}, ${order}, ${q(new Date().toISOString())});`
  );
}
lines.push('');

for (const [slug, [fa, en]] of usedBrands) {
  lines.push(
    `INSERT OR IGNORE INTO brands (id, slug, name_fa, name_en, created_at) VALUES (${q(`brd-${slug}`)}, ${q(slug)}, ${q(brandNames[slug][0])}, ${q(brandNames[slug][1])}, ${q(new Date().toISOString())});`
  );
}
lines.push('');

const usedRefs = new Set();
let nextRefNumber = 2400;
function uniqueRef(ref) {
  const value = String(ref || 'RM-0000');
  if (!usedRefs.has(value)) {
    usedRefs.add(value);
    return value;
  }
  const match = /^RM-(\d+)$/.exec(value);
  let candidate;
  do {
    nextRefNumber = Math.max(nextRefNumber, match ? Number(match[1]) : 2400) + 1;
    candidate = `RM-${nextRefNumber}`;
  } while (usedRefs.has(candidate));
  usedRefs.add(candidate);
  return candidate;
}

for (const product of products) {
  const createdAt = `${product.createdAt || '2024-01-01'}T00:00:00.000Z`;
  const stock = product.availability === 'Available' ? 1 : 0;
  lines.push(
    `INSERT OR IGNORE INTO products (id, slug, brand, brand_slug, model, year, category, price, stock, condition, color, color_group, availability, images, description, highlights, featured, ref, created_at, updated_at) VALUES (` +
      [
        q(product.id),
        q(product.slug),
        q(product.brand),
        q(slugOf(product.brand)),
        q(product.model),
        product.year,
        q(product.category),
        product.price,
        stock,
        q(product.condition),
        q(product.color),
        q(product.colorGroup),
        q(product.availability),
        q(JSON.stringify(product.images)),
        q(product.description),
        q(JSON.stringify(product.highlights)),
        product.featured ? 1 : 0,
        q(uniqueRef(product.ref)),
        q(createdAt),
        q(createdAt)
      ].join(', ') +
      ');'
  );
}
lines.push('');

for (const review of reviews) {
  const createdAt = `${review.createdAt || review.date || '2024-01-01'}T00:00:00.000Z`;
  lines.push(
    `INSERT OR IGNORE INTO reviews (id, product_id, user_id, author, rating, text, status, created_at, updated_at) VALUES (` +
      [
        q(review.id),
        q(review.productId),
        'NULL',
        q(review.author),
        Number(review.rating) || 5,
        q(review.text),
        q(review.status || 'approved'),
        q(createdAt),
        q(createdAt)
      ].join(', ') +
      ');'
  );
}
lines.push('');

for (const request of requests) {
  lines.push(
    `INSERT OR IGNORE INTO customer_requests (id, user_id, name, email, phone, subject, message, status, created_at) VALUES (` +
      [
        q(request.id),
        'NULL',
        q(request.name),
        q(request.email),
        'NULL',
        q(request.subject),
        q(request.message),
        q(request.status || 'new'),
        q(`${request.date || '2024-01-01'}T00:00:00.000Z`)
      ].join(', ') +
      ');'
  );
}
lines.push('');

const now = new Date().toISOString();
for (const [key, value] of Object.entries(content)) {
  lines.push(
    `INSERT OR IGNORE INTO site_content (key, value, updated_at) VALUES (${q(key)}, ${q(JSON.stringify(value))}, ${q(now)});`
  );
}

writeFileSync(new URL('../migrations/0002_seed.sql', import.meta.url), `${lines.join('\n')}\n`);
console.log(`seed written: ${products.length} products, ${reviews.length} reviews, ${requests.length} requests`);
