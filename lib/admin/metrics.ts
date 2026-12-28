/* داشبورد مالی (سند ۳.۰، بخش ۱): بازه‌ها به وقت تهران و ماه شمسی، یک تعریف فروش، سود، پرداخت‌ها،
   پرفروش و کم‌فروش، و هشدارها. تعریف‌ها در metrics-shared.ts است. */
import { AdminError } from "@/lib/admin-error";
import { Order } from "@/models/Order";
import { PartRequest } from "@/models/PartRequest";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import { ready } from "./common";
import { inventoryCounts } from "./inventory";
import {
  RANGE_IDS,
  RANGE_LABEL,
  pctChange,
  type AbandonedCart,
  type DashboardAlertsV3,
  type DashboardMetrics,
  type PeriodMetrics,
  type RangeId,
  type SellerRow,
} from "./metrics-shared";

export * from "./metrics-shared";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** ایران از ۱۴۰۱ ساعت تابستانی ندارد */
const TEHRAN = "+03:30";
export const SOLD: Record<string, unknown> = { paymentStatus: "paid", status: { $ne: "cancelled" } };

const persianParts = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: "Asia/Tehran", ...opts }).formatToParts(d);

export function jalaliDay(d: Date): number {
  return Number(persianParts(d, { day: "numeric" }).find((p) => p.type === "day")?.value || 0);
}

export function tehranDayStart(d: Date): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(d);
  return new Date(`${ymd}T00:00:00${TEHRAN}`);
}

function jalaliMonthStart(d: Date): Date {
  let s = tehranDayStart(d);
  for (let i = 0; i < 32 && jalaliDay(s) !== 1; i++) s = new Date(s.getTime() - DAY);
  return s;
}

const faDay = (d: Date) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric", month: "long" }).format(d);
const faMonth = (d: Date) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", month: "long", year: "numeric" }).format(d);
const monthKey = (d: Date) => persianParts(d, { year: "numeric", month: "2-digit" }).map((p) => p.value).join("");

export interface ResolvedRange {
  id: RangeId;
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
  days: number;
  label: string;
  prevLabel: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** بازه و دوره‌ی قبلِ هم‌طولش. «این ماه» با همان تعداد روزِ گذشته از ماه قبل مقایسه می‌شود. */
export function resolveRange(id: RangeId, now = new Date(), custom?: { from?: string; to?: string }): ResolvedRange {
  const today = tehranDayStart(now);
  let from: Date;
  let to: Date = now;
  let prevFrom: Date;
  let prevTo: Date;
  let prevLabel = "دوره‌ی قبل با همان طول";
  switch (id) {
    case "today":
      from = today;
      prevFrom = new Date(from.getTime() - DAY);
      prevTo = new Date(now.getTime() - DAY);
      prevLabel = "دیروز تا همین ساعت";
      break;
    case "yesterday":
      from = new Date(today.getTime() - DAY);
      to = today;
      prevFrom = new Date(from.getTime() - DAY);
      prevTo = from;
      prevLabel = "پریروز";
      break;
    case "month": {
      from = jalaliMonthStart(now);
      prevFrom = jalaliMonthStart(new Date(from.getTime() - DAY));
      prevTo = new Date(prevFrom.getTime() + (now.getTime() - from.getTime()));
      prevLabel = "همین روزهای ماه قبل";
      break;
    }
    case "lastMonth": {
      to = jalaliMonthStart(now);
      from = jalaliMonthStart(new Date(to.getTime() - DAY));
      prevTo = from;
      prevFrom = jalaliMonthStart(new Date(from.getTime() - DAY));
      prevLabel = "ماه پیش از آن";
      break;
    }
    case "custom": {
      if (!ISO_DAY.test(custom?.from || "") || !ISO_DAY.test(custom?.to || "")) throw new AdminError("بازه را کامل انتخاب کنید", 400);
      from = new Date(`${custom!.from}T00:00:00${TEHRAN}`);
      to = new Date(new Date(`${custom!.to}T00:00:00${TEHRAN}`).getTime() + DAY);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) throw new AdminError("بازه درست نیست: «از» باید پیش از «تا» باشد", 400);
      if (to.getTime() - from.getTime() > 366 * DAY) throw new AdminError("بازه حداکثر یک سال است", 400);
      if (to > now) to = now;
      prevTo = from;
      prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));
      break;
    }
    default: {
      const n = id === "7d" ? 7 : id === "30d" ? 30 : 90;
      from = new Date(today.getTime() - (n - 1) * DAY);
      prevTo = from;
      prevFrom = new Date(from.getTime() - (now.getTime() - from.getTime()));
    }
  }
  const days = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / DAY));
  const label =
    id === "month" || id === "lastMonth" ? faMonth(from) : id === "today" || id === "yesterday" || days === 1 ? faDay(from) : `${faDay(from)} تا ${faDay(new Date(to.getTime() - 1))}`;
  return { id, from, to, prevFrom, prevTo, days, label, prevLabel };
}

interface SoldOrder {
  createdAt: Date;
  subtotal: number;
  discount?: { amount?: number } | null;
  shippingFee?: number;
  tax?: number;
  total: number;
  channel?: string;
  items: { productId: string; sku: string; name: string; qty: number; lineTotal: number; unitCost?: number | null; priceKind?: string }[];
}

const soldIn = (from: Date, to: Date) =>
  Order.find({ ...SOLD, createdAt: { $gte: from, $lt: to } })
    .select("createdAt subtotal discount shippingFee tax total channel items.productId items.sku items.name items.qty items.lineTotal items.unitCost items.priceKind")
    .lean<SoldOrder[]>();

export const orderNet = (o: Pick<SoldOrder, "subtotal" | "discount">) => Math.max(0, o.subtotal - (o.discount?.amount || 0));
const channelOf = (o: SoldOrder) => (o.channel === "wholesale" || (!o.channel && o.items.some((i) => i.priceKind === "wholesale")) ? "wholesale" : "retail");

function summarize(orders: SoldOrder[], seeCost: boolean): PeriodMetrics {
  const m = { orders: 0, gross: 0, discount: 0, net: 0, shipping: 0, tax: 0, collected: 0 };
  const split = { wholesale: { orders: 0, net: 0 }, retail: { orders: 0, net: 0 } };
  let costedNet = 0;
  let cost = 0;
  for (const o of orders) {
    const net = orderNet(o);
    m.orders += 1;
    m.gross += o.subtotal;
    m.discount += o.discount?.amount || 0;
    m.net += net;
    m.shipping += o.shippingFee || 0;
    m.tax += o.tax || 0;
    m.collected += o.total;
    const ch = split[channelOf(o)];
    ch.orders += 1;
    ch.net += net;
    const ratio = o.subtotal > 0 ? net / o.subtotal : 1;
    for (const it of o.items) {
      if (typeof it.unitCost !== "number") continue;
      costedNet += Math.round(it.lineTotal * ratio);
      cost += it.unitCost * it.qty;
    }
  }
  return {
    ...m,
    profit: seeCost ? costedNet - cost : null,
    costCoverage: seeCost ? (m.net ? Math.min(1, costedNet / m.net) : 0) : null,
    aov: m.orders ? Math.round(m.net / m.orders) : 0,
    ...split,
  };
}

function buildSeries(orders: SoldOrder[], r: ResolvedRange): Pick<DashboardMetrics, "series" | "seriesUnit"> {
  if (r.days <= 1) {
    const series = Array.from({ length: 24 }, (_, h) => ({ label: h.toLocaleString("fa-IR"), net: 0, orders: 0 }));
    for (const o of orders) {
      const h = Math.min(23, Math.max(0, Math.floor((new Date(o.createdAt).getTime() - r.from.getTime()) / HOUR)));
      series[h].net += orderNet(o);
      series[h].orders += 1;
    }
    return { series, seriesUnit: "hour" };
  }
  if (r.days <= 62) {
    const series = Array.from({ length: r.days }, (_, i) => ({ label: faDay(new Date(r.from.getTime() + i * DAY)), net: 0, orders: 0 }));
    for (const o of orders) {
      const i = Math.min(r.days - 1, Math.max(0, Math.floor((new Date(o.createdAt).getTime() - r.from.getTime()) / DAY)));
      series[i].net += orderNet(o);
      series[i].orders += 1;
    }
    return { series, seriesUnit: "day" };
  }
  const buckets = new Map<string, { label: string; net: number; orders: number }>();
  for (let t = r.from.getTime(); t < r.to.getTime(); t += DAY) {
    const d = new Date(t);
    const k = monthKey(d);
    if (!buckets.has(k)) buckets.set(k, { label: faMonth(d), net: 0, orders: 0 });
  }
  for (const o of orders) {
    const b = buckets.get(monthKey(new Date(o.createdAt)));
    if (!b) continue;
    b.net += orderNet(o);
    b.orders += 1;
  }
  return { series: [...buckets.values()], seriesUnit: "month" };
}

async function sellers(orders: SoldOrder[]): Promise<DashboardMetrics["sellers"]> {
  const rows = new Map<string, SellerRow>();
  for (const o of orders) {
    const ratio = o.subtotal > 0 ? orderNet(o) / o.subtotal : 1;
    for (const it of o.items) {
      const r = rows.get(it.productId) || { productId: it.productId, sku: it.sku, name: it.name, qty: 0, net: 0 };
      r.qty += it.qty;
      r.net += Math.round(it.lineTotal * ratio);
      rows.set(it.productId, r);
    }
  }
  const sorted = [...rows.values()].sort((a, b) => b.net - a.net || b.qty - a.qty);
  const best = sorted.slice(0, 5);
  /* کم‌فروش: از کالاهایی که فروش داشته‌اند، آن‌هایی که در پرفروش‌ها نیستند */
  const worst = sorted.slice(5).reverse().slice(0, 5);
  const unsoldInStock = await Product.countDocuments({ stock: { $gt: 0 }, id: { $nin: [...rows.keys()] } });
  return { best, worst, unsoldInStock };
}

async function payments(from: Date, to: Date): Promise<DashboardMetrics["payments"]> {
  const rows = await Order.aggregate<{ _id: string; count: number; amount: number }>([
    { $match: { "payAttempts.createdAt": { $gte: from, $lt: to } } },
    { $unwind: "$payAttempts" },
    { $match: { "payAttempts.createdAt": { $gte: from, $lt: to } } },
    { $group: { _id: "$payAttempts.status", count: { $sum: 1 }, amount: { $sum: "$payAttempts.amount" } } },
  ]);
  const get = (s: string) => {
    const r = rows.find((x) => x._id === s);
    return { count: r?.count || 0, amount: r?.amount || 0 };
  };
  return { success: get("paid"), failed: get("failed"), pending: get("pending") };
}

export interface MetricsQuery {
  range?: string;
  from?: string;
  to?: string;
}

export async function dashboardMetrics(query: MetricsQuery, viewer: { seeCost: boolean }, now = new Date()): Promise<DashboardMetrics> {
  await ready();
  const id: RangeId = (RANGE_IDS as readonly string[]).includes(String(query.range)) ? (query.range as RangeId) : "month";
  const r = resolveRange(id, now, { from: query.from, to: query.to });
  const [cur, prev, pay] = await Promise.all([soldIn(r.from, r.to), soldIn(r.prevFrom, r.prevTo), payments(r.from, r.to)]);
  const current = summarize(cur, viewer.seeCost);
  const previous = summarize(prev, viewer.seeCost);
  return {
    range: { id, from: r.from.toISOString(), to: r.to.toISOString(), label: id === "custom" ? r.label : `${RANGE_LABEL[id]} — ${r.label}`, days: r.days, prevLabel: r.prevLabel },
    current,
    previous,
    change: {
      net: pctChange(current.net, previous.net),
      gross: pctChange(current.gross, previous.gross),
      orders: pctChange(current.orders, previous.orders),
      aov: pctChange(current.aov, previous.aov),
      profit: current.profit !== null && previous.profit !== null ? pctChange(current.profit, previous.profit) : null,
    },
    ...buildSeries(cur, r),
    payments: pay,
    sellers: await sellers(cur),
  };
}

/* ---------- سبد رهاشده و هشدارها ---------- */

const ABANDON_AFTER = HOUR;
const ABANDON_WINDOW = 14 * DAY;

function abandonedFilter(now: Date) {
  return {
    role: "customer" as const,
    "cart.updatedAt": { $gte: new Date(now.getTime() - ABANDON_WINDOW), $lte: new Date(now.getTime() - ABANDON_AFTER) },
    "cart.lines.0": { $exists: true },
  };
}

/** سبدهایی که بیش از یک ساعت دست نخورده‌اند و سفارش نشده‌اند (تا ۱۴ روز)، تازه‌ترین اول */
export async function abandonedCarts(now = new Date(), limit = 100): Promise<AbandonedCart[]> {
  await ready();
  const users = await User.find(abandonedFilter(now)).sort({ "cart.updatedAt": -1 }).limit(limit).select("phone name cart").lean();
  const ids = [...new Set(users.flatMap((u) => u.cart.lines.map((l) => l.productId)))];
  const products = await Product.find({ id: { $in: ids } }).select("id name price variants.id variants.price variants.label").lean();
  const byId = new Map(products.map((p) => [p.id, p]));
  return users.map((u) => {
    let value = 0;
    let qty = 0;
    const items: AbandonedCart["items"] = [];
    for (const l of u.cart.lines) {
      const p = byId.get(l.productId);
      if (!p) continue;
      const v = l.variantId ? (p.variants || []).find((x) => x.id === l.variantId) : null;
      value += ((v?.price ?? p.price) || 0) * l.qty;
      qty += l.qty;
      items.push({ name: v?.label ? `${p.name} — ${v.label}` : p.name, qty: l.qty });
    }
    return { phone: u.phone, name: u.name || "", lines: items.length, qty, value, updatedAt: new Date(u.cart.updatedAt || now).toISOString(), items: items.slice(0, 4) };
  });
}

export async function dashboardAlertsV3(now = new Date()): Promise<DashboardAlertsV3> {
  await ready();
  const [pendingOrders, payPending, unansweredRequests, pendingWholesale, stock, carts, unpaid] = await Promise.all([
    Order.countDocuments({ status: "pending", $or: [{ paymentStatus: "paid" }, { paymentMethod: "cod" }] }),
    Order.countDocuments({ paymentMethod: "online", paymentStatus: { $ne: "paid" }, status: { $ne: "cancelled" }, "payAttempts.status": "pending" }),
    PartRequest.countDocuments({ status: "new" }),
    User.countDocuments({ "wholesaleRequest.status": "pending" }),
    inventoryCounts(),
    abandonedCarts(now, 500),
    Order.aggregate<{ count: number; amount: number }>([
      {
        $match: {
          paymentMethod: "online",
          paymentStatus: { $ne: "paid" },
          status: { $ne: "cancelled" },
          createdAt: { $gte: new Date(now.getTime() - 7 * DAY), $lte: new Date(now.getTime() - HOUR) },
        },
      },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$total" } } },
    ]),
  ]);
  return {
    pendingOrders,
    payPending,
    unansweredRequests,
    pendingWholesale,
    lowStock: stock.low,
    outOfStock: stock.out,
    abandoned: { count: carts.length, value: carts.reduce((s, c) => s + c.value, 0) },
    unpaidCheckouts: { count: unpaid[0]?.count || 0, amount: unpaid[0]?.amount || 0 },
  };
}
