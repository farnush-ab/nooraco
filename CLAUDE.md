# CLAUDE.md — نوراکو

- اول `README.md` را بخوان، به‌خصوص «هرگز دست نزن» و «معیار تمام شد».
- سند طراحی: `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md`؛ برنامه‌ها: `docs/superpowers/plans/`.
- پنل ادمین و بک‌اند از پروژه‌ی پرودید (`farnush-ab/prodid`، برنچ `claude/sweet-brown-b4zbqc`) منتقل
  می‌شوند. آن ریپو **فقط مرجع خواندنی** است: هیچ‌وقت در آن commit یا push نکن.
- همه‌چیز (سایت و پنل) باید روی گوشی کامل کار کند؛ هر صفحه‌ی سایت را به `PAGES` در `tests/e2e/smoke.e2e.ts`
  و هر جریان پنل را به `ADMIN_PAGES` در `tests/e2e/admin.e2e.ts` اضافه کن.
- منطق پنل در `lib/admin/*` (تست‌پذیر روی Mongo واقعی)، routeها نازک با `lib/admin/http.ts`، رابط با کیت
  `components/admin/ui/` (Sheet، DataList، Field، …). کامپوننت تازه برای چیزی که کیت دارد نساز.
- منطق فروش در `lib/sales/*`، routeهای مشتری نازک با `lib/sales/http.ts` (`customerRoute`/`publicRoute`).
  پرداخت فقط با verify سمت سرور؛ مبلغ فقط از `priceCart`؛ کیف پول فقط با `creditWallet`/`debitWallet`.
- دیتابیس را در تست mock نکن؛ `tests/helpers/db.ts` یک MongoDB واقعیِ درون‌حافظه‌ای می‌دهد.
- هیچ مقدار واقعیِ کلید/رمز در گیت نگذار؛ `.env.example` فقط نام متغیرهاست.
