# نوراکو · Nooraco — Website

> مرجع تخصصی قطعات و لوازم چرخ‌های خیاطی صنعتی. لندینگِ سه‌بعدی و انیمیشن‌دار، راست‌به‌چپ
> (RTL / فارسی)، که در حال تبدیل‌شدن به یک **فروشگاه کامل با پنل ادمین** (`/admin`) است.

**نقشه‌ی کار:** سند طراحی `docs/superpowers/specs/2026-12-02-nooraco-shop-admin-design.md` و
برنامه‌ها در `docs/superpowers/plans/`. برنامه‌ی ۱ (پایه: دیتابیس، ورود، اسکلت پنل) و برنامه‌ی ۲
(پنل کاتالوگ و پلتفرم: محصولات + اکسل، دسته‌ها، برندها، مدل‌های چرخ، محتوا، تنظیمات، ورود و OTP،
تیم) انجام شده‌اند؛ برنامه‌های ۳ (پنل فروش) و ۴ (صفحات فروشگاه) بعدی‌اند.

این فایل راهنمای کامل پروژه است — برای توسعه‌دهنده یا **AI بعدی** که می‌خواهد روی آن کار کند.
قبل از هر تغییری، بخش **«هرگز دست نزن»** را بخوان.

---

## ۱) این پروژه چیست و چطور ساخته شد (How it was built)

- یک بازطراحیِ کامل از سایت نوراکو؛ لندینگ (`app/(site)/page.tsx`) متشکل از چند بخشِ مستقل.
- کل پالت رنگی و لوگو از **برندبوک** گرفته شده (navy → grey) و عمداً دست‌نخورده مانده.
- هیرو (hero) چند بار بر اساس بازخورد کارفرما عوض شده و الان یک «still-life استودیویی»
  است: ویدیو/عکسِ واقعیِ ابزار خیاطی + وردمارک **شیشه‌ایِ** `NOORACO`.
- بخش «بر اساس چرخِ شما» با هاور، **نقشه‌ی فنیِ** همان چرخ خیاطی را می‌کشد.
- همه‌چیز با مرورگرِ headless روی دسکتاپ (۱۴۴۰px) و موبایل (۳۹۰px) تست شده.
- بعد از آن یک **بک‌اند واقعی** زیرش رفت (از روی پروژه‌ی پرودید): MongoDB، ورود با موبایل و
  کد پیامکی، نقش‌های ادمین و پنل `/admin`. محتوای فعلی لندینگ seed اولیه‌ی دیتابیس است.
- استقرار با **Docker روی سرور خود نوراکو** (نه Vercel — دامنه‌های Vercel از ایران بدون VPN باز
  نمی‌شوند و درگاه‌های ایرانی سرور خارجی را رد می‌کنند). بخش «استقرار» پایین را ببین.

## ۲) با چه چیزی ساخته شده (Built with)

| ابزار | نسخه | نقش |
| --- | --- | --- |
| **Next.js** (App Router) | ^14.2 | فریم‌ورک، SSR/Static |
| **React** | ^18.3 | UI |
| **TypeScript** | ^5.6 | تایپ |
| **Tailwind CSS** | ^3.4 | استایل (+ توکن‌های رنگی برند در `tailwind.config.ts`) |
| **framer-motion** | ^11 | همه‌ی انیمیشن‌ها (reveal، parallax، tilt، marquee، ken-burns) |
| **three** + **@react-three/fiber** + **@react-three/drei** | 0.169 / 8 / 9 | صحنه‌ی سه‌بعدیِ WebGL در هیرو (فقط fallback) |
| **lucide-react** | ^0.46 | آیکون‌ها (سایت و پنل) |
| **MongoDB** + **Mongoose** | 7 / ^9 | دیتابیس (`models/*.ts`) |
| **NextAuth** | ^4.24 | ورود با یک provider به نام `phone-otp`، JWT، ۳۰ روز |
| **IPPanel** | — | پیامک کد ورود (پترن) — `lib/ippanel.ts`، `lib/sms.ts` |
| **node:test** + **tsx** + **mongodb-memory-server** | — | تست‌های سرور روی MongoDB واقعیِ درون‌حافظه‌ای |
| **Playwright** | 1.63.0 | تست مرورگر در ۳۹۰ و ۱۲۸۰ پیکسل (`tests/e2e/`) |

فونت‌ها از Google Fonts در `app/layout.tsx`: **Estedad** (فارسی) + **Instrument Serif**
(serifِ تزئینی) + **Vazirmatn** (fallback فارسی از jsDelivr در `globals.css`).

## ۳) ساختار پروژه

```
app/
  layout.tsx        ← <html dir="rtl" lang="fa">، فونت‌ها، متادیتا
  globals.css       ← توکن‌ها، کلاس‌های کمکی، افکت‌های CSS (glass، blueprint، grain…)
  (site)/           ← همه‌ی صفحات مشتری (گروه مسیر؛ در URL دیده نمی‌شود)
    page.tsx        ← لندینگ: ترتیب بخش‌ها (اینجا بخش اضافه/کم کن)
    login/          ← ورود با موبایل و کد پیامکی
    shop/ product/[id]/ cart/ checkout/ account/ account/orders/[no]/ parts/ journal/ journal/[id]/
                    ← فروشگاه (Server Component با searchParams)، سبد و تسویه، حساب، پیگیری سفارش، درخواست قطعه، مجله
  admin/            ← پنل مدیریت (بیرون از (site)؛ گارد سمت سرور در layout.tsx؛ بخش فعال در ?s=)
    admin.css       ← CSSِ .adm- (منتقل از پرودید، بازرنگ‌شده با ink) + کیت رابط
  api/              ← auth/*، catalog، media/[kind]/[file] (سرو عکس)، admin/* (همه‌ی بخش‌های پنل)،
                      و فروش مشتری: orders، payments/*، wallet، coupons، shipping، me، part-requests، media/upload
components/site/    ← قطعه‌های صفحه‌های فروشگاه: SiteShell، ProductCard، AddToCart، PriceTag، CartView،
                      CheckoutForm، AccountView، OrderView، PartRequestForm، styles.ts (کلاس‌های مشترک)
components/admin/   ← AdminShell، sections.ts (فهرست بخش‌ها)، یک View برای هر بخش
  ui/               ← کیت رابط پنل: Sheet، ConfirmDialog، Field، Button، Toggle، DataList،
                      ImageInput، toast، useFocusTrap، useAdminAction
lib/                ← mongodb، auth، otp، sms، roles، admin-auth، catalog-server، seed، text، csv، media…
lib/sales/          ← موتور فروش (تست‌پذیر، روی Mongo واقعی): pricing (تنها منبع مبلغ)، shipping، orders،
                      payments، lifecycle، coupon(-server)، wallet(-server)، requests، profile، address، http
lib/aqayepardakht.ts، zarinpal.ts، gateway.ts، payment-log.ts ← کلاینت درگاه‌ها (منتقل از پرودید)
lib/admin/          ← منطق هر بخش پنل (تست‌پذیر، روی Mongo واقعی): catalog-meta، products،
                      products-csv، content، settings، team، http (کمک‌کار routeها)، common
models/             ← User، Otp، OtpLog، Settings، Category، Brand، Machine، Product، Post، Faq، Counter،
                      Order، Coupon، CouponRedemption، Wallet (WalletTxn، WalletTopup)، PartRequest
uploads/<kind>/     ← عکس‌های آپلودی (در گیت نیست؛ روی سرور volume)
tests/              ← تست‌های سرور (+ helpers/mock-gateway = درگاه ساختگی) + e2e/ (harness، smoke = سایت، admin = پنل، run)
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
  hero.mp4          ← ویدیوی هیرو دسکتاپ (۱۶:۹)
  hero-mobile.mp4   ← ویدیوی هیرو گوشی (عمودی ۹:۱۶، تمام‌صفحه؛ فعلاً برشِ وسطِ hero.mp4)
tailwind.config.ts  ← پالت رنگی برند (ink.950 … ink.50) + انیمیشن‌ها
```

## ۴) اجرا و دستورها (Instructions)

```bash
npm install                   # نصب وابستگی‌ها
cp .env.example .env.local    # و مقدارها را پر کن (حداقل MONGODB_URI، NEXTAUTH_SECRET، NEXTAUTH_URL)
npm run dev                   # حالت توسعه → http://localhost:3000
npm run build                 # بیلد production
npm start                     # اجرای نسخه‌ی build
npx tsc --noEmit              # تایپ‌چک
npm test                      # تست‌های سرور (MongoDB درون‌حافظه‌ای)
npm run test:e2e              # تست مرورگر روی next dev در ۳۹۰ و ۱۲۸۰ پیکسل (سایت + همه‌ی بخش‌های پنل)
E2E_SHOTS=/some/dir npm run test:e2e   # همان، به‌اضافه‌ی اسکرین‌شات هر صفحه
E2E_ONLY="s=products" npm run test:e2e # فقط صفحه‌هایی که مسیرشان این متن را دارد
```

> پیش‌نیاز: Node 20+. `mongodb-memory-server` بار اول باینری `mongod` را از `fastdl.mongodb.org`
> می‌گیرد؛ در محیط ابری این میزبان باید در شبکه‌ی محیط مجاز باشد. **دیتابیس را mock نکن.**
> بدون IPPanel، در توسعه کد ورود در کنسول سرور چاپ می‌شود (`[nooraco OTP] 09… → 123456`).
> `ADMIN_PHONES` فقط وقتی کسی را مالک می‌کند که هیچ مالکِ فعالی در دیتابیس نیست (اولین اجرا یا
> بازیابی)؛ پس مالکی که از پنل حذف شده با ری‌استارت برنمی‌گردد.

### معیار «تمام شد»

1. `npx tsc --noEmit` تمیز. 2. `npm run build` سبز. 3. `npm test` سبز.
4. `npm run test:e2e` سبز: هر صفحه (سایت **و** پنل) در ۳۹۰ و ۱۲۸۰ پیکسل بدون خطای کنسول/hydration،
   بدون اسکرول افقی، هدف‌های لمسی حداقل ۴۴px. **همه‌چیز باید روی گوشی کامل کار کند.**

### داده کجاست

- `lib/seed-data.ts` فقط **seed** است: وقتی یک کالکشن خالی است، از داده‌ی فعلی لندینگ پر می‌شود.
  بعد از آن **MongoDB مرجع است** و تغییرات از پنل انجام می‌شود؛ ویرایش این فایل روی سایتِ در حال
  اجرا اثری ندارد.
- `lib/catalog-server.ts` تنظیمات و کاتالوگ را با کش ۳ ثانیه‌ای می‌خواند؛ هر تغییر در پنل باید بعد
  از نوشتن `invalidateStoreCache()` را صدا بزند.
- کش و قفل seed روی `globalThis` هستند (`lib/global-store.ts`)، چون Next هر route را جدا bundle
  می‌کند و هر bundle نسخه‌ی خودش از متغیرهای ماژول را دارد.
- محصولات (ممکن است هزاران تا باشند) در state پنل نیستند؛ از `/api/admin/products` با جستجو و
  صفحه‌بندی می‌آیند. دسته/برند/مدل چرخ/محتوا/تیم در `/api/admin/state` اند (بسته به نقش).
- روش‌های ارسال (`shipping`) و تنظیمات کیف پول (`wallet`) در سند تنظیمات‌اند؛ تا از پنل (برنامه‌ی ۳ب)
  ذخیره نشده‌اند، پیش‌فرض‌های `lib/sales/shipping.ts` و `lib/sales/wallet.ts` به کار می‌روند.
- عکس‌ها در `uploads/<products|categories|brands|posts|requests>/` و از `/api/media/<kind>/<file>` سرو می‌شوند؛
  عکسی که از محصول/دسته/برند/مطلب برداشته یا حذف شود از دیسک هم پاک می‌شود.
- لندینگ داده را هر بار از دیتابیس می‌گیرد (`lib/landing-data.ts` → props بخش‌ها): دسته‌ها و تعداد کالا،
  کالاهای ویژه (افزودن واقعی به سبد)، برندها، آمار، مجله، سؤالات، تماس. اگر خواندن نشد، هر بخش همان
  محتوای ثابت داخل کامپوننت را نشان می‌دهد؛ ظاهر لندینگ دست نخورده است.
- **سبد** در `localStorage` (`lib/cart.ts`، کلید `nooraco_cart`) با یک کپی نمایشی از هر کالا؛ مبلغ واقعی
  همیشه از `POST /api/cart/quote` (`lib/sales/quote.ts` → `priceCart`؛ ردیف خراب جدا گزارش می‌شود).

## ۵) چطور چیزها را عوض کنی (How to change it)

- **عوض‌کردن ویدیو/عکس/لوگوی هیرو:** فقط فایلِ داخل `public/` را با **همان نام** جایگزین کن
  (`hero.mp4`، `hero-mobile.mp4`، `hero.png`، `logo.png`). کد دنبال همین نام‌ها می‌گردد؛ نام را عوض نکن.
  گوشی (زیر ۱۰۲۴px) `hero-mobile.mp4` را تمام‌صفحه و عمودی پخش می‌کند، بدون پس‌زمینه‌ی تار و محو لبه.
  برای ساختنش از ویدیوی افقی: `ffmpeg -i hero.mp4 -an -vf "crop=405:720:(iw-405)/2:0,scale=540:960" -c:v libx264 -crf 22 -movflags +faststart hero-mobile.mp4`
- **زنجیره‌ی نمایش هیرو** در `components/Hero.tsx`: اول `hero.mp4` → اگر نبود `hero.png`
  → اگر آن هم نبود صحنه‌ی سه‌بعدی (`three/HeroScene.tsx`). هر سه با overlayِ شیشه‌ای کار می‌کنند.
  - ویدیو در هر دو اندازه `object-cover` تمام‌صفحه است؛ پس‌زمینه‌ی دو‌رنگ فقط پشت عکس/صحنه‌ی سه‌بعدی می‌آید.
- **متن‌ها / دکمه‌ها / تگ‌لاین:** داخل همان کامپوننت هر بخش.
- **دسته‌بندی محصولات:** آرایه‌ی `cats` در `components/Bento.tsx` (عنوان، آیکون، تعداد).
  آیکون‌های خطی در تابع `Illus` همان فایل‌اند.
- **بخش چرخ‌ها + نقشه‌ی هاور:** `components/Chapters.tsx` (`chapters` و `MachineBlueprint`).
- **رنگ‌ها:** مقیاس `ink` در `tailwind.config.ts` + متغیرهای `:root` در `globals.css`
  (دقیقاً پالت برند — تغییرش نده مگر برند عوض شود).
- **ترتیب/افزودن/حذف بخش:** `app/(site)/page.tsx`.
- **کار روزمره‌ی فروشگاه (محصول، قیمت، دسته، برند، مدل چرخ، مجله، سؤالات، آمار، تماس، تیم):** از
  پنل `/admin`، نه از کد. ورود گروهی محصولات: محصولات ← «ورود و خروج اکسل» ← «دانلود قالب».
- **افزودن بخش به پنل:** منطق در `lib/admin/<بخش>.ts` (ورودی `unknown`، خطا با `AdminError` فارسی،
  بعد از هر نوشتن `invalidateStoreCache()`)، route در `app/api/admin/...` با `adminWrite`/`adminRead`
  از `lib/admin/http.ts`، View در `components/admin/` با کیت `components/admin/ui/`، و در
  `components/admin/sections.ts` به بخش `View` بده (بخشِ بدون View در منو نمی‌آید). دسترسی نقش‌ها در
  `lib/roles.ts`. جریانش را به `ADMIN_PAGES` در `tests/e2e/admin.e2e.ts` اضافه کن.
- **مالک‌ها:** مالک‌های بعدی از «تیم ادمین» اضافه می‌شوند. فروشگاه همیشه دست‌کم یک مالک فعال
  دارد و هیچ‌کس نقش/وضعیت خودش را عوض نمی‌کند.
- **صفحه‌ی داخلی تازه:** با `SiteShell` (سربرگ ثابت با سبد و حساب + فوتر با تماس واقعی) و کلاس‌های
  `components/site/styles.ts` تا هم‌شکل لندینگ بماند.
- **افزودن صفحه‌ی مشتری:** زیر `app/(site)/`. هر صفحه‌ی جدید را به `PAGES` در
  `tests/e2e/smoke.e2e.ts` اضافه کن.
- **وردمارک شیشه‌ای:** کلاس `.hero-glass` در `globals.css`.

## ۵.۱) فروش (سفارش، پرداخت، کیف پول)

موتور فروش در `lib/sales/` است و APIهای مشتری در `app/api/`؛ صفحه‌های مشتری در برنامه‌ی ۴ و صفحه‌های
پنل فروش در برنامه‌ی ۳ب ساخته می‌شوند.

- **جریان سفارش:** ورود لازم است → `POST /api/orders` (سبد، آدرس یا `savedAddressId`، روش ارسال، روش
  پرداخت، کد تخفیف، کیف پول) → اگر آنلاین: `POST /api/payments/start { orderNo }` → درگاه →
  `/api/payments/aqayepardakht/callback` → ریدایرکت به `/account/orders/<no>?pay=ok|pending|failed`
  (بدون توکن؛ مشتری با نشست خودش می‌بیند). لینک پیامک با `?t=viewToken` بدون ورود هم سفارش را نشان
  می‌دهد؛ برای بقیه ۴۰۴ است. تاریخچه‌ی وضعیت به مشتری فقط «customer» یا «shop» نشان می‌دهد.
- **مبلغ:** فقط `priceCart` در `lib/sales/pricing.ts`. تخفیف عمده و کد تخفیف جمع نمی‌شوند، **بزرگ‌تر**
  اعمال می‌شود (تساوی → عمده) و هیچ‌کدام روی هزینه‌ی ارسال نیست. ارسال رایگان از آستانه، بعد از تخفیف.
- **ارسال:** پیک تهران (فقط تهران، پرداخت در محل)، پست پیشتاز، تیپاکس، تحویل حضوری (بدون آدرس، پرداخت
  در محل). هزینه‌ی ثابت هر روش موقع خرید جزو مبلغ است.
- **وضعیت‌ها:** در انتظار ← تأیید ← بسته‌بندی ← ارسال (کد رهگیری لازم، جز تحویل حضوری) ← تحویل؛ لغو از
  هر جا جز تحویل. سفارش غیر از پرداخت در محل تا پرداخت نشده جلو نمی‌رود. منطقش در `lifecycle.ts`.
- **درگاه:** با `PAYMENT_GATEWAY` انتخاب می‌شود: `auto` (آقای پرداخت اگر پینش هست، وگرنه زرین‌پال)، `zarinpal`
  یا `aqayepardakht` (`lib/gateway.ts`). شارژ کیف پول هم با همان درگاه. حالت آزمایشی با
  `AQAYEPARDAKHT_SANDBOX=1` (زرین‌پال: `ZARINPAL_SANDBOX=1`)؛ در production هر دو فقط با پرچم دوم. تست‌ها با `tests/helpers/mock-gateway.ts`.
- **کیف پول:** شارژ آنلاین، پرداخت سفارش، برگشت وجه لغو، اعتبار هدیه بعد از تحویل
  (`wallet.cashbackPercent`). دفتر `WalletTxn` هیچ‌وقت ویرایش/حذف نمی‌شود.
- **پیامک:** هر پیامک پترن خودش را در `IPPANEL_PATTERN_<نام>` دارد (فهرست در `.env.example`)؛ پترن
  خالی یعنی آن پیامک فرستاده نمی‌شود. شکست پیامک هیچ‌وقت سفارش یا پرداخت را خراب نمی‌کند (`notify`).

### پنل فروش

همه‌ی بخش‌های فروش در `/admin` هستند (منطق در `lib/admin/{orders,payments,customers,insights,reports}.ts`):

- **سفارش‌ها:** وضعیت‌ها با شمارش، جستجوی شماره/موبایل/نام، Sheet سفارش با اقلام، مبلغ‌ها، آدرس (کپی)،
  تلاش‌های پرداخت و تاریخچه. «مرحله‌ی بعد» (برای ارسال کد رهگیری)، «پرداخت شد» دستی (کارت‌به‌کارت یا
  حضوری)، «بررسی دوباره‌ی پرداخت» و «لغو» با گزینه‌ی برگشت مبلغ به کیف پول. `/admin?s=orders&q=…` جستجو را باز می‌کند.
- **پرداخت‌ها:** هر رفتن به درگاه (سفارش و شارژ) با «بررسی دوباره».
- **کیف پول:** جمع بدهی، گردش ۳۰ روز، افزایش/کسر دستی با دلیل، تطبیق دفتر یک مشتری، تنظیمات (اعتبار هدیه٪).
- **تخفیف‌ها**، **ارسال** (روش‌ها، هزینه، استان‌ها، ارسال رایگان)، **مشتریان** (تأیید/رد عمده با درصد، مسدودسازی)،
  **درخواست قطعه** (پاسخ با پیامک)، **شناخت مشتری** (بخش‌بندی و پیامک بازگشت با کد شخصی)، **گزارش‌ها**
  (فروش ماهانه‌ی شمسی، پرفروش‌ترین کدها، برند، استان) و **هشدارهای داشبورد**.
- فهرست‌های بزرگ (سفارش، مشتری، درخواست) صفحه‌بندی سمت سرور دارند. تست مرورگر داده‌ی فروش را با
  `setup` در `tests/e2e/admin.e2e.ts` می‌سازد.

## ۶) هرگز دست نزن (Never touch)

1. **پالت رنگی برند** (hexهای `ink` و `--ink`, `--bg`, `--line`) — عینِ برندبوک‌اند.
2. **`.kicker` و `.eyebrow` داخل `@layer components`** در `globals.css` — اگر از لایه
   بیرون بیایند، روی پس‌زمینه‌ی تیره نوشته‌ی تیره روی تیره می‌شود و **نامرئی** (باگِ کنتراستِ قدیمی).
3. **نام فایل‌های `public/`** (`logo.png`, `hero.png`, `hero.mp4`, `hero-mobile.mp4`) — کد به همین نام‌ها وصل است.
   برای جایگزینی، فقط محتوای فایل را عوض کن، نه نامش را.
4. **`HeroScene` باید client-only بماند** — با `dynamic(..., { ssr:false })` import می‌شود؛
   هرگز سمتِ سرور import نکن (WebGL روی سرور کرش می‌کند).
5. **`dir="rtl"` و `lang="fa"`** در `app/layout.tsx` — کل چیدمان RTL است.
6. **زنجیره‌ی fallback هیرو** و منطقِ `compact` (موبایل) را نشکن؛ وگرنه هیرو خالی/بریده می‌شود.
7. **`export const dynamic = "force-dynamic"` در `app/api/catalog/route.ts`** — بدونش Next این
   مسیر را در زمان بیلد ثابت می‌کند و هیچ تغییری از پنل در سایت دیده نمی‌شود.
8. **`staffFromSession` در `lib/admin-auth.ts` کارمند را از دیتابیس می‌خواند، نه از JWT** — تا ادمینی
   که غیرفعال/مسدود یا تنزل داده شد، همان لحظه بیرون برود. این را به خواندن نقش از توکن عوض نکن.
9. **هر فیلد Mixed در `models/Settings.ts` باید در schema اعلام شود** — وگرنه strict mode مانگوس
   بی‌صدا دورش می‌ریزد و همیشه پیش‌فرض برمی‌گردد.
10. **مختصات `Math.cos/sin` در SVGهای سمت سرور گرد می‌شوند** (`toFixed(3)` در Bento و Products) —
    بدون آن، رقم آخر بین سرور و مرورگر فرق می‌کند و خطای hydration می‌دهد.
11. **نوع عکس آپلودی از بایت‌های خود فایل تشخیص داده می‌شود** (`lib/media-server.ts`)، نه از
    `file.type` که مرورگر/مهاجم می‌فرستد؛ و عکس‌ها با `X-Content-Type-Options: nosniff` سرو می‌شوند.
    SVG و HTML عمداً پذیرفته نمی‌شوند.
12. **ورود CSV «همه یا هیچ» است** — اول همه‌ی سطرها (در حافظه) سنجیده می‌شوند؛ اگر حتی یکی خطا داشت
    هیچ محصولی نوشته نمی‌شود. این را به «سطرهای سالم را ذخیره کن» عوض نکن. نوشتن با یک `bulkWrite`
    مرتب است؛ MongoDB تکی (بدون replica set) تراکنش ندارد، پس اگر وسط نوشتن دیتابیس قطع شود ممکن است
    بخشی نوشته شود — فرستادن دوباره‌ی همان فایل امن است (کد قطعه کلید است، تکراری ساخته نمی‌شود).
    فایل غیر UTF-8 (کدپیج ویندوز) کامل رد می‌شود تا فارسی‌ها «����» ذخیره نشوند؛ سلول‌های شبیه فرمول
    در خروجی با «'» خنثی می‌شوند.
13. **کش کاتالوگ و قفل seed با `globalSingleton`** روی `globalThis` اند؛ به متغیر ماژول برنگردان.
14. **`assertOwnersRemain` در `lib/admin/team.ts`** — هر تغییری که مالک فعال را به صفر برساند رد
    می‌شود؛ و هیچ‌کس نقش/وضعیت خودش را عوض نمی‌کند.
    شماره‌ی مالک فعال هم در «ورود و OTP» مسدود نمی‌شود (`setBlockedPhones`).
16. **id محصول به کد قطعه بسته نیست** — از کد ساخته می‌شود ولی بعد از ویرایش کد عوض نمی‌شود، و
    تکرارش با پسوند حل می‌شود. هیچ‌جا فرض نکن `id === sku.toLowerCase()`.
17. **مبلغ‌ها اعشار ندارند** — `money()` «۲۵۰.۰۰۰» را ۲۵۰ هزار می‌خواند و «12.5» را رد می‌کند.
18. **هرگز به ریپوی پرودید (`farnush-ab/prodid`) push نکن** — فقط مرجعِ خواندنی است.
19. **مبلغ سفارش فقط از `priceCart`** (`lib/sales/pricing.ts`) با قیمت‌های زنده‌ی Mongo — هیچ مبلغی که
    مرورگر می‌فرستد (`price`، `total`، `discount`، `shippingFee`) خوانده نمی‌شود.
20. **«پرداخت شد» فقط با verify سمت سرور** (`lib/sales/payments.ts`) و با مبلغی که هنگام ساخت تراکنش در
    `payAttempts` ذخیره شده؛ هر تغییر وضعیت پرداخت شرطی/اتمی است و «پرداخت‌شده» برنمی‌گردد. پارامترهای
    بازگشت درگاه فقط برای پیدا کردن تراکنش‌اند (بازگشت سفارش بدون transid رد می‌شود؛ شماره‌ی سفارش قابل
    حدس است)، مقصد ریدایرکت از آن‌ها ساخته نمی‌شود و ریدایرکت هیچ‌وقت viewToken ندارد.
21. **موجودی کیف پول فقط با `creditWallet`/`debitWallet`** (`$inc` اتمی، برداشت شرطی، ردیف دفتر،
    کلید `dedupe`). هیچ‌جا `walletBalance` را مستقیم ست نکن.
22. **`models/*` مقدار از `lib/sales/{coupon,wallet}.ts` import می‌کنند، نه برعکس** — این فایل‌ها از
    `store-settings.ts` به مرورگر می‌رسند؛ import مقدار از یک model، mongoose را وارد bundle مرورگر می‌کند.
23. **کامپوننت‌های پنل از `lib/admin/*` و `lib/sales/*-server` فقط `import type` می‌کنند** — مقدارِ مشترک
    (مثل برچسب‌ها) در فایل‌های بدون وابستگی سرور است (`order-types`، `coupon`، `wallet`، `shipping`،
    `insights-shared`). وگرنه mongoose وارد bundle مرورگر می‌شود.

## ۷) نکته‌ها برای AI بعدی (gotchas)

- **assetها را کاربر آپلود می‌کند.** این محیطِ ابری اجازه‌ی **دانلودِ** فایل از CDNهای
  بیرونی (مثل خروجیِ AI) را نمی‌دهد (egress 403). پس عکس/ویدیوی هیرو را کاربر مستقیم در
  ریپو آپلود می‌کند و ما آن را به `public/` منتقل و وصل می‌کنیم.
- **انیمیشن‌های `whileInView`** هنگام اسکرینشات با پرشِ ناگهانی trigger نمی‌شوند؛ برای تست
  بصری باید آرام اسکرول کرد (artifactِ تست است، نه باگ).
- **`prefers-reduced-motion`** همه‌جا رعایت شده (زوم/parallax/tilt خاموش می‌شود).
- **سبک نگه‌دار:** `HeroScene` (three.js) فقط به‌صورت lazy و وقتی عکس/ویدیو نباشد mount می‌شود.
- در تست مرورگر از `waitUntil: "domcontentloaded"` استفاده کن، نه `networkidle`.
- routeهای مشتری نشست را از `sessionSource` در `lib/sales/http.ts` می‌گیرند؛ تست‌ها همان را عوض
  می‌کنند (چون `getServerSession` بیرون از درخواست واقعی Next خطا می‌دهد) و handler را مستقیم صدا می‌زنند.
- در محیط ابری Google Fonts مسدود است؛ خطای `ERR_TUNNEL_CONNECTION_FAILED` آن در e2e نادیده
  گرفته می‌شود و باگِ صفحه نیست.

## ۸) استقرار (Deploy)

روی سرور نوراکو، کنار `docker-compose.yml` یک فایل `.env` (از روی `.env.example`) بساز و:

```bash
git pull origin main && docker compose up -d --build
```

- اپ روی `127.0.0.1:3300` بالا می‌آید و یک reverse proxy (nginx/caddy) با HTTPS جلویش می‌نشیند.
- MongoDB در کانتینر `nooraco-mongodb`، فقط داخل شبکه‌ی `nooraco-net`، با داده در volume
  `nooraco-mongo-data`. عکس‌های آپلودی در volume `nooraco-uploads`.
- به شبکه یا دیتابیس پرودید هیچ وابستگی‌ای ندارد.

---

ساخته‌شده با ❤ برای نوراکو. برای تغییرِ بزرگ، اول این فایل را بخوان، بعد `npm run build` بگیر.

### ۸.۱) نسخه‌ی موقت روی Vercel

- آدرس: `https://nooraco-nine.vercel.app` (پروژه‌ی `nooraco`، منطقه‌ی `fra1`، Node 22).
- دیتابیس: MongoDB Atlas رایگان از Marketplace ورسل؛ `MONGODB_URI` را خود ورسل می‌گذارد. داده‌ی اولیه در اولین درخواست خودکار پر می‌شود.
- عکس‌ها: Vercel Blob خصوصی (`nooraco-uploads`). وقتی `BLOB_READ_WRITE_TOKEN` یا `BLOB_STORE_ID` هست، `lib/media-server.ts` به‌جای دیسک آنجا می‌نویسد؛ آدرس‌ها همان `/api/media/...` است.
- متغیرها در Settings → Environment Variables: `NEXTAUTH_URL` (همان آدرس بالا)، `NEXTAUTH_SECRET`، `ADMIN_PHONES`، `PAYMENT_GATEWAY`، `MONGOMS_DISABLE_POSTINSTALL=1`، و برای ورود `IPPANEL_*`.
- ورود مدیر بدون پیامک: تا وقتی `IPPANEL_*` تنظیم نیست، شماره‌های `ADMIN_PHONES` به‌جای کد پیامکی، کد ثابت ۶ رقمیِ `OWNER_LOGIN_CODE` را می‌زنند (همان سقف ۵ حدس و ۵ درخواست در ساعت). مشتری‌ها بدون پیامک وارد نمی‌شوند. بعد از راه‌افتادن پیامک این متغیر را پاک کنید.
- درون‌ریزی یک‌باره‌ی کاتالوگ: دسته‌بندی نمودار نوراکو و ۳۶ قیچی (`lib/catalog-import/`) با اولین بالا آمدن سرور روی هر دیتابیس یک‌بار اجرا می‌شود (نشانش در کالکشن `migrations`). عکس‌ها از `public/catalog-import/` برای هر کالا جدا در انبار عکس کپی می‌شوند؛ بعدش همه‌چیز از پنل ویرایش و حذف می‌شود و درون‌ریزی دوباره اجرا نمی‌شود. تست‌ها با `SKIP_CATALOG_IMPORTS=1` روی داده‌ی نمایشی می‌مانند.
- Production branch پروژه `main` است؛ این برنچ با redeploy دستی (target=production) بالا رفته. push به برنچ‌های دیگر فقط preview می‌سازد.
- محدودیت‌ها: vercel.app در ایران ممکن است فیلتر باشد؛ درگاه‌ها و IPPanel ممکن است IP خارجی را رد کنند؛ پلن Hobby غیرتجاری است. فروش واقعی روی سرور خودمان (بالا).
