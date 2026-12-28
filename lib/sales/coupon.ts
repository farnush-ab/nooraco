/* کد تخفیف — نوع‌ها و ابزار بدون وابستگی سرور */
import { toEnDigits } from "@/lib/phone";

/* بدون import از models: این فایل در مرورگر هم بارگذاری می‌شود */
export const COUPON_KINDS = ["public", "loyalty", "personal"] as const;
export type CouponKind = (typeof COUPON_KINDS)[number];

export const COUPON_KIND_LABEL: Record<CouponKind, string> = {
  public: "عمومی",
  loyalty: "مشتری ثابت",
  personal: "شخصی",
};

export const DEFAULT_LOYALTY_MIN_ORDERS = 3;

export interface CouponRecord {
  code: string;
  percent: number;
  kind: CouponKind;
  expiresAt: string | null;
  minOrders: number;
  maxUses: number;
  active: boolean;
  usageCount: number;
  note: string;
  /** فقط برای کد شخصی */
  phone: string;
  /** محدود به این محصولات/دسته‌ها؛ خالی = همه */
  products: string[];
  categories: string[];
  createdAt: string;
}

export interface CouponOffer {
  code: string;
  percent: number;
  kind: CouponKind;
  expiresAt: string | null;
  eligible: boolean;
  reason?: string;
  /** کد فقط روی بعضی کالاهاست */
  scoped?: boolean;
}

export function isCouponKind(v: unknown): v is CouponKind {
  return typeof v === "string" && (COUPON_KINDS as readonly string[]).includes(v);
}

export function normalizeCouponCode(raw: unknown): string {
  return toEnDigits(String(raw ?? ""))
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 16);
}

/** «YYYY-MM-DD» → پایان همان روز به وقت تهران */
export function expiresAtEndOfTehranDay(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T23:59:59.999+03:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}
