/* محاسبه‌ی مبلغ سبد — تابع خالص، بدون دیتابیس. تنها منبع مبلغ سفارش؛ سبد مشتری (برنامه‌ی ۴)
   همین را برای پیش‌نمایش صدا می‌زند و سرور هنگام ثبت دوباره حساب می‌کند. */
import { AdminError } from "@/lib/admin-error";
import type { OrderDiscount, OrderItem } from "@/lib/sales/order-types";

export interface CartLine {
  productId: string;
  variantId?: string;
  qty: number;
}

export interface PricingProduct {
  id: string;
  sku: string;
  name: string;
  unitLabel: string;
  price: number | null;
  available: boolean;
  variants: { id: string; sku: string; label: string; price: number | null; available: boolean }[];
}

export interface PriceInput {
  lines: CartLine[];
  products: Map<string, PricingProduct>;
  wholesalePercent: number;
  coupon: { code: string; percent: number } | null;
  shippingFee: number;
  freeShippingOver: number;
  minOrder: number;
}

export interface PriceResult {
  items: OrderItem[];
  subtotal: number;
  discount: OrderDiscount | null;
  /** کد تخفیف واقعاً اعمال شد (و باید مصرف شود) */
  couponApplied: boolean;
  shippingFee: number;
  total: number;
}

export const MAX_CART_LINES = 100;
export const MAX_LINE_QTY = 999;

const fa = (n: number) => n.toLocaleString("fa-IR");
const bad = (msg: string) => new AdminError(msg, 400);

function percentOf(amount: number, percent: number): number {
  const p = Math.min(100, Math.max(0, Number(percent) || 0));
  return Math.floor((amount * p) / 100);
}

export function priceCart(input: PriceInput): PriceResult {
  const lines = Array.isArray(input.lines) ? input.lines : [];
  if (!lines.length) throw bad("سبد خرید خالی است");
  if (lines.length > MAX_CART_LINES) throw bad(`حداکثر ${fa(MAX_CART_LINES)} ردیف در هر سفارش`);

  const items: OrderItem[] = [];
  const byKey = new Map<string, OrderItem>();
  for (const line of lines) {
    const qty = line?.qty;
    if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > MAX_LINE_QTY) {
      throw bad(`تعداد هر کالا باید عددی از ۱ تا ${fa(MAX_LINE_QTY)} باشد`);
    }
    const p = input.products.get(String(line.productId));
    if (!p) throw bad("محصول پیدا نشد؛ سبد خرید را دوباره بررسی کنید");

    let variantId = "";
    let name = p.name;
    let sku = p.sku;
    let price = p.price;
    let available = p.available;
    if (p.variants.length) {
      const v = p.variants.find((x) => x.id === line.variantId);
      if (!v) throw bad(`گونه‌ی «${p.name}» را انتخاب کنید`);
      variantId = v.id;
      name = `${p.name} — ${v.label}`;
      sku = v.sku || p.sku;
      /* گونه‌ی بدون قیمت، قیمت خود محصول را دارد */
      price = v.price ?? p.price;
      available = p.available && v.available;
    }
    if (!available) throw bad(`${name} موجود نیست`);
    if (price === null) throw bad(`قیمت ${name} روی تماس است؛ برای سفارش تماس بگیرید`);

    const key = `${p.id}\u0000${variantId}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.qty += qty;
      if (existing.qty > MAX_LINE_QTY) throw bad(`تعداد هر کالا باید عددی از ۱ تا ${fa(MAX_LINE_QTY)} باشد`);
      existing.lineTotal = existing.unitPrice * existing.qty;
      continue;
    }
    const item: OrderItem = { productId: p.id, variantId, sku, name, unitLabel: p.unitLabel, qty, unitPrice: price, lineTotal: price * qty };
    byKey.set(key, item);
    items.push(item);
  }

  const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
  const wholesaleAmount = percentOf(subtotal, input.wholesalePercent);
  const couponAmount = input.coupon ? percentOf(subtotal, input.coupon.percent) : 0;

  let discount: OrderDiscount | null = null;
  let couponApplied = false;
  if (input.coupon && couponAmount > wholesaleAmount) {
    discount = { kind: "coupon", code: input.coupon.code, percent: input.coupon.percent, amount: couponAmount };
    couponApplied = true;
  } else if (wholesaleAmount > 0) {
    discount = { kind: "wholesale", code: "", percent: input.wholesalePercent, amount: wholesaleAmount };
  }

  const afterDiscount = subtotal - (discount?.amount || 0);
  if (input.minOrder > 0 && afterDiscount < input.minOrder) {
    throw bad(`حداقل مبلغ سفارش ${fa(input.minOrder)} تومان است`);
  }
  const shippingFee = input.freeShippingOver > 0 && afterDiscount >= input.freeShippingOver ? 0 : Math.max(0, input.shippingFee);
  return { items, subtotal, discount, couponApplied, shippingFee, total: afterDiscount + shippingFee };
}
