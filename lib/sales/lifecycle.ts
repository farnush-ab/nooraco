/* چرخه‌ی وضعیت سفارش (برای پنل ۳ب): تأیید ← بسته‌بندی ← ارسال با کد رهگیری ← تحویل، و لغو با برگشت وجه.
   هر تغییر شرطی روی وضعیت فعلی است؛ دو کلیک هم‌زمان فقط یکی را می‌گذارند. */
import type { Types } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { getStoreSettings } from "@/lib/catalog-server";
import { dbConnect } from "@/lib/mongodb";
import { toEnDigits } from "@/lib/phone";
import { notify, type SmsPattern } from "@/lib/sms";
import { normalizeFaText } from "@/lib/text";
import { Order, type OrderDoc } from "@/models/Order";
import { releaseCouponForOrder } from "./coupon-server";
import { canMoveTo, isOrderStatus, ORDER_STATUS_LABEL, type OrderStatus, type PublicOrder } from "./order-types";
import { orderLink, refundCancelledOrderToWallet, toPublicOrder } from "./orders";
import { creditWallet } from "./wallet-server";

type OrderDocument = OrderDoc & { _id: Types.ObjectId };
export interface Actor {
  phone: string;
  name?: string;
}

const bad = (m: string, status = 400) => new AdminError(m, status);
const faMoney = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;
const by = (a: Actor) => a.name || a.phone;

const STATUS_SMS: Partial<Record<OrderStatus, SmsPattern>> = {
  confirmed: "orderConfirmed",
  packing: "orderPacking",
  shipped: "orderShipped",
  delivered: "orderDelivered",
};

function cleanCode(v: unknown, max: number, label: string): string {
  const s = normalizeFaText(toEnDigits(typeof v === "string" ? v : "")).replace(/\s+/g, " ").trim();
  if (s.length > max) throw bad(`${label} حداکثر ${max.toLocaleString("fa-IR")} نویسه است`);
  return s;
}

async function loadOrFail(orderNo: string): Promise<OrderDocument> {
  await dbConnect();
  const doc = await Order.findOne({ orderNo: String(orderNo || "") });
  if (!doc) throw bad("سفارش پیدا نشد", 404);
  return doc;
}

/** اعتبار هدیه بعد از تحویل — درصدی از مبلغ کالاها پس از تخفیف (بدون ارسال)، فقط یک‌بار */
export async function grantCashback(orderNo: string): Promise<number> {
  const doc = await loadOrFail(orderNo);
  if (doc.status !== "delivered" || doc.cashback > 0) return 0;
  const { wallet } = await getStoreSettings();
  if (!wallet.enabled || wallet.cashbackPercent <= 0) return 0;
  const goods = doc.subtotal - (doc.discount?.amount || 0);
  let amount = Math.floor((goods * wallet.cashbackPercent) / 100);
  if (wallet.cashbackMax > 0) amount = Math.min(amount, wallet.cashbackMax);
  if (amount <= 0) return 0;
  /* اول ادعا روی سفارش (اتمی)، بعد واریز با کلید یکتا */
  const claimed = await Order.updateOne({ _id: doc._id, cashback: 0 }, { $set: { cashback: amount } });
  if (!claimed.matchedCount) return 0;
  await creditWallet({
    userId: doc.userId,
    amount,
    type: "cashback",
    orderNo: doc.orderNo,
    note: `${wallet.cashbackPercent.toLocaleString("fa-IR")}٪ اعتبار هدیه‌ی سفارش ${doc.orderNo}`,
    dedupe: `cashback:${doc.orderNo}`,
  });
  return amount;
}

export async function advanceOrder(
  orderNo: string,
  to: OrderStatus,
  actor: Actor,
  opts: { trackingCode?: string; carrier?: string } = {}
): Promise<PublicOrder> {
  const doc = await loadOrFail(orderNo);
  if (!isOrderStatus(to)) throw bad("وضعیت نامعتبر است");
  if (to === "cancelled") throw bad("برای لغو از «لغو سفارش» استفاده کنید");
  const from = doc.status;
  /* کلیک دوم یا صفحه‌ی کهنه: کس دیگری همین الان همین کار را کرد */
  if (from === to) throw bad("وضعیت سفارش همین الان عوض شد؛ صفحه را تازه کنید", 409);
  if (!canMoveTo(from, to)) throw bad(`تغییر از «${ORDER_STATUS_LABEL[from]}» به «${ORDER_STATUS_LABEL[to]}» مجاز نیست`);
  /* سفارش غیرِ پرداخت در محل تا پرداخت نشده جلو نمی‌رود */
  if (doc.paymentMethod !== "cod" && doc.paymentStatus !== "paid") throw bad("این سفارش هنوز پرداخت نشده است");

  const set: Record<string, unknown> = { status: to };
  if (to === "shipped") {
    const trackingCode = cleanCode(opts.trackingCode, 40, "کد رهگیری");
    if (doc.address && !trackingCode) throw bad("کد رهگیری مرسوله را وارد کنید");
    set.trackingCode = trackingCode;
    set.carrier = cleanCode(opts.carrier, 40, "نام شرکت حمل") || doc.shippingMethod.label;
  }
  if (to === "delivered" && doc.paymentMethod === "cod") set.paymentStatus = "paid";

  const updated = await Order.findOneAndUpdate(
    { _id: doc._id, status: from },
    { $set: set, $push: { statusHistory: { status: to, at: new Date(), by: by(actor) } } },
    { returnDocument: "after" }
  );
  if (!updated) throw bad("وضعیت سفارش همین الان عوض شد؛ صفحه را تازه کنید", 409);

  if (to === "delivered") await grantCashback(updated.orderNo);
  const pattern = STATUS_SMS[to];
  if (pattern) {
    void notify(pattern, updated.customer.phone, {
      orderNo: updated.orderNo,
      link: orderLink(updated.orderNo, updated.viewToken),
      tracking: updated.trackingCode || undefined,
      carrier: to === "shipped" ? updated.carrier : undefined,
    });
  }
  return toPublicOrder((await Order.findById(updated._id)) || updated);
}

/** اصلاح کد رهگیری سفارش ارسال‌شده */
export async function setTracking(orderNo: string, trackingCode: string, carrier: string): Promise<PublicOrder> {
  const doc = await loadOrFail(orderNo);
  if (doc.status !== "shipped") throw bad("کد رهگیری فقط برای سفارش «ارسال شد» ثبت می‌شود");
  const code = cleanCode(trackingCode, 40, "کد رهگیری");
  if (!code) throw bad("کد رهگیری مرسوله را وارد کنید");
  const updated = await Order.findOneAndUpdate(
    { _id: doc._id, status: "shipped" },
    { $set: { trackingCode: code, carrier: cleanCode(carrier, 40, "نام شرکت حمل") || doc.carrier || doc.shippingMethod.label } },
    { returnDocument: "after" }
  );
  if (!updated) throw bad("وضعیت سفارش همین الان عوض شد؛ صفحه را تازه کنید", 409);
  return toPublicOrder(updated);
}

/**
 * لغو از پنل: هر وضعیتی جز تحویل‌شده/لغوشده. سهم کیف پول همیشه برمی‌گردد؛ مبلغ پرداخت‌شده‌ی بیرون از
 * کیف پول فقط با refundPaid (مثلاً وقتی پول را کارت‌به‌کارت پس داده‌اند، false). کد تخفیف آزاد می‌شود.
 */
export async function adminCancelOrder(orderNo: string, actor: Actor, opts: { refundPaid: boolean }): Promise<PublicOrder> {
  await dbConnect();
  const doc = await Order.findOneAndUpdate(
    { orderNo: String(orderNo || ""), status: { $nin: ["cancelled", "delivered"] } },
    { $set: { status: "cancelled" }, $push: { statusHistory: { status: "cancelled", at: new Date(), by: by(actor) } } },
    { returnDocument: "after" }
  );
  if (!doc) {
    await loadOrFail(orderNo);
    throw bad("این سفارش دیگر قابل لغو نیست");
  }
  await releaseCouponForOrder(doc.orderNo);
  const refunded = await refundCancelledOrderToWallet(doc, { includePaid: opts.refundPaid === true, by: actor.phone });
  void notify("orderCancelled", doc.customer.phone, { orderNo: doc.orderNo, refund: refunded ? faMoney(refunded) : "—" });
  return toPublicOrder((await Order.findById(doc._id)) || doc);
}
