# نوراکو — برنامه‌ی ۱ از ۴: پایه (بک‌اند، ورود، اسکلت پنل) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** لندینگ نوراکو را از بکاپ برگرداند و زیرش یک بک‌اند واقعی بگذارد: MongoDB با مدل‌های کاتالوگ نوراکو و seed از داده‌ی فعلی لندینگ، ورود با موبایل و کد پیامکی، نقش‌های ادمین، `api/catalog` زنده، و اسکلت ریسپانسیو پنل `/admin` با داشبورد — آماده برای اینکه برنامه‌های ۲ تا ۴ بخش‌ها را رویش بسازند.

**Architecture:** همان معماری پرودید: Next.js 14 App Router با مسیرهای مشتری در `app/(site)/`، پنل در `app/admin/` (بیرون از گروه)، APIها در `app/api/`. داده در MongoDB با Mongoose؛ ورود با NextAuth 4 و یک provider به نام `phone-otp` با JWT. کد امتحان‌شده‌ی پرودید (`farnush-ab/prodid`، برنچ `claude/sweet-brown-b4zbqc`، کپی محلی فقط‌خواندنی در `/home/user/farnush-ab/prodid`) منتقل می‌شود و فقط جایی که این برنامه می‌گوید عوض می‌شود. **هیچ فایلی در ریپوی پرودید تغییر نمی‌کند.**

**Tech Stack:** Next.js 14.2، React 18، TypeScript، Tailwind 3 (سایت)، CSS دست‌نویسِ منتقل‌شده‌ی `.adm-` (پنل)، Mongoose 9، NextAuth 4، `node:test` با `tsx`، `mongodb-memory-server`، Playwright (از پیش نصب در محیط).

**Spec:** `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md`

## نقشه‌ی چهار برنامه

| برنامه | محتوا | بخش‌های سند |
| --- | --- | --- |
| **۱ (همین)** | بکاپ، ساختار، دیتابیس، مدل‌های کاتالوگ، seed، ورود OTP، نقش‌ها، اسکلت پنل + داشبورد، Docker | ۳، ۵، ۷ (مدل)، ۹ (ورود)، ۱۱ فاز ۱ |
| ۲ | پنل کاتالوگ و پلتفرم: محصولات (+CSV)، دسته‌ها، برندها، مدل‌های چرخ، محتوای سایت، تنظیمات، تیم، ورود و OTP | ۶، ۷، ۱۱ فاز ۲ |
| ۳ | پنل فروش: سفارش، پرداخت، کیف پول، تخفیف، ارسال، درخواست قطعه، مشتری و عمده، شناخت مشتری، گزارش‌ها | ۶، ۸، ۹، ۱۱ فاز ۳ |
| ۴ | فروشگاه: صفحات خرید، سبد، تسویه، حساب، اتصال لندینگ به داده | ۱۰، ۱۱ فاز ۴ |

برنامه‌های ۲ تا ۴ بعد از تمام‌شدن این برنامه نوشته می‌شوند تا روی اسم‌ها و نوع‌های واقعیِ ساخته‌شده بنا شوند.

## Global Constraints

- **ریسپانسیو:** هر صفحه (سایت و پنل) در عرض ۳۹۰px بدون اسکرول افقی؛ هدف‌های لمسی حداقل ۴۴px؛ منوی پنل در موبایل کشویی. هر تسکِ UI با تست Playwright در **۳۹۰px و ۱۲۸۰px** تمام می‌شود: صفر خطای کنسول، صفر خطای hydration، `document.documentElement.scrollWidth <= innerWidth`.
- «هرگز دست نزن» README نوراکو: پالت `ink` و `--ink/--bg/--line`، `.kicker/.eyebrow` داخل `@layer components`، نام فایل‌های `public/` (`logo.png`، `hero.png`، `hero.mp4`)، `HeroScene` فقط با `dynamic(..., { ssr:false })`، `dir="rtl"` و `lang="fa"`، زنجیره‌ی fallback هیرو و منطق `compact`.
- `app/api/catalog/route.ts` باید `export const dynamic = "force-dynamic"` داشته باشد.
- وابستگی‌های جدید فقط: `mongoose@^9.9.5`، `next-auth@^4.24.15` (dependencies)؛ `tsx@^4.23.15`، `mongodb-memory-server@^10.4.3` (devDependencies). هیچ پکیج دیگری.
- هیچ مقدار واقعیِ کلید/رمز در گیت. `.env.example` فقط نام متغیرها.
- مبالغ به تومان، عدد صحیح؛ نمایش با `toLocaleString("fa-IR")`.
- متن‌های رابط کاربری فارسی؛ پیام خطاهای API فارسی با status عددی (الگوی `AdminError` پرودید).
- **تست‌های Mongo** با `mongodb-memory-server` اجرا می‌شوند که باینری `mongod` را از `fastdl.mongodb.org` می‌گیرد. شبکه‌ی این محیط الان این میزبان را مسدود کرده؛ اگر هنوز مسدود است، اجراکننده از کاربر می‌خواهد آن را در تنظیمات شبکه‌ی محیط مجاز کند. **دیتابیس را mock نکن.** تست‌های خالص (بدون Mongo) در هر حال اجرا می‌شوند.
- معیار «تمام شد» هر تسک: `npx tsc --noEmit` تمیز، `npm run build` سبز، `npm test` سبز، و برای UI تست مرورگر بالا.
- پیام کامیت‌ها به انگلیسی؛ برنچ `claude/charming-darwin-ssxans`.

## Review Focus

1. **ارقام فارسی/عربی و قالب‌های `+98`/`0098`** در شماره و کد ورود — باید نرمال شوند، نه رد. (تست در تسک ۲ و ۶)
2. **سوءاستفاده از OTP**: درخواست دوباره زودتر از ۶۰ ثانیه، بیش از ۵ ارسال در ساعت، بیش از ۵ حدس غلط — باید با ۴۲۹/رد پاسخ بگیرد و در `OtpLog` ثبت شود. (تست در تسک ۶)
3. **ادمینی که وسط نشست غیرفعال/مسدود یا به مشتری تنزل داده شد**: JWT هنوز نقش قدیم را دارد؛ هر درخواست ادمین باید کاربر را از دیتابیس بخواند و ۴۰۳ بدهد. (تست در تسک ۸)
4. **پنل و صفحه‌ی ورود روی گوشی ۳۹۰px**: منو کشویی باز/بسته شود، اسکرول افقی نباشد، کیبورد عددی برای کد. (تست مرورگر در تسک ۸ و ۹)
5. **تغییر ادمین در سایت دیده نشود** (کش/prerender): `api/catalog` پویا و `invalidateStoreCache()` کش را خالی کند. (تست در تسک ۵)

---

## نقشه‌ی فایل‌ها

```
app/
  layout.tsx                    ← ریشه: <html dir=rtl lang=fa>، فونت‌ها، globals.css (از بکاپ، بدون تغییر محتوا)
  (site)/layout.tsx             ← جدید: فعلاً فقط children
  (site)/page.tsx               ← لندینگ (منتقل از app/page.tsx)
  (site)/login/page.tsx         ← صفحه‌ی ورود
  admin/layout.tsx              ← گارد سمت سرور + AuthProvider + admin.css
  admin/admin.css               ← CSSِ .adm- پرودید، بازرنگ‌شده با ink
  admin/page.tsx                ← سوییچ بخش‌ها (فعلاً فقط داشبورد)
  api/auth/[...nextauth]/route.ts
  api/auth/otp/route.ts
  api/catalog/route.ts
  api/admin/state/route.ts
components/
  AuthProvider.tsx, LoginPanel.tsx
  admin/AdminShell.tsx, admin/DashboardView.tsx, admin/sections.ts
lib/
  mongodb.ts, phone.ts, roles.ts, otp-config.ts, otp.ts, blocklist.ts,
  ippanel.ts, sms.ts, auth.ts, session.ts, admin-auth.ts, admin-client.ts, admin-state.ts,
  catalog-types.ts, seed-data.ts, seed.ts, store-settings.ts, catalog-server.ts
models/
  User.ts, Otp.ts, OtpLog.ts, Settings.ts, Counter.ts,
  Category.ts, Brand.ts, Machine.ts, Product.ts
types/next-auth.d.ts
tests/
  helpers/db.ts
  phone.test.ts, roles.test.ts, seed.test.ts, catalog.test.ts, otp.test.ts, admin-auth.test.ts
  e2e/smoke.e2e.ts
Dockerfile, docker-compose.yml, .dockerignore, .env.example, README.md, CLAUDE.md
```

---

### Task 1: برگرداندن بکاپ و ساختار مسیرها

**Files:**
- Replace: همه‌ی محتوای ریپو با `nooraco-backup-20261110.zip` (`/root/.claude/uploads/76fec1d2-83ec-537d-be9a-e935c37fecd2/cefd09c1-nooraco-backup-20261110.zip`)؛ `.git` و `docs/` دست نمی‌خورند
- Delete: `components/Craft.tsx`، `components/heronooraco.png`، `components/herovid.mp4`، `components/logo..jpeg`
- Move: `app/page.tsx` → `app/(site)/page.tsx`
- Create: `app/(site)/layout.tsx`
- Modify: `components/Navbar.tsx` (لینک «درباره»)، `components/Chapters.tsx` (ایمپورت بی‌استفاده‌ی `ArrowUpLeft`)

**Interfaces:**
- Produces: `app/(site)/layout.tsx` با امضای `export default function SiteLayout({ children }: { children: React.ReactNode })` که فعلاً فقط `children` برمی‌گرداند؛ برنامه‌ی ۴ سبد و هدر را این‌جا اضافه می‌کند.

- [ ] **Step 1: یک اسکرین‌شات مرجع از بکاپ بگیر**

بکاپ را در پوشه‌ای خالی در scratchpad باز کن، `npm ci && npm run build && npx next start -p 3123`، و با Playwright از `/` در ۱۲۸۰px و ۳۹۰px (deviceScaleFactor 1، اسکرول آرام تا پایین برای `whileInView`) اسکرین‌شات تمام‌صفحه بگیر: `ref-1280.png`، `ref-390.png`.

- [ ] **Step 2: محتوای ریپو را با بکاپ جایگزین کن**

```bash
cd /home/user/nooraco
git rm -rq --ignore-unmatch app components public README.md next.config.mjs tailwind.config.ts tsconfig.json postcss.config.mjs package.json package-lock.json .gitignore
unzip -q -o "<zip path>" -x 'node_modules/*' '.next/*' -d .
git mv app/page.tsx "app/(site)/page.tsx"   # اگر git mv کار نکرد: mkdir -p "app/(site)" && mv
```

`app/(site)/layout.tsx` را بساز. در `Navbar.tsx` لینک `{ label: "درباره", href: "#craft" }` را به `#manifesto` عوض کن (بخش «ما به سه چیز باور داریم»). ایمپورت `ArrowUpLeft` را از `Chapters.tsx` بردار.

- [ ] **Step 3: بیلد و مقایسه‌ی ظاهر**

Run: `npm ci && npm run build`
Expected: `✓ Compiled successfully` و مسیر `○ /`.
سپس سرور را بالا بیاور و همان دو اسکرین‌شات را بگیر؛ باید با مرجع یکی باشند (به‌جز فریم ویدیو). لینک «درباره» در منو باید به بخش manifesto اسکرول کند.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: restore landing from backup, move it under app/(site)"
```

---

### Task 2: زیرساخت تست و ابزارهای پایه (Mongo، شماره موبایل)

**Files:**
- Modify: `package.json`، `next.config.mjs`، `.gitignore`
- Create: `lib/mongodb.ts`، `lib/phone.ts`، `tests/helpers/db.ts`، `tests/phone.test.ts`

**Interfaces:**
- Produces:
  - `dbConnect(): Promise<typeof mongoose>` — عین پرودید (کش روی `global.mongooseCache`، خطای فارسی اگر `MONGODB_URI` نیست).
  - `toEnDigits(input: string): string` و `normalizePhone(input: string): string | null` — عین پرودید (خروجی `09xxxxxxxxx`). `phoneToIntl` منتقل **نمی‌شود** (واتس‌اپ نداریم).
  - `startTestDb(): Promise<{ uri: string; stop: () => Promise<void> }>` در `tests/helpers/db.ts`: یک `MongoMemoryServer` بالا می‌آورد، `process.env.MONGODB_URI` را ست می‌کند، و `stop` اتصال mongoose و سرور را می‌بندد و `global.mongooseCache` را پاک می‌کند.

- [ ] **Step 1: وابستگی‌ها و اسکریپت‌ها**

```bash
npm i mongoose@^9.9.5 next-auth@^4.24.15
npm i -D tsx@^4.23.15 mongodb-memory-server@^10.4.3
```

در `package.json` اسکریپت‌ها: `"test": "tsx --test --test-concurrency=1 tests/*.test.ts"`، `"typecheck": "tsc --noEmit"`، `"test:e2e": "tsx tests/e2e/smoke.e2e.ts"`. در `next.config.mjs` اضافه کن: `experimental: { serverComponentsExternalPackages: ["mongoose"] }`. به `.gitignore` اضافه کن: `/uploads`.

- [ ] **Step 2: تست شماره را بنویس**

```ts
// tests/phone.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, toEnDigits } from "../lib/phone";

test("normalizes Iranian mobile formats", () => {
  for (const raw of ["09121234567", "9121234567", "+989121234567", "00989121234567", "۰۹۱۲۱۲۳۴۵۶۷", "٠٩١٢١٢٣٤٥٦٧", "0912 123 4567"]) {
    assert.equal(normalizePhone(raw), "09121234567", raw);
  }
});
test("rejects non-mobile numbers", () => {
  for (const raw of ["", "02112345678", "0912123456", "091212345678", "abc"]) assert.equal(normalizePhone(raw), null, raw);
});
test("toEnDigits", () => assert.equal(toEnDigits("۱۲۳٤٥٦"), "123456"));
```

- [ ] **Step 3: اجرا کن تا شکست بخورد**

Run: `npm test`
Expected: FAIL — `Cannot find module '../lib/phone'`

- [ ] **Step 4: `lib/phone.ts` و `lib/mongodb.ts` و `tests/helpers/db.ts` را بساز** (دو اولی از پرودید منتقل شوند)

- [ ] **Step 5: اجرا کن**

Run: `npm test && npx tsc --noEmit && npm run build`
Expected: ۳ تست PASS؛ tsc و build تمیز.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: add mongo connection, phone normalisation and test harness"
```

---

### Task 3: نقش‌ها و بخش‌های پنل نوراکو

**Files:**
- Create: `lib/roles.ts`، `tests/roles.test.ts`

**Interfaces:**
- Produces (در `lib/roles.ts`):
  - `STAFF_ROLES = ["owner", "orders", "catalog", "support"] as const`؛ `type StaffRole`؛ `type UserRole = "customer" | StaffRole`؛ `TEAM_ROLE_LABEL: Record<StaffRole, string>` (متن‌ها عین پرودید).
  - `type AdminSection = "dashboard" | "orders" | "payments" | "wallet" | "coupons" | "products" | "categories" | "brands" | "machines" | "customers" | "insights" | "team" | "shipping" | "part-requests" | "content" | "security" | "settings" | "reports"`
  - `ROLE_SECTIONS: Record<StaffRole, AdminSection[]>`، `isStaffRole(role?: string | null): role is StaffRole`، `canAccessSection(role: StaffRole, section: AdminSection): boolean`
  - `type MutateAction = Exclude<AdminSection, "dashboard" | "reports"> | "orders.cancel" | "customers.wholesale"`؛ `canMutate(role: StaffRole, action: MutateAction): boolean`

جدول دسترسی (owner همه‌چیز را می‌بیند و همه‌چیز را تغییر می‌دهد):

| نقش | می‌بیند (`ROLE_SECTIONS`) | تغییر می‌دهد (`canMutate`) |
| --- | --- | --- |
| orders | dashboard, orders, payments, wallet, coupons, customers, insights, shipping, part-requests, reports | orders, orders.cancel, payments, wallet, coupons, customers, customers.wholesale, insights, shipping, part-requests |
| catalog | dashboard, products, categories, brands, machines, content, insights, reports | products, categories, brands, machines, content |
| support | dashboard, orders, wallet, coupons, customers, insights, part-requests, reports | orders, customers, insights, part-requests |

`team`، `security`، `settings` فقط owner.

- [ ] **Step 1: تست نقش‌ها**

```ts
// tests/roles.test.ts — نمونه‌ی ادعاها (همه‌ی سطرهای جدول بالا را بپوشان)
assert.equal(canAccessSection("catalog", "orders"), false);
assert.equal(canAccessSection("catalog", "machines"), true);
assert.equal(canMutate("support", "wallet"), false);          // پشتیبانی پول جابه‌جا نمی‌کند
assert.equal(canMutate("support", "customers.wholesale"), false);
assert.equal(canMutate("orders", "customers.wholesale"), true);
assert.equal(canMutate("orders", "settings"), false);
assert.equal(canMutate("owner", "settings"), true);
assert.equal(isStaffRole("customer"), false);
assert.equal(new Set(ROLE_SECTIONS.owner).size, 18);
```

- [ ] **Step 2: اجرا → FAIL** (`Cannot find module '../lib/roles'`)
- [ ] **Step 3: `lib/roles.ts` را با جدول بالا بنویس**
- [ ] **Step 4: اجرا → PASS** (`npm test`)
- [ ] **Step 5: Commit** — `git commit -m "feat: staff roles and admin sections for nooraco"`

---

### Task 4: مدل‌ها و seed از داده‌ی لندینگ

**Files:**
- Create: `lib/catalog-types.ts`، `models/{User,Otp,OtpLog,Settings,Counter,Category,Brand,Machine,Product}.ts`، `lib/seed-data.ts`، `lib/seed.ts`، `lib/store-settings.ts` (فقط پیش‌فرض‌ها؛ خواندن در تسک ۵)، `tests/seed.test.ts`

**Interfaces:**
- Produces (`lib/catalog-types.ts`):
  - `type MachineType = "straight" | "overlock" | "cover" | "other"`؛ `MACHINE_TYPE_LABEL: Record<MachineType, string>` = راسته‌دوز، سردوز، میاندوز، سایر.
  - `type CategoryIcon = "scissor" | "needle" | "foot" | "machine" | "blade" | "bobbin" | "gear"` (همان `kind`های `Illus` در `Bento.tsx`).
  - `interface Category { id: string; name: string; en: string; parent: string | null; icon: CategoryIcon; image: string; soon: boolean; sort: number }`
  - `interface Brand { id: string; name: string; tagline: string; en: string; desc: string; logo: string; inHouse: boolean; sort: number }`
  - `interface Machine { id: string; brand: string; model: string; type: MachineType; sort: number }`
  - `interface ProductVariant { id: string; label: string; sku: string; price: number | null; available: boolean }`
  - `interface ProductSpec { key: string; value: string }`
  - `interface Product { id: string; sku: string; name: string; desc: string; category: string; brand: string; machineTypes: MachineType[]; compatibleMachines: string[]; price: number | null; oldPrice: number | null; unitLabel: string; available: boolean; variants: ProductVariant[]; specs: ProductSpec[]; genuine: boolean; warranty: string; featured: boolean; badge: string; images: string[]; sort: number }`
- Produces (مدل‌ها): `User` = مدل پرودید **بدون** `address`/`birthDate` و **با** `customerType: "retail" | "wholesale"` (پیش‌فرض retail)، `wholesalePercent: number` (۰ تا ۱۰۰، پیش‌فرض ۰)، `wholesaleRequest: { status: "none" | "pending" | "approved" | "rejected"; shopName: string; city: string; note: string; requestedAt: Date | null }`، `walletBalance` (min 0). `Otp`، `OtpLog`، `Counter` عین پرودید. `Settings` با `key: "store"` و فیلدهای `brand`، `otp`، `features` (Mixed) و `blockedPhones: string[]` — فیلدهای بعدی (`shipping`، `wallet`، `insights`) را برنامه‌های بعد اضافه می‌کنند؛ هر فیلد Mixed باید در schema اعلام شود وگرنه strict mode دورش می‌ریزد (درسِ پرودید). `Category`، `Brand`، `Machine`، `Product` با فیلدهای بالا؛ `id` یکتا و ایندکس‌دار؛ `Product.sku` یکتا؛ ایندکس روی `Product.category`، `brand`، `compatibleMachines`، `featured`، و ایندکس متنی روی `name`+`sku`.
- Produces: `ensureSeeded(): Promise<void>` — یک‌بار در هر پروسه؛ هر کالکشن خالی را از `lib/seed-data.ts` پر می‌کند؛ `ADMIN_PHONES` را owner می‌کند (عین پرودید).
- Produces (`lib/store-settings.ts`): `interface BrandInfo { name; slogan; address; phone; email; instagram; minOrder: number }`، `interface StoreFeatures { maintenance: boolean; onlinePay: boolean; vpnNotice: boolean }`، `interface StoreSettings { brand: BrandInfo; otp: OtpLimits; features: StoreFeatures; blockedPhones: string[] }`، `DEFAULT_SETTINGS: StoreSettings`.

داده‌ی seed (`lib/seed-data.ts`) **عین همان چیزی است که لندینگ الان نشان می‌دهد**:
- ۷ دسته از آرایه‌ی `cats` در `Bento.tsx` (`parent: null`؛ `icon` = `kind`؛ `id`: `scissors`, `needles`, `folders-feet`, `machines`, `cutting-tools`, `accessories`, `spare-parts`).
- ۱۰ برند: `PIN` و `STRONG H` با tagline/en/desc از `Brands.tsx` و `inHouse: true`؛ بقیه‌ی آیتم‌های `Ticker.tsx` (GROZ-BECKERT, JUKI, ORGAN, BROTHER, SIRUBA, PEGASUS, SUNSTAR, TYPICAL) با `inHouse: false`.
- ۴ محصول از `Products.tsx` با `featured: true`، قیمت‌ها به عدد (۲۸۰۰۰۰ / ۱۴۵۰۰۰۰ / ۸۹۰۰۰۰ / ۳۲۰۰۰۰۰ و oldPrice ۳۲۰۰۰۰ / null / ۹۹۰۰۰۰ / null)، `badge` = `tag`، دسته‌ها به‌ترتیب needles / scissors / accessories / spare-parts، `sku`ها `PIN-DBX1-100`، `PIN-SC-10`، `SH-BOB-25`، `SH-GEAR-DDL`، `machineTypes` محصول چهارم `["straight"]`.
- مدل چرخ: هیچ (صاحب فروشگاه وارد می‌کند).
- `DEFAULT_SETTINGS.brand`: نام «نوراکو»، شعار «مرجع تخصصی قطعات چرخ‌های خیاطی صنعتی»، آدرس «تهران، خ. جمهوری، پاساژ علاءالدین، ط. ۲»، ایمیل `hello@nooraco.ir`، اینستاگرام `@nooraco.ir`، تلفن خالی (روی لندینگ عدد ساختگی است)، `minOrder: 0`. `features`: همه `false`.

- [ ] **Step 1: تست seed**

```ts
// tests/seed.test.ts (با startTestDb در before/after)
test("seeds an empty database from landing data", async () => {
  process.env.ADMIN_PHONES = "۰۹۱۲۰۰۰۰۰۰۱, +989120000002";
  await ensureSeeded();
  assert.equal(await Category.countDocuments(), 7);
  assert.equal(await Brand.countDocuments(), 10);
  assert.equal(await Brand.countDocuments({ inHouse: true }), 2);
  assert.equal(await Product.countDocuments({ featured: true }), 4);
  assert.equal(await Machine.countDocuments(), 0);
  assert.ok(await Settings.findOne({ key: "store" }));
  assert.equal((await User.findOne({ phone: "09120000001" }))?.role, "owner");
  assert.equal((await User.findOne({ phone: "09120000002" }))?.role, "owner");
});
test("does not reseed or duplicate on a second process start", async () => {
  await Product.deleteOne({ sku: "PIN-SC-10" });
  resetSeedForTests();                    // export از lib/seed.ts که فقط promise داخلی را صفر می‌کند
  await ensureSeeded();
  assert.equal(await Product.countDocuments(), 3);  // کالکشن خالی نبود → دست نخورد
});
test("product sku is unique", async () => {
  await assert.rejects(Product.create({ ...(await Product.findOne({ sku: "PIN-DBX1-100" }).lean()), _id: undefined, id: "dup" }));
});
```

- [ ] **Step 2: اجرا → FAIL** (ماژول‌ها وجود ندارند)
- [ ] **Step 3: انواع، مدل‌ها، seed-data، seed و store-settings را بساز** (`resetSeedForTests(): void` هم از `lib/seed.ts` export شود)
- [ ] **Step 4: اجرا → PASS** (`npm test && npx tsc --noEmit`)
- [ ] **Step 5: Commit** — `git commit -m "feat: nooraco catalog models and seed from landing data"`

---

### Task 5: خواندن تنظیمات و کاتالوگ + `api/catalog`

**Files:**
- Create: `lib/catalog-server.ts`، `app/api/catalog/route.ts`، `tests/catalog.test.ts`

**Interfaces:**
- Consumes: مدل‌ها و `DEFAULT_SETTINGS` از تسک ۴، `ensureSeeded`.
- Produces:
  - `getStoreSettings(): Promise<StoreSettings>` — سند `store` را روی `DEFAULT_SETTINGS` ادغام عمیق می‌کند (کلیدِ نبوده = پیش‌فرض).
  - `getCatalogMeta(): Promise<{ categories: Category[]; brands: Brand[]; machines: Machine[] }>` — مرتب بر اساس `sort`.
  - `getFeaturedProducts(): Promise<Product[]>` — `featured: true`، مرتب بر اساس `sort`.
  - `invalidateStoreCache(): void` — کش ۳ ثانیه‌ای هر سه تابع بالا را خالی می‌کند. هر mutation در برنامه‌های بعد بعد از نوشتن این را صدا می‌زند.
  - `GET /api/catalog` → `{ categories, brands, machines, featured, brand, features }`؛ `runtime = "nodejs"`، `dynamic = "force-dynamic"`؛ خطا → `500 { error: "خواندن کاتالوگ انجام نشد" }`.

- [ ] **Step 1: تست**

```ts
// tests/catalog.test.ts (با startTestDb)
test("settings merge fills missing keys from defaults", async () => {
  await ensureSeeded();
  await Settings.updateOne({ key: "store" }, { $unset: { features: 1 } });
  invalidateStoreCache();
  assert.deepEqual((await getStoreSettings()).features, DEFAULT_SETTINGS.features);
});
test("invalidateStoreCache makes admin edits visible immediately", async () => {
  await getCatalogMeta();
  await Category.updateOne({ id: "needles" }, { $set: { name: "سوزن صنعتی" } });
  invalidateStoreCache();
  assert.equal((await getCatalogMeta()).categories.find((c) => c.id === "needles")?.name, "سوزن صنعتی");
});
test("api/catalog is dynamic and returns the storefront snapshot", async () => {
  const route = await import("../app/api/catalog/route");
  assert.equal(route.dynamic, "force-dynamic");
  const body = await (await route.GET()).json();
  assert.equal(body.featured.length, 4);
  assert.ok(Array.isArray(body.machines));
  assert.equal(body.brand.name, "نوراکو");
});
```

- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی** (الگوی کش و ادغام از `lib/catalog-server.ts` پرودید؛ بخش‌های محصول/گونه/سالادِ آن منتقل نمی‌شود)
- [ ] **Step 4: اجرا → PASS** (`npm test && npx tsc --noEmit && npm run build`؛ در خروجی build مسیر `/api/catalog` باید `ƒ (Dynamic)` باشد)
- [ ] **Step 5: Commit** — `git commit -m "feat: live catalog API with settings merge and cache invalidation"`

---

### Task 6: ورود با موبایل و کد پیامکی (سرور)

**Files:**
- Create: `lib/otp-config.ts`، `lib/otp.ts`، `lib/blocklist.ts`، `lib/ippanel.ts`، `lib/sms.ts`، `lib/auth.ts`، `lib/session.ts`، `types/next-auth.d.ts`، `app/api/auth/[...nextauth]/route.ts`، `app/api/auth/otp/route.ts`، `tests/otp.test.ts`

**Interfaces:**
- Consumes: `normalizePhone`/`toEnDigits`، `getStoreSettings`، `ensureSeeded`، مدل‌های `User`/`Otp`/`OtpLog`.
- Produces:
  - `OTP_DEFAULTS` عین پرودید (ttl ۲ دقیقه، resend ۶۰ ثانیه، پنجره ۱ ساعت، ۵ ارسال، ۵ تلاش)؛ `getOtpLimits()`، `generateOtp()`، `hashOtp()`، `otpMatches()`، `logOtp()` عین پرودید (پیش‌فرض سکرت `"nooraco-otp"`).
  - `issueOtp(rawPhone: string): Promise<{ ok: true; resendIn: number } | { ok: false; status: 400 | 403 | 429 | 503; error: string; wait?: number }>` در `lib/otp.ts` — منطق `app/api/auth/otp/route.ts` پرودید به این تابع منتقل می‌شود و route فقط آن را صدا می‌زند و به JSON تبدیل می‌کند.
  - `verifyOtpLogin(rawPhone: string, rawCode: string): Promise<{ id: string; phone: string; name: string | null; role: UserRole } | null>` در `lib/auth.ts` — بدنه‌ی `authorize` پرودید؛ `authorize` فقط این را صدا می‌زند.
  - `authOptions` (provider `phone-otp`، JWT، ۳۰ روز، `pages.signIn = "/login"`)، `getAuthSession()`.
  - `sendOtpSms(phone, code, ttlMinutes): Promise<boolean>` — اگر IPPanel تنظیم نیست: بیرون از production کد را با `console.log("[nooraco OTP] …")` لاگ می‌کند و `true` برمی‌گرداند؛ **در production** `false` برمی‌گرداند و `issueOtp` پاسخ `503 { error: "سرویس پیامک تنظیم نشده است" }` می‌دهد (برخلاف پرودید که در production هم لاگ می‌کرد). `sendPatternSms` از پرودید منتقل می‌شود ولی فعلاً فقط پترن `otp` در `PATTERN_ENV` است.

- [ ] **Step 1: تست**

```ts
// tests/otp.test.ts (با startTestDb). helperهای همین فایل: requestAndCaptureCode(phone) که console.log را
// موقتاً stub می‌کند، issueOtp را صدا می‌زند و کد ۶ رقمی لاگ‌شده را برمی‌گرداند؛ toFa(s) که ارقام را فارسی می‌کند.
test("issues a code, then rate-limits resend within 60s", async () => {
  assert.deepEqual(await issueOtp("۰۹۱۲۳۳۳۴۴۵۵"), { ok: true, resendIn: 60 });
  const again = await issueOtp("09123334455");
  assert.equal(again.ok, false); assert.equal(again.status, 429); assert.ok(again.wait! > 0);
});
test("logs in with the right code typed in Persian digits and creates a customer", async () => {
  const code = await requestAndCaptureCode("09124445566");        // helper همین فایل
  const u = await verifyOtpLogin("+989124445566", toFa(code));
  assert.equal(u?.role, "customer");
  assert.equal(await Otp.countDocuments({ phone: "09124445566" }), 0);
});
test("five wrong guesses lock the code even if the sixth is right", async () => {
  const code = await requestAndCaptureCode("09125556677");
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) assert.equal(await verifyOtpLogin("09125556677", wrong), null);
  assert.equal(await verifyOtpLogin("09125556677", code), null);
  assert.ok(await OtpLog.findOne({ phone: "09125556677", result: "blocked" }));
});
test("expired code is rejected", /* expiresAt را دستی به گذشته ببر */);
test("blocked phone cannot request a code", /* blockedPhones در Settings → issueOtp → 403 */);
test("sixth send in the hour window is refused", /* lastSentAt را عقب ببر تا resend رد نشود؛ ششمی → 429 */);
test("in production without IPPanel, issueOtp returns 503", /* NODE_ENV=production موقت */);
```

- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی** (انتقال از پرودید با دو تغییر بالا: استخراج `issueOtp`/`verifyOtpLogin` و رفتار production بدون پیامک)
- [ ] **Step 4: اجرا → PASS** (`npm test && npx tsc --noEmit && npm run build`)
- [ ] **Step 5: Commit** — `git commit -m "feat: phone OTP login with rate limits and sms fallback"`

---

### Task 7: صفحه‌ی ورود (ریسپانسیو)

**Files:**
- Create: `components/AuthProvider.tsx`، `components/LoginPanel.tsx`، `app/(site)/login/page.tsx`، `app/(site)/login/layout.tsx` (فقط `metadata` با عنوان «ورود | نوراکو»)، `tests/e2e/smoke.e2e.ts`

**Interfaces:**
- Consumes: `POST /api/auth/otp` (`{ phone }` → `{ ok, resendIn }` یا `{ error, wait? }`)، `signIn("phone-otp", { phone, code, redirect: false })`.
- Produces: `/login?callbackUrl=…` — بعد از ورود به `callbackUrl` (فقط مسیر داخلی که با `/` شروع شود؛ وگرنه `/`) می‌رود. `smoke.e2e.ts` یک اسکریپت Playwright که سرور `next dev` را روی پورت آزاد بالا می‌آورد، صفحات داده‌شده را در ۳۹۰ و ۱۲۸۰ باز می‌کند و قیدهای Global Constraints را assert می‌کند؛ تسک‌های بعد صفحه‌ی خودشان را به آرایه‌ی `PAGES` آن اضافه می‌کنند.

رفتار: دو مرحله در یک کارت وسط صفحه روی پس‌زمینه‌ی `ink-100`، لوگو بالا. مرحله‌ی ۱: فیلد موبایل (`inputMode="tel"`، `dir="ltr"`، `autoComplete="tel"`) و دکمه‌ی «دریافت کد». مرحله‌ی ۲: فیلد کد (`inputMode="numeric"`، `autoComplete="one-time-code"`، `maxLength=6`، ارسال خودکار با رقم ششم)، شمارش معکوس «ارسال دوباره (۰:۵۹)»، لینک «ویرایش شماره». خطاها زیر فیلد با `role="alert"`. دکمه‌ها `h-12` (≥۴۴px) و تمام‌عرض در موبایل. فقط کلاس‌های Tailwind و توکن‌های `ink`؛ فونت سایت.

- [ ] **Step 1: e2e اسکریپت را با `PAGES = ["/", "/login"]` بنویس**؛ برای `/login` علاوه بر قیدهای سراسری: فیلد موبایل `inputmode="tel"` دارد، ارتفاع دکمه‌ی «دریافت کد» ≥ ۴۴. (`waitUntil: "domcontentloaded"`، نه `networkidle`.)
- [ ] **Step 2: اجرا → FAIL** (`/login` 404)
- [ ] **Step 3: کامپوننت‌ها و صفحه را بساز** (منطق از `LoginPanel.tsx` پرودید، ظاهر از زبان طراحی نوراکو)
- [ ] **Step 4: اجرا → PASS** (`npm run test:e2e`)؛ اگر Mongo در دسترس است، ورود کامل را هم دستی با کدِ لاگ‌شده امتحان کن و از ۳۹۰px اسکرین‌شات بگیر.
- [ ] **Step 5: Commit** — `git commit -m "feat: responsive OTP login page"`

---

### Task 8: گارد پنل و API وضعیت

**Files:**
- Create: `lib/admin-auth.ts`، `lib/admin-client.ts`، `lib/admin-state.ts`، `app/api/admin/state/route.ts`، `tests/admin-auth.test.ts`

**Interfaces:**
- Consumes: `getAuthSession`، `isStaffRole`/`canAccessSection`/`canMutate`، مدل‌ها.
- Produces:
  - `class AdminError extends Error { status: number }`، `type StaffUser = UserDoc & { id: string; role: StaffRole }`.
  - `staffFromSession(session: { user?: { id?: string } } | null): Promise<StaffUser>` — همه‌ی منطق `requireStaff` پرودید، با ورودی صریح تا تست‌پذیر باشد: بدون session → `401 "وارد حساب نشده‌اید"`؛ کاربر نیست → `401`؛ `blocked` → `403 "این حساب مسدود است"`؛ نقش غیرکارمندی یا `staffActive === false` → `403`. **همیشه کاربر را از دیتابیس می‌خواند، نه از JWT.**
  - `requireStaff(): Promise<StaffUser>` = `staffFromSession(await getAuthSession())`.
  - `requireCan(user: StaffUser, action: MutateAction): void` (۴۰۳ «اجازه‌ی این کار را ندارید»)، `requireSection(user: StaffUser, ...sections: AdminSection[]): void`، `adminErrorResponse(err: unknown): NextResponse` — عین پرودید.
  - `adminFetch<T>(path, init?)` عین پرودید.
  - `interface AdminState { me: { name: string; phone: string; role: StaffRole }; sections: AdminSection[]; counts: { products: number; categories: number; brands: number; machines: number; customers: number }; settings: Pick<StoreSettings, "brand" | "features"> }` و `buildAdminState(user: StaffUser): Promise<AdminState>` (`sections` = `ROLE_SECTIONS[role]`). برنامه‌های بعد فیلد به این اضافه می‌کنند.
  - `GET /api/admin/state` → `requireStaff` → `buildAdminState`.

- [ ] **Step 1: تست**

```ts
// tests/admin-auth.test.ts (با startTestDb). helper: rejectsWith(p) که خطای پرتاب‌شده (AdminError) را برمی‌گرداند.
test("no session → 401", async () => assert.equal((await rejectsWith(staffFromSession(null))).status, 401));
test("customer → 403", /* User با role customer */);
test("owner demoted to customer mid-session is refused although the JWT still says owner", async () => {
  const u = await User.create({ phone: "09126667788", role: "owner" });
  await staffFromSession({ user: { id: String(u._id) } });          // OK
  await User.updateOne({ _id: u._id }, { role: "customer" });
  assert.equal((await rejectsWith(staffFromSession({ user: { id: String(u._id) } }))).status, 403);
});
test("deactivated staff → 403", /* staffActive:false */);
test("blocked staff → 403", /* blocked:true */);
test("requireCan: catalog cannot change settings", /* status 403 */);
test("admin state counts and sections follow the role", async () => {
  await ensureSeeded();
  const s = await buildAdminState(await staffFromSession({ user: { id: catalogUserId } }));
  assert.equal(s.counts.products, 4); assert.ok(!s.sections.includes("orders"));
});
```

- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS** (`npm test && npx tsc --noEmit`)
- [ ] **Step 5: Commit** — `git commit -m "feat: admin guard that re-reads staff from the database"`

---

### Task 9: اسکلت ریسپانسیو پنل و داشبورد

**Files:**
- Create: `app/admin/layout.tsx`، `app/admin/admin.css`، `app/admin/page.tsx`، `components/admin/sections.ts`، `components/admin/AdminShell.tsx`، `components/admin/DashboardView.tsx`
- Modify: `tests/e2e/smoke.e2e.ts` (اضافه‌کردن `/admin` با نشست owner)

**Interfaces:**
- Consumes: `GET /api/admin/state` (`AdminState`)، `adminFetch`، `signOut`.
- Produces:
  - `components/admin/sections.ts`: `interface SectionDef { id: AdminSection; label: string; icon: string; group: string; View?: React.ComponentType<{ state: AdminState; reload: () => Promise<void> }> }` و `SECTIONS: SectionDef[]` با همه‌ی ۱۸ بخش و برچسب‌های فارسی سند (گروه‌ها: کلی، فروش، فروشگاه، افراد، عملیات، محتوا، امنیت، پلتفرم). **منو فقط بخش‌هایی را نشان می‌دهد که `View` دارند و نقش کاربر به آن‌ها دسترسی دارد** — در این برنامه فقط داشبورد. برنامه‌های بعد هر بخش را با اضافه‌کردن `View` روشن می‌کنند؛ هیچ لینک مرده‌ای در منو نیست.
  - `app/admin/layout.tsx`: گارد سمت سرور عین پرودید (بدون نشست → `redirect("/login?callbackUrl=/admin")`؛ غیرکارمند → `redirect("/")`)، `import "./admin.css"`، `<AuthProvider>`، metadata «پنل مدیریت | نوراکو».
  - `AdminShell({ state, active, onNavigate, children })`: سایدبار راست در دسکتاپ (≥1024px)؛ زیر آن، نوار بالا با دکمه‌ی منو (۴۴×۴۴) که سایدبار را به‌صورت drawer با پس‌زمینه‌ی تیره باز می‌کند و با Esc، کلیک روی پس‌زمینه یا انتخاب آیتم بسته می‌شود؛ بلوک پروفایل با نام/نقش و «خروج». برند: لوگوی `public/logo.png` + «نوراکو / پنل مدیریت». بنر حالت تعمیر وقتی `features.maintenance`.
  - `DashboardView`: کارت‌های شمارش (محصولات، دسته‌ها، برندها، مدل‌های چرخ، مشتریان) در گرید ۲ ستونه در موبایل و ۵ ستونه در دسکتاپ، و کارت «اطلاعات فروشگاه» از `settings.brand`.
  - `admin.css`: CSS بخش `.adm-` از `app/globals.css` پرودید (از خط ۱۸۶۳ به بعد، به‌اضافه‌ی کلاس‌های عمومی فرمی که پنل استفاده می‌کند) فقط برای کلاس‌هایی که در این تسک استفاده می‌شوند؛ متغیرهای رنگ پرودید (`--brand-orange-solid`، `--espresso-800`، …) با متغیرهای جدید `--adm-*` تعریف‌شده روی `.adm-shell` جایگزین می‌شوند که مقدارشان از پالت `ink` است (`--adm-accent: #17476b`، `--adm-ink: #102b42`، `--adm-bg: #ebebee`، `--adm-surface: #f4f4f6`، `--adm-line: rgba(16,43,66,0.10)`). هیچ رنگ نارنجی/قهوه‌ای پرودید باقی نماند. برنامه‌های بعد بقیه‌ی کلاس‌های `.adm-` را هنگام نیاز منتقل می‌کنند.

- [ ] **Step 1: e2e را گسترش بده**: یک owner در دیتابیس تست بساز، کوکی نشست را با یک `next-auth` JWT امضاشده با `NEXTAUTH_SECRET` تست ست کن (`encode` از `next-auth/jwt`)، `/admin` را در ۳۹۰ و ۱۲۸۰ باز کن. ادعاها: قیدهای سراسری؛ در ۳۹۰ سایدبار دیده نمی‌شود، کلیک روی دکمه‌ی منو آن را نشان می‌دهد و Esc می‌بندد؛ در ۱۲۸۰ سایدبار دیده می‌شود؛ کارت «محصولات» عدد `۴` را نشان می‌دهد؛ بدون کوکی، `/admin` به `/login?callbackUrl=%2Fadmin` می‌رود؛ با کوکیِ یک customer به `/` می‌رود.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS** (`npm run test:e2e && npm test && npx tsc --noEmit && npm run build`)؛ اسکرین‌شات ۳۹۰ (منو بسته و باز) و ۱۲۸۰ را برای کاربر نگه دار.
- [ ] **Step 5: Commit** — `git commit -m "feat: responsive admin shell and dashboard"`

---

### Task 10: Docker، env و مستندات

**Files:**
- Create: `Dockerfile`، `.dockerignore`، `docker-compose.yml`، `.env.example`، `CLAUDE.md`
- Modify: `README.md`، `next.config.mjs` (اگر لازم شد)

**Interfaces:**
- Produces:
  - `Dockerfile`: همان سه مرحله‌ی پرودید (node:20-alpine، کاربر `nextjs`، `/app/uploads` قابل‌نوشتن، HEALTHCHECK) با `next.config.mjs` به‌جای `.js`.
  - `docker-compose.yml`: سرویس `nooraco` (build محلی، `env_file: .env`، `NODE_ENV=production`، `MONGODB_URI=mongodb://${MONGO_USER}:${MONGO_PASSWORD}@mongodb:27017/nooraco?authSource=admin`، پورت `127.0.0.1:3300:3000`، volume `nooraco-uploads:/app/uploads`، `depends_on: mongodb`) و سرویس `mongodb` (`mongo:7`، `MONGO_INITDB_ROOT_USERNAME/PASSWORD` از همان متغیرها، volume `nooraco-mongo-data:/data/db`، **بدون** پورت منتشرشده)؛ شبکه‌ی داخلی `nooraco-net` (نه external)؛ `restart: unless-stopped`.
  - `.env.example`: `MONGODB_URI`، `NEXTAUTH_SECRET`، `NEXTAUTH_URL`، `ADMIN_PHONES`، `MONGO_USER`، `MONGO_PASSWORD`، `IPPANEL_API_KEY`، `IPPANEL_FROM`، `IPPANEL_PATTERN_OTP` — فقط نام‌ها با توضیح فارسی، بدون مقدار واقعی. متغیرهای درگاه را برنامه‌ی ۳ اضافه می‌کند.
  - README: بخش «استقرار» Vercel حذف و با Docker روی سرور جایگزین شود؛ بخش‌های «بک‌اند»، «داده کجاست» (seed فقط برای دیتابیس خالی؛ بعد از آن Mongo مرجع است)، «اجرا و تست» (`npm test`، `npm run test:e2e`، نیاز به `fastdl.mongodb.org`)، «معیار تمام‌شدن» (Global Constraints همین برنامه)؛ به «هرگز دست نزن» اضافه شود: `force-dynamic` روی `api/catalog`، خواندن کارمند از دیتابیس در `staffFromSession`، اعلام هر فیلد Mixed در schema تنظیمات.
  - `CLAUDE.md`: چند خط که به README و سند طراحی و برنامه‌ها ارجاع می‌دهد و می‌گوید هیچ‌وقت به ریپوی پرودید push نشود.

- [ ] **Step 1: بررسی compose**

Run: `MONGO_USER=x MONGO_PASSWORD=y docker compose config -q && echo OK`
Expected: `OK` (این فرمان به daemon نیاز ندارد).

- [ ] **Step 2: جست‌وجوی رازها**

Run: `git grep -nE "(IPPANEL_API_KEY|NEXTAUTH_SECRET|MONGO_PASSWORD)=[^ ]+" -- . ':!*.md' || echo clean`
Expected: فقط خطوط بدون مقدار در `.env.example` یا `clean`.

- [ ] **Step 3: بیلد نهایی و همه‌ی تست‌ها**

Run: `npx tsc --noEmit && npm run build && npm test && npm run test:e2e`
Expected: همه سبز.

- [ ] **Step 4: Commit و push**

```bash
git add -A && git commit -m "chore: docker deployment, env template and docs for the new backend"
git push -u origin claude/charming-darwin-ssxans
```
