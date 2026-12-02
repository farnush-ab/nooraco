# نوراکو · Nooraco — Website

> مرجع تخصصی قطعات و لوازم چرخ‌های خیاطی صنعتی. سایت تک‌صفحه‌ای (landing) با حسِ
> اداری/پریمیوم، سه‌بعدی و انیمیشن‌دار، راست‌به‌چپ (RTL / فارسی).

این فایل راهنمای کامل پروژه است — برای توسعه‌دهنده یا **AI بعدی** که می‌خواهد روی آن کار کند.
قبل از هر تغییری، بخش **«هرگز دست نزن»** را بخوان.

---

## ۱) این پروژه چیست و چطور ساخته شد (How it was built)

- یک بازطراحیِ کامل از سایت نوراکو، تک‌صفحه‌ای (`app/page.tsx`)، متشکل از چند بخشِ مستقل.
- کل پالت رنگی و لوگو از **برندبوک** گرفته شده (navy → grey) و عمداً دست‌نخورده مانده.
- هیرو (hero) چند بار بر اساس بازخورد کارفرما عوض شده و الان یک «still-life استودیویی»
  است: ویدیو/عکسِ واقعیِ ابزار خیاطی + وردمارک **شیشه‌ایِ** `NOORACO`.
- بخش «بر اساس چرخِ شما» با هاور، **نقشه‌ی فنیِ** همان چرخ خیاطی را می‌کشد.
- همه‌چیز با مرورگرِ headless روی دسکتاپ (۱۴۴۰px) و موبایل (۳۹۰px) تست شده.
- استقرار روی **Vercel**؛ هر push به برنچِ متصل، یک preview و هر merge به `main`
  نسخه‌ی production را خودکار آپدیت می‌کند.

## ۲) با چه چیزی ساخته شده (Built with)

| ابزار | نسخه | نقش |
| --- | --- | --- |
| **Next.js** (App Router) | ^14.2 | فریم‌ورک، SSR/Static |
| **React** | ^18.3 | UI |
| **TypeScript** | ^5.6 | تایپ |
| **Tailwind CSS** | ^3.4 | استایل (+ توکن‌های رنگی برند در `tailwind.config.ts`) |
| **framer-motion** | ^11 | همه‌ی انیمیشن‌ها (reveal، parallax، tilt، marquee، ken-burns) |
| **three** + **@react-three/fiber** + **@react-three/drei** | 0.169 / 8 / 9 | صحنه‌ی سه‌بعدیِ WebGL در هیرو (فقط fallback) |
| **lucide-react** | ^0.46 | آیکون‌ها |

فونت‌ها از Google Fonts در `app/layout.tsx`: **Estedad** (فارسی) + **Instrument Serif**
(serifِ تزئینی) + **Vazirmatn** (fallback فارسی از jsDelivr در `globals.css`).

## ۳) ساختار پروژه

```
app/
  layout.tsx        ← <html dir="rtl" lang="fa">، فونت‌ها، متادیتا
  page.tsx          ← ترتیب بخش‌ها (اینجا بخش اضافه/کم کن)
  globals.css       ← توکن‌ها، کلاس‌های کمکی، افکت‌های CSS (glass، blueprint، grain…)
components/
  Navbar / Hero / Ticker / Manifesto / Bento / Chapters /
  Products / Brands / Stats / Journal / Faq / Contact / Footer
  Logo.tsx          ← لوگوی دایره‌ای از public/logo.png
  three/
    HeroScene.tsx   ← صحنه‌ی سه‌بعدی (قیچی/قرقره/متر) — fallbackِ هیرو
    geometries.ts   ← هندسه‌ی procedural (چرخ‌دنده، سوزن، ماسوره)
  ui/
    Reveal / Magnetic / ScrollProgress / TiltSpot   ← پرایمیتیوهای انیمیشن
public/
  logo.png          ← لوگوی برند (بَج دایره‌ای، گوشه‌ها شفاف)
  hero.png          ← عکسِ هیرو (still-life)
  hero.mp4          ← ویدیوی هیرو (پخشِ اصلی)
tailwind.config.ts  ← پالت رنگی برند (ink.950 … ink.50) + انیمیشن‌ها
```

## ۴) اجرا و دستورها (Instructions)

```bash
npm install        # نصب وابستگی‌ها (three/r3f/drei لازم‌اند)
npm run dev        # حالت توسعه → http://localhost:3000
npm run build      # بیلد production (قبل از هر push باید سبز باشد)
npm start          # اجرای نسخه‌ی build
```

> پیش‌نیاز: Node 18+ . بعد از هر تغییر، حتماً `npm run build` را سبز نگه دار.

## ۵) چطور چیزها را عوض کنی (How to change it)

- **عوض‌کردن ویدیو/عکس/لوگوی هیرو:** فقط فایلِ داخل `public/` را با **همان نام** جایگزین کن
  (`hero.mp4`، `hero.png`، `logo.png`). کد دنبال همین نام‌ها می‌گردد؛ نام را عوض نکن.
- **زنجیره‌ی نمایش هیرو** در `components/Hero.tsx`: اول `hero.mp4` → اگر نبود `hero.png`
  → اگر آن هم نبود صحنه‌ی سه‌بعدی (`three/HeroScene.tsx`). هر سه با overlayِ شیشه‌ای کار می‌کنند.
  - موبایل: `object-contain` + محو لبه‌ها (کل تصویر دیده شود). دسکتاپ: `object-cover` + زومِ آرام.
- **متن‌ها / دکمه‌ها / تگ‌لاین:** داخل همان کامپوننت هر بخش.
- **دسته‌بندی محصولات:** آرایه‌ی `cats` در `components/Bento.tsx` (عنوان، آیکون، تعداد).
  آیکون‌های خطی در تابع `Illus` همان فایل‌اند.
- **بخش چرخ‌ها + نقشه‌ی هاور:** `components/Chapters.tsx` (`chapters` و `MachineBlueprint`).
- **رنگ‌ها:** مقیاس `ink` در `tailwind.config.ts` + متغیرهای `:root` در `globals.css`
  (دقیقاً پالت برند — تغییرش نده مگر برند عوض شود).
- **ترتیب/افزودن/حذف بخش:** `app/page.tsx`.
- **وردمارک شیشه‌ای:** کلاس `.hero-glass` در `globals.css`.

## ۶) هرگز دست نزن (Never touch)

1. **پالت رنگی برند** (hexهای `ink` و `--ink`, `--bg`, `--line`) — عینِ برندبوک‌اند.
2. **`.kicker` و `.eyebrow` داخل `@layer components`** در `globals.css` — اگر از لایه
   بیرون بیایند، روی پس‌زمینه‌ی تیره نوشته‌ی تیره روی تیره می‌شود و **نامرئی** (باگِ کنتراستِ قدیمی).
3. **نام فایل‌های `public/`** (`logo.png`, `hero.png`, `hero.mp4`) — کد به همین نام‌ها وصل است.
   برای جایگزینی، فقط محتوای فایل را عوض کن، نه نامش را.
4. **`HeroScene` باید client-only بماند** — با `dynamic(..., { ssr:false })` import می‌شود؛
   هرگز سمتِ سرور import نکن (WebGL روی سرور کرش می‌کند).
5. **`dir="rtl"` و `lang="fa"`** در `app/layout.tsx` — کل چیدمان RTL است.
6. **زنجیره‌ی fallback هیرو** و منطقِ `compact` (موبایل) را نشکن؛ وگرنه هیرو خالی/بریده می‌شود.

## ۷) نکته‌ها برای AI بعدی (gotchas)

- **assetها را کاربر آپلود می‌کند.** این محیطِ ابری اجازه‌ی **دانلودِ** فایل از CDNهای
  بیرونی (مثل خروجیِ AI) را نمی‌دهد (egress 403). پس عکس/ویدیوی هیرو را کاربر مستقیم در
  ریپو آپلود می‌کند و ما آن را به `public/` منتقل و وصل می‌کنیم.
- **انیمیشن‌های `whileInView`** هنگام اسکرینشات با پرشِ ناگهانی trigger نمی‌شوند؛ برای تست
  بصری باید آرام اسکرول کرد (artifactِ تست است، نه باگ).
- **`prefers-reduced-motion`** همه‌جا رعایت شده (زوم/parallax/tilt خاموش می‌شود).
- **سبک نگه‌دار:** `HeroScene` (three.js) فقط به‌صورت lazy و وقتی عکس/ویدیو نباشد mount می‌شود.
- استقرار: هر push → preview در Vercel؛ merge به `main` → production. چیزی برای کانفیگِ
  جدا لازم نیست (zero-config Next.js).

---

ساخته‌شده با ❤ برای نوراکو. برای تغییرِ بزرگ، اول این فایل را بخوان، بعد `npm run build` بگیر.
