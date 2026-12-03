/* مشتریان در پنل: فهرست با جستجو، جزئیات، عمده و مسدودسازی؛ و صندوق درخواست قطعه */
import { AdminError } from "@/lib/admin-error";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { escapeRegex, normalizeFaText } from "@/lib/text";
import { Order } from "@/models/Order";
import { PartRequest, PART_REQUEST_STATUSES, type PartRequestStatus } from "@/models/PartRequest";
import { User, type SavedAddress, type UserDoc, type WholesaleRequest } from "@/models/User";
import { toPublicOrder } from "@/lib/sales/orders";
import type { PublicOrder } from "@/lib/sales/order-types";
import { answerPartRequest, closePartRequest, decideWholesale, type PublicPartRequest } from "@/lib/sales/requests";
import { asInput, ready } from "./common";

export interface CustomerRow {
  phone: string;
  name: string;
  customerType: "retail" | "wholesale";
  wholesalePercent: number;
  wholesaleRequest: Omit<WholesaleRequest, "requestedAt"> & { requestedAt: string | null };
  blocked: boolean;
  walletBalance: number;
  /** سفارش‌های لغونشده */
  orders: number;
  /** جمع سفارش‌های پرداخت‌شده‌ی لغونشده */
  spent: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export interface CustomerDetail extends CustomerRow {
  addresses: SavedAddress[];
  recentOrders: PublicOrder[];
}

export type CustomerFilter = "all" | "wholesale" | "pending" | "blocked";

function baseRow(u: UserDoc & { createdAt?: Date }): Omit<CustomerRow, "orders" | "spent" | "lastOrderAt"> {
  const w = u.wholesaleRequest || { status: "none", shopName: "", city: "", note: "", requestedAt: null };
  return {
    phone: u.phone,
    name: u.name || "",
    customerType: u.customerType || "retail",
    wholesalePercent: u.wholesalePercent || 0,
    wholesaleRequest: { status: w.status, shopName: w.shopName || "", city: w.city || "", note: w.note || "", requestedAt: w.requestedAt ? new Date(w.requestedAt).toISOString() : null },
    blocked: !!u.blocked,
    walletBalance: u.walletBalance || 0,
    createdAt: (u.createdAt || new Date()).toISOString(),
  };
}

async function orderStats(phones: string[]) {
  const rows = await Order.aggregate<{ _id: string; orders: number; spent: number; last: Date }>([
    { $match: { "customer.phone": { $in: phones }, status: { $ne: "cancelled" } } },
    {
      $group: {
        _id: "$customer.phone",
        orders: { $sum: 1 },
        spent: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] } },
        last: { $max: "$createdAt" },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}

export async function listCustomers(query: { q?: string; filter?: string; page?: number; pageSize?: number }) {
  await ready();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 20)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const filter: Record<string, unknown> = { role: "customer" };
  if (query.filter === "wholesale") filter.customerType = "wholesale";
  if (query.filter === "pending") filter["wholesaleRequest.status"] = "pending";
  if (query.filter === "blocked") filter.blocked = true;
  const q = toEnDigits(normalizeFaText(query.q || ""));
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ phone: re }, { name: re }, { "wholesaleRequest.shopName": re }];
  }
  const [users, total, pending] = await Promise.all([
    User.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    User.countDocuments(filter),
    User.countDocuments({ role: "customer", "wholesaleRequest.status": "pending" }),
  ]);
  const stats = await orderStats(users.map((u) => u.phone));
  const items: CustomerRow[] = users.map((u) => {
    const s = stats.get(u.phone);
    return { ...baseRow(u), orders: s?.orders || 0, spent: s?.spent || 0, lastOrderAt: s ? new Date(s.last).toISOString() : null };
  });
  return { items, total, page, pageSize, pendingWholesale: pending };
}

export async function customerDetail(rawPhone: string): Promise<CustomerDetail> {
  await ready();
  const phone = normalizePhone(String(rawPhone || ""));
  const u = phone ? await User.findOne({ phone }).lean() : null;
  if (!u) throw new AdminError("مشتری پیدا نشد", 404);
  const [stats, orders] = await Promise.all([orderStats([u.phone]), Order.find({ "customer.phone": u.phone }).sort({ createdAt: -1 }).limit(10)]);
  const s = stats.get(u.phone);
  return {
    ...baseRow(u),
    orders: s?.orders || 0,
    spent: s?.spent || 0,
    lastOrderAt: s ? new Date(s.last).toISOString() : null,
    addresses: (u.addresses || []).map((a) => ({ ...a })),
    recentOrders: orders.map((d) => toPublicOrder(d)),
  };
}

/** { action: "wholesale", approve, percent, reason } | { action: "block", blocked } */
export async function customerAction(rawPhone: string, raw: unknown, actor: { phone: string; name?: string }): Promise<CustomerDetail> {
  await ready();
  const input = asInput(raw);
  if (input.action === "wholesale") {
    await decideWholesale(rawPhone, input, actor);
  } else if (input.action === "block") {
    const phone = normalizePhone(String(rawPhone || ""));
    const res = await User.updateOne({ phone, role: "customer" }, { $set: { blocked: input.blocked === true } });
    if (!res.matchedCount) throw new AdminError("مشتری پیدا نشد (اعضای تیم از «تیم ادمین» مدیریت می‌شوند)", 404);
  } else {
    throw new AdminError("عملیات نامعتبر است", 400);
  }
  return customerDetail(rawPhone);
}

/* ---------- درخواست قطعه ---------- */

export async function listPartRequests(query: { status?: string; page?: number; pageSize?: number }) {
  await ready();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 20)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const status = (PART_REQUEST_STATUSES as readonly string[]).includes(query.status || "") ? (query.status as PartRequestStatus) : null;
  const filter = status ? { status } : {};
  const [docs, total, counts] = await Promise.all([
    PartRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    PartRequest.countDocuments(filter),
    PartRequest.aggregate<{ _id: PartRequestStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const items: PublicPartRequest[] = docs.map((d) => ({
    no: d.no,
    name: d.name || "",
    phone: d.phone,
    machine: d.machine || "",
    description: d.description,
    images: [...(d.images || [])],
    status: d.status,
    answer: d.answer || "",
    answeredBy: d.answeredBy || "",
    answeredAt: d.answeredAt ? new Date(d.answeredAt).toISOString() : null,
    createdAt: (d.createdAt || new Date()).toISOString(),
  }));
  return { items, total, page, pageSize, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) as Partial<Record<PartRequestStatus, number>> };
}

/** { action: "answer", answer } | { action: "close" } */
export async function partRequestAction(no: string, raw: unknown, actor: { phone: string; name?: string }): Promise<PublicPartRequest> {
  await ready();
  const input = asInput(raw);
  if (input.action === "answer") return answerPartRequest(no, input.answer, actor);
  if (input.action === "close") return closePartRequest(no, actor);
  throw new AdminError("عملیات نامعتبر است", 400);
}
