import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('ایمیل معتبر نیست.').max(190);
export const passwordSchema = z
  .string()
  .min(8, 'رمز عبور باید حداقل ۸ نویسه باشد.')
  .max(200, 'رمز عبور بیش از حد طولانی است.');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'نام باید حداقل ۲ نویسه باشد.').max(80),
  email: emailSchema,
  password: passwordSchema,
  phone: z.string().trim().max(30).optional()
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'رمز عبور را وارد کنید.').max(200)
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  preferences: z.record(z.unknown()).optional()
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().min(10, 'متن نظر باید حداقل ۱۰ نویسه باشد.').max(2000),
  author: z.string().trim().min(2).max(60).optional()
});

export const requestSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  phone: z.string().trim().max(30).optional().default(''),
  subject: z.string().trim().min(2).max(120),
  message: z.string().trim().min(10).max(4000)
});

export const newsletterSchema = z.object({ email: emailSchema });

export const cartItemSchema = z.object({
  productId: z.string().min(1).max(60),
  qty: z.number().int().min(1).max(20)
});

export const cartReplaceSchema = z.object({
  items: z.array(cartItemSchema).max(50)
});

export const orderSchema = z.object({
  items: z.array(cartItemSchema).min(1, 'سبد خرید خالی است.').max(30),
  plan: z.string().trim().max(80).optional()
});

export const productInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'نامک فقط می‌تواند شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.'),
  brand: z.string().trim().min(2).max(60),
  brandSlug: z.string().trim().min(2).max(60),
  model: z.string().trim().min(1).max(120),
  year: z.number().int().min(1950).max(2100),
  category: z.string().trim().min(2).max(40),
  price: z.number().int().min(0).max(100_000_000),
  stock: z.number().int().min(0).max(1000).default(0),
  condition: z.string().trim().min(2).max(60).default('New'),
  color: z.string().trim().min(1).max(60),
  colorGroup: z.string().trim().min(2).max(40),
  availability: z.enum(['Available', 'Reserved', 'Sold']).default('Available'),
  images: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  description: z.string().trim().max(4000).default(''),
  highlights: z.array(z.string().trim().max(300)).max(12).default([]),
  featured: z.boolean().default(false),
  ref: z.string().trim().min(2).max(60)
});

export const productPatchSchema = productInputSchema.partial();

export const orderStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'])
});

export const reviewStatusSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'hidden'])
});

export const requestStatusSchema = z.object({
  status: z.enum(['new', 'reviewed', 'archived'])
});

export const contentSchema = z.object({
  key: z.string().trim().min(2).max(80),
  value: z.unknown()
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24)
});
