# CLAUDE.md — نوراکو

- اول `README.md` را بخوان، به‌خصوص «هرگز دست نزن» و «معیار تمام شد».
- سند طراحی: `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md`؛ برنامه‌ها: `docs/superpowers/plans/`.
- پنل ادمین و بک‌اند از پروژه‌ی پرودید (`farnush-ab/prodid`، برنچ `claude/sweet-brown-b4zbqc`) منتقل
  می‌شوند. آن ریپو **فقط مرجع خواندنی** است: هیچ‌وقت در آن commit یا push نکن.
- همه‌چیز (سایت و پنل) باید روی گوشی کامل کار کند؛ هر صفحه‌ی جدید را به `tests/e2e/smoke.e2e.ts` اضافه کن.
- دیتابیس را در تست mock نکن؛ `tests/helpers/db.ts` یک MongoDB واقعیِ درون‌حافظه‌ای می‌دهد.
- هیچ مقدار واقعیِ کلید/رمز در گیت نگذار؛ `.env.example` فقط نام متغیرهاست.
