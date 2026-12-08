# RAMIR MOTOR — Cloudflare Workers + D1

فروشگاه رامیر موتور با فرانت‌اند بدون تغییر ظاهری و بک‌اند کامل روی Cloudflare Workers (Hono + D1).

## ساختار پروژه

```
public/            فرانت‌اند موجود (بدون تغییر ظاهری) + api-adapter.js
src/               کد Worker (TypeScript / Hono)
  index.ts         نقطهٔ ورود، میدل‌ورهای امنیتی، مسیرها
  lib/             رمزنگاری، نشست، اعتبارسنجی، Rate limit، Audit
  routes/          auth, catalog, cart, favorites, orders, misc, admin
migrations/        0001_init.sql (ساختار) و 0002_seed.sql (دادهٔ اولیه)
scripts/           build-seed.mjs (ساخت seed از کاتالوگ فرانت‌اند)
tests/             تست‌های واحد (Vitest)
wrangler.toml      تنظیمات Worker، D1 و Assets
```

## راه‌اندازی محلی

```bash
npm install
cp .dev.vars.example .dev.vars      # سپس مقدار SESSION_SECRET را عوض کنید
npx wrangler d1 migrations apply DB --local
npm run dev                          # http://127.0.0.1:8787
```

## استقرار روی Cloudflare

1. ساخت دیتابیس:

```bash
npx wrangler d1 create ramir-motor-db
```

مقدار `database_id` چاپ‌شده را در `wrangler.toml` جای‌گذاری کنید.

2. اعمال Migrationها روی دیتابیس واقعی:

```bash
npx wrangler d1 migrations apply DB --remote
```

3. ثبت Secret نشست (هیچ Secretی داخل کد نیست):

```bash
npx wrangler secret put SESSION_SECRET
# یک رشتهٔ تصادفی حداقل ۳۲ نویسه‌ای وارد کنید
```

4. انتشار:

```bash
npm run deploy
```

## دسترسی مدیر

حساب مدیر از طریق همان جدول کاربران مدیریت می‌شود؛ هیچ حساب اولیه یا رمز اجباری ساخته نمی‌شود.
پس از ثبت‌نام کاربر موردنظر، نقش او را ارتقا دهید:

```bash
npx wrangler d1 execute DB --remote --command "UPDATE users SET role='admin' WHERE email='you@example.com';"
```

## API

| متد | مسیر | توضیح |
| --- | --- | --- |
| POST | `/api/auth/register` | ثبت‌نام و ساخت نشست |
| POST | `/api/auth/login` | ورود |
| POST | `/api/auth/logout` | خروج |
| GET | `/api/auth/me` | کاربر جاری |
| PATCH | `/api/auth/me` | ویرایش پروفایل |
| POST | `/api/auth/password` | تغییر رمز |
| GET | `/api/products` | فهرست با جست‌وجو، فیلتر، مرتب‌سازی و صفحه‌بندی |
| GET | `/api/products/:slug` | جزئیات محصول |
| GET/POST | `/api/products/:slug/reviews` | نظرات تأییدشده / ثبت نظر |
| GET | `/api/categories`, `/api/brands` | دسته‌بندی و برند |
| GET | `/api/content` | محتوای سایت |
| GET | `/api/bootstrap` | دادهٔ اولیهٔ فروشگاه |
| GET/PUT | `/api/cart` | سبد خرید |
| POST/PATCH/DELETE | `/api/cart/items...` | مدیریت اقلام سبد |
| GET/PUT | `/api/favorites` | علاقه‌مندی‌ها |
| GET/POST | `/api/orders` | سفارش‌ها (قیمت در سرور محاسبه می‌شود) |
| GET | `/api/orders/:id` | جزئیات سفارش |
| POST | `/api/requests` | فرم درخواست/تماس |
| POST | `/api/newsletter` | خبرنامه |
| GET | `/api/admin/stats` | آمار داشبورد |
| CRUD | `/api/admin/products` | مدیریت محصولات |
| GET/PATCH | `/api/admin/orders` | سفارش‌ها و تغییر وضعیت |
| GET/PATCH | `/api/admin/users` | کاربران و نقش‌ها |
| GET/PATCH | `/api/admin/reviews` | مدیریت نظرات |
| GET/PATCH | `/api/admin/requests` | مدیریت درخواست‌ها |
| GET/PUT | `/api/admin/content` | محتوای سایت |
| GET | `/api/admin/audit-logs` | گزارش عملیات حساس |

## تست

```bash
npm run typecheck
npm test
```

## نکتهٔ امنیتی

`SESSION_SECRET` را فقط با `wrangler secret put` تنظیم کنید و هرگز در مخزن قرار ندهید.

## اتصال واقعی احراز هویت و پنل مدیریت

در این نسخه، لایهٔ نمایشی (localStorage) احراز هویت کنار گذاشته شده و ثبت‌نام، ورود، خروج و نشست کاربر از طریق API واقعی انجام می‌شود.

- فایل `public/api-adapter.js` قبل از `public/app.js` بارگذاری می‌شود و `window.RAMIR_API` را می‌سازد؛ تمام تماس‌های احراز هویت و پنل مدیریت از همین مسیر به بک‌اند می‌رود.
- ثبت‌نام: نام و نام خانوادگی از یک فیلد «نام کامل» جدا و در ستون‌های `first_name` و `last_name` ذخیره می‌شود (مهاجرت `0004_user_names.sql`).
- نشست: کوکی `rm_session` (HttpOnly, SameSite=Lax, Secure در محیط عملیاتی). در بارگذاری هر صفحه، وضعیت نشست با `GET /api/auth/me` بررسی می‌شود و نشست محلی نامعتبر پاک می‌شود.
- مسیر `#/admin` در فرانت‌اند برای کاربر غیرمدیر بسته است، اما امنیت اصلی سمت سرور است: همهٔ `/api/admin/*` بدون نقش `admin` پاسخ 403 می‌دهند.
- محصولات پنل (افزودن، ویرایش، حذف) و تغییر وضعیت نظرات و درخواست‌ها و ذخیرهٔ محتوا، مستقیم روی D1 انجام می‌شود و پس از بازخوانی صفحه باقی می‌ماند. دکمهٔ «بازنشانی داده‌های نمایشی» اکنون داده‌ها را از سرور بازخوانی می‌کند.
- ساخت مدیر اولیه فقط از طریق مهاجرت `migrations/0003_admin_seed.sql` (فقط هش رمز، بدون متن ساده) انجام می‌شود؛ هیچ حساب مدیری از فرم عمومی ثبت‌نام ساخته نمی‌شود.

### حساب مدیر

| مورد | مقدار |
| --- | --- |
| ایمیل | `radman@gmail.com` |
| رمز اولیه | `12345678` |
| نقش | `admin` |
| محل ذخیره | جدول `users` در D1، فقط به‌صورت هش PBKDF2-SHA256 |

پس از استقرار، برای اعمال این حساب روی پایگاه دادهٔ واقعی:

```bash
npx wrangler d1 migrations apply DB --remote
```

تغییر رمز مدیر از طریق API (`POST /api/auth/password`) پس از اولین ورود توصیه می‌شود.

### پاسخ به نظر، حذف نظر و یادداشت درخواست

- `migrations/0005_admin_notes.sql` ستون `admin_reply` را به جدول `reviews` و ستون `notes` را به `customer_requests` اضافه می‌کند.
- مسیرهای جدید: `PATCH /api/admin/reviews/:id/reply`، `DELETE /api/admin/reviews/:id` و `PATCH /api/admin/requests/:id/notes` (همه فقط با نقش مدیر).
- پنل مدیریت اکنون پاسخ به نظر، حذف نظر و یادداشت داخلی درخواست را واقعاً روی D1 ذخیره می‌کند. یادداشت با تأخیر کوتاه (debounce) ذخیره می‌شود تا با هر کلید درخواست جداگانه ارسال نشود.

### صفحهٔ دادهٔ مدیریت (سفارش‌ها و کاربران)

پنل فعلی صفحهٔ سفارش‌ها و کاربران نداشت. برای دسترسی واقعی بدون تغییر چیدمان پنل، صفحهٔ مستقل و سبک `public/admin-data.html` اضافه شد:

- آدرس: `/admin-data` (یا `/admin-data.html`)
- فقط با نشست نقش `admin` باز می‌شود؛ در غیر این صورت به صفحهٔ ورود هدایت می‌شود.
- سفارش‌ها: شماره، تاریخ، مبلغ و تغییر وضعیت (در انتظار، تأییدشده، آماده‌سازی، ارسال‌شده، تحویل‌شده، لغوشده).
- کاربران: نام، ایمیل، نقش و فعال/مسدود کردن حساب.
- این صفحه از همان APIهای موجود استفاده می‌کند و به ظاهر فروشگاه یا پنل دست نمی‌زند.

### نکات باقی‌مانده

- دکمهٔ خروج در صفحهٔ داشبورد کاربر قرار دارد؛ پنل مدیریت خودش دکمهٔ خروج جدا ندارد.
- بخشی از متن‌های ثابت پنل (مثل «نمایشی» یا «محلی») بدون تغییر باقی مانده‌اند، چون قانون پروژه تغییر ظاهر و متن رابط را مجاز نمی‌داند؛ عملکرد این بخش‌ها اکنون واقعی و متصل به سرور است.
