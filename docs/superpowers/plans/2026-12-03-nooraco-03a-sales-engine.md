# نوراکو — برنامه‌ی ۳الف از ۴: موتور فروش (سفارش، پرداخت، کیف پول، تخفیف، ارسال) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** موتور فروش نوراکو را بسازد — بدون صفحه، فقط منطق سرور و API: محاسبه‌ی قیمت (با تخفیف عمده یا کد تخفیف)، روش‌های ارسال کشوری، ثبت سفارش، پرداخت آنلاین (آقای پرداخت + زرین‌پال پشتیبان)، کیف پول، کد تخفیف، چرخه‌ی وضعیت سفارش با کد رهگیری، پیامک‌ها، درخواست حساب عمده و درخواست قطعه — همه با تست روی MongoDB واقعی و درگاه ساختگی.

**Architecture:** کد امتحان‌شده‌ی پرودید (`order-server`، `wallet-server`، `coupon-server`، `aqayepardakht`، `zarinpal`، `payment-log`، `sms`، تست‌های پرداخت و `mock-gateway`) منتقل می‌شود؛ هرجا رفتار نوراکو فرق دارد (بخش‌های ۸ و ۹ سند)، این برنامه دقیقاً می‌گوید چه چیزی. محاسبه‌ی قیمت یک تابع خالص (`priceCart`) است تا هم سرور و هم سبد خرید (برنامه‌ی ۴) از آن استفاده کنند. منطق در `lib/sales/*`، routeها نازک.

**Tech Stack:** همان برنامه‌های ۱ و ۲. بدون وابستگی جدید.

**Spec:** `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md` (بخش‌های ۸، ۹، ۱۱ فاز ۳). مرجع کد: `/home/user/farnush-ab/prodid` (برنچ `claude/sweet-brown-b4zbqc`؛ فقط خواندنی).

## نقشه‌ی برنامه‌ها (به‌روز)

| برنامه | محتوا |
| --- | --- |
| ۱ ✅ | پایه |
| ۲ ✅ | پنل کاتالوگ و پلتفرم |
| **۳الف (همین)** | موتور فروش و APIهای مشتری — بدون صفحه |
| ۳ب | صفحه‌های فروش در پنل: سفارش‌ها، پرداخت‌ها، کیف پول، تخفیف‌ها، روش‌های ارسال، مشتریان و عمده، درخواست قطعه، شناخت مشتری، گزارش‌ها، هشدارهای داشبورد |
| ۴ | صفحات فروشگاه و اتصال لندینگ |

## Global Constraints

- همه‌ی قیدهای برنامه‌های ۱ و ۲ (ریسپانسیو، «هرگز دست نزن» README، بدون راز در گیت، تومان و `parseToman`، پیام فارسی با status، Mongo واقعی در تست، `invalidateStoreCache` بعد از هر نوشتن تنظیمات، بدون وابستگی جدید).
- **ثبت سفارش فقط با ورود** (سند بخش ۹). مهمان سفارش نمی‌دهد.
- **مبلغ‌ها همیشه در سرور حساب می‌شوند** (`priceCart`)؛ مبلغی که مرورگر می‌فرستد نادیده گرفته می‌شود.
- **تخفیف عمده و کد تخفیف جمع نمی‌شوند؛ هرکدام بیشتر باشد**؛ هیچ‌کدام روی هزینه‌ی ارسال اعمال نمی‌شود (سند بخش ۹).
- **هزینه‌ی ارسال ثابتِ هر روش، موقع خرید، جزو مبلغ سفارش** (سند بخش ۸). پس‌کرایه نداریم.
- **بدون شمارش موجودی**؛ فقط `available` محصول/گونه (سند بخش ۷).
- **روش‌های پرداخت:** `online` (درگاه)، `wallet`، `cod` (فقط روش‌های ارسالی که `codAllowed` دارند: پیک تهران و حضوری). کارت‌به‌کارت پرودید منتقل نمی‌شود.
- **پرداخت فقط با verify سمت سرور** و با مبلغی که خود سرور هنگام ساخت تراکنش ذخیره کرده؛ هر تغییر وضعیت پرداخت شرطی/اتمی (رفتار پرودید، عیناً).
- **کیف پول فقط با `creditWallet`/`debitWallet`** (atomic `$inc`، برداشت شرطی، ردیف دفتر، کلید `dedupe`).
- پیامک‌ها «آتش و فراموش» (`fire`): شکست پیامک هیچ‌وقت سفارش یا پرداخت را خراب نمی‌کند.
- برای هر route مشتری: نشست از `getAuthSession()`؛ بدون نشست → ۴۰۱ «ابتدا وارد حساب شوید».

## Review Focus

1. **دستکاری قیمت از مرورگر** (فرستادن `price`، `total`، `discount` یا `shippingFee` دلخواه، یا `qty: 0`، `-1`، `1e9`، `2.5`) → نادیده/رد؛ مبلغ از سرور. (تست در تسک ۲ و ۷)
2. **پرداخت تکراری/هم‌زمان** (دو بازگشت درگاه، رفرش صفحه‌ی بازگشت، دو تلاش پرداخت که هر دو موفق شوند) → سفارش یک‌بار پرداخت‌شده، پرداخت دوم یک‌بار به کیف پول برمی‌گردد. (تست در تسک ۸ — تست‌های منتقل‌شده‌ی پرودید)
3. **کیف پول هم‌زمان** (دو سفارش هم‌زمان که هر کدام کل موجودی را برمی‌دارد) → فقط یکی؛ موجودی هیچ‌وقت منفی نمی‌شود. (تست در تسک ۵ و ۷)
4. **روش ارسال/استان ناسازگار** (پیک تهران برای مشهد، پرداخت در محل با پست، روش غیرفعال) → رد با پیام روشن. (تست در تسک ۳ و ۷)
5. **لغو بعد از پرداخت** (مشتری یا ادمین) → سهم کیف پول و مبلغ پرداخت‌شده دقیقاً یک‌بار به کیف پول؛ کد تخفیف آزاد می‌شود. (تست در تسک ۹)

---

## نقشه‌ی فایل‌ها

```
lib/sales/
  provinces.ts        ← ۳۱ استان (تسک ۱)
  order-types.ts      ← وضعیت‌ها، روش پرداخت، PublicOrder، برچسب‌های فارسی، انتقال‌های مجاز (تسک ۱)
  shipping.ts         ← روش‌های ارسال در تنظیمات + انتخاب برای استان (تسک ۳)
  pricing.ts          ← priceCart خالص (تسک ۲)
  coupon.ts / coupon-server.ts   ← (تسک ۴)
  wallet.ts / wallet-server.ts   ← (تسک ۵)
  orders.ts           ← createOrder، listOrdersForUser، findOrder، cancelOrderByCustomer (تسک ۷)
  payments.ts         ← start/finalize/recheck برای سفارش (تسک ۸)
  lifecycle.ts        ← advanceOrder، setTracking، adminCancel، refund، cashback (تسک ۹)
  requests.ts         ← درخواست عمده و درخواست قطعه (تسک ۱۰)
lib/aqayepardakht.ts, lib/zarinpal.ts, lib/payment-log.ts   ← منتقل (تسک ۶)
lib/sms.ts            ← پترن‌های تازه (تسک ۱۱)
models/ Order.ts, Coupon.ts, CouponRedemption.ts, Wallet.ts (WalletTxn، WalletTopup), PartRequest.ts
models/User.ts        ← + addresses
app/api/ orders/, orders/[no]/, orders/[no]/cancel, orders/[no]/recheck, payments/aqayepardakht/callback,
         payments/zarinpal/callback, payments/start, wallet/, wallet/topup, coupons/, shipping/,
         me/, me/addresses/, me/wholesale/, part-requests/   (تسک ۷ تا ۱۰)
tests/ pricing, shipping, coupon, wallet, orders, payment (منتقل), lifecycle, requests, api-auth
tests/helpers/mock-gateway.ts  ← منتقل
```

---

### Task 1: نوع‌ها، استان‌ها و مدل‌های فروش

**Files:** Create `lib/sales/provinces.ts`، `lib/sales/order-types.ts`، `models/Order.ts`، `models/Coupon.ts`، `models/CouponRedemption.ts`، `models/Wallet.ts`، `models/PartRequest.ts`، `tests/order-types.test.ts`؛ Modify `models/User.ts`

**Interfaces — Produces:**
- `IRAN_PROVINCES: readonly string[]` — ۳۱ استان به نام رسمی فارسی (تهران، اصفهان، …)؛ `isProvince(v): v is string`.
- `OrderStatus = "pending" | "confirmed" | "packing" | "shipped" | "delivered" | "cancelled"`؛ `ORDER_STATUS_LABEL` = در انتظار تأیید، تأیید شد، در حال بسته‌بندی، ارسال شد، تحویل شد، لغو شد.
- `PayMethod = "online" | "wallet" | "cod"`؛ `PayStatus = "unpaid" | "paid" | "failed"`؛ برچسب‌های فارسی.
- `NEXT_STATUS: Record<OrderStatus, OrderStatus[]>` = pending→[confirmed, cancelled]، confirmed→[packing, cancelled]، packing→[shipped, cancelled]، shipped→[delivered, cancelled]، delivered→[]، cancelled→[]؛ `canMoveTo(from, to): boolean`.
- `interface OrderAddress { province: string; city: string; address: string; postalCode: string; recipientName: string; recipientPhone: string }`
- `interface OrderItem { productId: string; variantId: string; sku: string; name: string; unitLabel: string; qty: number; unitPrice: number; lineTotal: number }`
- `interface OrderDiscount { kind: "wholesale" | "coupon"; code: string; percent: number; amount: number }`
- `interface PublicOrder { orderNo; status; statusLabel; paymentMethod; paymentStatus; items: OrderItem[]; subtotal; discount: OrderDiscount | null; shippingMethod: { id; label; eta }; shippingFee; total; walletUsed; due; address: OrderAddress; customer: { name; phone }; trackingCode; carrier; notes; createdAt; statusHistory: { status; at; by }[]; viewToken?: string; payPending: boolean }`
- مدل `Order`: فیلدهای بالا + `userId`، `viewToken`، `gateway`، `gatewayTransId`، `payAttempts` (عین پرودید)، `payRef`، `payVerifiedAt`، `refundedToWallet`، `cashback`، ایندکس‌های پرودید. `orderNo` = `"N" + (100000 + counter)`؛ از `Counter` موجود.
- `User` + `addresses: { id; label; province; city; address; postalCode; recipientName; recipientPhone }[]` (حداکثر ۵) و `birthDate` اضافه **نمی‌شود** (کد تخفیف تولد نداریم).
- `Coupon`/`CouponRedemption`/`WalletTxn`/`WalletTopup`: عین پرودید؛ `Coupon.kind` فقط `"public" | "loyalty" | "personal"`.
- `PartRequest`: `{ no: string ("R"+counter); userId; name; phone; machine: string (≤۸۰); description (≤۱۰۰۰); images: string[] (مدیای kind «requests»، حداکثر ۳); status: "new" | "answered" | "closed"; answer: string; answeredBy; createdAt }`. `MediaKind` به `"requests"` گسترش می‌یابد با `MEDIA_KIND_ACTION.requests = "part-requests"`.

- [ ] Step 1: تست `canMoveTo` (هر جفت جدول)، `isProvince("تهران")` و رد «تهرون»، `ORDER_STATUS_LABEL` کامل.
- [ ] Step 2: FAIL → Step 3: پیاده‌سازی → Step 4: PASS (`npm test && npx tsc --noEmit`) → Step 5: Commit `feat: sales types, provinces and models`

---

### Task 2: محاسبه‌ی قیمت (`priceCart`)

**Files:** Create `lib/sales/pricing.ts`، `tests/pricing.test.ts`

**Interfaces — Produces:**
- `interface CartLine { productId: string; variantId?: string; qty: number }`
- `interface PricingProduct { id; sku; name; unitLabel; price: number | null; available: boolean; variants: { id; sku; label; price: number | null; available: boolean }[] }`
- `interface PriceInput { lines: CartLine[]; products: Map<string, PricingProduct>; wholesalePercent: number; coupon: { code: string; percent: number } | null; shippingFee: number; freeShippingOver: number; minOrder: number }`
- `interface PriceResult { items: OrderItem[]; subtotal; discount: OrderDiscount | null; couponApplied: boolean; shippingFee; total }`
- `priceCart(input: PriceInput): PriceResult` — **خالص** (بدون دیتابیس). قواعد:
  - هر سطر: محصول باید وجود داشته باشد («محصول پیدا نشد»)؛ اگر گونه دارد، `variantId` لازم و باید وجود داشته باشد؛ ناموجود → «X موجود نیست»؛ قیمت `null` → «قیمت X روی تماس است؛ برای سفارش تماس بگیرید»؛ `qty` عدد صحیح ۱..۹۹۹؛ حداکثر ۱۰۰ سطر؛ سطرهای تکراریِ یک محصول/گونه با هم جمع می‌شوند.
  - `unitPrice` از قیمت گونه یا محصول؛ `lineTotal = unitPrice × qty`؛ `subtotal = Σ`.
  - `wholesaleAmount = floor(subtotal × percent / 100)`؛ `couponAmount = floor(subtotal × coupon.percent / 100)`؛ بزرگ‌تر اعمال می‌شود (تساوی → عمده، و `couponApplied: false`).
  - `afterDiscount < minOrder` → «حداقل مبلغ سفارش N تومان است».
  - `freeShippingOver > 0 && afterDiscount >= freeShippingOver` → `shippingFee = 0`.
  - `total = afterDiscount + shippingFee`.
  - خطاها `AdminError(…, 400)` (همان کلاس؛ برای مشتری هم پیام فارسی است).

- [ ] Step 1: تست — دست‌کم: ۲ × ۱۲۰٬۰۰۰ = ۲۴۰٬۰۰۰؛ عمده ۱۰٪ و کد ۵٪ → عمده ۲۴٬۰۰۰ و `couponApplied: false`؛ عمده ۵٪ و کد ۱۰٪ → کد؛ تخفیف روی هزینه‌ی ارسال نیست؛ ارسال رایگان از آستانه؛ `qty` ۰، ‎-۱، ۲.۵، ۱۰۰۰ → ۴۰۰؛ قیمت null → ۴۰۰ با «روی تماس»؛ گونه‌دار بدون variantId → ۴۰۰؛ ناموجود → ۴۰۰؛ سطر تکراری جمع شود؛ فیلدهای اضافه در سطر (`price: 1`) اثری ندارند.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: server-side cart pricing with wholesale vs coupon rule`

---

### Task 3: روش‌های ارسال

**Files:** Create `lib/sales/shipping.ts`، `tests/shipping.test.ts`؛ Modify `lib/store-settings.ts`، `models/Settings.ts` (فیلد Mixed `shipping` — **در schema اعلام شود**)

**Interfaces — Produces:**
- `interface ShippingMethod { id: string; label: string; enabled: boolean; provinces: "all" | string[]; fee: number; eta: string; codAllowed: boolean; needsAddress: boolean }`
- `interface ShippingSettings { methods: ShippingMethod[]; freeShippingOver: number }`
- پیش‌فرض: `tehran-courier` («پیک تهران»، فقط تهران، ۸۰٬۰۰۰، «همان روز»، COD بله)، `post` («پست پیشتاز»، همه، ۹۰٬۰۰۰، «۲ تا ۴ روز کاری»)، `tipax` («تیپاکس»، همه، ۱۵۰٬۰۰۰، «۱ تا ۲ روز کاری»)، `pickup` («تحویل حضوری از فروشگاه — پاساژ علاءالدین»، همه، ۰، «همان روز»، COD بله، `needsAddress: false`)؛ `freeShippingOver: 0`.
- `shippingOptionsFor(province: string, settings: ShippingSettings): ShippingMethod[]` — فقط فعال‌ها و مجاز برای استان.
- `resolveShipping(methodId, province, settings): ShippingMethod` — نامعتبر/غیرفعال → «روش ارسال انتخاب‌شده در دسترس نیست»؛ استان نامجاز → ««پیک تهران» به استان X ارسال نمی‌کند».
- `saveShippingSettings(raw): ShippingSettings` (برای پنل ۳ب، اینجا با تست): `id` با `slugify`، `label` لازم ≤۶۰، `fee` با `parseToman` ≥۰، `provinces` فقط از `IRAN_PROVINCES`، حداقل یک روش فعال.

- [ ] Step 1: تست — گزینه‌ها برای «تهران» ۴ و برای «خراسان رضوی» ۳ (بدون پیک)؛ `resolveShipping("tehran-courier","فارس")` → ۴۰۰ با نام استان؛ روش غیرفعال → ۴۰۰؛ `saveShippingSettings` با همه غیرفعال → ۴۰۰؛ fee «۸۰.۰۰۰» → ۸۰۰۰۰؛ استان «تهرون» → ۴۰۰.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: nationwide shipping methods`

---

### Task 4: کد تخفیف

**Files:** Create `lib/sales/coupon.ts`، `lib/sales/coupon-server.ts`، `tests/coupon.test.ts`

**Interfaces — Produces:** منتقل از `lib/coupon.ts` و `lib/coupon-server.ts` پرودید با این تفاوت‌ها: نوع‌ها فقط `public`، `loyalty` (پس از N سفارش تحویل‌شده)، `personal` (برای یک شماره؛ از «شناخت مشتری» در ۳ب)؛ تولد حذف. توابع: `normalizeCouponCode`، `listAllCoupons`، `parseCouponInput`، `createCoupon(input)`، `updateCoupon(code, input)`، `deleteCoupon(code)`، `listOffersFor({ phone, userId })`، `previewCoupon(code, ctx)`، `validateCouponForOrder(code, ctx) → { code; percent }`، `recordCouponRedemption({ code, phone, orderNo })` (اتمی؛ سقف استفاده‌ی کل و هر شماره)، `releaseCouponForOrder(orderNo)`. خطاها `AdminError`.

- [ ] Step 1: تست‌های منتقل از رفتار پرودید + : کد منقضی → ۴۰۰؛ سقف استفاده‌ی هر شماره ۱ و دو redemption هم‌زمان → یکی موفق؛ `personal` برای شماره‌ی دیگر → ۴۰۰؛ `loyalty` با ۲ سفارش تحویل‌شده و حداقل ۳ → ۴۰۰؛ `release` استفاده را برمی‌گرداند.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: coupons (public, loyalty, personal)`

---

### Task 5: کیف پول

**Files:** Create `lib/sales/wallet.ts`، `lib/sales/wallet-server.ts`، `tests/wallet.test.ts`؛ Modify `lib/store-settings.ts` + `models/Settings.ts` (Mixed `wallet`)

**Interfaces — Produces:** منتقل از پرودید (`creditWallet`، `debitWallet`، `getBalance`، `listWalletTxns`، `getWalletSummary`، `ensureUserByPhone`، `startTopup`، `finalizeTopup`، `listTopups`، `adminAdjustWallet`، `walletOverview`، `walletReconcile`، `WalletSettings` با `enabled`، `cashbackPercent`، `minTopup`، `maxTopup`، `maxBalance`). تفاوت: پیامک‌ها از `lib/sms.ts` نوراکو؛ `WalletTxnType` بدون `salad`.

- [ ] Step 1: تست — ۲۰ برداشت هم‌زمان ۱۰٬۰۰۰ از موجودی ۵۰٬۰۰۰ → دقیقاً ۵ موفق و موجودی ۰؛ `dedupe` تکراری → `duplicate: true` بدون تغییر موجودی؛ `adminAdjustWallet` منفی بیش از موجودی → ۴۰۰؛ دفتر و موجودی با `walletReconcile` می‌خوانند.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: customer wallet with atomic ledger`

---

### Task 6: درگاه‌ها

**Files:** Create `lib/aqayepardakht.ts`، `lib/zarinpal.ts`، `lib/payment-log.ts`، `tests/helpers/mock-gateway.ts`، `tests/gateway.test.ts`

**Interfaces — Produces:** منتقل **بدون تغییر رفتار** از پرودید (کلاینت v2 آقای پرداخت با `create`/`verify`/`parseAqpCallback`/sandbox امن/timeout/خطاهای فارسی؛ ZarinPal پشتیبان؛ `activeGateway()`؛ لاگ بدون شماره و پین). فقط متن‌های «پرودید» → «نوراکو».

- [ ] Step 1: تست‌های بخش کلاینتِ `tests/payment.test.ts` پرودید (create موفق، verify با مبلغ اشتباه، 502، timeout، sandbox نادیده در production).
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: payment gateway clients and mock gateway`

---

### Task 7: ثبت سفارش و APIهای مشتری برای سفارش

**Files:** Create `lib/sales/orders.ts`، `app/api/orders/route.ts` (POST ثبت، GET سفارش‌های من)، `app/api/orders/[no]/route.ts` (GET با نشست صاحب یا `?t=viewToken`)، `app/api/orders/[no]/cancel/route.ts`، `app/api/shipping/route.ts` (GET `?province=` → گزینه‌ها)، `app/api/coupons/route.ts` (GET پیشنهادها، POST پیش‌نمایش)، `tests/orders.test.ts`، `tests/api-auth.test.ts`

**Interfaces — Produces:**
- `interface CreateOrderInput { lines: CartLine[]; address: OrderAddress | { savedAddressId: string }; shippingMethod: string; pay: PayMethod; useWallet?: boolean; couponCode?: string; notes?: string }`
- `createOrder(input, user: { id; phone }) → PublicOrder` — ترتیب (مثل پرودید، با تفاوت‌ها): مسدود → ۴۰۳؛ حالت تعمیر → ۴۰۰؛ آدرس معتبر (استان از فهرست، کد پستی ۱۰ رقم با ارقام فارسی قبول، موبایل گیرنده با `normalizePhone`) مگر روش `needsAddress: false`؛ `resolveShipping`؛ `pay: "cod"` فقط با `codAllowed`؛ `pay: "online"` فقط با `features.onlinePay`؛ کد تخفیف با `validateCouponForOrder`؛ قیمت با `priceCart` (محصولات زنده از Mongo، `wholesalePercent` از کاربرِ `customerType: "wholesale"`)؛ سقف ۵ سفارش در ساعت برای هر شماره → ۴۲۹؛ سهم کیف پول؛ ثبت با `statusHistory: [{ status: "pending", at, by: "customer" }]`؛ redemption کد فقط اگر `couponApplied`؛ برداشت کیف پول (شکست → حذف سفارش و آزادکردن کد، مثل پرودید)؛ آدرس جدید (اگر `saveAddress`) به `User.addresses`؛ پیامک «سفارش ثبت شد» به مشتری و «سفارش تازه» به مالک‌ها.
- `listOrdersForUser(userId) → PublicOrder[]`، `findOrderForViewer(orderNo, { user?, token? }) → PublicOrder` (۴۰۴ برای غیرصاحب، نه ۴۰۳، تا وجود سفارش لو نرود)، `cancelOrderByCustomer(orderNo, user)` — فقط `pending` و `paymentStatus !== "paid"` (وگرنه «سفارش پرداخت‌شده را از پنل پشتیبانی لغو کنید»)؛ سهم کیف پول برمی‌گردد، کد آزاد می‌شود.
- routeها: همه بدون نشست → ۴۰۱؛ ورودی خراب → ۴۰۰.

- [ ] Step 1: تست — ثبت موفق با پست به «اصفهان» و `total = subtotal + 90000`؛ `price`/`total` فرستاده‌شده نادیده؛ مشتری عمده ۱۰٪ با کد ۵٪ → `discount.kind === "wholesale"` و کد مصرف نشده؛ COD با پست → ۴۰۰؛ پیک تهران به «فارس» → ۴۰۰؛ ۶ سفارش در ساعت → ۴۲۹؛ کیف پول کامل → `paymentMethod: "wallet"`، `paid`؛ دو سفارش هم‌زمان با کیف پول کافی برای یکی → یکی موفق، دیگری ۴۰۰ و بدون سفارش یتیم؛ سفارش دیگری با `findOrderForViewer` → ۴۰۴؛ با `viewToken` درست → دیده می‌شود؛ لغو مشتری سفارش pending با کیف پول → موجودی برمی‌گردد؛ همه‌ی routeها بدون نشست ۴۰۱ (`tests/api-auth.test.ts` با صدا زدن مستقیم handlerها).
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: order placement and customer order APIs`

---

### Task 8: پرداخت آنلاین سفارش

**Files:** Create `lib/sales/payments.ts`، `app/api/payments/start/route.ts` (POST `{ orderNo }` → `{ paymentUrl }`)، `app/api/payments/aqayepardakht/callback/route.ts` (GET/POST)، `app/api/payments/zarinpal/callback/route.ts`، `app/api/orders/[no]/recheck/route.ts`، `tests/payment.test.ts` (منتقل)

**Interfaces — Produces:** منتقل از پرودید: `startOnlinePaymentForOrder(orderNo, user, appUrl)`، `finalizeAqayepardakhtOrder`، `finalizeZarinpalCallback`، `recheckOrderPayment`، `settleAqpAttempt` (داخلی)، برگشت پرداخت تکراری به کیف پول. callback بعد از تسویه به `/account/orders/<no>?pay=ok|failed|pending` ریدایرکت می‌کند (صفحه در برنامه‌ی ۴). ریدایرکت فقط به مسیر داخلی ساخته‌شده از `orderNo`، نه از پارامتر درگاه.

- [ ] Step 1: تست‌های `tests/payment.test.ts` پرودید را منتقل و به مدل سفارش نوراکو تطبیق بده (همه‌ی سناریوها: موفق، رفرش، دو بازگشت هم‌زمان، دو تلاش هر دو پرداخت‌شده → یکی به کیف پول، verify با خطای شبکه → pending، recheck، sandbox در production). + شارژ کیف پول از درگاه.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: online payment for orders and wallet top-ups`

---

### Task 9: چرخه‌ی وضعیت سفارش (برای پنل ۳ب)

**Files:** Create `lib/sales/lifecycle.ts`، `tests/lifecycle.test.ts`

**Interfaces — Produces:**
- `advanceOrder(orderNo, to: OrderStatus, actor: { phone; name }, opts?: { trackingCode?: string; carrier?: string }) → PublicOrder` — فقط طبق `canMoveTo`؛ `shipped` برای روش‌های `needsAddress` کد رهگیری لازم دارد («کد رهگیری مرسوله را وارد کنید»)؛ `delivered` برای `cod` → `paymentStatus: "paid"`؛ `delivered` → `grantCashback` (اگر `wallet.cashbackPercent > 0`)؛ هر انتقال به `statusHistory` با `by: actor.name || actor.phone`؛ تغییر هم‌زمانِ وضعیت با شرط روی وضعیت فعلی (دو کلیک هم‌زمان → یکی موفق، دیگری ۴۰۹ «وضعیت سفارش همین الان عوض شد»).
- `setTracking(orderNo, trackingCode, carrier)` — فقط در `shipped`.
- `adminCancelOrder(orderNo, actor, { refundPaid: boolean })` → لغو + `refundCancelledOrderToWallet` (منتقل) + `releaseCouponForOrder`.
- پیامک هر انتقال با پترن خودش؛ `shipped` با کد رهگیری.

- [ ] Step 1: تست — انتقال نامجاز (pending→shipped) → ۴۰۰؛ shipped بدون کد با پست → ۴۰۰، با حضوری → OK؛ delivered با cod → paid؛ cashback ۲٪ به کیف پول یک‌بار (دوبار صدا زدن → یک‌بار)؛ لغو سفارش پرداخت‌شده‌ی آنلاین با `refundPaid` → کل مبلغ یک‌بار به کیف پول (دو لغو هم‌زمان → یک‌بار)؛ کد تخفیف آزاد؛ دو `advanceOrder` هم‌زمان → یکی ۴۰۹.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: order lifecycle with tracking, refunds and cashback`

---

### Task 10: حساب مشتری، درخواست عمده و درخواست قطعه

**Files:** Create `lib/sales/requests.ts`، `lib/sales/profile.ts`، `app/api/me/route.ts` (GET/PATCH نام)، `app/api/me/addresses/route.ts` (GET/POST/DELETE)، `app/api/me/wholesale/route.ts` (POST درخواست)، `app/api/wallet/route.ts` (GET خلاصه)، `app/api/wallet/topup/route.ts` (POST)، `app/api/part-requests/route.ts` (POST، GET درخواست‌های من)، `app/api/media/upload/route.ts` (آپلود مشتری فقط kind «requests»)، `tests/requests.test.ts`

**Interfaces — Produces:**
- `requestWholesale(user, { shopName, city, note })` — `wholesaleRequest.status = "pending"`؛ دوباره در حالت pending → ۴۰۹؛ مشتری عمده‌ی فعلی → ۴۰۰. `decideWholesale(phone, { approve: boolean; percent?: number; reason?: string }, actor)` (برای ۳ب): تأیید → `customerType: "wholesale"`، درصد ۱..۵۰؛ رد → `rejected`؛ پیامک.
- `createPartRequest(user, { machine, description, images })` — حداکثر ۳ درخواست باز برای هر کاربر («درخواست‌های قبلی‌تان هنوز در حال بررسی‌اند»)، ۱۰ در روز؛ `answerPartRequest(no, answer, actor)` و `closePartRequest(no, actor)` (برای ۳ب)؛ پیامک پاسخ.
- آدرس‌ها: حداکثر ۵؛ اعتبارسنجی مثل آدرس سفارش.
- آپلود مشتری: فقط با نشست، فقط kind «requests»، همان بررسی بایت‌ها و ۲ مگابایت؛ ۲۰ آپلود در ساعت برای هر کاربر.

- [ ] Step 1: تست — درخواست عمده‌ی تکراری ۴۰۹؛ تأیید با ۶۰٪ → ۴۰۰؛ تأیید ۱۰٪ → سفارش بعدی تخفیف عمده دارد؛ چهارمین درخواست قطعه‌ی باز → ۴۰۰؛ ششمین آدرس → ۴۰۰؛ آپلود مشتری با kind «products» → ۴۰۳.
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: customer account, wholesale and part requests`

---

### Task 11: پیامک‌ها

**Files:** Modify `lib/sms.ts`، `.env.example`، `tests/sms.test.ts`

**Interfaces — Produces:** `SmsPattern` = `otp`، `orderPlaced`، `ownerNewOrder`، `orderConfirmed`، `orderPacking`، `orderShipped` (با `{tracking}`, `{carrier}`)، `orderDelivered`، `orderCancelled`، `payPaid`، `payFailed`، `walletCredit`، `walletDebit`، `wholesaleApproved` (با `{percent}`)، `wholesaleRejected`، `partRequestAnswered`، `winback`، `restock`؛ هرکدام متغیر env `IPPANEL_PATTERN_<SNAKE>`. `notify(pattern, phone, params)` = `fire(...)` (شکست فقط لاگ). پترن تنظیم‌نشده → فقط هشدار لاگ، بدون خطا.

- [ ] Step 1: تست — بدون IPPanel همه‌ی `notify`ها بی‌خطا برمی‌گردند؛ با پیکربندی و `IPPANEL_BASE_URL` به یک سرور ساختگی محلی، `orderShipped` پارامتر `tracking` را می‌فرستد؛ شکست سرور پیامک سفارش را خراب نمی‌کند (از طریق `advanceOrder`).
- [ ] Step 2: FAIL → Step 3 → Step 4: PASS → Step 5: Commit `feat: sms patterns for orders, wallet and requests`

---

### Task 12: مستندات و راستی‌آزمایی

**Files:** Modify `README.md` (بخش «فروش»: جریان سفارش، قاعده‌ی تخفیف، روش‌های ارسال، پرداخت و sandbox، کیف پول، متغیرهای env درگاه و پیامک، «هرگز دست نزن»: verify سمت سرور، `priceCart` تنها منبع مبلغ، کیف پول فقط با credit/debit)، `.env.example` (متغیرهای درگاه)، `CLAUDE.md`

- [ ] Step 1: `npx tsc --noEmit && npm run build && npm test && npm run test:e2e` — همه سبز (e2e فقط بی‌تغییر ماندن سایت و پنل را تأیید می‌کند).
- [ ] Step 2: Commit و push: `docs: sales engine`

---

## خارج از این برنامه (عمداً)

- همه‌ی صفحه‌ها: پنل فروش در ۳ب، صفحات مشتری در ۴.
- کارت‌به‌کارت، کد تخفیف تولد، شمارش موجودی (سند).
- واتس‌اپ پرودید (سند بخش ۹: اطلاع با پیامک و پنل).
