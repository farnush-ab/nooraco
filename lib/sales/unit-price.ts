/* قیمت واحد یک محصول برای یک مشتری و یک تعداد — تابع خالص، مشترک بین سبد (سرور) و صفحه‌ی محصول.
   مشتری عادی همیشه قیمت عادی؛ حساب عمده‌ی تأییدشده:
   • پله‌ی تخفیف (از N عدد به بالا) اگر رسیده باشد،
   • قیمت عمده‌ی محصول اگر به حداقل تعداد عمده رسیده باشد،
   • ارزان‌ترینِ این‌ها؛ وگرنه قیمت عادی. */

export type PriceKind = "retail" | "wholesale" | "tier";

export interface UnitPriceProduct {
  price: number | null;
  wholesalePrice?: number | null;
  wholesaleMinQty?: number;
  tiers?: { minQty: number; price: number }[];
}

/** محصول قیمت‌گذاری عمده‌ی مخصوص خودش را دارد (پس درصد عمده‌ی مشتری رویش اعمال نمی‌شود) */
export function hasOwnWholesale(p: UnitPriceProduct): boolean {
  return (p.wholesalePrice ?? null) !== null || (p.tiers?.length || 0) > 0;
}

export function unitPriceFor(p: UnitPriceProduct, qty: number, wholesale: boolean): { price: number | null; kind: PriceKind } {
  if (p.price === null || !wholesale) return { price: p.price, kind: "retail" };
  let best: { price: number; kind: PriceKind } = { price: p.price, kind: "retail" };
  const wp = p.wholesalePrice ?? null;
  if (wp !== null && qty >= Math.max(1, p.wholesaleMinQty || 0) && wp < best.price) best = { price: wp, kind: "wholesale" };
  const tier = [...(p.tiers || [])].sort((a, b) => b.minQty - a.minQty).find((t) => qty >= t.minQty);
  if (tier && tier.price < best.price) best = { price: tier.price, kind: "tier" };
  return best;
}

/** پیام کوتاه برای سبد/صفحه‌ی محصول: «از ۱۰ عدد قیمت عمده» */
export function nextWholesaleStep(p: UnitPriceProduct, qty: number, wholesale: boolean): { minQty: number; price: number } | null {
  if (!wholesale || p.price === null) return null;
  const current = unitPriceFor(p, qty, true).price ?? p.price;
  const steps = [
    ...((p.wholesalePrice ?? null) !== null ? [{ minQty: Math.max(1, p.wholesaleMinQty || 0), price: p.wholesalePrice as number }] : []),
    ...(p.tiers || []),
  ]
    .filter((s) => s.minQty > qty && s.price < current)
    .sort((a, b) => a.minQty - b.minQty);
  return steps[0] || null;
}
