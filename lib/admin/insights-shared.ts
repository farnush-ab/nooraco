/* شناخت مشتری — نوع‌ها، برچسب‌ها و قاعده‌ی بخش‌بندی؛ بدون وابستگی سرور (صفحه‌ی پنل هم استفاده می‌کند) */

export const SEGMENTS = ["new", "active", "loyal", "at_risk", "lost", "one_time"] as const;
export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_LABEL: Record<Segment, string> = {
  new: "تازه",
  active: "فعال",
  loyal: "ثابت",
  at_risk: "در خطر",
  lost: "از دست‌رفته",
  one_time: "یک‌باره",
};

export const SEGMENT_HINT: Record<Segment, string> = {
  new: "یک سفارش در ۳۰ روز اخیر",
  active: "دو سفارش یا بیشتر، آخری در ۶۰ روز اخیر",
  loyal: "پنج سفارش یا بیشتر، آخری در ۶۰ روز اخیر",
  at_risk: "مشتری تکراری که ۶۰ تا ۱۲۰ روز است خرید نکرده",
  lost: "مشتری تکراری که بیش از ۱۲۰ روز است خرید نکرده",
  one_time: "فقط یک سفارش، بیش از ۳۰ روز پیش",
};

export function segmentOf(orders: number, daysSinceLast: number): Segment {
  if (orders <= 1) return daysSinceLast <= 30 ? "new" : "one_time";
  if (daysSinceLast > 120) return "lost";
  if (daysSinceLast > 60) return "at_risk";
  return orders >= 5 ? "loyal" : "active";
}

export interface InsightCustomer {
  phone: string;
  name: string;
  orders: number;
  spent: number;
  lastOrderAt: string;
  daysSince: number;
  segment: Segment;
}

export interface InsightsOverview {
  counts: Record<Segment, number>;
  /** در خطر، پرخریدترین اول — برای پیامک بازگشت */
  atRisk: InsightCustomer[];
}

