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

export interface Machine {
  id: string;
  /** id برند */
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
}
