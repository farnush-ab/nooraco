# نوراکو — برنامه‌ی ۲ از ۴: پنل کاتالوگ و پلتفرم Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** بخش‌های کاتالوگ و پلتفرم پنل `/admin` را واقعی کند: محصولات (با جستجو، صفحه‌بندی، عکس، گونه، مشخصات و ورود/خروج CSV)، دسته‌ها (دو سطحی)، برندها، مدل‌های چرخ، محتوای سایت (مجله، سؤالات متداول، آمار)، تنظیمات فروشگاه، ورود و OTP، و تیم ادمین — همه روی گوشی کامل.

**Architecture:** روی پایه‌ی برنامه‌ی ۱. منطق هر بخش در یک ماژول سرور خالص و تست‌پذیر (`lib/admin/*.ts`) است که روی MongoDB واقعی تست می‌شود؛ routeهای `app/api/admin/*` فقط `requireStaff` → `requireCan` → صدا زدن آن ماژول → `invalidateStoreCache()` هستند. رابط هر بخش یک View در `components/admin/` است که با یک کیت مشترک (`components/admin/ui/*`) ساخته می‌شود و در `components/admin/sections.ts` به منو وصل می‌شود. بخش فعال در URL است (`/admin?s=products`).

**Tech Stack:** همان برنامه‌ی ۱ (Next.js 14.2، React 18، TypeScript، Mongoose 9، NextAuth 4، lucide-react، CSS `.adm-` در `app/admin/admin.css`، `node:test` + `tsx` + `mongodb-memory-server`، Playwright 1.63.0). **هیچ وابستگی جدیدی** (CSV و بررسی نوع فایل با کد خودمان).

**Spec:** `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md` (بخش‌های ۶، ۷، ۱۱ فاز ۲). برنامه‌ی قبلی: `docs/superpowers/plans/2026-12-02-nooraco-01-foundation.md`.

## Global Constraints

- همه‌ی قیدهای سراسری برنامه‌ی ۱ برقرارند (ریسپانسیو ۳۹۰/۱۲۸۰، هدف لمسی ≥۴۴px، «هرگز دست نزن» README، `force-dynamic` روی `api/catalog`، بدون راز در گیت، تومان و عدد فارسی، پیام خطای فارسی با status عددی، دیتابیس را mock نکن).
- **همه‌چیز روی گوشی کامل کار کند**، شامل هر فرم و هر لیست پنل: جدول‌ها در عرض کمتر از ۷۶۸px به کارت تبدیل می‌شوند؛ فرم‌ها در موبایل تمام‌صفحه‌اند.
- هر mutation در `lib/admin/*` بعد از نوشتن `invalidateStoreCache()` را صدا می‌زند.
- هر route ادمین: `requireStaff()` سپس `requireCan(user, <MutateAction>)` برای نوشتن یا `requireSection(user, …)` برای خواندن؛ خطا با `adminErrorResponse`.
- خطاهای اعتبارسنجی در `lib/admin/*` با `new AdminError("<پیام فارسی>", 400)` (یا ۴۰۴/۴۰۹) پرتاب می‌شوند.
- `id` موجودیت‌ها بعد از ساخت عوض نمی‌شود.
- متن فارسیِ ورودی قبل از ذخیره با `normalizeFaText` (تسک ۱) یکدست می‌شود: «ي»→«ی»، «ك»→«ک»، ارقام فارسی/عربی→انگلیسی فقط در فیلدهای کد/عدد.
- هیچ وابستگی جدیدی در `package.json`.
- معیار تمام‌شدن هر تسک: `npx tsc --noEmit`، `npm run build`، `npm test`، و برای UI `npm run test:e2e` (هر دو فایل e2e) سبز.

## Review Focus

1. **کد قطعه‌ی تکراری با شکل دیگر** (`dbx1-100`، ` DBX1-100 `، `dbx1-۱۰۰` با ارقام فارسی) → همان کد شمرده و با «کد قطعه تکراری است» رد شود. (تست در تسک ۶)
2. **حذف دسته/برندی که محصول دارد** → رد با تعداد محصولات؛ حذف مدل چرخ ارجاعش را از محصولات برمی‌دارد. (تست در تسک ۴)
3. **فایلی که درباره‌ی نوعش دروغ می‌گوید** (HTML/SVG با پسوند jpg، یا بزرگ‌تر از ۲ مگابایت) → رد؛ فایل‌ها با Content-Type درست و `nosniff` سرو شوند. (تست در تسک ۳)
4. **CSV ذخیره‌شده با اکسل** (BOM، ارقام فارسی، ویرگول و خط جدید داخل گیومه، جداکننده‌ی `;`، سطر خالی) → خوانده شود؛ هر سطر خراب → هیچ‌چیز ذخیره نشود و شماره‌ی سطرها گزارش شود. (تست در تسک ۸)
5. **مالکی که خودش را بیرون می‌اندازد** (تنزل/تعلیق/حذف خودش یا آخرین مالک فعال) → رد. (تست در تسک ۱۱)

---

## نقشه‌ی فایل‌ها

```
lib/
  text.ts                         ← normalizeFaText، normalizeSku، slugify، escapeRegex (تسک ۱)
  global-store.ts                 ← globalSingleton (تسک ۱)
  media.ts / media-server.ts      ← نوع‌ها و ذخیره/خواندن عکس (تسک ۳)
  csv.ts                          ← parseCsv / toCsv (تسک ۸)
  admin/catalog-meta.ts           ← دسته/برند/مدل چرخ (تسک ۴)
  admin/products.ts               ← محصولات (تسک ۶)
  admin/products-csv.ts           ← ورود/خروج CSV (تسک ۸)
  admin/content.ts                ← مجله/سؤالات/آمار (تسک ۹)
  admin/settings.ts               ← تنظیمات، OTP، شماره‌های مسدود، لاگ OTP (تسک ۱۰)
  admin/team.ts                   ← تیم (تسک ۱۱)
models/ Post.ts, Faq.ts           ← (تسک ۹)
app/api/admin/
  media/route.ts                  ← آپلود (تسک ۳)
  categories|brands|machines/(route.ts, [id]/route.ts)   ← (تسک ۵)
  products/(route.ts, [id]/route.ts, export/route.ts, template/route.ts, import/route.ts)  ← (۷، ۸)
  content/(posts|faqs)/(route.ts, [id]/route.ts), content/stats/route.ts  ← (۹)
  settings/route.ts, security/route.ts  ← (۱۰)
  team/(route.ts, [phone]/route.ts)     ← (۱۱)
app/api/media/[kind]/[file]/route.ts    ← سرو عکس (تسک ۳)
components/admin/ui/              ← Sheet، ConfirmDialog، Field، Button، Toggle، DataList، ImageInput، toast (۲، ۳)
components/admin/                 ← CategoriesView، BrandsView، MachinesView، ProductsView (+ProductForm)، ContentView، SettingsView، SecurityView، TeamView
tests/e2e/harness.ts              ← هسته‌ی مشترک e2e (تسک ۲)
tests/e2e/admin.e2e.ts            ← جریان‌های پنل (تسک ۲ به بعد)
```

---

### Task 1: کارهای مانده از بازبینی برنامه‌ی ۱ + ابزار متن

**Files:**
- Create: `lib/global-store.ts`، `lib/text.ts`، `tests/text.test.ts`، `tests/global-store.test.ts`
- Modify: `lib/catalog-server.ts`، `lib/seed.ts`، `lib/otp.ts`، `components/LoginPanel.tsx`، `lib/admin-state.ts`، `components/admin/DashboardView.tsx`

**Interfaces:**
- Produces:
  - `globalSingleton<T>(key: string, init: () => T): T` — مقدار را روی `globalThis` با کلید `__nooraco_<key>` نگه می‌دارد تا همه‌ی bundleهای route یک نمونه ببینند. کش `catalog-server` (`"store-cache"`) و promise داخلی `seed` (`"seed"`) به این منتقل می‌شوند.
  - `normalizeFaText(s: string): string` — «ي/ى»→«ی»، «ك»→«ک»، حذف نیم‌فاصله‌ی تکراری و فاصله‌های دوطرف، فاصله‌های پشت‌سرهم → یکی.
  - `normalizeSku(s: string): string` — ارقام→انگلیسی، حذف همه‌ی فاصله‌ها، حروف بزرگ؛ فقط `[A-Z0-9._/-]` مجاز، وگرنه `AdminError("کد قطعه فقط می‌تواند حروف انگلیسی، عدد و - . / _ داشته باشد", 400)`؛ خالی → `AdminError("کد قطعه لازم است", 400)`؛ حداکثر ۴۰ نویسه.
  - `slugify(s: string): string` — حروف کوچک انگلیسی/عدد/`-`؛ اگر خالی شد `""`.
  - `escapeRegex(s: string): string`.
- رفتارهای مانده (از فهرست «Deferred minors» برنامه‌ی ۱):
  - درخواست کد زودتر از ۶۰ ثانیه در `OtpLog` با `result: "blocked"` ثبت شود.
  - `LoginPanel.verify`: خطای شبکه → پیام «ارتباط با سرور برقرار نشد».
  - `AdminState.counts.customers` فقط وقتی نقش به بخش `customers` دسترسی دارد عدد است، وگرنه `null`؛ داشبورد کارت مشتریان را برای `null` نشان نمی‌دهد.

- [ ] **Step 1: تست‌ها**

```ts
// tests/global-store.test.ts
test("two copies of catalog-server share one cache", async () => {
  // دو نمونه‌ی جدای ماژول، مثل دو bundle در Next
  const a = await import("../lib/catalog-server.ts?copy=a");
  const b = await import("../lib/catalog-server.ts?copy=b");
  await a.getCatalogMeta();
  await Category.updateOne({ id: "needles" }, { $set: { name: "x" } });
  b.invalidateStoreCache();
  assert.equal((await a.getCatalogMeta()).categories.find((c) => c.id === "needles")?.name, "x");
});
// tests/text.test.ts
assert.equal(normalizeFaText(" علي  كريمي "), "علی کریمی");
assert.equal(normalizeSku(" dbx1-۱۰۰ "), "DBX1-100");
assert.throws(() => normalizeSku("سوزن"), /کد قطعه/);
assert.throws(() => normalizeSku("   "), /لازم/);
assert.equal(slugify("Folders & Feet"), "folders-feet");
assert.equal(new RegExp(escapeRegex("a(b+")).test("a(b+"), true);
// tests/otp.test.ts — اضافه
test("a too-early resend is refused and logged", /* دو issueOtp پشت‌سرهم → دومی 429 و OtpLog blocked */);
// tests/admin-auth.test.ts — اضافه
test("catalog role gets no customer count", /* buildAdminState(catalog).counts.customers === null؛ owner → عدد */);
```

- [ ] **Step 2: اجرا → FAIL** (`npm test`)
- [ ] **Step 3: پیاده‌سازی** (اگر `import("…?copy=a")` در tsx نمونه‌ی جدای ماژول نساخت، تست به‌جایش ثابت کند کش روی `globalThis["__nooraco_store-cache"]` است و `invalidateStoreCache` همان را خالی می‌کند؛ ruling ثبت شود)
- [ ] **Step 4: اجرا → PASS** (`npm test && npx tsc --noEmit && npm run build`)؛ e2e صفحه‌ی ورود را با شبکه‌ی قطع‌شده (`page.route("**/api/auth/callback/**", r => r.abort())`) در `smoke.e2e.ts` بیازما: پیام «ارتباط با سرور برقرار نشد» دیده شود.
- [ ] **Step 5: Commit** — `fix: shared caches across route bundles and leftovers from plan 1 review`

---

### Task 2: بخش در URL، کیت رابط پنل، و e2e پنل

**Files:**
- Create: `components/admin/ui/Sheet.tsx`، `ConfirmDialog.tsx`، `Field.tsx`، `Button.tsx`، `Toggle.tsx`، `DataList.tsx`، `toast.tsx`، `useFocusTrap.ts`، `tests/e2e/harness.ts`، `tests/e2e/admin.e2e.ts`
- Modify: `app/admin/page.tsx`، `components/admin/AdminShell.tsx`، `app/admin/admin.css`، `tests/e2e/smoke.e2e.ts`، `package.json` (`"test:e2e": "tsx tests/e2e/smoke.e2e.ts && tsx tests/e2e/admin.e2e.ts"`)

**Interfaces:**
- Produces:
  - **بخش در URL:** `/admin?s=<AdminSection>`؛ کلیک منو `router.replace` می‌کند؛ مقدار نامعتبر یا بی‌دسترسی → داشبورد. دکمه‌ی back مرورگر بخش قبلی را برمی‌گرداند (`router.push` برای تغییر بخش).
  - `useFocusTrap(active: boolean, ref: RefObject<HTMLElement>, onEscape: () => void): void` — Tab/Shift+Tab در ref می‌چرخد، Esc → `onEscape`، با فعال‌شدن `document.body.style.overflow="hidden"` و برگرداندن فوکوس به عنصر قبلی هنگام بسته‌شدن. **منوی کشویی `AdminShell` هم از همین استفاده می‌کند** (minor 5 برنامه‌ی ۱)، و انیمیشن بسته‌شدن با `transition: transform .25s, visibility 0s linear .25s` دیده شود.
  - `<Sheet open title onClose footer?>children</Sheet>` — `role="dialog"`، `aria-modal`، `aria-labelledby`؛ زیر ۷۶۸px تمام‌صفحه با هدر چسبان (دکمه‌ی بستن ۴۴×۴۴) و فوتر چسبان دکمه‌ها؛ بالای آن پنل وسط با حداکثر عرض ۷۲۰px.
  - `<ConfirmDialog open title message confirmLabel tone="danger"|"default" onConfirm onCancel />`.
  - `<Field label hint? error? htmlFor>`، `<Button variant="primary"|"secondary"|"danger"|"ghost" size?>` (ارتفاع ≥۴۴px)، `<Toggle checked onChange label />` (عنصر `button role="switch"`).
  - `<DataList<T> rows columns={[{ key, label, render(row), primary?: boolean }]} rowKey onRowClick? empty />` — ≥۷۶۸px جدول (`<table>` با `<th scope="col">`)، زیر آن کارت؛ ستون `primary` عنوان کارت است.
  - `toast(message: string, tone?: "ok" | "error")` + `<ToastHost />` (در `AdminShell` mount شود؛ `role="status"`).
  - `tests/e2e/harness.ts`: `runPages(pages: PageCase[])`، `sessionFor(role, phone)`، `expectNoHorizontalScroll`، `expectTouchTarget`، `inViewport`، `openSection(page, id)` — کد مشترک از `smoke.e2e.ts` به این فایل منتقل می‌شود؛ `smoke.e2e.ts` فقط `PAGES` خودش را دارد.
  - `tests/e2e/admin.e2e.ts`: `ADMIN_FLOWS: { section: AdminSection; run: (page, width) => Promise<void> }[]` که با نشست owner روی ۳۹۰ و ۱۲۸۰ اجرا می‌شوند؛ تسک‌های بعد flow خودشان را اضافه می‌کنند.
  - CSS: کلاس‌های `.adm-sheet*`، `.adm-btn*`، `.adm-field*`، `.adm-toggle`، `.adm-datalist*`، `.adm-toast*` در `admin.css` با متغیرهای `--adm-*`.

- [ ] **Step 1: e2e** — flow `dashboard`: `/admin?s=dashboard` باز شود؛ در ۳۹۰ منو باز، Tab ۴۰ بار → فوکوس هنوز داخل `.adm-sidebar`، `document.body.style.overflow === "hidden"`، Esc → بسته و فوکوس روی `.adm-menu-toggle`. `/admin?s=nonsense` → عنوان «داشبورد».
- [ ] **Step 2: اجرا → FAIL** (`npm run test:e2e`)
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS** (`npm run test:e2e && npx tsc --noEmit && npm run build`)
- [ ] **Step 5: Commit** — `feat: admin ui kit, section in url, focus-trapped drawer`

---

### Task 3: آپلود و سرو عکس

**Files:**
- Create: `lib/media.ts`، `lib/media-server.ts`، `app/api/admin/media/route.ts`، `app/api/media/[kind]/[file]/route.ts`، `components/admin/ui/ImageInput.tsx`، `tests/media.test.ts`
- Modify: `.gitignore` (اگر لازم)، `Dockerfile` (پوشه‌های `uploads/{products,categories,brands,posts}`)

**Interfaces:**
- Produces:
  - `type MediaKind = "products" | "categories" | "brands" | "posts"`؛ `MEDIA_KIND_ACTION: Record<MediaKind, MutateAction>` = products→products، categories→categories، brands→brands، posts→content.
  - `MEDIA_MAX_BYTES = 2 * 1024 * 1024`؛ نوع‌های مجاز: JPEG، PNG، WebP — **تشخیص از بایت‌های اول فایل** (`FF D8 FF`، `89 50 4E 47 0D 0A 1A 0A`، `RIFF....WEBP`)، نه از `file.type`.
  - `mediaRoot(): string` = `process.env.UPLOAD_ROOT || path.join(process.cwd(), "uploads")`.
  - `saveMedia(kind: MediaKind, file: File): Promise<string>` → `/api/media/<kind>/<timestamp>-<12 hex>.<ext>`؛ خطاها: «فقط عکس JPEG، PNG یا WebP مجاز است» / «حجم عکس حداکثر ۲ مگابایت است» (AdminError 400).
  - `isMediaUrl(url: string, kind?: MediaKind): boolean`، `deleteMedia(url: string): Promise<void>` (نادیده گرفتن URLهای غیرمدیا و فایل‌های نبوده)، `deleteRemovedMedia(prev: string[], next: string[]): Promise<void>`.
  - `readMedia(kind: string, file: string): Promise<{ body: Buffer; type: string } | null>` — نام فایل فقط با `^[0-9]+-[a-f0-9]{12}\.(jpg|png|webp)$`، kind فقط از چهار مقدار.
  - `POST /api/admin/media` (multipart: `kind`، `file`) → `{ url }`؛ دسترسی `requireCan(user, MEDIA_KIND_ACTION[kind])`.
  - `GET /api/media/[kind]/[file]` → بدنه با `Content-Type` درست، `X-Content-Type-Options: nosniff`، `Cache-Control: public, max-age=31536000, immutable`؛ نبود → ۴۰۴.
  - `<ImageInput kind value: string[] onChange(urls) max? />` — آپلود چندتایی با پیش‌نمایش، حذف، جابه‌جایی (دکمه‌های قبل/بعد ۴۴px)، `accept="image/jpeg,image/png,image/webp"`، روی گوشی `capture` ندارد (انتخاب از گالری یا دوربین با خود سیستم).

- [ ] **Step 1: تست** (با `UPLOAD_ROOT` در یک پوشه‌ی موقت)

```ts
test("accepts a real PNG and serves it with its type and nosniff", /* saveMedia → readMedia → type image/png */);
test("rejects HTML renamed to .jpg with an image MIME", async () => {
  const f = new File(["<html><script>alert(1)</script>"], "x.jpg", { type: "image/jpeg" });
  await assert.rejects(saveMedia("products", f), /JPEG، PNG یا WebP/);
});
test("rejects SVG", /* "<svg …>" type image/svg+xml → رد */);
test("rejects files over 2MB", /* PNG header + 2MB+1 bytes → /۲ مگابایت/ */);
test("readMedia refuses path traversal and unknown kinds", async () => {
  assert.equal(await readMedia("products", "../../package.json"), null);
  assert.equal(await readMedia("secrets", "1-aaaaaaaaaaaa.png"), null);
});
test("deleteRemovedMedia deletes only the dropped files", /* prev [a,b] next [b] → a نیست، b هست */);
test("media route answers with nosniff header", /* GET route handler → header */);
```

- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS** (`npm test && npx tsc --noEmit && npm run build`)
- [ ] **Step 5: Commit** — `feat: image uploads checked by content, served with nosniff`

---

### Task 4: منطق دسته‌ها، برندها و مدل‌های چرخ

**Files:**
- Create: `lib/admin/catalog-meta.ts`، `tests/catalog-meta-admin.test.ts`

**Interfaces:**
- Consumes: مدل‌های `Category`/`Brand`/`Machine`/`Product`، `normalizeFaText`، `slugify`، `deleteRemovedMedia`، `invalidateStoreCache`، `AdminError`.
- Produces (همه `Promise<…>`، ورودی `unknown` که داخل تابع sanitize می‌شود):
  - `createCategory(input) → Category`، `updateCategory(id, input) → Category`، `deleteCategory(id) → void`، `moveCategory(id, dir: "up" | "down") → void`.
    - فیلدها: `name` (لازم، ≤۶۰)، `en` (≤۶۰)، `parent` (`null` یا id یک دسته‌ی **اصلی**)، `icon` (یکی از ۷)، `image` (URL مدیا از kind categories یا `""`)، `soon`.
    - `id` = `slugify(en)` یا `"c-" + 6 hex`؛ تکراری → پسوند `-2`، `-3`.
    - قواعد: دسته‌ای که زیردسته دارد نمی‌تواند والد بگیرد («دسته‌ای که زیردسته دارد نمی‌تواند زیرمجموعه شود»)؛ والد نمی‌تواند خودش باشد. حذف دسته‌ای که محصول یا زیردسته دارد → `AdminError("این دسته N محصول/زیردسته دارد؛ اول آن‌ها را جابه‌جا کنید", 409)`.
  - `createBrand / updateBrand / deleteBrand / moveBrand` — فیلدها `name` (لازم، ≤۴۰، یکتا بدون حساسیت به حروف)، `tagline`، `en`، `desc` (≤۴۰۰)، `logo` (مدیا brands)، `inHouse`. `id` = `slugify(name)` یا `"b-" + hex`. حذف برندی که محصول یا مدل چرخ دارد → ۴۰۹ با تعداد.
  - `createMachine / updateMachine / deleteMachine` — `brand` (id برند موجود)، `model` (لازم، ≤۴۰، با `normalizeSku`-مانند ولی فاصله مجاز: trim + حروف بزرگ + ارقام انگلیسی)، `type: MachineType`. یکتا بودن (brand, model) → «این مدل برای این برند ثبت شده است» (۴۰۹). `id` = `slugify(brand + "-" + model)`. **حذف** → `$pull` از `compatibleMachines` همه‌ی محصولات و برگرداندن `{ unlinked: number }`.
  - همه‌ی mutationها `invalidateStoreCache()`؛ تصویر جایگزین‌شده/حذف‌شده با `deleteRemovedMedia` پاک می‌شود.

- [ ] **Step 1: تست** — دست‌کم: ساخت زیردسته زیر `needles`؛ رد والدِ زیردسته؛ رد حذف `needles` با پیام شامل «۱ محصول» (ارقام فارسی)؛ رد حذف دسته‌ای با زیردسته؛ برند تکراری `pin` با نام `Pin` → ۴۰۹؛ رد حذف `pin` (۲ محصول)؛ ساخت `JUKI` + `ddl-8700` → `model === "DDL-8700"` و id `juki-ddl-8700`؛ تکرار → ۴۰۹؛ وصل‌کردن آن به دو محصول و حذفش → `{ unlinked: 2 }` و `compatibleMachines` خالی؛ `moveCategory("scissors","up")` ترتیب را عوض می‌کند و روی اولی بی‌اثر است؛ بعد از هر mutation `getCatalogMeta()` تغییر را فوراً نشان می‌دهد.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS**
- [ ] **Step 5: Commit** — `feat: category, brand and machine admin logic with referential rules`

---

### Task 5: API و صفحه‌های دسته‌ها، برندها و مدل‌های چرخ

**Files:**
- Create: `app/api/admin/{categories,brands,machines}/route.ts` (POST)، `.../[id]/route.ts` (PATCH، DELETE؛ دسته و برند `POST …/[id]/move` با `{ dir }`)، `components/admin/CategoriesView.tsx`، `BrandsView.tsx`، `MachinesView.tsx`
- Modify: `lib/admin-state.ts` (`catalog?: CatalogMeta` وقتی نقش به یکی از products/categories/brands/machines/content دسترسی دارد)، `components/admin/sections.ts` (View این سه)، `tests/e2e/admin.e2e.ts`

**Interfaces:**
- Consumes: تسک ۴، کیت تسک ۲، `ImageInput`.
- Produces: پاسخ‌ها `{ category }`، `{ brand }`، `{ machine }`، حذف `{ ok: true }` (ماشین: `{ ok: true, unlinked }`). Viewها بعد از هر عمل `reload()` و `toast`.
  - **دسته‌ها:** `DataList` درختی (زیردسته با تورفتگی زیر والد)، ستون‌ها: نام، تعداد محصول (از `counts.productsByCategory` که به state اضافه می‌شود)، «به‌زودی». فرم در `Sheet`: نام، نام انگلیسی، والد (`select` فقط دسته‌های اصلی)، آیکون (۷ دکمه‌ی انتخاب با همان SVGهای `Bento`)، عکس، به‌زودی. دکمه‌های بالا/پایین.
  - **برندها:** کارت‌ها با لوگو؛ فرم: نام، شعار، نام انگلیسی، توضیح، لوگو، «برند اختصاصی نوراکو».
  - **مدل‌های چرخ:** فیلتر برند و نوع؛ فرم: برند، کد مدل، نوع؛ حذف با `ConfirmDialog` که «از N محصول جدا می‌شود» را از قبل نشان می‌دهد (`counts.productsByMachine`).
- `AdminState.counts` اضافه می‌شود: `productsByCategory: Record<string, number>`، `productsByBrand: Record<string, number>`، `productsByMachine: Record<string, number>` (aggregate).

- [ ] **Step 1: e2e** — flowهای `categories`، `brands`، `machines` در ۳۹۰ و ۱۲۸۰: ساخت زیردسته‌ی «سوزن راسته‌دوز» زیر «سوزن» و دیدنش زیر والد؛ تلاش حذف «سوزن» → پیام ۴۰۹ در toast؛ ساخت برند «SIRUBA Test» با آپلود یک PNG (فایل از `tests/fixtures/logo.png` — یک PNG ۱×۱ که در همین تسک ساخته می‌شود) و دیدن لوگو؛ ساخت مدل `F007` برای SIRUBA از نوع میاندوز و حذفش. در هر مرحله بدون اسکرول افقی، فرم در ۳۹۰ تمام‌صفحه.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی** (`requireCan(user, "categories"|"brands"|"machines")`)
- [ ] **Step 4: اجرا → PASS** (`npm run test:e2e && npm test && npx tsc --noEmit && npm run build`)
- [ ] **Step 5: Commit** — `feat: categories, brands and machine models in the admin`

---

### Task 6: منطق محصولات

**Files:**
- Create: `lib/admin/products.ts`، `tests/products-admin.test.ts`

**Interfaces:**
- Consumes: `normalizeSku`، `normalizeFaText`، `escapeRegex`، `deleteRemovedMedia`، مدل‌ها.
- Produces:
  - `sanitizeProduct(input: unknown, mode: "create" | "update"): Promise<Omit<Product, "id" | "sort"> & { sort?: number }>` — قواعد:
    - `sku` با `normalizeSku`؛ یکتا (به‌جز خودِ محصول در update) → «کد قطعه تکراری است» (۴۰۹).
    - `name` لازم (≤۱۲۰، `normalizeFaText`)؛ `desc` ≤۲۰۰۰؛ `badge` ≤۲۴؛ `unitLabel` ≤۳۰ (پیش‌فرض «عدد»)؛ `warranty` ≤۸۰.
    - `category` باید وجود داشته باشد؛ `brand` خالی یا موجود؛ `compatibleMachines` همه موجود (ناموجود → «مدل چرخ پیدا نشد: X»)؛ `machineTypes` زیرمجموعه‌ی `MACHINE_TYPES`.
    - `price`/`oldPrice`: `null` یا عدد صحیح ≥۰ (ارقام فارسی و جداکننده‌ی هزارگان «٬» و «,» قبول)؛ `oldPrice` اگر هست باید > `price` باشد («قیمت قبل از تخفیف باید از قیمت فعلی بیشتر باشد»).
    - `variants`: حداکثر ۳۰؛ هر کدام `label` لازم، `sku` با `normalizeSku` و یکتا در کل کاتالوگ (محصول و گونه‌ها)، `price` مثل بالا، `available`؛ `id` گونه اگر نیامده `v-` + 6 hex.
    - `specs`: حداکثر ۳۰ جفت، `key` لازم ≤۴۰، `value` ≤۱۲۰.
    - `images`: فقط URL مدیای `products`، حداکثر ۸.
  - `createProduct(input) → Product` (`id` = `normalizeSku(sku).toLowerCase()`، `sort` = بیشترین + ۱)، `updateProduct(id, input) → Product` (عکس‌های حذف‌شده پاک می‌شوند)، `deleteProduct(id) → void` (عکس‌ها هم پاک).
  - `interface ProductQuery { q?: string; category?: string; brand?: string; machine?: string; available?: "yes" | "no"; featured?: boolean; page?: number; pageSize?: number }` و `listProducts(query) → { items: Product[]; total: number; page: number; pageSize: number }` — `pageSize` پیش‌فرض ۲۰، حداکثر ۱۰۰؛ `category` اصلی زیردسته‌هایش را هم می‌گیرد؛ `q` (بعد از `normalizeFaText` و ارقام→انگلیسی) با regex escape‌شده و بی‌حساسیت به حروف روی `name` و `sku` **یا** محصولاتی که `compatibleMachines`شان شامل مدلی است که `model`ش `q` را دارد؛ مرتب: `createdAt` نزولی.

- [ ] **Step 1: تست** — دست‌کم: ساخت با `sku: " pin-dbx1-۹۰ "` → `PIN-DBX1-90`؛ ساخت دوم با `pin-dbx1-90` → ۴۰۹ «کد قطعه تکراری است»؛ گونه‌ای با sku همان محصول دیگر → ۴۰۹؛ `oldPrice <= price` → ۴۰۰؛ قیمت `"۱٬۲۵۰٬۰۰۰"` → `1250000`؛ دسته/مدل چرخ ناموجود → ۴۰۰؛ `listProducts({ q: "dbx" })` محصول را پیدا می‌کند؛ `q: "(+"` خطا نمی‌دهد و خالی برمی‌گرداند؛ `q: "ddl-8700"` محصولِ سازگار با آن مدل را پیدا می‌کند؛ `category: "needles"` محصولِ زیردسته‌ی آن را هم دارد؛ صفحه‌بندی: ۲۵ محصول، `pageSize: 20` → صفحه‌ی ۲ با ۵ آیتم و `total: 25`؛ حذف عکس در update فایل را پاک می‌کند.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS**
- [ ] **Step 5: Commit** — `feat: product admin logic with sku rules, search and paging`

---

### Task 7: API و صفحه‌ی محصولات

**Files:**
- Create: `app/api/admin/products/route.ts` (GET لیست با query، POST)، `app/api/admin/products/[id]/route.ts` (GET، PATCH، DELETE)، `components/admin/ProductsView.tsx`، `components/admin/ProductForm.tsx`
- Modify: `components/admin/sections.ts`، `tests/e2e/admin.e2e.ts`

**Interfaces:**
- Consumes: تسک ۶، کیت تسک ۲، `ImageInput`، `state.catalog`.
- Produces:
  - **لیست:** نوار جستجو (debounce ۳۰۰ms، `type="search"`، placeholder «نام، کد قطعه یا مدل چرخ»)، فیلترهای دسته/برند/موجودی (در موبایل داخل یک `Sheet` «فیلترها» با شمارنده‌ی فیلترهای فعال)، `DataList` با ستون‌های عکس کوچک، نام+کد، دسته، قیمت (یا «قیمت روی تماس»)، موجود؛ صفحه‌بندی «قبلی/بعدی» با «صفحه‌ی X از Y». حالت خالی: «هنوز محصولی ثبت نشده» + دکمه‌ی «افزودن محصول».
  - **فرم (`ProductForm` در `Sheet`)** با بخش‌های تاشو: «اطلاعات اصلی» (نام، کد قطعه با `dir="ltr"`، دسته، برند، قیمت و قیمت قبل با `inputMode="numeric"` و نمایش زنده‌ی «۱٬۲۵۰٬۰۰۰ تومان»، واحد فروش، موجود)، «سازگاری» (نوع چرخ‌ها به‌صورت چیپ، مدل‌های سازگار با جستجو در `state.catalog.machines`)، «عکس‌ها»، «مشخصات فنی» (سطرهای کلید/مقدار)، «گونه‌ها»، «نمایش» (منتخب، برچسب، اصل، گارانتی، توضیح، ترتیب).
  - دکمه‌ها: «ذخیره»، و در حالت ساخت «ذخیره و افزودن مشابه» که بعد از ذخیره فرم را با همان دسته/برند/نوع‌ها/مدل‌ها/واحد/گارانتی باز نگه می‌دارد و نام، کد، قیمت‌ها، عکس‌ها، گونه‌ها و مشخصات را خالی می‌کند (تصمیم سند بخش ۷: ورود سریع پشت‌سرهم). حذف با `ConfirmDialog`.
  - خطای ۴۰۰/۴۰۹ زیر فیلد مربوط اگر پیام اسم فیلد را دارد، وگرنه بالای فرم.

- [ ] **Step 1: e2e** — flow `products` در ۳۹۰ و ۱۲۸۰: «افزودن محصول» → پرکردن نام «سوزن DBx1 سایز ۹۰»، کد `dbx1-90-${width}`، دسته «سوزن»، برند PIN، قیمت «۱۲۰۰۰۰»، آپلود PNG → «ذخیره و افزودن مشابه» → فرم باز با دسته‌ی «سوزن» و کد خالی → بستن → جستجوی `DBX1-90-${width}` → دقیقاً یک نتیجه → ویرایش قیمت → ذخیره → حذف با تأیید → جستجو → «نتیجه‌ای پیدا نشد». کد تکراری `PIN-DBX1-100` → پیام «کد قطعه تکراری است» کنار فیلد کد.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی** (لیست: `requireSection(user, "products")`؛ نوشتن: `requireCan(user, "products")`)
- [ ] **Step 4: اجرا → PASS**
- [ ] **Step 5: Commit** — `feat: products list and form in the admin`

---

### Task 8: ورود و خروج گروهی CSV

**Files:**
- Create: `lib/csv.ts`، `lib/admin/products-csv.ts`، `app/api/admin/products/{export,template,import}/route.ts`، `tests/csv.test.ts`، `tests/products-csv.test.ts`
- Modify: `components/admin/ProductsView.tsx` (منوی «ورود/خروج اکسل»)، `tests/e2e/admin.e2e.ts`

**Interfaces:**
- Produces:
  - `parseCsv(text: string): string[][]` — RFC 4180؛ حذف BOM؛ تشخیص جداکننده از سطر اول (`;` اگر بیش از `,`)؛ `\r\n`/`\n`؛ گیومه‌ی دوتایی؛ سطرهای کاملاً خالی حذف.
  - `toCsv(rows: string[][]): string` — با BOM (`﻿`) برای اکسل، `\r\n`، گیومه وقتی لازم.
  - `PRODUCT_CSV_COLUMNS = ["sku","name","category","brand","price","oldPrice","unitLabel","available","machineTypes","compatibleMachines","genuine","warranty","featured","badge","desc","specs"] as const` — لیست‌ها با `|`؛ `specs` به شکل `کلید:مقدار|کلید:مقدار`؛ بولی: `1/0`، `بله/خیر`، `true/false`، `yes/no` (خالی = پیش‌فرض)؛ `category` و `brand` با id **یا** نام؛ `compatibleMachines` با id یا «برند مدل» (`JUKI DDL-8700`)؛ `machineTypes` با کلید یا برچسب فارسی. گونه‌ها و عکس‌ها در CSV نیستند و در update دست نمی‌خورند.
  - `exportProductsCsv(): Promise<string>`، `productsCsvTemplate(): string` (سربرگ + یک سطر نمونه)، `importProductsCsv(text: string): Promise<{ created: number; updated: number; errors: { row: number; message: string }[] }>` — کلید = `sku` نرمال‌شده؛ **اول همه‌ی سطرها با `sanitizeProduct` سنجیده می‌شوند؛ اگر حتی یک خطا بود هیچ‌چیز ذخیره نمی‌شود** و `errors` با شماره‌ی سطر اکسل (سربرگ = ۱) برمی‌گردد؛ sku تکراری داخل خود فایل هم خطاست؛ حداکثر ۵۰۰۰ سطر و ۵ مگابایت.
  - routeها: `GET export` و `GET template` → `text/csv; charset=utf-8` با `Content-Disposition: attachment; filename="nooraco-products-YYYY-MM-DD.csv"`؛ `POST import` (multipart `file`) → نتیجه‌ی بالا (۴۰۰ اگر `errors` دارد).
  - UI: منو با «دانلود قالب»، «خروجی همه‌ی محصولات»، «ورود از فایل»؛ نتیجه‌ی ورود در `Sheet` با جدول خطاها («سطر ۷: کد قطعه تکراری است») یا «۱۲ محصول جدید، ۳ به‌روز شد».

- [ ] **Step 1: تست**

```ts
// tests/csv.test.ts
assert.deepEqual(parseCsv("﻿a,b\r\n\"x, y\",\"line1\nline2\"\r\n\r\n"), [["a","b"],["x, y","line1\nline2"]]);
assert.deepEqual(parseCsv("a;b\n1;2"), [["a","b"],["1","2"]]);
assert.deepEqual(parseCsv('"he said ""hi"""'), [['he said "hi"']]);
assert.deepEqual(parseCsv(toCsv([["a,b", "c\"d", "e"]]).slice(1)), [["a,b", "c\"d", "e"]]);
// tests/products-csv.test.ts
test("round trip: export then import changes nothing", /* updated === N، created 0 */);
test("imports Persian digits, names instead of ids, and labels", /* category «سوزن»، brand «PIN»، price «۹۰٬۰۰۰»، available «بله»، machineTypes «راسته‌دوز» */);
test("one bad row writes nothing and reports Excel row numbers", async () => {
  const r = await importProductsCsv(template + "\nNEW-1,محصول خوب,needles,,1000\nNEW-2,,needles,,1000\n");
  assert.equal(r.created, 0); assert.deepEqual(r.errors.map((e) => e.row), [4]);
  assert.equal(await Product.countDocuments({ sku: "NEW-1" }), 0);
});
test("duplicate sku inside the file is an error", /* دو سطر NEW-9 → خطا روی سطر دوم */);
```

- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS**؛ e2e flow `products-csv`: دانلود قالب (رویداد download، نام فایل)، آپلود یک CSV دوسطری با یک سطر خراب → جدول خطا با «سطر ۳»، آپلود نسخه‌ی درست → «۲ محصول جدید».
- [ ] **Step 5: Commit** — `feat: product csv import/export that never half-writes`

---

### Task 9: محتوای سایت (مجله، سؤالات متداول، آمار)

**Files:**
- Create: `models/Post.ts`، `models/Faq.ts`، `lib/admin/content.ts`، `app/api/admin/content/posts/(route.ts|[id]/route.ts)`، `app/api/admin/content/faqs/(route.ts|[id]/route.ts)`، `app/api/admin/content/stats/route.ts`، `components/admin/ContentView.tsx`، `tests/content-admin.test.ts`
- Modify: `lib/catalog-types.ts` (`Post`، `Faq`، `SiteStat`)، `lib/seed-data.ts` + `lib/seed.ts` (seed مجله و سؤالات از `Journal.tsx`/`Faq.tsx`)، `lib/store-settings.ts` + `models/Settings.ts` (`content: { stats: SiteStat[] }` — **فیلد Mixed را در schema اعلام کن**)، `lib/catalog-server.ts` (`getContent(): Promise<{ posts: Post[]; faqs: Faq[]; stats: SiteStat[] }>` فقط منتشرشده‌ها، و اضافه به پاسخ `api/catalog`)، `lib/admin-state.ts` (`content?` برای نقش‌های با دسترسی content)، `components/admin/sections.ts`

**Interfaces:**
- Produces:
  - `interface Post { id: string; title: string; excerpt: string; body: string; cover: string; tag: "product" | "guide" | "event" | "news"; readMinutes: number; published: boolean; publishedAt: string /* ISO */ ; }`؛ `interface Faq { id: string; q: string; a: string; published: boolean; sort: number }`؛ `interface SiteStat { value: number; suffix: string; label: string; en: string }`.
  - seed: ۳ مقاله‌ی `Journal.tsx` (تاریخ‌های ۱۸، ۱۰ و ۱ خرداد ۱۴۰۵ به ISO میلادی: `2026-06-08`، `2026-05-31`، `2026-05-22`)، ۵ سؤال `Faq.tsx`، ۴ آمار `Stats.tsx` (۱۲+ سال سابقه، ۶۰۰۰+ کد کالا، ۳۲ استان، ۹۹٪ رضایت).
  - `createPost/updatePost/deletePost` (`title` لازم ≤۱۲۰، `excerpt` ≤۳۰۰، `body` ≤۲۰۰۰۰، `cover` مدیای posts، `readMinutes` ۱..۶۰ — اگر خالی، از تعداد کلمات body ÷ ۲۰۰ گرد به بالا، حداقل ۱)؛ `createFaq/updateFaq/deleteFaq/moveFaq`؛ `saveStats(stats: unknown) → SiteStat[]` (دقیقاً ۴ ردیف، `value` عدد ≥۰، `suffix` ≤۴، `label` لازم ≤۳۰).
  - تاریخ در پنل به شمسی نمایش داده و وارد می‌شود: نمایش با `Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "long" })`؛ ورود با `<input type="date">` (میلادی، ولی برچسب کناری معادل شمسی را زنده نشان می‌دهد).
  - `ContentView` با سه زبانه (`role="tablist"`): «مجله»، «سؤالات متداول»، «آمار صفحه‌ی اصلی». در موبایل زبانه‌ها اسکرول افقی داخلی دارند، نه کل صفحه.

- [ ] **Step 1: تست + e2e** — unit: seed ۳/۵/۴؛ `getContent()` پیش‌نویس را برنمی‌گرداند؛ `readMinutes` خودکار برای ۴۰۰ کلمه = ۲؛ `saveStats` با ۳ ردیف → ۴۰۰؛ بعد از `saveStats` پاسخ `api/catalog` آمار جدید را دارد. e2e flow `content` در ۳۹۰ و ۱۲۸۰: ساخت مقاله‌ی پیش‌نویس با کاور، انتشار، ویرایش یک سؤال، تغییر «۱۲» به «۱۳» در آمار و ذخیره.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی** (`requireCan(user, "content")`)
- [ ] **Step 4: اجرا → PASS**
- [ ] **Step 5: Commit** — `feat: journal, faq and homepage stats managed from the admin`

---

### Task 10: تنظیمات فروشگاه و «ورود و OTP»

**Files:**
- Create: `lib/admin/settings.ts`، `app/api/admin/settings/route.ts` (PATCH)، `app/api/admin/security/route.ts` (GET لاگ، PATCH)، `components/admin/SettingsView.tsx`، `components/admin/SecurityView.tsx`، `tests/settings-admin.test.ts`
- Modify: `lib/admin-state.ts` (`settings` کامل برای owner؛ برای بقیه فقط `brand`، `features`، `content`)، `components/admin/sections.ts`

**Interfaces:**
- Produces:
  - `saveBrand(input) → BrandInfo` (`name` لازم، `phone` با ارقام انگلیسی و فقط `[0-9+ -]`، `email` با `@`، `instagram` با `@` اول اضافه‌شده اگر نبود، `minOrder` عدد صحیح ≥۰)؛ `saveFeatures(input) → StoreFeatures` (فقط سه کلید بولی)؛ `saveOtpLimits(input) → OtpLimits` (ttlMinutes ۱..۱۰، resendSeconds ۳۰..۳۰۰، windowHours ۱..۲۴، maxSends ۱..۲۰، maxAttempts ۳..۱۰)؛ `setBlockedPhones(phones: unknown) → string[]` (نرمال با `normalizePhone`، نامعتبر → ۴۰۰ «شماره‌ی نامعتبر: X»، یکتا، حداکثر ۵۰۰)؛ `recentOtpLog(limit = 80) → { phone: string; result: OtpLogResult; attempts: number; at: string }[]`.
  - `PATCH /api/admin/settings` با `{ brand? , features? }` → `requireCan(user, "settings")`. `GET/PATCH /api/admin/security` → `requireSection/requireCan(user, "security")` با `{ otp?, blockedPhones? }`.
  - **SettingsView:** کارت «اطلاعات فروشگاه» (فرم دو ستونه در دسکتاپ، یک ستونه در موبایل) و کارت «امکانات» با سه `Toggle`: «حالت تعمیر (فروشگاه بسته)»، «پرداخت آنلاین»، «اطلاعیه‌ی خاموش‌کردن VPN» — روشن‌کردن حالت تعمیر `ConfirmDialog` می‌خواهد.
  - **SecurityView:** فرم محدودیت‌های OTP، لیست شماره‌های مسدود (افزودن/حذف)، و `DataList` آخرین ۸۰ رویداد ورود (شماره با ماسک `0912***4567`، نتیجه با برچسب فارسی: موفق/ناموفق/منقضی/مسدود، زمان نسبی).

- [ ] **Step 1: تست + e2e** — unit: `saveOtpLimits({ maxAttempts: 1 })` → ۴۰۰؛ `setBlockedPhones(["۰۹۱۲ ۱۲۳ ۴۵۶۷", "abc"])` → ۴۰۰ با «abc»؛ بعد از `setBlockedPhones(["09121234567"])` → `issueOtp("09121234567")` ۴۰۳ (یعنی کش باطل شده)؛ `saveFeatures({ maintenance: true, hacker: 1 })` کلید اضافی را ذخیره نمی‌کند؛ `recentOtpLog` شماره را کامل برمی‌گرداند (ماسک فقط در UI). e2e flow `settings` و `security` در ۳۹۰/۱۲۸۰: تغییر تلفن و ذخیره → داشبورد تلفن جدید را نشان می‌دهد؛ روشن‌کردن حالت تعمیر با تأیید → بنر بالای پنل؛ خاموش‌کردنش؛ افزودن و حذف یک شماره‌ی مسدود.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS**
- [ ] **Step 5: Commit** — `feat: store settings and login security in the admin`

---

### Task 11: تیم ادمین

**Files:**
- Create: `lib/admin/team.ts`، `app/api/admin/team/route.ts` (GET، POST)، `app/api/admin/team/[phone]/route.ts` (PATCH، DELETE)، `components/admin/TeamView.tsx`، `tests/team-admin.test.ts`
- Modify: `lib/admin-state.ts` (`team?: TeamMember[]` برای owner)، `components/admin/sections.ts`

**Interfaces:**
- Produces:
  - `assertOwnersRemain(activeOwnersAfter: number): void`
  - `interface TeamMember { name: string; phone: string; role: StaffRole; active: boolean; lastLoginAt: string | null }`؛ `listTeam() → TeamMember[]` (مالک‌ها اول).
  - `addMember(actor: StaffUser, input: { name; phone; role }) → TeamMember` — `role` یکی از چهار نقش، **شامل owner** (برخلاف پرودید؛ چون `ADMIN_PHONES` دیگر مالک دوم نمی‌سازد، مالک‌های بعدی از این‌جا اضافه می‌شوند)؛ کاربرِ نبوده ساخته می‌شود؛ عضو فعال تکراری → ۴۰۹.
  - `updateMember(actor, phone, { role?, active?, name? }) → TeamMember`، `removeMember(actor, phone) → void` (نقش → customer).
  - قواعد: `phone === actor.phone` برای role/active/remove → ۴۰۰ «نمی‌توانید نقش یا وضعیت خودتان را تغییر دهید»؛ هر تغییری که **تعداد مالک‌های فعال را به صفر برساند** → ۴۰۰ «فروشگاه باید دست‌کم یک مالک فعال داشته باشد».
  - همه با `requireCan(user, "team")`.
  - **TeamView:** `DataList` (نام، شماره، نقش، وضعیت، آخرین ورود)؛ فرم افزودن در `Sheet` با توضیح هر نقش زیر انتخاب (از `TEAM_ROLE_LABEL` + یک خط درباره‌ی دسترسی‌ها از `ROLE_SECTIONS`)؛ برای هر عضو: تغییر نقش، تعلیق/فعال‌سازی، حذف از تیم (با تأیید). ردیف خودِ کاربر این دکمه‌ها را ندارد و برچسب «شما» دارد.

- [ ] **Step 1: تست + e2e** — unit، هر سناریو با دیتابیس تازه:
  1. A تنها مالک است؛ `updateMember(A, A.phone, { role: "catalog" })` → ۴۰۰ «نمی‌توانید نقش یا وضعیت خودتان را تغییر دهید».
  2. A مالک است و `addMember(A, { role: "owner", phone: B })` موفق؛ سپس `removeMember(B, A.phone)` موفق و A حالا customer است.
  3. A و B مالک و فعال‌اند: `updateMember(A, B.phone, { active: false })` موفق؛ حالا A تنها مالک فعال است و `updateMember(A, A.phone, { active: false })` → ۴۰۰ (خودش)؛ `removeMember(A, B.phone)` موفق (B معلق بود، مالک‌های فعال همچنان ۱). تابع خالص `assertOwnersRemain(activeOwnersAfter: number): void` جدا تست شود: ورودی ۰ → `AdminError` ۴۰۰ «فروشگاه باید دست‌کم یک مالک فعال داشته باشد»؛ ۱ → بدون خطا. هر تغییرِ نقش/وضعیت/حذفِ یک مالک قبل از نوشتن این را با تعداد بعد از تغییر صدا می‌زند.
  4. افزودن شماره‌ی تکراری فعال → ۴۰۹؛ عضو تعلیق‌شده در `staffFromSession` → ۴۰۳ (یکپارچگی با برنامه‌ی ۱). e2e flow `team` در ۳۹۰/۱۲۸۰: افزودن «مدیر کاتالوگ آزمایشی» با شماره‌ی `0912000${width}`، تعلیق، فعال‌سازی، حذف؛ ردیف خود owner دکمه‌ی حذف ندارد.
- [ ] **Step 2: اجرا → FAIL**
- [ ] **Step 3: پیاده‌سازی**
- [ ] **Step 4: اجرا → PASS**
- [ ] **Step 5: Commit** — `feat: admin team management with last-owner protection`

---

### Task 12: مستندات و راستی‌آزمایی نهایی

**Files:**
- Modify: `README.md` (بخش «چطور چیزها را عوض کنی»: اضافه‌کردن بخش پنل با کیت UI؛ «داده کجاست»: محصولات صفحه‌بندی‌شده از `/api/admin/products`، عکس‌ها در `uploads/<kind>`؛ «هرگز دست نزن»: تشخیص نوع عکس از بایت‌ها و `nosniff`، `globalSingleton` برای کش، ورود CSV همه یا هیچ؛ «تیم»: مالک‌های بعدی از پنل)، `CLAUDE.md` (اشاره به `lib/admin/*` و کیت UI)
- Modify: `components/admin/sections.ts` — بخش‌های بدون View باقی‌مانده (orders، payments، wallet، coupons، customers، insights، shipping، part-requests، reports) هنوز در منو نیستند؛ تست e2e: owner در منو دقیقاً ۹ بخش می‌بیند (داشبورد، محصولات، دسته‌ها، برندها، مدل‌های چرخ، محتوا، تیم، ورود و OTP، تنظیمات) و catalog دقیقاً ۶ (داشبورد، محصولات، دسته‌ها، برندها، مدل‌های چرخ، محتوا).

- [ ] **Step 1: e2e منو بر اساس نقش** (بالا) → **FAIL** اگر شمارش غلط است، سپس درست.
- [ ] **Step 2: کل مجموعه**

Run: `npx tsc --noEmit && npm run build && npm test && npm run test:e2e`
Expected: همه سبز؛ هیچ `next-server` باقی نمانده (`pgrep -f next-server` خالی).

- [ ] **Step 3: Commit و push**

```bash
git add -A && git commit -m "docs: admin catalog and platform sections"
git push -u origin claude/charming-darwin-ssxans
```

---

## خارج از این برنامه (عمداً)

- پیامک «موجود شد» (سند بخش ۷) به اشتراکِ مشتری روی محصول نیاز دارد → برنامه‌ی ۴ (فروشگاه) همراه با پیامک‌های سفارش در برنامه‌ی ۳.
- هشدارهای داشبورد «درخواست قطعه‌ی پاسخ‌نداده» و «درخواست عمده‌ی منتظر» → برنامه‌ی ۳.
- عکس‌هایی که آپلود می‌شوند ولی فرمشان ذخیره نمی‌شود (یتیم) پاک نمی‌شوند؛ حجمشان ناچیز است.
- گونه‌ها و عکس‌ها در CSV نیستند (سند فقط «قالب استاندارد» خواسته).
