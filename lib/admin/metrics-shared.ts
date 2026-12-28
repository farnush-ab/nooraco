/* تعریف‌های فروش و شکل داده‌ی داشبورد؛ هم سرور و هم پنل از همین می‌خوانند تا یک تعریف همه‌جا باشد. */

export const RANGE_IDS = ["today", "yesterday", "7d", "month", "lastMonth", "30d", "90d", "custom"] as const;
export type RangeId = (typeof RANGE_IDS)[number];

export const RANGE_LABEL: Record<RangeId, string> = {
  today: "امروز",
  yesterday: "دیروز",
  "7d": "۷ روز",
  month: "این ماه",
  lastMonth: "ماه قبل",
  "30d": "۳۰ روز",
  "90d": "۹۰ روز",
  custom: "بازه‌ی دلخواه",
};

/** همان متنی که زیر داشبورد و گزارش‌ها آمده؛ یک تعریف برای همه‌ی پنل */
export const SALES_DEFINITIONS: { term: string; text: string }[] = [
  { term: "فروش", text: "فقط سفارش‌های پرداخت‌شده و لغونشده، به تاریخ ثبت سفارش (وقت تهران)." },
  { term: "فروش ناخالص", text: "جمع مبلغ کالاها پیش از کد تخفیف (با قیمت عمده یا پلکانی همان سفارش)." },
  { term: "فروش خالص", text: "فروش ناخالص منهای تخفیف؛ بدون هزینه‌ی ارسال و مالیات. همه‌ی نمودارها و مقایسه‌ها با این عدد است." },
  { term: "سود ناخالص", text: "فروش خالص کالاهایی که بهای تمام‌شده دارند، منهای همان بها. کالای بی‌بها در سود حساب نمی‌شود." },
  { term: "میانگین سفارش", text: "فروش خالص تقسیم بر تعداد سفارش." },
  { term: "عمده / خرده", text: "بر اساس گروه مشتری در لحظه‌ی ثبت سفارش." },
];

export interface ChannelSplit {
  orders: number;
  net: number;
}

export interface PeriodMetrics {
  orders: number;
  gross: number;
  discount: number;
  net: number;
  shipping: number;
  tax: number;
  /** آنچه مشتری پرداخت (کالا + ارسال + مالیات − تخفیف) */
  collected: number;
  /** فقط برای نقش‌هایی که بها را می‌بینند؛ وگرنه null */
  profit: number | null;
  /** سهم فروش خالصی که بها دارد (۰ تا ۱) */
  costCoverage: number | null;
  aov: number;
  wholesale: ChannelSplit;
  retail: ChannelSplit;
}

export interface SellerRow {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  net: number;
}

export interface MoneyCount {
  count: number;
  amount: number;
}

export interface DashboardMetrics {
  range: { id: RangeId; from: string; to: string; label: string; days: number; prevLabel: string };
  current: PeriodMetrics;
  previous: PeriodMetrics;
  /** درصد تغییر نسبت به دوره‌ی قبل؛ null وقتی دوره‌ی قبل صفر است */
  change: { net: number | null; orders: number | null; aov: number | null; profit: number | null; gross: number | null };
  series: { label: string; net: number; orders: number }[];
  seriesUnit: "hour" | "day" | "month";
  payments: { success: MoneyCount; failed: MoneyCount; pending: MoneyCount };
  sellers: { best: SellerRow[]; worst: SellerRow[]; unsoldInStock: number };
}

export interface DashboardAlertsV3 {
  pendingOrders: number;
  payPending: number;
  unansweredRequests: number;
  pendingWholesale: number;
  lowStock: number;
  outOfStock: number;
  abandoned: { count: number; value: number };
  /** پرداخت آنلاینی که شروع شد و تمام نشد (۱ ساعت تا ۷ روز) */
  unpaidCheckouts: MoneyCount;
}

export interface AbandonedCart {
  phone: string;
  name: string;
  lines: number;
  qty: number;
  value: number;
  updatedAt: string;
  items: { name: string; qty: number }[];
}

export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 100);
}
