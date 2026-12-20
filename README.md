# نونگاران (Nonegaran)

پلتفرم فروش و معرفی کتاب برای نشر «نونگاران». کل اپلیکیشن در پوشه‌ی
`frontend` است: Next.js 16 (App Router) با رابط فارسی راست‌به‌چپ،
PostgreSQL + Prisma، و پنل مدیریت.

> وضعیت: فازهای 2A (پایدارسازی)، 2B (امنیت و یکپارچگی داده) و 2C
> (مستندات و CI) انجام شده‌اند. جزئیات در [PROGRESS.md](./PROGRESS.md)
> و [CHANGELOG.md](./CHANGELOG.md).

## پشته فناوری

- Next.js 16.3 (App Router، Turbopack) و React 19
- TypeScript 5 (strict) و Tailwind CSS v4
- Prisma 6 + PostgreSQL 16
- NextAuth v5 (JWT) برای ورود و پنل مدیریت
- Zod 4، bcryptjs، Resend SDK، date-fns-jalali
- Vitest 3 برای تست‌های واحد

## ساختار مخزن

```
nonegaran/
├── .github/workflows/ci.yml   # CI: typecheck، lint، تست، build با Postgres
├── docs/                      # تصمیم‌های معماری و سیستم طراحی
├── frontend/                  # کل اپلیکیشن (Next.js + Prisma)
├── docker-compose.yml         # PostgreSQL برای توسعه‌ی محلی
├── CHANGELOG.md
├── CONTRIBUTING.md
└── PROGRESS.md                # گزارش پیشرفت فازها
```

مستندات توسعه‌ی داخلی: [`frontend/HANDOFF.md`](./frontend/HANDOFF.md) و
[`frontend/SECURITY.md`](./frontend/SECURITY.md).

## اجرای محلی

پیش‌نیاز: Node.js 20.9 یا بالاتر (با 22 و 24 آزمایش شده)، و PostgreSQL 16
(یا Docker برای اجرای `docker-compose.yml`).

```bash
# ۱) دیتابیس
docker compose up -d

# ۲) اپلیکیشن
cd frontend
cp .env.example .env       # در PowerShell: Copy-Item .env.example .env
npm ci
npx prisma db push
npx prisma db seed
npm run dev
```

سپس http://localhost:3000 را باز کنید.

`prisma db seed` دسته‌بندی‌ها، نویسنده‌ها، کتاب‌های نمونه و یک کاربر ادمین
(`admin@nonegaran.local`) می‌سازد. رمز ادمین را در `ADMIN_SEED_PASSWORD`
بگذارید؛ اگر خالی باشد، seed یک رمز تصادفی می‌سازد و یک بار در خروجی چاپ
می‌کند.

### متغیرهای محیطی (`frontend/.env`)

| متغیر | الزامی | توضیح |
|---|---|---|
| `DATABASE_URL` | بله | رشته‌ی اتصال PostgreSQL |
| `AUTH_SECRET` | بله | کلید NextAuth؛ با `openssl rand -base64 32` بسازید |
| `AUTH_URL` | خیر | آدرس عمومی اپ (برای production) |
| `ADMIN_SEED_PASSWORD` | خیر | رمز ادمین هنگام seed؛ حداقل ۸ کاراکتر |
| `RESEND_API_KEY` | خیر | اگر خالی باشد، ایمیل‌ها در حالت mock ثبت می‌شوند |
| `EMAIL_FROM` | خیر | آدرس فرستنده‌ی ایمیل |

## دستورها (در `frontend`)

| دستور | کار |
|---|---|
| `npm run dev` | سرور توسعه |
| `npm run build` | بیلد production (به دیتابیس در دسترس نیاز دارد) |
| `npm start` | اجرای بیلد production |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | بررسی نوع‌ها |
| `npm test` | تست‌های واحد (Vitest) |

ابزارهای `frontend/scripts/`:

- `change-admin-password.ts` — تغییر رمز ادمین به‌صورت تعاملی
- `check-admin.ts` — بررسی یک رمز در برابر هش ادمین (`npx tsx scripts/check-admin.ts <رمز>` یا `ADMIN_CHECK_PASSWORD`)
- `cleanup-test-data.ts` — پاک کردن داده‌های تستی
- `seed-customer.ts`، `test-data.ts`، `clear-carts.ts`، `latest-order.ts` — ابزارهای کمکی توسعه

## CI

ورک‌فلو [`ci.yml`](./.github/workflows/ci.yml) روی هر push به `main` و هر
pull request اجرا می‌شود و این‌ها را با یک سرویس PostgreSQL 16 بررسی می‌کند:
`npm ci`، `prisma db push`، `tsc --noEmit`، `lint`، `test` و `build`.

## امنیت

خلاصه‌ی اقدام‌ها و محدودیت‌های شناخته‌شده در
[`frontend/SECURITY.md`](./frontend/SECURITY.md) آمده است. نکته‌های مهم:

- پرداخت فعلاً **mock** است؛ درگاه واقعی وصل نشده است.
- ایمیل‌ها بدون `RESEND_API_KEY` در حالت mock ثبت می‌شوند (outbox در پنل ادمین).
- سفارش مهمان با کوکی httpOnly (`guest_orders`) و سفارش کاربر با session محافظت می‌شود.
- رمز پیش‌فرض قدیمی ادمین دیگر معتبر نیست و از تاریخچه‌ی Git پاک شده است.

## وضعیت پیاده‌سازی

- **آماده:** کاتالوگ کتاب و نویسندگان، جزئیات کتاب، جست‌وجو و فیلتر، سبد
  خرید (مهمان و کاربر)، ثبت سفارش با پرداخت mock، کد تخفیف، کد هدیه،
  نظرات با تأیید ادمین، علاقه‌مندی‌ها، پنل ادمین (کتاب‌ها، نویسنده‌ها،
  دسته‌بندی‌ها، سفارش‌ها، تخفیف‌ها، نظرات، ایمیل‌ها)، صفحه‌ی رسید.
- **هنوز نیست:** درگاه پرداخت واقعی، آپلود تصویر (فقط URL کاور)، صفحه‌بندی
  لیست‌ها، بک‌اند برای فرم‌های خبرنامه و ارسال اثر (صفحه‌ها اطلاع‌رسانی
  هستند)، تست E2E خودکار.

## مستندات

- [`docs/design-system.md`](./docs/design-system.md) — سیستم طراحی
- [`docs/decisions.md`](./docs/decisions.md) — تصمیم‌های معماری (ADR)
- [`frontend/HANDOFF.md`](./frontend/HANDOFF.md) — قواعد و قراردادهای کد
- [`frontend/SECURITY.md`](./frontend/SECURITY.md) — امنیت و محدودیت‌ها
- [`PROGRESS.md`](./PROGRESS.md) — پیشرفت فازها
- [`CHANGELOG.md`](./CHANGELOG.md) — تغییرات
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — راهنمای مشارکت

## فونت‌ها

فونت‌های Vazirmatn و Noto Naskh Arabic در `frontend/src/fonts/` قرار دارند
و با `next/font/local` بارگذاری می‌شوند؛ در Runtime درخواستی به سرورهای
خارجی برای فونت فرستاده نمی‌شود.
