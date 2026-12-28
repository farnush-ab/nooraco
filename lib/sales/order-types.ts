/* نوع‌ها و برچسب‌های سفارش — بدون وابستگی سرور، تا صفحه‌های مشتری و پنل هم استفاده کنند. */

export const ORDER_STATUSES = ["pending", "confirmed", "packing", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "در انتظار تأیید",
  confirmed: "تأیید شد",
  packing: "در حال بسته‌بندی",
  shipped: "ارسال شد",
  delivered: "تحویل شد",
  cancelled: "لغو شد",
};

/**
 * انتقال‌های مجاز؛ هیچ انتقال دیگری پذیرفته نمی‌شود.
 * سند ۳.۰: جریان اصلی «در انتظار ← تأیید ← ارسال». «بسته‌بندی» دیگر مرحله‌ی جدا نیست (سفارش‌های قدیمیِ
 * در این وضعیت هنوز می‌توانند ارسال یا لغو شوند)؛ «تحویل» و «لغو» در بایگانی می‌مانند و هیچ سابقه‌ای پاک نمی‌شود.
 */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  packing: ["shipped", "cancelled"],
  shipped: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

/** نمای اصلی سفارش‌ها (سفارش‌های جاری) و بایگانی */
export const ACTIVE_STATUSES: OrderStatus[] = ["pending", "confirmed", "packing", "shipped"];
export const ARCHIVE_STATUSES: OrderStatus[] = ["delivered", "cancelled"];

export function canMoveTo(from: OrderStatus, to: OrderStatus): boolean {
  return (NEXT_STATUS[from] || []).includes(to);
}

export function isOrderStatus(v: unknown): v is OrderStatus {
  return typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);
}

export const PAY_METHODS = ["online", "wallet", "cod"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export type PayStatus = "unpaid" | "paid" | "failed";

export const PAY_METHOD_LABEL: Record<PayMethod, string> = {
  online: "پرداخت آنلاین",
  wallet: "کیف پول",
  cod: "پرداخت در محل",
};

export const PAY_STATUS_LABEL: Record<PayStatus, string> = {
  unpaid: "پرداخت نشده",
  paid: "پرداخت شده",
  failed: "ناموفق",
};

export function isPayMethod(v: unknown): v is PayMethod {
  return typeof v === "string" && (PAY_METHODS as readonly string[]).includes(v);
}

export interface OrderAddress {
  province: string;
  city: string;
  address: string;
  postalCode: string;
  recipientName: string;
  recipientPhone: string;
}

export interface OrderItem {
  productId: string;
  /** "" برای محصول بدون گونه */
  variantId: string;
  sku: string;
  /** نام محصول؛ برای گونه «نام — گونه» */
  name: string;
  unitLabel: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  /** قیمت عادی هنگام سفارش (برای نشان‌دادن صرفه‌ی عمده) */
  retailPrice?: number;
  priceKind?: "retail" | "wholesale" | "tier";
  /** بهای تمام‌شده هنگام سفارش؛ null = ثبت نشده (از سود حذف می‌شود) — فقط پنل */
  unitCost?: number | null;
}

export interface OrderDiscount {
  kind: "wholesale" | "coupon";
  /** فقط برای کد تخفیف */
  code: string;
  percent: number;
  amount: number;
}

export interface OrderShipping {
  id: string;
  label: string;
  eta: string;
}

export interface StatusEvent {
  status: OrderStatus;
  at: string;
  by: string;
}

export interface PublicOrder {
  orderNo: string;
  status: OrderStatus;
  statusLabel: string;
  paymentMethod: PayMethod;
  paymentStatus: PayStatus;
  items: OrderItem[];
  subtotal: number;
  discount: OrderDiscount | null;
  shippingMethod: OrderShipping;
  shippingFee: number;
  /** مالیات؛ ۰ وقتی خاموش است */
  tax: number;
  taxPercent: number;
  /** کالاها منهای تخفیف به‌علاوه‌ی مالیات و هزینه‌ی ارسال */
  total: number;
  /** سهمی که از کیف پول کسر شد */
  walletUsed: number;
  /** آنچه با روش اصلی باید پرداخت شود (total − walletUsed) */
  due: number;
  address: OrderAddress | null;
  customer: { name: string; phone: string };
  trackingCode: string;
  carrier: string;
  notes: string;
  createdAt: string;
  statusHistory: StatusEvent[];
  /** فقط برای صاحب سفارش؛ لینک پیگیری پیامک */
  viewToken?: string;
  /** به درگاه رفته ولی هنوز تأیید نشده؛ «بررسی دوباره‌ی پرداخت» معنی دارد */
  payPending: boolean;
  /** کد رهگیری بانکی پرداخت آنلاین */
  payRef: string;
  /** با درگاه آزمایشی پرداخت شده — پول واقعی نیست */
  paySandbox: boolean;
  cashback: number;
  refundedToWallet: number;
}

/** آنچه بعد از کسر سهم کیف پول باید با روش اصلی پرداخت شود */
export function orderDue(o: { total: number; walletUsed?: number }): number {
  return Math.max(0, Math.round(o.total) - Math.round(o.walletUsed || 0));
}

export function canPayOnline(o: Pick<PublicOrder, "paymentMethod" | "paymentStatus" | "status">): boolean {
  return o.paymentMethod === "online" && o.paymentStatus !== "paid" && o.status !== "cancelled";
}
