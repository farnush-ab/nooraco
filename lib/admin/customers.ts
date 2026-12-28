/* مشتریان در پنل: فهرست با جستجو، جزئیات، عمده و مسدودسازی؛ و صندوق درخواست قطعه */
import { AdminError } from "@/lib/admin-error";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { escapeRegex, normalizeFaText } from "@/lib/text";
import { Order } from "@/models/Order";
import { User, type SavedAddress, type UserDoc, type WholesaleRequest } from "@/models/User";
import { toPublicOrder } from "@/lib/sales/orders";
import type { PublicOrder } from "@/lib/sales/order-types";
import { decideWholesale } from "@/lib/sales/requests";
import { getStoreSettings } from "@/lib/catalog-server";
import { notify } from "@/lib/sms";
import { needsApproval, type StaffRole } from "@/lib/roles";
import type { WholesaleRules } from "@/lib/store-settings";
import { requestCustomerGroup, type ChangeRequestT } from "./approvals";
import { asInput, fa, ready } from "./common";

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
  /** سفارش‌های پرداخت‌شده‌ی لغونشده */
  paidOrders: number;
  /** مشتری عادی که به قاعده‌ی «پیشنهاد عمده» رسیده */
  suggestWholesale: boolean;
}

export interface CustomerDetail extends CustomerRow {
  addresses: SavedAddress[];
  recentOrders: PublicOrder[];
}

export type CustomerFilter = "all" | "retail" | "wholesale" | "pending" | "suggested" | "blocked";

/** قاعده‌ی پیشنهاد عمده: هر شرطی که صفر نباشد کافی است */
export function meetsWholesaleRules(s: { paidOrders: number; spent: number }, rules: WholesaleRules): boolean {
  return (rules.minOrders > 0 && s.paidOrders >= rules.minOrders) || (rules.minSpend > 0 && s.spent >= rules.minSpend);
}

function baseRow(u: UserDoc & { createdAt?: Date }): Omit<CustomerRow, "orders" | "spent" | "lastOrderAt" | "paidOrders" | "suggestWholesale"> {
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

type Stat = { _id: string; orders: number; paidOrders: number; spent: number; last: Date };
const STAT_GROUP = {
  $group: {
    _id: "$customer.phone",
    orders: { $sum: 1 },
    paidOrders: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
    spent: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] } },
    last: { $max: "$createdAt" },
  },
};

async function orderStats(phones: string[]) {
  const rows = await Order.aggregate<Stat>([{ $match: { "customer.phone": { $in: phones }, status: { $ne: "cancelled" } } }, STAT_GROUP]);
  return new Map(rows.map((r) => [r._id, r]));
}

/** شماره‌هایی که به قاعده‌ی پیشنهاد عمده رسیده‌اند (بدون توجه به گروه فعلی) */
async function phonesMeetingRules(rules: WholesaleRules): Promise<string[]> {
  if (!rules.minOrders && !rules.minSpend) return [];
  const or: Record<string, unknown>[] = [];
  if (rules.minOrders > 0) or.push({ paidOrders: { $gte: rules.minOrders } });
  if (rules.minSpend > 0) or.push({ spent: { $gte: rules.minSpend } });
  const rows = await Order.aggregate<{ _id: string }>([{ $match: { status: { $ne: "cancelled" } } }, STAT_GROUP, { $match: { $or: or } }, { $project: { _id: 1 } }]);
  return rows.map((r) => r._id);
}

function withStats(u: UserDoc & { createdAt?: Date }, s: Stat | undefined, rules: WholesaleRules): CustomerRow {
  const row = baseRow(u);
  const stats = { orders: s?.orders || 0, paidOrders: s?.paidOrders || 0, spent: s?.spent || 0 };
  return {
    ...row,
    ...stats,
    lastOrderAt: s ? new Date(s.last).toISOString() : null,
    suggestWholesale: row.customerType === "retail" && !row.blocked && meetsWholesaleRules(stats, rules),
  };
}

export async function listCustomers(query: { q?: string; filter?: string; page?: number; pageSize?: number }) {
  await ready();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 20)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const filter: Record<string, unknown> = { role: "customer" };
  const rules = (await getStoreSettings()).wholesale;
  if (query.filter === "wholesale") filter.customerType = "wholesale";
  if (query.filter === "retail") filter.customerType = { $ne: "wholesale" };
  if (query.filter === "suggested") Object.assign(filter, { customerType: { $ne: "wholesale" }, blocked: { $ne: true }, phone: { $in: await phonesMeetingRules(rules) } });
  if (query.filter === "pending") filter["wholesaleRequest.status"] = "pending";
  if (query.filter === "blocked") filter.blocked = true;
  const q = toEnDigits(normalizeFaText(query.q || ""));
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ phone: re }, { name: re }, { "wholesaleRequest.shopName": re }];
  }
  const meeting = query.filter === "suggested" ? (filter.phone as { $in: string[] }).$in : await phonesMeetingRules(rules);
  const [users, total, pending, suggested] = await Promise.all([
    User.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    User.countDocuments(filter),
    User.countDocuments({ role: "customer", "wholesaleRequest.status": "pending" }),
    meeting.length ? User.countDocuments({ role: "customer", customerType: { $ne: "wholesale" }, blocked: { $ne: true }, phone: { $in: meeting } }) : 0,
  ]);
  const stats = await orderStats(users.map((u) => u.phone));
  const items: CustomerRow[] = users.map((u) => withStats(u, stats.get(u.phone), rules));
  return { items, total, page, pageSize, pendingWholesale: pending, suggestedWholesale: suggested };
}

export async function customerDetail(rawPhone: string): Promise<CustomerDetail> {
  await ready();
  const phone = normalizePhone(String(rawPhone || ""));
  const u = phone ? await User.findOne({ phone }).lean() : null;
  if (!u) throw new AdminError("مشتری پیدا نشد", 404);
  const [stats, orders, rules] = await Promise.all([orderStats([u.phone]), Order.find({ "customer.phone": u.phone }).sort({ createdAt: -1 }).limit(10), getStoreSettings().then((x) => x.wholesale)]);
  return {
    ...withStats(u, stats.get(u.phone), rules),
    addresses: (u.addresses || []).map((a) => ({ ...a })),
    recentOrders: orders.map((d) => toPublicOrder(d)),
  };
}

/** اعمال گروه مشتری (بعد از تأیید مدیر یا مستقیم توسط مدیر) */
export async function applyCustomerGroup(rawPhone: string, type: "retail" | "wholesale", percent: number): Promise<void> {
  await ready();
  const phone = normalizePhone(String(rawPhone || ""));
  const u = phone ? await User.findOne({ phone, role: "customer" }).lean() : null;
  if (!u) throw new AdminError("مشتری پیدا نشد", 404);
  const set: Record<string, unknown> = { customerType: type, wholesalePercent: type === "wholesale" ? percent : 0 };
  if (type === "wholesale" && u.wholesaleRequest?.status === "pending") set["wholesaleRequest.status"] = "approved";
  await User.updateOne({ _id: u._id }, { $set: set });
  if (type === "wholesale" && u.customerType !== "wholesale") void notify("wholesaleApproved", u.phone, { name: u.name || "", percent: fa(percent) });
}

function groupInput(input: Record<string, unknown>): { customerType: "retail" | "wholesale"; wholesalePercent: number } {
  const type = input.type === "wholesale" ? "wholesale" : input.type === "retail" ? "retail" : null;
  if (!type) throw new AdminError("گروه مشتری نامعتبر است", 400);
  if (type === "retail") return { customerType: "retail", wholesalePercent: 0 };
  const percent = Number(toEnDigits(String(input.percent ?? "0")).trim() || 0);
  if (!Number.isInteger(percent) || percent < 0 || percent > 50) throw new AdminError("درصد تخفیف عمده باید عددی از ۰ تا ۵۰ باشد", 400);
  return { customerType: "wholesale", wholesalePercent: percent };
}

export interface CustomerActionResult {
  customer: CustomerDetail;
  /** تغییری که به صف تأیید مدیر رفت */
  pending: ChangeRequestT | null;
}

/**
 * { action: "group", type, percent } — تغییر دستی گروه؛ { action: "wholesale", approve, percent, reason } — پاسخ به درخواست؛
 * { action: "block", blocked }. هر عمده‌شدن یا تغییر درصد توسط غیرمدیر به صف تأیید مدیر می‌رود.
 */
export async function customerAction(rawPhone: string, raw: unknown, actor: { phone: string; name?: string; role?: string }): Promise<CustomerActionResult> {
  await ready();
  const input = asInput(raw);
  const role = (actor.role || "owner") as StaffRole;
  let pending: ChangeRequestT | null = null;
  if (input.action === "group" || (input.action === "wholesale" && input.approve === true)) {
    const current = await customerDetail(rawPhone);
    const next = input.action === "group" ? groupInput(input) : groupInput({ type: "wholesale", percent: input.percent ?? "" });
    if (input.action === "wholesale" && next.wholesalePercent < 1) throw new AdminError("درصد تخفیف عمده باید عددی از ۱ تا ۵۰ باشد", 400);
    if (current.customerType === next.customerType && current.wholesalePercent === next.wholesalePercent && input.action === "group") {
      throw new AdminError("گروه مشتری تغییری نکرده است", 400);
    }
    if (needsApproval(role)) {
      pending = await requestCustomerGroup({ phone: actor.phone, name: actor.name || "", role }, current, next);
    } else {
      await applyCustomerGroup(rawPhone, next.customerType, next.wholesalePercent);
    }
  } else if (input.action === "wholesale") {
    await decideWholesale(rawPhone, input, actor);
  } else if (input.action === "block") {
    const phone = normalizePhone(String(rawPhone || ""));
    const res = await User.updateOne({ phone, role: "customer" }, { $set: { blocked: input.blocked === true } });
    if (!res.matchedCount) throw new AdminError("مشتری پیدا نشد (اعضای تیم از «تیم ادمین» مدیریت می‌شوند)", 404);
  } else {
    throw new AdminError("عملیات نامعتبر است", 400);
  }
  return { customer: await customerDetail(rawPhone), pending };
}

/* درخواست قطعه به lib/admin/part-requests.ts رفت؛ همین نام‌ها برای سازگاری */
export { listPartRequests, partRequestAction } from "./part-requests";
