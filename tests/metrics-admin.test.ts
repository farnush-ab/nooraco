import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let M: typeof import("../lib/admin/metrics");
let Order: typeof import("../models/Order").Order;
before(async () => {
  db = await startTestDb();
  delete process.env.IPPANEL_API_KEY;
  M = await import("../lib/admin/metrics");
  ({ Order } = await import("../models/Order"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

/* ۱۴۰۵/۱۰/۱۵ ساعت ۱۴ تهران */
const NOW = new Date("2027-01-05T10:30:00Z");
const HOUR = 3_600_000;
let n = 0;
async function order(at: Date, items: { productId: string; qty: number; unitPrice: number; unitCost?: number | null }[], over: Record<string, unknown> = {}) {
  const lines = items.map((it) => ({ productId: it.productId, sku: `S-${it.productId}`, name: `کالا ${it.productId}`, qty: it.qty, unitPrice: it.unitPrice, lineTotal: it.qty * it.unitPrice, unitCost: it.unitCost ?? null, variantId: "", unitLabel: "", priceKind: "retail" as const }));
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  return Order.create({
    orderNo: `M${++n}`,
    viewToken: "t",
    userId: new Types.ObjectId(),
    customer: { name: "x", phone: "09121110001" },
    address: null,
    items: lines,
    subtotal,
    shippingMethod: { id: "post", label: "پست", eta: "" },
    shippingFee: 30_000,
    total: subtotal + 30_000,
    paymentMethod: "online",
    paymentStatus: "paid",
    createdAt: at,
    ...over,
  });
}

test("ranges follow the Tehran day and the Jalali month", () => {
  const today = M.resolveRange("today", NOW);
  assert.equal(today.from.toISOString(), "2027-01-04T20:30:00.000Z", "Tehran midnight");
  assert.equal(today.prevTo.getTime() - today.prevFrom.getTime(), today.to.getTime() - today.from.getTime(), "same length");
  const month = M.resolveRange("month", NOW);
  assert.equal(M.jalaliDay(month.from), 1, "month starts on the 1st");
  assert.equal(M.jalaliDay(month.prevFrom), 1, "previous month starts on the 1st too");
  const last = M.resolveRange("lastMonth", NOW);
  assert.equal(last.to.getTime(), month.from.getTime());
  const custom = M.resolveRange("custom", NOW, { from: "2027-01-01", to: "2027-01-03" });
  assert.equal(custom.days, 3);
  assert.throws(() => M.resolveRange("custom", NOW, { from: "2027-01-05", to: "2027-01-01" }), /بازه/);
});

test("one definition of gross, net, profit and AOV; cancelled and unpaid are not sales", async () => {
  const at = new Date(NOW.getTime() - 2 * HOUR);
  /* ۲ × ۱۰۰٬۰۰۰ با بهای ۶۰٬۰۰۰ + ۱ × ۵۰٬۰۰۰ بی‌بها؛ ۲۵٬۰۰۰ تخفیف */
  await order(at, [{ productId: "a", qty: 2, unitPrice: 100_000, unitCost: 60_000 }, { productId: "b", qty: 1, unitPrice: 50_000 }], {
    discount: { code: "X", percent: 10, amount: 25_000 },
    total: 250_000 - 25_000 + 30_000,
  });
  await order(at, [{ productId: "a", qty: 1, unitPrice: 100_000, unitCost: 60_000 }], { channel: "wholesale" });
  await order(at, [{ productId: "a", qty: 9, unitPrice: 100_000 }], { status: "cancelled" });
  await order(at, [{ productId: "a", qty: 9, unitPrice: 100_000 }], { paymentStatus: "unpaid" });
  /* دیروز: دوره‌ی قبل */
  await order(new Date(NOW.getTime() - 26 * HOUR), [{ productId: "b", qty: 2, unitPrice: 50_000 }]);

  const d = await M.dashboardMetrics({ range: "today" }, { seeCost: true }, NOW);
  assert.equal(d.current.orders, 2);
  assert.equal(d.current.gross, 350_000, "gross = goods before discount");
  assert.equal(d.current.discount, 25_000);
  assert.equal(d.current.net, 325_000, "net = gross − discount, no shipping or tax");
  assert.equal(d.current.shipping, 60_000);
  assert.equal(d.current.aov, 162_500, "AOV = net / orders");
  /* سود فقط روی اقلام بهادار: سهم تخفیف به نسبت مبلغ */
  const costedNet = Math.round(200_000 * (225_000 / 250_000)) + 100_000;
  assert.equal(d.current.profit, costedNet - 180_000);
  assert.ok((d.current.costCoverage ?? 0) > 0.8 && (d.current.costCoverage ?? 0) < 0.9);
  assert.deepEqual([d.current.wholesale.orders, d.current.wholesale.net], [1, 100_000]);
  assert.deepEqual([d.current.retail.orders, d.current.retail.net], [1, 225_000]);
  assert.equal(d.previous.net, 100_000);
  assert.equal(d.change.net, 225, "+225% vs yesterday");
  assert.equal(d.series.length, 24, "hourly for a single day");
  assert.equal(d.series.reduce((s, x) => s + x.net, 0), 325_000);

  assert.equal(d.sellers.best[0].productId, "a");
  assert.equal(d.sellers.best[0].qty, 3);

  const hidden = await M.dashboardMetrics({ range: "today" }, { seeCost: false }, NOW);
  assert.equal(hidden.current.profit, null, "no cost data for roles that cannot see cost");
  assert.equal(hidden.current.costCoverage, null);
});

test("payments: success and failure counts and amounts in the range", async () => {
  const at = new Date(NOW.getTime() - HOUR);
  await order(at, [{ productId: "c", qty: 1, unitPrice: 40_000 }], {
    paymentStatus: "unpaid",
    payAttempts: [
      { transid: "f1", amount: 70_000, status: "failed", createdAt: at },
      { transid: "f2", amount: 70_000, status: "failed", createdAt: at },
    ],
  });
  await order(at, [{ productId: "c", qty: 1, unitPrice: 40_000 }], { payAttempts: [{ transid: "p1", amount: 70_000, status: "paid", createdAt: at }] });
  const d = await M.dashboardMetrics({ range: "today" }, { seeCost: false }, NOW);
  assert.deepEqual(d.payments.failed, { count: 2, amount: 140_000 });
  assert.deepEqual(d.payments.success, { count: 1, amount: 70_000 });
});

test("alerts: abandoned carts with value, unanswered requests, stock", async () => {
  const { User } = await import("../models/User");
  const { Product } = await import("../models/Product");
  const p = await Product.findOne({ price: { $gt: 0 } }).lean();
  assert.ok(p);
  await User.create({ phone: "09125550001", name: "سبد رها", cart: { lines: [{ productId: p.id, variantId: "", qty: 2 }], updatedAt: new Date(Date.now() - 3 * HOUR) } });
  await User.create({ phone: "09125550002", cart: { lines: [{ productId: p.id, variantId: "", qty: 1 }], updatedAt: new Date(Date.now() - 5 * 60_000) } });
  const a = await M.dashboardAlertsV3();
  assert.equal(a.abandoned.count, 1, "fresh carts are not abandoned yet");
  const list = await M.abandonedCarts();
  assert.equal(list[0].phone, "09125550001");
  assert.equal(list[0].lines, 1);
  assert.ok(list[0].value >= 2 * (p.price || 0) - 1);
  assert.equal(a.abandoned.value, list[0].value);
  assert.equal(typeof a.lowStock, "number");
  assert.equal(typeof a.outOfStock, "number");
  assert.equal(typeof a.unansweredRequests, "number");
});
