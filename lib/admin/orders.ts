/* سفارش‌ها در پنل: فهرست با جستجو/فیلتر/صفحه‌بندی سمت سرور، و عملیات روی یک سفارش.
   همه‌ی تغییرها از موتور lib/sales می‌گذرند (lifecycle، payments). */
import type { Types } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { toEnDigits } from "@/lib/phone";
import { notify } from "@/lib/sms";
import { escapeRegex, normalizeFaText } from "@/lib/text";
import { Order, type OrderDoc } from "@/models/Order";
import { adminCancelOrder, advanceOrder, releaseStaleReservations, setTracking, type Actor } from "@/lib/sales/lifecycle";
import { ACTIVE_STATUSES, ARCHIVE_STATUSES, NEXT_STATUS, ORDER_STATUSES, isOrderStatus, type OrderStatus, type PublicOrder } from "@/lib/sales/order-types";
import { toPublicOrder } from "@/lib/sales/orders";
import { recheckOrderPayment } from "@/lib/sales/payments";
import { asInput, ready } from "./common";

type OrderDocument = OrderDoc & { _id: Types.ObjectId };

export interface AdminOrder extends PublicOrder {
  /** تاریخچه با نام/شماره‌ی واقعی کارمند (فقط پنل) */
  history: { status: OrderStatus; at: string; by: string }[];
  gateway: string;
  attempts: { transid: string; amount: number; status: string; sandbox: boolean; error: string; createdAt: string }[];
  /** بهای تمام‌شده‌ی ردیف‌ها (null = برای ردیفی ثبت نشده) — فقط مدیر و حسابدار */
  itemCosts: (number | null)[];
}

/** «» = سفارش‌های جاری (نمای اصلی)؛ archive = تحویل‌شده و لغوشده؛ all = همه */
export type OrderFilter = OrderStatus | "unpaid" | "archive" | "all" | "";

export interface OrderPage {
  items: AdminOrder[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<OrderStatus | "unpaid" | "all" | "active" | "archive", number>;
}

export function toAdminOrder(doc: OrderDocument): AdminOrder {
  return {
    ...toPublicOrder(doc),
    history: (doc.statusHistory || []).map((h) => ({ status: h.status, at: new Date(h.at).toISOString(), by: h.by || "" })),
    gateway: doc.gateway || "",
    attempts: (doc.payAttempts || []).map((a) => ({
      transid: a.transid,
      amount: a.amount,
      status: a.status,
      sandbox: !!a.sandbox,
      error: a.error || "",
      createdAt: new Date(a.createdAt).toISOString(),
    })),
    itemCosts: doc.items.map((it) => (typeof it.unitCost === "number" ? it.unitCost : null)),
  };
}

/** بهای تمام‌شده برای نقش‌هایی که نباید ببینند */
export const hideOrderCost = (o: AdminOrder): AdminOrder => ({ ...o, itemCosts: o.items.map(() => null) });

/** پرداخت‌نشده = نه پرداخت‌شده، نه در محل، نه لغوشده */
const UNPAID: Record<string, unknown> = { paymentStatus: { $ne: "paid" }, paymentMethod: { $ne: "cod" }, status: { $ne: "cancelled" } };

export async function listOrders(query: { q?: string; filter?: string; page?: number; pageSize?: number }): Promise<OrderPage> {
  await ready();
  await releaseStaleReservations();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 20)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const base: Record<string, unknown> = {};
  const q = toEnDigits(normalizeFaText(query.q || ""));
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    base.$or = [{ orderNo: re }, { "customer.phone": re }, { "customer.name": re }, { "address.recipientName": re }, { "address.recipientPhone": re }];
  }
  const f = query.filter || "";
  const filter =
    f === "unpaid"
      ? { ...base, ...UNPAID }
      : isOrderStatus(f)
        ? { ...base, status: f }
        : f === "archive"
          ? { ...base, status: { $in: ARCHIVE_STATUSES } }
          : f === "all"
            ? base
            : { ...base, status: { $in: ACTIVE_STATUSES } };

  const [docs, total, byStatus, unpaid] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    Order.countDocuments(filter),
    Order.aggregate<{ _id: OrderStatus; n: number }>([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Order.countDocuments({ ...base, ...UNPAID }),
  ]);
  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as OrderPage["counts"];
  for (const r of byStatus) counts[r._id] = r.n;
  counts.unpaid = unpaid;
  counts.all = ORDER_STATUSES.reduce((sum, s) => sum + counts[s], 0);
  counts.active = ACTIVE_STATUSES.reduce((sum, s) => sum + counts[s], 0);
  counts.archive = ARCHIVE_STATUSES.reduce((sum, s) => sum + counts[s], 0);
  return { items: docs.map(toAdminOrder), total, page, pageSize, counts };
}

export async function getAdminOrder(orderNo: string): Promise<AdminOrder> {
  await ready();
  const doc = await Order.findOne({ orderNo: String(orderNo || "") });
  if (!doc) throw new AdminError("سفارش پیدا نشد", 404);
  return toAdminOrder(doc);
}

/** «پرداخت شد» دستی: کارت‌به‌کارت، دریافت حضوری یا پرداختی که بیرون از سایت تأیید شده */
async function markPaid(orderNo: string, note: string, actor: Actor): Promise<void> {
  const ref = normalizeFaText(note).slice(0, 60) || "ثبت دستی";
  const doc = await Order.findOneAndUpdate(
    { orderNo, paymentStatus: { $ne: "paid" }, status: { $ne: "cancelled" } },
    { $set: { paymentStatus: "paid", payRef: `دستی: ${ref}`, payVerifiedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!doc) {
    const cur = await Order.findOne({ orderNo }).lean();
    if (!cur) throw new AdminError("سفارش پیدا نشد", 404);
    throw new AdminError(cur.status === "cancelled" ? "سفارش لغو شده است" : "این سفارش قبلاً پرداخت شده است", 400);
  }
  void notify("payPaid", doc.customer.phone, { orderNo: doc.orderNo, amount: `${doc.total.toLocaleString("fa-IR")} تومان`, ref: actor.name || "فروشگاه" });
}

/** عملیات پنل روی یک سفارش؛ route نقش را (orders یا orders.cancel) قبلاً چک کرده است */
export async function adminOrderAction(orderNo: string, raw: unknown, actor: Actor): Promise<AdminOrder> {
  await ready();
  const input = asInput(raw);
  const no = String(orderNo || "");
  switch (input.action) {
    case "advance": {
      const cur = await getAdminOrder(no);
      const next = (NEXT_STATUS[cur.status] || []).find((s) => s !== "cancelled");
      if (!next) throw new AdminError("این سفارش مرحله‌ی بعدی ندارد", 400);
      await advanceOrder(no, next, actor, { trackingCode: String(input.trackingCode ?? ""), carrier: String(input.carrier ?? "") });
      break;
    }
    case "tracking":
      await setTracking(no, String(input.trackingCode ?? ""), String(input.carrier ?? ""));
      break;
    case "cancel":
      await adminCancelOrder(no, actor, { refundPaid: input.refundPaid === true });
      break;
    case "markPaid":
      await markPaid(no, String(input.note ?? ""), actor);
      break;
    case "recheck": {
      const r = await recheckOrderPayment(no, { staff: true });
      if (r.pending) throw new AdminError("درگاه در دسترس نبود؛ کمی بعد دوباره بررسی کنید", 503);
      break;
    }
    default:
      throw new AdminError("عملیات نامعتبر است", 400);
  }
  return getAdminOrder(no);
}
