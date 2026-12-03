import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let Rp: typeof import("../lib/admin/reports");
let In: typeof import("../lib/admin/insights");
let Order: typeof import("../models/Order").Order;
before(async () => {
  db = await startTestDb();
  delete process.env.IPPANEL_API_KEY;
  Rp = await import("../lib/admin/reports");
  In = await import("../lib/admin/insights");
  ({ Order } = await import("../models/Order"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

const DAY = 86_400_000;
let n = 0;
async function order(phone: string, daysAgo: number, total: number, over: Record<string, unknown> = {}) {
  await Order.create({
    orderNo: `T${++n}`,
    viewToken: "t",
    userId: new Types.ObjectId(),
    customer: { name: `مشتری ${phone.slice(-2)}`, phone },
    address: { province: "اصفهان", city: "اصفهان", address: "x", postalCode: "1234567890", recipientName: "x", recipientPhone: phone },
    items: [{ productId: "p1", sku: "SKU-1", name: "تسمه", qty: 2, unitPrice: total / 2, lineTotal: total }],
    subtotal: total,
    shippingMethod: { id: "post", label: "پست", eta: "" },
    shippingFee: 0,
    total,
    paymentMethod: "online",
    paymentStatus: "paid",
    createdAt: new Date(Date.now() - daysAgo * DAY),
    ...over,
  });
}

test("jalali months and the sales report", async () => {
  assert.equal(Rp.jalaliMonthKey(new Date("2026-03-21T12:00:00Z")), "1405-01");
  const months = Rp.lastJalaliMonths(12, new Date("2026-03-21T12:00:00Z"));
  assert.equal(months.length, 12);
  assert.equal(months[11].key, "1405-01");
  assert.equal(months[0].key, "1404-02");

  await order("09121110001", 1, 100_000);
  await order("09121110001", 2, 50_000, { address: null });
  await order("09121110002", 1, 80_000, { paymentStatus: "unpaid" });
  await order("09121110003", 1, 70_000, { status: "cancelled" });
  const r = await Rp.salesReport();
  assert.equal(r.totals.revenue, 150_000);
  assert.equal(r.totals.orders, 2);
  assert.deepEqual(r.byProvince.map((p) => [p.name, p.revenue]), [["اصفهان", 100_000], ["تحویل حضوری", 50_000]]);
  assert.deepEqual(r.topSkus[0], { sku: "SKU-1", name: "تسمه", qty: 4, revenue: 150_000 });
  assert.equal(r.months.reduce((sum, m) => sum + m.revenue, 0), 150_000);
});

test("segments and the at-risk list", async () => {
  assert.equal(In.segmentOf(1, 5), "new");
  assert.equal(In.segmentOf(1, 45), "one_time");
  assert.equal(In.segmentOf(3, 10), "active");
  assert.equal(In.segmentOf(6, 10), "loyal");
  assert.equal(In.segmentOf(3, 90), "at_risk");
  assert.equal(In.segmentOf(3, 200), "lost");
  await order("09122220001", 70, 300_000);
  await order("09122220001", 100, 300_000);
  const o = await In.insightsOverview();
  assert.ok(o.counts.at_risk >= 1);
  assert.equal(o.atRisk[0].phone, "09122220001");
  assert.equal(o.atRisk[0].spent, 600_000);
});

test("winback creates a personal code for that phone only", async () => {
  const { User } = await import("../models/User");
  await User.create({ phone: "09122220001", name: "علی" });
  const c = await In.sendWinback({ phone: "09122220001", percent: 15, days: 14 });
  assert.equal(c.kind, "personal");
  assert.equal(c.phone, "09122220001");
  assert.match(c.code, /^BACK[0-9A-F]{6}$/);
  await assert.rejects(In.sendWinback({ phone: "09122229999" }), /پیدا نشد/);
  await assert.rejects(In.sendWinback({ phone: "09122220001", days: 400 }), /۱ تا ۹۰/);
});

test("dashboard alerts", async () => {
  const before = (await Rp.dashboardAlerts()).today;
  await order("09123330001", 0, 40_000);
  const a = await Rp.dashboardAlerts();
  assert.equal(a.today.orders, before.orders + 1);
  assert.equal(a.today.revenue, before.revenue + 40_000);
  assert.equal(typeof a.pendingOrders, "number");
});
