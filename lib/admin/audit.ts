/* تاریخچه‌ی فعالیت کارکنان و گزارش عملکرد (سند ۳.۰، بخش ۱۱). ثبت هیچ‌وقت کار اصلی را خراب نمی‌کند. */
import { dbConnect } from "@/lib/mongodb";
import { STAFF_ROLES, TEAM_ROLE_LABEL, type StaffRole } from "@/lib/roles";
export { ACTION_LABEL } from "@/lib/roles";
import { escapeRegex } from "@/lib/text";
import { AuditLog } from "@/models/AuditLog";
import { Order } from "@/models/Order";
import { User } from "@/models/User";

export interface Actor {
  phone: string;
  name?: string;
  role?: string;
}

export interface ActivityEntry {
  at: string;
  actorPhone: string;
  actorName: string;
  actorRole: string;
  action: string;
  summary: string;
  target: string;
}

export async function logActivity(actor: Actor, action: string, summary: string, target = "", meta: Record<string, unknown> | null = null): Promise<void> {
  try {
    await dbConnect();
    await AuditLog.create({
      at: new Date(),
      actorPhone: actor.phone,
      actorName: actor.name || "",
      actorRole: actor.role || "",
      action,
      summary: summary.slice(0, 300),
      target: target.slice(0, 80),
      meta,
    });
  } catch (err) {
    console.error("[audit]", err);
  }
}

export interface ActivityQuery {
  actor?: string;
  action?: string;
  target?: string;
  page?: number;
  pageSize?: number;
}

export async function listActivity(q: ActivityQuery = {}): Promise<{ items: ActivityEntry[]; total: number; page: number; pageSize: number }> {
  await dbConnect();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(q.pageSize) || 30)));
  const page = Math.max(1, Math.floor(Number(q.page) || 1));
  const filter: Record<string, unknown> = {};
  if (q.actor) filter.actorPhone = String(q.actor);
  if (q.action) filter.action = String(q.action);
  if (q.target) filter.target = new RegExp(escapeRegex(String(q.target).slice(0, 60)), "i");
  const [docs, total] = await Promise.all([
    AuditLog.find(filter).sort({ at: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return {
    items: docs.map((d) => ({
      at: d.at.toISOString(),
      actorPhone: d.actorPhone,
      actorName: d.actorName,
      actorRole: d.actorRole,
      action: d.action,
      summary: d.summary,
      target: d.target,
    })),
    total,
    page,
    pageSize,
  };
}

export interface StaffPerformance {
  phone: string;
  name: string;
  role: string;
  roleLabel: string;
  /** همه‌ی کارهای ثبت‌شده در بازه */
  actions: number;
  /** تعداد هر نوع کار */
  byAction: Record<string, number>;
  /** تغییر وضعیت سفارش (تأیید، ارسال، …) در بازه */
  orderSteps: number;
  lastActiveAt: string | null;
}

/** گزارش عملکرد کارکنان در n روز گذشته */
export async function staffPerformance(days = 30, now = new Date()): Promise<StaffPerformance[]> {
  await dbConnect();
  const since = new Date(now.getTime() - Math.max(1, Math.min(365, days)) * 86_400_000);
  const staff = await User.find({ role: { $in: [...STAFF_ROLES] } }).select("phone name role").lean();
  const rows = await AuditLog.aggregate<{ _id: { p: string; a: string }; n: number; last: Date }>([
    { $match: { at: { $gte: since } } },
    { $group: { _id: { p: "$actorPhone", a: "$action" }, n: { $sum: 1 }, last: { $max: "$at" } } },
  ]);
  /* سفارش‌ها نام یا شماره‌ی کارمند را در statusHistory.by دارند */
  const steps = await Order.aggregate<{ _id: string; n: number }>([
    { $match: { "statusHistory.at": { $gte: since } } },
    { $unwind: "$statusHistory" },
    { $match: { "statusHistory.at": { $gte: since }, "statusHistory.by": { $nin: ["customer", "system", ""] } } },
    { $group: { _id: "$statusHistory.by", n: { $sum: 1 } } },
  ]);
  const stepsBy = new Map(steps.map((s) => [s._id, s.n]));
  return staff
    .map((u) => {
      const mine = rows.filter((r) => r._id.p === u.phone);
      const byAction: Record<string, number> = {};
      let last: Date | null = null;
      for (const r of mine) {
        byAction[r._id.a] = (byAction[r._id.a] || 0) + r.n;
        if (!last || r.last > last) last = r.last;
      }
      const role = u.role as StaffRole;
      return {
        phone: u.phone,
        name: u.name || "",
        role,
        roleLabel: TEAM_ROLE_LABEL[role]?.split("—")[0].trim() || role,
        actions: mine.reduce((s, r) => s + r.n, 0),
        byAction,
        orderSteps: (stepsBy.get(u.phone) || 0) + (u.name ? stepsBy.get(u.name) || 0 : 0),
        lastActiveAt: last ? last.toISOString() : null,
      };
    })
    .sort((a, b) => b.actions - a.actions || b.orderSteps - a.orderSteps);
}

/* ——— تاریخچه‌ی تغییر قیمت در همه‌ی محصولات ——— */

export interface PriceChangeEntry {
  at: string;
  productId: string;
  name: string;
  sku: string;
  price: number | null;
  prevPrice: number | null;
  wholesalePrice: number | null;
  prevWholesalePrice: number | null;
  costPrice: number | null;
  prevCostPrice: number | null;
  by: string;
  approvedBy: string;
}

export async function priceChanges(q: { seeCost: boolean; q?: string; page?: number }): Promise<{ items: PriceChangeEntry[]; total: number; page: number; pageSize: number }> {
  await dbConnect();
  const { Product } = await import("@/models/Product");
  const pageSize = 30;
  const page = Math.max(1, Math.floor(q.page || 1));
  const term = (q.q || "").trim();
  const match: Record<string, unknown> = { "priceHistory.0": { $exists: true } };
  if (term) match.$or = [{ name: { $regex: escapeRegex(term), $options: "i" } }, { sku: { $regex: escapeRegex(term), $options: "i" } }];
  const [res] = await Product.aggregate([
    { $match: match },
    { $project: { id: 1, name: 1, sku: 1, priceHistory: 1 } },
    { $unwind: { path: "$priceHistory", includeArrayIndex: "i" } },
    { $sort: { "priceHistory.at": -1, _id: 1 } },
    {
      $facet: {
        total: [{ $count: "n" }],
        items: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
      },
    },
  ]);
  /* مقدار قبلی = سطر بعدی همان محصول در تاریخچه (تاریخچه از جدید به قدیم است) */
  const ids = [...new Set<string>((res?.items || []).map((r: { id: string }) => r.id))];
  const hist = new Map((await Product.find({ id: { $in: ids } }, { id: 1, priceHistory: 1 }).lean()).map((p) => [p.id, p.priceHistory || []]));
  const items: PriceChangeEntry[] = (res?.items || []).map((r: { id: string; name: string; sku: string; i: number; priceHistory: { at: Date; by: string; approvedBy?: string; price: number | null; wholesalePrice: number | null; costPrice: number | null } }) => {
    const prev = hist.get(r.id)?.[r.i + 1] as typeof r.priceHistory | undefined;
    const h = r.priceHistory;
    return {
      at: new Date(h.at).toISOString(),
      productId: r.id,
      name: r.name,
      sku: r.sku,
      price: h.price ?? null,
      prevPrice: prev ? prev.price ?? null : null,
      wholesalePrice: h.wholesalePrice ?? null,
      prevWholesalePrice: prev ? prev.wholesalePrice ?? null : null,
      costPrice: q.seeCost ? h.costPrice ?? null : null,
      prevCostPrice: q.seeCost && prev ? prev.costPrice ?? null : null,
      by: h.by || "",
      approvedBy: h.approvedBy || "",
    };
  });
  return { items, total: res?.total?.[0]?.n || 0, page, pageSize };
}
