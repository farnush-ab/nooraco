# نوراکو — برنامه‌ی ۳ب از ۴: صفحه‌های فروش در پنل Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** همه‌ی بخش‌های فروش پنل (سفارش‌ها، پرداخت‌ها، کیف پول، تخفیف‌ها، ارسال، مشتریان و عمده، درخواست قطعه، شناخت مشتری، گزارش‌ها، هشدارهای داشبورد) روی موتور برنامه‌ی ۳الف ساخته شوند، کامل روی گوشی.

**Architecture:** موتور فروش آماده است (`lib/sales/*`). این برنامه فقط لایه‌ی پنل را اضافه می‌کند: منطق خواندنی/فهرست در `lib/admin/<بخش>.ts`، routeهای نازک با `adminRead`/`adminWrite`، و Viewها با کیت `components/admin/ui/` به الگوی `ProductsView` (جستجو + فیلتر + صفحه‌بندی سمت سرور + Sheet جزئیات). **سبک:** هر تسک یک تست منطق کوتاه روی Mongo واقعی برای فهرست/محاسبه‌ها، و یک جریان در `ADMIN_PAGES`؛ بازنویسی موتور ۳الف نداریم.

**Tech Stack:** همان. بدون وابستگی جدید (نمودار با SVG دست‌ساز، مثل `RevenueChart` پرودید).

**Spec:** `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md` (بخش ۶، ۸، ۹، ۱۱ فاز ۳). مرجع رابط: `/home/user/farnush-ab/prodid/components/admin/*` (فقط خواندنی).

## Global Constraints

- همه‌ی قیدهای قبلی (ریسپانسیو ۳۹۰ و ۱۲۸۰، کیت پنل، نقش‌ها با `ROLE_SECTIONS`/`canMutate`، پیام فارسی، Mongo واقعی، بدون راز در گیت).
- هر بخش تازه: View در `sections.ts` + جریان در `ADMIN_PAGES`. بخش بدون View در منو نمی‌آید.
- سفارش و مشتری ممکن است هزاران باشند: فهرست‌ها صفحه‌بندی سمت سرور دارند (مثل محصولات)، نه در state.
- بازخورد کاربر: «خیلی سخت نگیر؛ شاید درگاه نوراکو زرین‌پال باشد». درگاه اصلی قابل انتخاب می‌شود و ادمین می‌تواند سفارش را دستی «پرداخت‌شده» کند.

---

### Task 1: درگاه قابل انتخاب + عملیات سفارش در پنل

**Files:** Modify `lib/gateway.ts`، `lib/sales/wallet-server.ts`، `app/api/payments/zarinpal/callback/route.ts`، `.env.example`؛ Create `lib/admin/orders.ts`، `app/api/admin/orders/route.ts`، `app/api/admin/orders/[no]/route.ts`، `tests/orders-admin.test.ts`

- `PAYMENT_GATEWAY=auto|zarinpal|aqayepardakht` (پیش‌فرض auto = همان ترتیب فعلی). شارژ کیف پول با درگاه فعال (زرین‌پال هم؛ بازگشتش با `invoiceId`=`W…` از همان callback زرین‌پال).
- `listOrders({ q, status, pay, page, pageSize }) → { items: AdminOrder[]; total; page; pageSize; counts: Record<OrderStatus|"unpaid", number> }` — `q` روی شماره‌ی سفارش، موبایل، نام. `AdminOrder` = `PublicOrder` + `history` با نام واقعی کارمند + `payAttempts` خلاصه.
- `adminOrderAction(no, { action, ... }, actor)`: `advance` (به وضعیت بعدی؛ برای ارسال `trackingCode`/`carrier`)، `tracking`، `cancel` (`refundPaid`)، `markPaid` (با `note`، برای کارت‌به‌کارت یا دریافت حضوری؛ فقط وقتی پرداخت نشده)، `recheck`. نقش: `orders` برای همه، `orders.cancel` برای لغو.
- [ ] تست: جستجوی موبایل/شماره، فیلتر وضعیت، شمارش‌ها؛ `markPaid` سفارش آنلاین پرداخت‌نشده را قابل تأیید می‌کند؛ پشتیبانی لغو نمی‌تواند (۴۰۳ از route)؛ `PAYMENT_GATEWAY=zarinpal` → `activeGateway()` زرین‌پال.
- [ ] Commit `feat: admin order actions and selectable gateway`

### Task 2: صفحه‌ی سفارش‌ها

**Files:** Create `components/admin/OrdersView.tsx`، `components/admin/OrderSheet.tsx`؛ Modify `sections.ts`، `tests/e2e/admin.e2e.ts` (+ seed سفارش تست در harness)

- نوار وضعیت‌ها با شمارش (همه، در انتظار، پرداخت‌نشده، تأیید، بسته‌بندی، ارسال، تحویل، لغو)، جستجو، صفحه‌بندی؛ DataList (موبایل کارت).
- Sheet سفارش: اقلام، مبلغ‌ها (کالا، تخفیف، ارسال، کیف پول، قابل پرداخت)، آدرس با دکمه‌ی کپی، پرداخت و تلاش‌ها، تاریخچه؛ دکمه‌ی مرحله‌ی بعد (ارسال → فیلد کد رهگیری)، «پرداخت شد»، «بررسی دوباره‌ی پرداخت»، «لغو» با ConfirmDialog و گزینه‌ی «مبلغ پرداخت‌شده به کیف پول برگردد».
- [ ] e2e `s=orders`: سفارش تست دیده می‌شود، تأیید → بسته‌بندی → ارسال با کد رهگیری، بدون خطای کنسول در ۳۹۰/۱۲۸۰.
- [ ] Commit `feat: orders view`

### Task 3: پرداخت‌ها و کیف پول

**Files:** Create `lib/admin/payments.ts`، `components/admin/PaymentsView.tsx`، `components/admin/WalletView.tsx`، routeهای `app/api/admin/payments/route.ts`، `app/api/admin/wallet/route.ts`، `app/api/admin/wallet/topups/[id]/route.ts`، `tests/payments-admin.test.ts`

- پرداخت‌ها: فهرست تلاش‌های درگاه (سفارش و شارژ) با وضعیت، مبلغ، آزمایشی/واقعی؛ «بررسی دوباره» برای در انتظار.
- کیف پول: جمع بدهی فروشگاه و تعداد دارندگان، گردش ۳۰ روز، تراکنش‌های اخیر، فرم افزایش/کسر دستی (`adminAdjustWallet`)، تطبیق دفتر یک شماره (`walletReconcile`)، و تنظیمات کیف پول (فعال، حداقل شارژ، سقف موجودی، اعتبار هدیه٪ و سقفش) — `saveWalletSettings`.
- [ ] تست: فهرست پرداخت‌ها شامل تلاش سفارش و شارژ؛ `saveWalletSettings` اعتبار هدیه‌ی ۵۰ → ۴۰۰.
- [ ] e2e `s=payments`، `s=wallet` (افزایش دستی موجودی دیده می‌شود).
- [ ] Commit `feat: payments and wallet views`

### Task 4: تخفیف‌ها و ارسال

**Files:** Create `components/admin/CouponsView.tsx`، `components/admin/ShippingView.tsx`، routeهای `app/api/admin/coupons/route.ts`، `app/api/admin/coupons/[code]/route.ts`، `app/api/admin/shipping/route.ts`

- تخفیف‌ها: فهرست، ساخت/ویرایش در Sheet (کد، درصد، نوع، انقضا، حداقل سفارش وفاداری، سقف استفاده، فعال)، حذف با تأیید. منطق همان `coupon-server`.
- ارسال: ویرایش روش‌ها (عنوان، فعال، هزینه با `priceHint`، زمان تحویل، پرداخت در محل، نیاز به آدرس، استان‌ها: «همه» یا انتخاب چندتایی)، افزودن/حذف روش، آستانه‌ی ارسال رایگان. منطق همان `saveShippingSettings`.
- [ ] e2e `s=coupons` (ساخت کد)، `s=shipping` (تغییر هزینه‌ی پست و ذخیره).
- [ ] Commit `feat: coupons and shipping views`

### Task 5: مشتریان، عمده، درخواست قطعه

**Files:** Create `lib/admin/customers.ts`، `components/admin/CustomersView.tsx`، `components/admin/CustomerSheet.tsx`، `components/admin/PartRequestsView.tsx`، routeهای `app/api/admin/customers/route.ts`، `app/api/admin/customers/[phone]/route.ts`، `app/api/admin/part-requests/route.ts`، `app/api/admin/part-requests/[no]/route.ts`، `tests/customers-admin.test.ts`

- `listCustomers({ q, type: "all"|"wholesale"|"pending", page })` با تعداد سفارش و جمع خرید؛ `customerDetail(phone)` (پروفایل، آدرس‌ها، سفارش‌های اخیر، کیف پول، درخواست عمده).
- Sheet مشتری: تأیید/رد عمده با درصد، تغییر درصد، مسدود/آزاد (`blocklist` موجود)، لینک به سفارش‌ها.
- درخواست قطعه: صندوق با فیلتر «جدید/پاسخ‌داده/بسته»، عکس‌ها، پاسخ و بستن (`answerPartRequest`/`closePartRequest`).
- [ ] تست: فیلتر «در انتظار تأیید عمده»؛ جمع خرید فقط سفارش‌های پرداخت‌شده/تحویل‌شده.
- [ ] e2e `s=customers` (تأیید عمده)، `s=part-requests` (پاسخ).
- [ ] Commit `feat: customers, wholesale and part requests views`

### Task 6: شناخت مشتری، گزارش‌ها، داشبورد

**Files:** Create `lib/admin/insights.ts`، `lib/admin/reports.ts`، `components/admin/InsightsView.tsx`، `components/admin/ReportsView.tsx`، `components/admin/BarChart.tsx`، routeهای `app/api/admin/insights/route.ts`، `app/api/admin/insights/nudge/route.ts`، `app/api/admin/reports/route.ts`؛ Modify `DashboardView.tsx`، `lib/admin-state.ts`، `tests/reports-admin.test.ts`

- شناخت مشتری (ساده‌شده از پرودید): بخش‌بندی تازه/فعال/ثابت/در خطر/از دست‌رفته/یک‌باره بر اساس فاصله‌ی سفارش‌ها؛ فهرست «در خطر» با دکمه‌ی «کد تخفیف شخصی + پیامک بازگشت» (`createCoupon` personal + `notify("winback")`).
- گزارش‌ها: فروش ۱۲ ماه شمسی (نمودار میله‌ای SVG)، پرفروش‌ترین کدهای قطعه، فروش به تفکیک برند و استان؛ فقط سفارش‌های پرداخت‌شده و لغونشده.
- داشبورد: کارت‌های امروز (سفارش، فروش) و هشدارها با لینک به بخش: سفارش در انتظار، پرداخت در انتظار بررسی، درخواست قطعه‌ی پاسخ‌نداده، درخواست عمده‌ی منتظر.
- [ ] تست: گزارش ماهانه و تفکیک استان روی چند سفارش ساختگی؛ بخش‌بندی «در خطر».
- [ ] e2e `s=insights`، `s=reports`، داشبورد هشدارها را نشان می‌دهد.
- [ ] Commit `feat: insights, reports and dashboard alerts`

### Task 7: مستندات و راستی‌آزمایی

- [ ] README (بخش‌های فروش پنل، `PAYMENT_GATEWAY`)، `npx tsc --noEmit && npm run build && npm test && npm run test:e2e` سبز، push.

## خارج از این برنامه

صفحات مشتری (سبد، تسویه، حساب، پیگیری) — برنامه‌ی ۴.
