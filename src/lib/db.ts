export interface ProductRow {
  id: string;
  slug: string;
  brand: string;
  brand_slug: string;
  model: string;
  year: number;
  category: string;
  price: number;
  stock: number;
  condition: string;
  color: string;
  color_group: string;
  availability: string;
  images: string;
  description: string;
  highlights: string;
  featured: number;
  ref: string;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  slug: string;
  brand: string;
  brandSlug: string;
  model: string;
  year: number;
  category: string;
  price: number;
  stock: number;
  condition: string;
  color: string;
  colorGroup: string;
  availability: 'Available' | 'Reserved' | 'Sold';
  images: string[];
  description: string;
  highlights: string[];
  featured: boolean;
  ref: string;
  createdAt: string;
  updatedAt: string;
}

export function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    brand: row.brand,
    brandSlug: row.brand_slug,
    model: row.model,
    year: row.year,
    category: row.category,
    price: row.price,
    stock: row.stock,
    condition: row.condition,
    color: row.color,
    colorGroup: row.color_group,
    availability: (row.availability as Product['availability']) || 'Available',
    images: parseJson<string[]>(row.images, []),
    description: row.description,
    highlights: parseJson<string[]>(row.highlights, []),
    featured: Boolean(row.featured),
    ref: row.ref,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export interface ReviewRow {
  id: string;
  product_id: string;
  user_id: string | null;
  author: string;
  rating: number;
  text: string;
  status: string;
  created_at: string;
  admin_reply?: string | null;
}

export function mapReview(row: ReviewRow) {
  return {
    id: row.id,
    productId: row.product_id,
    author: row.author,
    rating: row.rating,
    date: row.created_at.slice(0, 10),
    text: row.text,
    status: row.status,
    adminReply: row.admin_reply ?? '',
    createdAt: row.created_at
  };
}

export interface OrderRow {
  id: string;
  reference: string;
  user_id: string | null;
  status: string;
  subtotal: number;
  total: number;
  currency: string;
  plan: string | null;
  created_at: string;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  name: string;
  unit_price: number;
  qty: number;
  line_total: number;
}

export function mapOrder(row: OrderRow, items: OrderItemRow[]) {
  return {
    id: row.id,
    reference: row.reference,
    date: row.created_at.slice(0, 10),
    status: row.status,
    subtotal: row.subtotal,
    total: row.total,
    currency: row.currency,
    plan: row.plan,
    lines: items.map((item) => ({
      productId: item.product_id,
      name: item.name,
      price: item.unit_price,
      qty: item.qty,
      lineTotal: item.line_total
    })),
    createdAt: row.created_at
  };
}
