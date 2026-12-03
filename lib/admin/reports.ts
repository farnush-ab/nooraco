/* گزارش‌های فروش و هشدارهای داشبورد. فروش = سفارش‌های پرداخت‌شده‌ی لغونشده. */
import { getCatalogMeta } from "@/lib/catalog-server";
import { Order } from "@/models/Order";
import { PartRequest } from "@/models/PartRequest";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import { ready } from "./common";

const SOLD: Record<string, unknown> = { paymentStatus: "paid", status: { $ne: "cancelled" } };

/** کلید ماه شمسی «۱۴۰۵-۰۹» از تاریخ (به وقت تهران) */
export function jalaliMonthKey(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit" }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value || "";
  const m = parts.find((p) => p.type === "month")?.value || "";
  return `${y}-${m.padStart(2, "0")}`;
}

const MONTH_FA = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

/** n ماه شمسی آخر، قدیمی‌ترین اول */
export function lastJalaliMonths(n: number, now = new Date()): { key: string; label: string }[] {
  let [y, m] = jalaliMonthKey(now).split("-").map(Number);
  const out: { key: string; label: string }[] = [];
  for (let i = 0; i < n; i++) {
    out.unshift({ key: `${y}-${String(m).padStart(2, "0")}`, label: `${MONTH_FA[m - 1]} ${y.toLocaleString("fa-IR", { useGrouping: false })}` });
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

export interface SalesReport {
  months: { key: string; label: string; revenue: number; orders: number }[];
  topSkus: { sku: string; name: string; qty: number; revenue: number }[];
  byBrand: { name: string; revenue: number }[];
  byProvince: { name: string; revenue: number; orders: number }[];
  totals: { revenue: number; orders: number; avg: number };
}

export async function salesReport(now = new Date()): Promise<SalesReport> {
  await ready();
  const months = lastJalaliMonths(12, now);
  const since = new Date(now.getTime() - 400 * 86_400_000);
  const docs = await Order.find({ ...SOLD, createdAt: { $gte: since } })
    .select("createdAt total subtotal discount items address")
    .lean();
  const monthMap = new Map(months.map((m) => [m.key, { ...m, revenue: 0, orders: 0 }]));
  const skus = new Map<string, { sku: string; name: string; qty: number; revenue: number }>();
  const byProductRevenue = new Map<string, number>();
  const provinces = new Map<string, { name: string; revenue: number; orders: number }>();
  let revenue = 0;
  let count = 0;
  for (const o of docs) {
    const mm = monthMap.get(jalaliMonthKey(new Date(o.createdAt)));
    if (!mm) continue;
    mm.revenue += o.total;
    mm.orders += 1;
    revenue += o.total;
    count += 1;
    /* سهم هر قلم از تخفیف به نسبت مبلغش؛ تا جمع برندها با فروش کالا بخواند */
    const ratio = o.subtotal > 0 ? (o.subtotal - (o.discount?.amount || 0)) / o.subtotal : 1;
    for (const it of o.items) {
      const s = skus.get(it.sku) || { sku: it.sku, name: it.name, qty: 0, revenue: 0 };
      s.qty += it.qty;
      s.revenue += Math.round(it.lineTotal * ratio);
      skus.set(it.sku, s);
      byProductRevenue.set(it.productId, (byProductRevenue.get(it.productId) || 0) + Math.round(it.lineTotal * ratio));
    }
    const pname = o.address?.province || "تحویل حضوری";
    const p = provinces.get(pname) || { name: pname, revenue: 0, orders: 0 };
    p.revenue += o.total;
    p.orders += 1;
    provinces.set(pname, p);
  }
  const products = await Product.find({ id: { $in: [...byProductRevenue.keys()] } }).select("id brand").lean();
  const brandOf = new Map(products.map((p) => [p.id, p.brand || ""]));
  const brandNames = new Map((await getCatalogMeta()).brands.map((b) => [b.id, b.name]));
  const brands = new Map<string, number>();
  for (const [pid, rev] of byProductRevenue) {
    const name = brandNames.get(brandOf.get(pid) || "") || "بدون برند";
    brands.set(name, (brands.get(name) || 0) + rev);
  }
  const byRevenue = <T extends { revenue: number }>(a: T, b: T) => b.revenue - a.revenue;
  return {
    months: [...monthMap.values()],
    topSkus: [...skus.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 10),
    byBrand: [...brands.entries()].map(([name, rev]) => ({ name, revenue: rev })).sort(byRevenue),
    byProvince: [...provinces.values()].sort(byRevenue),
    totals: { revenue, orders: count, avg: count ? Math.round(revenue / count) : 0 },
  };
}

export interface DashboardAlerts {
  today: { orders: number; revenue: number };
  pendingOrders: number;
  payPending: number;
  newPartRequests: number;
  pendingWholesale: number;
}

/** شروع امروز به وقت تهران */
function tehranDayStart(now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(now);
  return new Date(`${ymd}T00:00:00+03:30`);
}

export async function dashboardAlerts(now = new Date()): Promise<DashboardAlerts> {
  await ready();
  const start = tehranDayStart(now);
  const [today, pendingOrders, payPending, newPartRequests, pendingWholesale] = await Promise.all([
    Order.aggregate<{ n: number; revenue: number }>([
      { $match: { createdAt: { $gte: start }, status: { $ne: "cancelled" } } },
      { $group: { _id: null, n: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] } } } },
    ]),
    Order.countDocuments({ status: "pending", $or: [{ paymentStatus: "paid" }, { paymentMethod: "cod" }] }),
    Order.countDocuments({ paymentMethod: "online", paymentStatus: { $ne: "paid" }, status: { $ne: "cancelled" }, "payAttempts.status": "pending" }),
    PartRequest.countDocuments({ status: "new" }),
    User.countDocuments({ "wholesaleRequest.status": "pending" }),
  ]);
  return {
    today: { orders: today[0]?.n || 0, revenue: today[0]?.revenue || 0 },
    pendingOrders,
    payPending,
    newPartRequests,
    pendingWholesale,
  };
}
