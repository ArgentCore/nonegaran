# راهنمای مشارکت — نونگاران

## پیش‌نیازها

- Node.js 20.9+ و PostgreSQL 16 (یا Docker)
- مطالعه‌ی [`frontend/HANDOFF.md`](./frontend/HANDOFF.md) برای قواعد کد
- مطالعه‌ی [`frontend/SECURITY.md`](./frontend/SECURITY.md) برای محدودیت‌های امنیتی

## راه‌اندازی

مراحل در [`README.md`](./README.md) آمده است. خلاصه:

```bash
docker compose up -d
cd frontend
cp .env.example .env
npm ci
npx prisma db push
npx prisma db seed
npm run dev
```

## قواعد کد

- TypeScript strict؛ از `as any` استفاده نکنید.
- فایل‌ها UTF-8 بدون BOM.
- Server Actions هرگز throw نمی‌کنند؛ `{ error }` برمی‌گردانند.
- پیام‌های فارسی Zod فقط در `frontend/src/lib/validations/*.ts`.
- نگاشت خطاهای دیتابیس فقط در `frontend/src/lib/db-errors.ts`.
- صفحه‌های `/admin` زیر گروه `(panel)`.
- جزئیات بیشتر در `frontend/HANDOFF.md`.

## پیام‌های Commit

از [Conventional Commits](https://www.conventionalcommits.org/) استفاده کنید:

```
<type>(<scope>): <توضیح کوتاه>
```

انواع رایج: `feat`، `fix`، `docs`، `chore`، `refactor`، `security`، `content`، `test`.
مثال: `fix(orders): guard receipt page for guest orders`.

کامیت‌ها را کوچک و با یک هدف نگه دارید. پیام‌ها را به زبان انگلیسی بنویسید.

## بررسی‌ها قبل از Commit

در پوشه‌ی `frontend`:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build   # نیاز به PostgreSQL در دسترس دارد
```

CI در `.github/workflows/ci.yml` همین بررسی‌ها را با PostgreSQL 16 اجرا می‌کند.

## شاخه‌ها و Pull Request

- شاخه‌ی اصلی `main` است.
- برای تغییرهای بزرگ، شاخه‌ی جدا بسازید و Pull Request بدهید.
- توضیح PR: چه چیزی عوض شد، چرا، و نتیجه‌ی بررسی‌ها.

## امنیت

- هیچ رمز، کلید API یا محتوای `.env` را در کد، تست یا کامیت قرار ندهید.
- برای گزارش مشکل امنیتی، به‌جای Issue عمومی، مستقیم با نگه‌دارنده تماس بگیرید.

## زبان و متن‌ها

- متن رابط کاربری فارسی و راست‌به‌چپ است.
- از وعده یا قابلیتی که پیاده نشده در رابط کاربری استفاده نکنید.
