/* شناخت مشتری (ساده‌شده از پرودید): بخش‌بندی بر اساس تعداد و تازگی سفارش، و پیامک بازگشت با کد شخصی */
import { randomBytes } from "node:crypto";
import { AdminError } from "@/lib/admin-error";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { notify } from "@/lib/sms";
import { Order } from "@/models/Order";
import { User } from "@/models/User";
import { createCoupon } from "@/lib/sales/coupon-server";
import type { CouponRecord } from "@/lib/sales/coupon";
import { ready } from "./common";
import { SEGMENTS, segmentOf, type InsightCustomer, type InsightsOverview, type Segment } from "./insights-shared";

export * from "./insights-shared";

const DAY = 86_400_000;

export async function insightsOverview(now = new Date()): Promise<InsightsOverview> {
  await ready();
  const rows = await Order.aggregate<{ _id: string; name: string; orders: number; spent: number; last: Date }>([
    { $match: { status: { $ne: "cancelled" } } },
    {
      $group: {
        _id: "$customer.phone",
        name: { $last: "$customer.name" },
        orders: { $sum: 1 },
        spent: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] } },
        last: { $max: "$createdAt" },
      },
    },
  ]);
  const counts = Object.fromEntries(SEGMENTS.map((s) => [s, 0])) as Record<Segment, number>;
  const atRisk: InsightCustomer[] = [];
  for (const r of rows) {
    const daysSince = Math.floor((now.getTime() - new Date(r.last).getTime()) / DAY);
    const segment = segmentOf(r.orders, daysSince);
    counts[segment] += 1;
    if (segment === "at_risk") {
      atRisk.push({ phone: r._id, name: r.name || "", orders: r.orders, spent: r.spent, lastOrderAt: new Date(r.last).toISOString(), daysSince, segment });
    }
  }
  atRisk.sort((a, b) => b.spent - a.spent);
  return { counts, atRisk: atRisk.slice(0, 50) };
}

/** کد تخفیف شخصی + پیامک «دلمان برایت تنگ شده» */
export async function sendWinback(raw: { phone?: unknown; percent?: unknown; days?: unknown }): Promise<CouponRecord> {
  await ready();
  const phone = normalizePhone(String(raw?.phone ?? ""));
  const user = phone ? await User.findOne({ phone }).lean() : null;
  if (!user) throw new AdminError("مشتری پیدا نشد", 404);
  const days = Number(toEnDigits(String(raw?.days ?? "14")));
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new AdminError("مهلت کد باید ۱ تا ۹۰ روز باشد", 400);
  const expires = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date(Date.now() + days * DAY));
  const coupon = await createCoupon({
    code: `BACK${randomBytes(3).toString("hex").toUpperCase()}`,
    percent: raw?.percent ?? 10,
    kind: "personal",
    phone: user.phone,
    expiresAt: expires,
    note: "پیامک بازگشت از شناخت مشتری",
  });
  void notify("winback", user.phone, { name: user.name || "", code: coupon.code, percent: coupon.percent.toLocaleString("fa-IR") });
  return coupon;
}
