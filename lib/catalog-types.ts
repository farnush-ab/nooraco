/* انواع مشترک کاتالوگ نوراکو — هم سرور و هم کلاینت از این‌ها استفاده می‌کنند. */

export type MachineType = "straight" | "overlock" | "cover" | "other";

export const MACHINE_TYPES: MachineType[] = ["straight", "overlock", "cover", "other"];

export const MACHINE_TYPE_LABEL: Record<MachineType, string> = {
  straight: "راسته‌دوز",
  overlock: "سردوز",
  cover: "میاندوز",
  other: "سایر",
};

/** همان kindهای آیکون خطی در components/Bento.tsx */
export type CategoryIcon = "scissor" | "needle" | "foot" | "machine" | "blade" | "bobbin" | "gear";

export interface Category {
  id: string;
  name: string;
  en: string;
  /** null = دسته‌ی اصلی؛ در غیر این صورت id دسته‌ی والد */
  parent: string | null;
  icon: CategoryIcon;
  image: string;
  soon: boolean;
  sort: number;
}

export interface Brand {
  id: string;
  name: string;
  tagline: string;
  en: string;
  desc: string;
  logo: string;
  /** برند اختصاصی نوراکو (PIN، STRONG H) */
  inHouse: boolean;
  sort: number;
}

/** برند چرخ (مثلاً JACK، JUKI) — جدا از برند قطعه؛ برند قطعه لزوماً برند چرخ نیست (سند ۳.۰، بخش ۴) */
export interface MachineBrand {
  id: string;
  name: string;
  sort: number;
}

export interface Machine {
  id: string;
  /** id برند چرخ (MachineBrand) */
  brand: string;
  /** کد مدل، مثلاً DDL-8700 */
  model: string;
  type: MachineType;
  sort: number;
}

export type PostTag = "product" | "guide" | "event" | "news";
export const POST_TAGS: PostTag[] = ["product", "guide", "event", "news"];
export const POST_TAG_LABEL: Record<PostTag, string> = { product: "محصول", guide: "راهنما", event: "رویداد", news: "خبر" };

/** مقاله‌ی مجله */
export interface Post {
  id: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  tag: PostTag;
  readMinutes: number;
  published: boolean;
  /** ISO */
  publishedAt: string;
}

export interface Faq {
  id: string;
  q: string;
  a: string;
  published: boolean;
  sort: number;
}

/** یکی از چهار عدد بخش آمار صفحه‌ی اصلی */
export interface SiteStat {
  value: number;
  suffix: string;
  label: string;
  en: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  sku: string;
  price: number | null;
  available: boolean;
}

export interface ProductSpec {
  key: string;
  value: string;
}

export interface Product {
  id: string;
  /** کد قطعه، یکتا */
  sku: string;
  name: string;
  desc: string;
  /** id زیردسته (یا دسته‌ی اصلی اگر زیردسته ندارد) */
  category: string;
  /** id برند */
  brand: string;
  machineTypes: MachineType[];
  /** idهای مدل‌های چرخ سازگار */
  compatibleMachines: string[];
  /** تومان؛ null = «قیمت روی تماس» */
  price: number | null;
  oldPrice: number | null;
  unitLabel: string;
  available: boolean;
  variants: ProductVariant[];
  specs: ProductSpec[];
  genuine: boolean;
  warranty: string;
  featured: boolean;
  badge: string;
  images: string[];
  sort: number;

  /* ——— سند اصلاحات ۳.۰ (همه اختیاری با پیش‌فرض، تا داده‌ی قبلی بی‌مهاجرت کار کند) ——— */
  /** پارت‌نامبر سازنده (جدا از کد کالای نوراکو) */
  partNumber: string;
  /** کشور سازنده */
  country: string;
  /** کاربرد قطعه: کجا و برای چه کاری */
  usage: string;
  /** بهای تمام‌شده (تومان) — فقط مدیر و حسابدار می‌بینند */
  costPrice: number | null;
  /** قیمت عمده برای حساب عمده‌ی تأییدشده؛ null = همان درصد عمده‌ی مشتری */
  wholesalePrice: number | null;
  /** حداقل تعداد برای قیمت عمده؛ ۰ = بدون حداقل */
  wholesaleMinQty: number;
  /** تخفیف پلکانی عمده: از این تعداد به بعد این قیمت (صعودی بر اساس تعداد) */
  tiers: PriceTier[];
  /** موجودی فیزیکی؛ null = موجودی کنترل نمی‌شود (فقط کلید «موجود») */
  stock: number | null;
  /** رزروشده برای سفارش‌های ارسال‌نشده (فقط سرور انبار عوضش می‌کند) */
  reserved: number;
  /** هشدار کمبود وقتی موجودی قابل فروش به این عدد یا کمتر برسد */
  minStock: number;
  /** کالای در راه (هنوز قابل فروش نیست) */
  incoming: number;
  /** تاریخ تقریبی رسیدن کالای در راه، YYYY-MM-DD یا «» */
  incomingEta: string;
  location: StockLocation;
  /** idهای قطعات جایگزین */
  alternatives: string[];
  /** idهای قطعات مکمل */
  complements: string[];
  /** سازگاری و جایگزینی فقط بعد از تأیید کارشناس فنی روی سایت می‌آید */
  compatStatus: CompatStatus;
  compatVerifiedBy: string;
  /** ISO یا null */
  compatVerifiedAt: string | null;
  /** لینک ویدیوی آموزشی (آپارات، یوتیوب یا فایل مستقیم) */
  videoUrl: string;
  /** کاتالوگ فنی، پارت‌بوک و فایل‌های مرتبط */
  docs: ProductDoc[];
  seoTitle: string;
  seoDescription: string;
  /** تاریخچه‌ی تغییر قیمت (جدیدترین اول) — فقط پنل */
  priceHistory: PriceChange[];
}

/** مقدار پیش‌فرض فیلدهای سند ۳.۰ */
export const PRODUCT_V3_DEFAULTS = {
  partNumber: "",
  country: "",
  usage: "",
  costPrice: null,
  wholesalePrice: null,
  wholesaleMinQty: 0,
  tiers: [],
  stock: null,
  reserved: 0,
  minStock: 0,
  incoming: 0,
  incomingEta: "",
  location: { shelf: "", level: "", drawer: "" },
  alternatives: [],
  complements: [],
  compatStatus: "draft",
  compatVerifiedBy: "",
  compatVerifiedAt: null,
  videoUrl: "",
  docs: [],
  seoTitle: "",
  seoDescription: "",
  priceHistory: [],
} satisfies Partial<Product>;

export interface PriceTier {
  minQty: number;
  price: number;
}

export interface StockLocation {
  /** قفسه */
  shelf: string;
  /** طبقه */
  level: string;
  /** کشو */
  drawer: string;
}

export type CompatStatus = "draft" | "verified";

export type ProductDocKind = "catalog" | "partbook" | "other";
export const PRODUCT_DOC_KINDS: ProductDocKind[] = ["catalog", "partbook", "other"];
export const PRODUCT_DOC_LABEL: Record<ProductDocKind, string> = { catalog: "کاتالوگ فنی", partbook: "پارت‌بوک", other: "فایل" };

export interface ProductDoc {
  kind: ProductDocKind;
  label: string;
  url: string;
}

export interface PriceChange {
  /** ISO */
  at: string;
  by: string;
  price: number | null;
  wholesalePrice: number | null;
  costPrice: number | null;
  /** چه کسی تأیید کرد (وقتی پیشنهاد غیرمدیر بود) */
  approvedBy: string;
}

/** فیلدهای قیمتی؛ تغییرشان توسط غیرمدیر به صف تأیید می‌رود */
export const PRICE_FIELDS = ["price", "oldPrice", "wholesalePrice", "wholesaleMinQty", "tiers", "costPrice"] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

/** موجودی قابل فروش؛ null = کنترل نمی‌شود */
export function sellableStock(p: Pick<Product, "stock" | "reserved">): number | null {
  if (p.stock === null || p.stock === undefined) return null;
  return Math.max(0, p.stock - (p.reserved || 0));
}

export type StockState = "untracked" | "in" | "low" | "out";

export function stockState(p: Pick<Product, "stock" | "reserved" | "minStock" | "available">): StockState {
  if (!p.available) return "out";
  const s = sellableStock(p);
  if (s === null) return "untracked";
  if (s <= 0) return "out";
  if (s <= (p.minStock || 0)) return "low";
  return "in";
}
