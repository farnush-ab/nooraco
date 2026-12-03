/* پیش‌نمایش مبلغ سبد (سبد و تسویه): همان priceCart، ولی ردیف خراب جدا گزارش می‌شود و بقیه حساب می‌شوند،
   و کد تخفیف نامعتبر فقط پیام دارد. مبلغ نهایی را باز هم createOrder حساب می‌کند. */
import { AdminError } from "@/lib/admin-error";
import { getStoreSettings } from "@/lib/catalog-server";
import { dbConnect } from "@/lib/mongodb";
import { User } from "@/models/User";
import { validateCouponForOrder } from "./coupon-server";
import type { OrderDiscount, OrderItem } from "./order-types";
import { loadProducts } from "./orders";
import { priceCart, type CartLine } from "./pricing";
import { isProvince } from "./provinces";
import { shippingOptionsFor, type ShippingMethod } from "./shipping";

export interface CartQuote {
  items: OrderItem[];
  lineErrors: { productId: string; variantId: string; message: string }[];
  subtotal: number;
  discount: OrderDiscount | null;
  couponError: string;
  wholesalePercent: number;
  shippingOptions: ShippingMethod[];
  shipping: ShippingMethod | null;
  shippingFee: number;
  freeShippingOver: number;
  minOrder: number;
  total: number;
  /** حداقل مبلغ سفارش یا مشکل دیگر کل سبد */
  error: string;
  walletBalance: number;
}

export async function quoteCart(
  rawLines: unknown,
  opts: { userId?: string | null; couponCode?: string; province?: string; shippingMethod?: string }
): Promise<CartQuote> {
  await dbConnect();
  const lines = (Array.isArray(rawLines) ? rawLines : []).slice(0, 100) as CartLine[];
  const settings = await getStoreSettings();
  const user = opts.userId ? await User.findById(opts.userId).lean() : null;
  const wholesalePercent = user?.customerType === "wholesale" ? user.wholesalePercent || 0 : 0;
  const products = await loadProducts(lines);

  /* هر ردیف جدا: خراب‌ها کنار گذاشته می‌شوند */
  const good: CartLine[] = [];
  const lineErrors: CartQuote["lineErrors"] = [];
  for (const l of lines) {
    try {
      priceCart({ lines: [l], products, wholesalePercent: 0, coupon: null, shippingFee: 0, freeShippingOver: 0, minOrder: 0 });
      good.push(l);
    } catch (err) {
      lineErrors.push({ productId: String(l?.productId ?? ""), variantId: String(l?.variantId ?? ""), message: err instanceof Error ? err.message : "نامعتبر" });
    }
  }

  let coupon: { code: string; percent: number } | null = null;
  let couponError = "";
  if (opts.couponCode?.trim()) {
    try {
      coupon = await validateCouponForOrder(opts.couponCode, { phone: user?.phone || "", userId: opts.userId || null });
    } catch (err) {
      couponError = err instanceof Error ? err.message : "کد تخفیف معتبر نیست";
    }
  }

  const province = isProvince(opts.province) ? opts.province : "";
  const shippingOptions = province ? shippingOptionsFor(province, settings.shipping) : settings.shipping.methods.filter((m) => m.enabled);
  /* تحویل حضوری آدرس و استان نمی‌خواهد؛ بقیه فقط وقتی استان معلوم است */
  const chosen = settings.shipping.methods.find((m) => m.id === opts.shippingMethod && m.enabled);
  const shipping =
    chosen && !chosen.needsAddress
      ? chosen
      : province
        ? shippingOptions.find((m) => m.id === opts.shippingMethod) || shippingOptions[0] || null
        : null;

  const empty: CartQuote = {
    items: [],
    lineErrors,
    subtotal: 0,
    discount: null,
    couponError,
    wholesalePercent,
    shippingOptions,
    shipping,
    shippingFee: 0,
    freeShippingOver: settings.shipping.freeShippingOver,
    minOrder: settings.brand.minOrder,
    total: 0,
    error: "",
    walletBalance: user?.walletBalance || 0,
  };
  if (!good.length) return empty;
  const base = { lines: good, products, wholesalePercent, coupon, shippingFee: shipping?.fee || 0, freeShippingOver: settings.shipping.freeShippingOver };
  try {
    const r = priceCart({ ...base, minOrder: settings.brand.minOrder });
    if (coupon && !r.couponApplied && !couponError) couponError = `تخفیف عمده‌ی شما (${wholesalePercent.toLocaleString("fa-IR")}٪) بیشتر است؛ کد اعمال نشد`;
    return { ...empty, items: r.items, subtotal: r.subtotal, discount: r.discount, couponError, shippingFee: shipping ? r.shippingFee : 0, total: shipping ? r.total : r.total - r.shippingFee };
  } catch (err) {
    /* فقط حداقل مبلغ سفارش می‌ماند؛ مبلغ را بدون آن نشان می‌دهیم */
    const r = priceCart({ ...base, minOrder: 0 });
    return {
      ...empty,
      items: r.items,
      subtotal: r.subtotal,
      discount: r.discount,
      shippingFee: shipping ? r.shippingFee : 0,
      total: shipping ? r.total : r.total - r.shippingFee,
      error: err instanceof AdminError ? err.message : "سبد قابل محاسبه نیست",
    };
  }
}
