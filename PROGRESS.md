# PROGRESS — Nonegaran

Central development progress log. Status values: Completed / In Progress / Pending / Blocked / Needs Approval.

Last updated: 2026-12-20

---

## Design collaboration protocol (agreed with user)

1. The user directs layout: section order, position, and visual direction. Do not change layout without an explicit instruction.
2. The user may send components, screenshots, source code, templates, animations, or reference links one section at a time. Do not assume all resources arrive at once.
3. Before integration, analyze each component: structure, styles, animations, dependencies, behavior, and technical requirements.
4. Integrate into the user's layout and adapt size, style, and behavior to the site design. Do not paste components unchanged.
5. Keep all components inside one design system so the site looks consistent.
6. Preserve current features, routing, responsiveness, accessibility, and architecture.
7. After each implementation, present the result for review and repeat until the user approves.
8. Remember approved designs and keep each new component consistent with them.

---

## Phase 2A — Stabilization

Status: Completed

- [Confirmed] Fixed malformed CSS nesting in `frontend/src/app/globals.css`; `.skip-link` rules now apply.
- [Confirmed] Fixed all 4 lint errors and 3 warnings (`ThemeToggle`, `DiscountBox`, `DiscountTicket`, `EmailPreview`, unused imports). `npm run lint` passes with 0 problems.
- [Confirmed] Added root `error.tsx` and homepage metadata; added `frontend/.env.example`.
- [Confirmed] `npx tsc --noEmit` passes; `npm test` passes (11 files, 53 tests).
- [Confirmed] Production build with PostgreSQL 16 (Docker on user's Windows machine, port 5433): `prisma db push` and `prisma db seed` succeeded; `npm run build` passed — compile, TypeScript, page data, 52/52 static pages, all routes listed. The only warning is the Next 16 `middleware` → `proxy` deprecation.
- [Confirmed] Security and data-integrity fixes (Phase 2B) completed; see the next section.

---

## Phase 2B — Security and Data Integrity

Status: Completed

- [Confirmed] Gift coupon creation moved out of the public server action file to `frontend/src/lib/gift-coupon.ts`; clients can no longer call `issueGiftCoupon`.
- [Confirmed] Receipt and thank-you pages require the logged-in owner or the httpOnly `guest_orders` cookie set at checkout (`frontend/src/lib/order-access.ts`).
- [Confirmed] Registration no longer inherits guest accounts: the guest account email is moved to an internal alias before the new account is created. Checkout with an already-registered email asks the customer to sign in.
- [Confirmed] Order creation runs in one transaction: discount usage is claimed atomically, and order, cart clear and address save commit together.
- [Confirmed] `auth.ts` uses the shared Prisma client, normalizes email to lowercase, and bounds the rate-limit map to 1000 entries.
- [Confirmed] `middleware.ts` renamed to `proxy.ts`; security headers, `poweredByHeader: false`, and `images.remotePatterns` set in `next.config.ts`.
- [Confirmed] Seed no longer hard-codes the admin password: uses `ADMIN_SEED_PASSWORD` or prints a random password once (`.env.example` updated).
- [Confirmed] `npx tsc --noEmit`, `npm run lint` (0 problems) and `npm test` (11 files, 53 tests) pass.
- [Confirmed] Production build on the local machine with PostgreSQL 16 (Docker, port 5433): `npm run build` passed — compile, TypeScript, page data, 52/52 static pages, all routes listed. No deprecation warning (`proxy.ts` in place).
- [Confirmed] Default admin password is rotated in the local database; the old password was removed from all tracked files and no longer works.
- [Confirmed] Git history rewrite completed: the old default admin password literal is replaced with `REDACTED` in all commits; `main` force-pushed, temporary branch deleted, and no match remains in any file or commit.

---

## Phase 2C — Documentation and CI

Status: Completed

- [Confirmed] `README.md` rewritten: stack, repository layout, local setup, env vars table, commands, scripts, CI, security, and honest implementation status (no Laravel backend).
- [Confirmed] `CONTRIBUTING.md` and `CHANGELOG.md` added.
- [Confirmed] CI workflow `.github/workflows/ci.yml`: runs on push to `main` and pull requests; PostgreSQL 16 service; `npm ci`, `prisma db push`, `tsc --noEmit`, `lint`, `test`, `build`.
- [Confirmed] `docs/decisions.md` unescaped and now renders as Markdown.
- [Confirmed] `docker-compose.yml` aligned with `frontend/.env.example` (user, password and database `nonegaran`).
- [Confirmed] `frontend/package-lock.json` completed with 86 missing platform-specific optional packages (e.g. Linux binaries for sharp and tailwind oxide); no package version changed, so `npm ci` works on Linux.
- [Confirmed] Sandbox checks: `npm ci` pass; workflow YAML valid; `npx tsc --noEmit` pass; `npm run lint` 0 problems; `npm test` 11 files, 53 tests pass.
- [Confirmed] First CI run (push `31d3e0a`): install, `prisma db push`, typecheck, lint and tests passed; build failed on `/` with an empty database (`BookCover` got an undefined book).
- [Confirmed] Fixed homepage empty state in `frontend/src/app/page.tsx`: hero covers render only when books exist and the new-releases section shows an honest message when there are no books.
- [Confirmed] Reproduced CI conditions locally with a temporary PostgreSQL 19: build passes on an empty database and with seeded data (52/52 static pages); `tsc`, `lint` and tests pass.
- [Confirmed] CI run after the homepage fix passed all steps: install, schema push, typecheck, lint, unit tests and production build.

---

## Phase 2D — Tests for Orders, Auth and Guest Access

Status: Completed

- [Confirmed] Added `frontend/src/lib/__tests__/order-actions.test.ts` (17 tests): validation, empty cart, missing/unpublished/out-of-stock books, logged-in checkout, guest checkout (new email, existing guest, registered email rejected, P2002 race), discount claims (percentage with limit, fixed without limit, other user's code, limit race), address saving, transaction failure.
- [Confirmed] Added `frontend/src/lib/__tests__/auth-authorize.test.ts` (12 tests): missing credentials, email normalization, unknown user, guest and released accounts rejected, wrong password, rate limit after 5 failures, reset on success, cart merge failure does not block login, jwt and session callbacks.
- [Confirmed] Added `frontend/src/lib/__tests__/admin-guard.test.ts` (3 tests): `requireAdmin` redirects guests and customers and returns the admin user.
- [Confirmed] Added `frontend/src/lib/__tests__/order-access.test.ts` (11 tests): owner and non-owner access, guest cookie access, cookie parsing, cookie flags, append, duplicate skip, 20-order cap.
- [Confirmed] Added `frontend/src/lib/__tests__/customer-register.test.ts` (7 tests): invalid input, active email rejected, guest account released before new account, new account creation, P2002 mapping, generic database errors.
- [Confirmed] `npx tsc --noEmit` pass; `npm run lint` 0 problems; `npm test` 16 files, 103 tests pass (50 new tests).

---

## Phase 1 — Project Discovery and Assessment

Status: Completed (report delivered, awaiting user decision on next phase)

### Verified environment

- Branch: `main`, matches GitHub `origin/main` with 0 commits ahead / 0 behind.
- Git history: 33 commits, Conventional Commits used, working tree clean before this file.
- Stack: Next.js 16.3.4 (App Router, Turbopack), React 19.2.8, TypeScript 5 (strict), Prisma 6.12 + PostgreSQL, NextAuth v5 beta 32 (JWT), Tailwind CSS v4, Zod 4, bcryptjs, Resend SDK, lucide-react, date-fns-jalali, Vitest 3.2.7.
- Repository layout: `frontend/` (sole application), `docs/`, `docker-compose.yml`. No `backend/` folder exists, although README says Laravel is planned.
- Fonts: self-hosted Vazirmatn (woff2) and Noto Naskh Arabic (ttf) via `next/font/local`.
- No `.env`, `.env.example`, or `.github/` directory in the repository.

### Checks executed

| Check | Command | Result |
|---|---|---|
| Install | `npm install` | Pass (429 packages) |
| TypeScript | `npx tsc --noEmit` | Pass (0 errors) |
| Unit tests | `npm test` | Pass — 11 files, 53 tests |
| Lint | `npm run lint` | **Fail** — 4 errors, 3 warnings |
| Production build | `npm run build` with placeholder `DATABASE_URL` | **Fail** — `generateStaticParams` in `/ketab/[slug]` queries the database at build time; no database server in this environment. Compile + TypeScript steps passed. |
| Database | not started (no Docker in sandbox) | Not verified at runtime |

Lint errors:
1. `src/components/checkout/DiscountBox.tsx` — setState called synchronously inside effect (2 places).
2. `src/components/admin/EmailPreview.tsx` — `<a>` used for internal link (`/admin/emails/`), must use `next/link`.
3. A `react-hooks/purity` error calling an impure function during render (discount countdown helper).

### Verified functionality

- Public pages: `/`, `/ketabha`, `/ketab/[slug]`, `/nevisandegan`, `/nevisandegan/[slug]`, `/darbare-ma`, `/vaghti`, `/pakhsh`, `/pazireshe-asar`, `/tamas`, `/sabtenam`, `/vorood`, `/design-system`.
- Catalog: server query of published books; search/filter/sort runs in memory on the client component after loading all published books.
- Book detail: cover rendering, price, stock/preorder state, add-to-cart, wishlist toggle, reviews section, static params.
- Cart: guest cart via httpOnly cookie, user cart, merge on login, quantity update (max 99), remove, count refresh.
- Checkout: address form, discount code validation, order creation (`paymentMethod: "mock"`), cart clear, optional address save, free gift coupon `GIFT-<id8>`, confirmation email (fire-and-forget through EmailLog outbox).
- Orders: `/sefaresh-ha` (requires login), receipt page, thank-you page, admin order list and status update with status emails.
- Discounts: admin CRUD, activation toggle, percentage/fixed, limits, expiry, per-user assignment, countdown.
- Reviews: customer create (one per user per book, pending moderation), admin moderation queue.
- Wishlist: toggle action, navbar badge, wishlist page, back-in-stock email service.
- Emails: EmailLog outbox, mock mode when `RESEND_API_KEY` is absent, admin log list/preview/resend.
- Admin: NextAuth login with rate limit, `/admin/dashboard`, books/authors/categories CRUD, orders, discounts, reviews, emails. Protected in three layers (middleware, panel layout, per-action admin check).
- Seed script: populates categories, authors, books from `src/data/books.ts`, and an admin user.

### Verified gaps and defects (prioritized)

**Security / data integrity**
1. `issueGiftCoupon(orderId)` is exported from a `"use server"` file without authentication. Any client can call it with an arbitrary order ID. Gift code is predictable from the order ID prefix.
2. Guest checkout creates a `User` with `passwordHash: "!unactivated"`. Registration for that same email claims the account. Anyone who registers with a guest buyer's email gets the guest's order history and saved address. No email verification exists.
3. Receipt and thank-you pages allow any unauthenticated visitor with the order UUID to see recipient name, phone, and full address. No ownership check for guests.
4. Order creation is not transactional: order insert, discount usage increment, cart clear, and address save are separate writes. Discount usage limits are checked before insert (race condition possible).
5. `validateDiscountCode` and order-time discount logic duplicate rules; guest users cannot be checked for per-user limits consistently.
6. `auth.ts` creates a second `PrismaClient` instead of using `src/lib/prisma.ts`, and imports it at module top level while `middleware.ts` imports `auth` (Edge runtime risk with Prisma engine).
7. Rate limit map is unbounded (memory growth) and per-process only. Login does not normalize email to lowercase, while registration does.
8. No security headers in `next.config.ts` (CSP, HSTS, X-Content-Type-Options, Referrer-Policy). Next 16 build warns that `middleware.ts` is deprecated in favor of `proxy.ts`.
9. Default admin password was hard-coded in `prisma/seed.ts` and is present in Git history (already documented in `SECURITY.md`).
10. No CSRF/origin hardening beyond Server Actions defaults; no audit log.

**Code / build quality**
11. `src/app/globals.css` has a malformed block: `.font-display` is not closed before `.skip-link`, so skip-link styles are nested under `.font-display` and do not apply as intended.
12. Lint fails with 4 errors (see above).
13. Build requires a reachable database because of `generateStaticParams` and dynamic DB pages; no graceful fallback.
14. No `error.tsx`, `loading.tsx`, or `global-error.tsx` anywhere.
15. `src/app/page.tsx` (home) has no metadata export; several pages lack per-page metadata.
16. No `robots.ts`, `sitemap.ts`, or Open Graph images.
17. No pagination in admin lists, catalog, or order history. Catalog loads every published book on each request.
18. Only component-level/server-action tests exist (pure logic + a few mocks). No tests for auth, order creation, cart actions, or admin authorization. No E2E tests.
19. Payment is a mock. No real gateway (Zarinpal/IDPay/Stripe) integration.
20. Image management: only a URL/string field for cover; no upload pipeline; `next.config` has no `images.remotePatterns`.
21. No newsletter backend, no submissions backend (pages are informational only).
22. `README.md` is outdated: claims Laravel backend, says only Design System phase 1 is done, lists no env vars, no seed/migration/DB steps.
23. No `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE`, `.env.example`, CI workflow, PR template, or issue templates.
24. `docs/decisions.md` contains literal escaped Markdown (`\#`, `\*`) and is unreadable when rendered.
25. `HANDOFF.md` and `SECURITY.md` live inside `frontend/` while `docs/` holds only two files; documentation is scattered.

### Visual design assessment (source-level only; no browser run)

- Strengths: coherent "wheat & ink" token set with verified contrast fixes, self-hosted Persian fonts, RTL layout, reduced-motion support, skip link, focus-visible ring, asymmetric homepage grid, receipt page with distinctive metaphor, theme toggle with animation, light/dark tokens.
- Weaknesses (to verify in browser later): skip-link styling broken by CSS nesting bug; catalog filtering happens client-side with the full dataset; mobile navigation lacks a menu for `primaryNav` (hidden below `md`, only icons remain); header nav items do not show an active state; no loading skeletons; no empty/error states at route level.

### Highest-priority next steps

1. Phase 2A — Stabilize the build: fix `globals.css`, lint errors, metadata gaps, `.env.example`, and make the build resilient when the DB is absent (or document the DB requirement). Verify build with a real local Postgres (needs Docker or a reachable DB).
2. Phase 2B — Security and data integrity: close the guest-account claim path (email verification or one-time claim token), authorize/remove `issueGiftCoupon` exposure, add ownership checks on receipt/thank-you, wrap order creation in a transaction, normalize login email, harden rate limiting, add security headers, add `images.remotePatterns`.
3. Phase 2C — Repository professionalization: rewrite `README.md`, add `.env.example`, `CHANGELOG.md`, `CONTRIBUTING.md`, CI workflow (typecheck, lint, test, build with Postgres service), move/reorganize docs, fix `docs/decisions.md`.
4. Phase 2D — Testing: add action-level tests (cart, order, auth guards) and a minimal E2E smoke test if approved.
5. Phase 3 — Design collaboration with the user (page-by-page, browser review).
6. Phase 4+ — Feature completion: real payment gateway, pagination, image uploads, submissions, newsletter, search service, then optimization and deployment.

### Blockers / required approvals

- Running the app with a real database requires starting PostgreSQL. Docker is unavailable in this sandbox; options are to install/launch Postgres locally or use a connection string supplied by the user.
- Real payment gateway and email provider need credentials/account choices from the user.
- Any Git history rewriting (to remove the leaked default password) needs explicit approval.

### Next phase recommendation

Phase 2A (stabilization) followed by Phase 2B (security/data integrity). Both are low-risk and need no destructive action.
