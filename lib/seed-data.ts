/* داده‌ی اولیه = همان چیزی که لندینگ امروز نشان می‌دهد (Bento، Brands، Ticker،
   Products). فقط وقتی یک کالکشن خالی است وارد می‌شود؛ بعد از آن MongoDB مرجع
   است و تغییرات از پنل انجام می‌شود، نه از این فایل. */
import { PRODUCT_V3_DEFAULTS, type Brand, type Category, type Faq, type Post, type Product } from "@/lib/catalog-types";

/* مجله: همان سه مطلب components/Journal.tsx (۱۸، ۱۰ و ۱ خرداد ۱۴۰۵). بدنه = همان خلاصه تا صاحب سایت کاملش کند. */
export const SEED_POSTS: Post[] = [
  {
    id: "pin-titanium-needles",
    title: "ورود سری جدید سوزن‌های تیتانیومی PIN",
    excerpt: "پوشش تیتانیوم، عمر ۲ برابر و خطای نزدیک به صفر — بازتعریف استاندارد.",
    body: "پوشش تیتانیوم، عمر ۲ برابر و خطای نزدیک به صفر — بازتعریف استاندارد.",
    cover: "",
    tag: "product",
    readMinutes: 4,
    published: true,
    publishedAt: "2026-06-08T08:00:00.000Z",
  },
  {
    id: "overlock-5-thread-setup",
    title: "راهنمای جامع راه‌اندازی سردوز ۵ نخ",
    excerpt: "گام به گام، نخ‌اندازی، تنشن و تست دوخت — از صفر تا صد.",
    body: "گام به گام، نخ‌اندازی، تنشن و تست دوخت — از صفر تا صد.",
    cover: "",
    tag: "guide",
    readMinutes: 9,
    published: true,
    publishedAt: "2026-05-31T08:00:00.000Z",
  },
  {
    id: "textile-expo",
    title: "نوراکو در نمایشگاه بین‌المللی نساجی",
    excerpt: "غرفه F12 · سالن ۳۸. با ما در بزرگ‌ترین رویداد سال دیدار کنید.",
    body: "غرفه F12 · سالن ۳۸. با ما در بزرگ‌ترین رویداد سال دیدار کنید.",
    cover: "",
    tag: "event",
    readMinutes: 2,
    published: true,
    publishedAt: "2026-05-22T08:00:00.000Z",
  },
];

/* سؤالات: همان پنج سؤال components/Faq.tsx */
export const SEED_FAQS: Omit<Faq, "sort">[] = [
  { id: "warranty", q: "آیا قطعات نوراکو دارای گارانتی هستند؟", a: "بله. تمام قطعات با ضمانت اصالت و گارانتی تعویض ۷ روزه عرضه می‌شوند.", published: true },
  { id: "tracking", q: "چگونه سفارشم را پیگیری کنم؟", a: "پس از ثبت سفارش، کد رهگیری پیامک می‌شود و در حساب کاربری قابل مشاهده است.", published: true },
  { id: "shipping-time", q: "ارسال به شهرستان چقدر طول می‌کشد؟", a: "تهران همان روز، شهرستان‌ها بین ۲۴ تا ۴۸ ساعت کاری.", published: true },
  { id: "wholesale", q: "برای کارگاه‌ها تخفیف عمده دارید؟", a: "بله، پنل ویژه نمایندگان و کارگاه‌های صنعتی با شرایط ویژه.", published: true },
  { id: "part-request", q: "اگر قطعه مورد نظر موجود نباشد؟", a: "از فرم «درخواست قطعه» استفاده کنید. کارشناسان ما در کمتر از ۲۴ ساعت پاسخگو خواهند بود.", published: true },
];

type Seed<T> = Omit<T, "sort">;

export const SEED_CATEGORIES: Seed<Category>[] = [
  { id: "scissors", name: "قیچی", en: "Scissors", parent: null, icon: "scissor", image: "", soon: false },
  { id: "needles", name: "سوزن", en: "Needles", parent: null, icon: "needle", image: "", soon: false },
  { id: "folders-feet", name: "فولدر و پایه", en: "Folders & Feet", parent: null, icon: "foot", image: "", soon: false },
  { id: "machines", name: "ماشین‌آلات دوخت و برش", en: "Sewing & Cutting Machines", parent: null, icon: "machine", image: "", soon: false },
  { id: "cutting-tools", name: "ابزار برش", en: "Cutting Tools", parent: null, icon: "blade", image: "", soon: false },
  { id: "accessories", name: "اکسسوری خیاطی", en: "Sewing Accessories", parent: null, icon: "bobbin", image: "", soon: false },
  { id: "spare-parts", name: "قطعات یدکی خیاطی", en: "Spare Parts", parent: null, icon: "gear", image: "", soon: false },
];

const tickerBrand = (id: string, name: string): Seed<Brand> => ({
  id,
  name,
  tagline: "",
  en: "",
  desc: "",
  logo: "",
  inHouse: false,
});

export const SEED_BRANDS: Seed<Brand>[] = [
  {
    id: "pin",
    name: "PIN",
    tagline: "قیچی و ابزار دستی",
    en: "Hand & Cutting Tools",
    desc: "خط تخصصی سوزن، قیچی و ابزار برشی. ساخت آلمان و ژاپن، دقت و ماندگاری بی‌رقیب.",
    logo: "",
    inHouse: true,
  },
  {
    id: "strong-h",
    name: "STRONG H",
    tagline: "قطعات داخلی چرخ‌های صنعتی",
    en: "Industrial Internals",
    desc: "چرخ‌دنده‌ها، یاتاقان‌ها و قطعات داخلی برای انواع چرخ‌های صنعتی پرکار.",
    logo: "",
    inHouse: true,
  },
  tickerBrand("groz-beckert", "GROZ-BECKERT"),
  tickerBrand("juki", "JUKI"),
  tickerBrand("organ", "ORGAN"),
  tickerBrand("brother", "BROTHER"),
  tickerBrand("siruba", "SIRUBA"),
  tickerBrand("pegasus", "PEGASUS"),
  tickerBrand("sunstar", "SUNSTAR"),
  tickerBrand("typical", "TYPICAL"),
];

const product = (p: Partial<Seed<Product>> & Pick<Product, "id" | "sku" | "name" | "category" | "brand">): Seed<Product> => ({
  ...PRODUCT_V3_DEFAULTS,
  location: { ...PRODUCT_V3_DEFAULTS.location },
  desc: "",
  machineTypes: [],
  compatibleMachines: [],
  price: null,
  oldPrice: null,
  unitLabel: "عدد",
  available: true,
  variants: [],
  specs: [],
  genuine: true,
  warranty: "",
  featured: false,
  badge: "",
  images: [],
  ...p,
});

export const SEED_PRODUCTS: Seed<Product>[] = [
  product({
    id: "pin-dbx1-100",
    sku: "PIN-DBX1-100",
    name: "سوزن DBx1 · بسته ۱۰۰ عددی",
    category: "needles",
    brand: "pin",
    price: 280000,
    oldPrice: 320000,
    unitLabel: "بسته‌ی ۱۰۰ عددی",
    badge: "بست‌سلر",
    featured: true,
  }),
  product({
    id: "pin-sc-10",
    sku: "PIN-SC-10",
    name: "قیچی پارچه ۱۰ اینچ",
    category: "scissors",
    brand: "pin",
    price: 1450000,
    badge: "جدید",
    featured: true,
  }),
  product({
    id: "sh-bob-25",
    sku: "SH-BOB-25",
    name: "ماسوره فلزی ۲۵ عددی",
    category: "accessories",
    brand: "strong-h",
    price: 890000,
    oldPrice: 990000,
    unitLabel: "بسته‌ی ۲۵ عددی",
    badge: "تخفیف",
    featured: true,
  }),
  product({
    id: "sh-gear-ddl",
    sku: "SH-GEAR-DDL",
    name: "چرخ‌دنده اصلی راسته‌دوز",
    category: "spare-parts",
    brand: "strong-h",
    price: 3200000,
    badge: "اصل",
    featured: true,
    machineTypes: ["straight"],
  }),
];
