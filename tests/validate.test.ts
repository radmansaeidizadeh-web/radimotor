import { describe, expect, it } from 'vitest';
import { loginSchema, orderSchema, productInputSchema, registerSchema, reviewSchema } from '../src/lib/validate';

describe('validation', () => {
  it('accepts a valid registration and normalises the email', () => {
    const parsed = registerSchema.parse({ name: 'کاربر', email: 'User@Example.COM', password: 'longenough1' });
    expect(parsed.email).toBe('user@example.com');
  });

  it('rejects weak registrations', () => {
    expect(registerSchema.safeParse({ name: 'a', email: 'nope', password: '123' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'nope', password: '' }).success).toBe(false);
  });

  it('bounds review ratings', () => {
    expect(reviewSchema.safeParse({ rating: 6, text: 'متن نظر کافی طولانی است' }).success).toBe(false);
    expect(reviewSchema.safeParse({ rating: 5, text: 'متن نظر کافی طولانی است' }).success).toBe(true);
  });

  it('requires at least one order item with a sane quantity', () => {
    expect(orderSchema.safeParse({ items: [] }).success).toBe(false);
    expect(orderSchema.safeParse({ items: [{ productId: 'p-01', qty: 0 }] }).success).toBe(false);
    expect(orderSchema.safeParse({ items: [{ productId: 'p-01', qty: 2 }] }).success).toBe(true);
  });

  it('validates product slugs', () => {
    const base = {
      slug: 'test-bike', brand: 'Test', brandSlug: 'test', model: 'X', year: 2024, category: 'sport',
      price: 10, color: 'Red', colorGroup: 'Red', ref: 'RM-1'
    };
    expect(productInputSchema.safeParse(base).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, slug: 'Bad Slug!' }).success).toBe(false);
  });
});
