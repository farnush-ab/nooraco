import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { startTestDb } from "./helpers/db";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let O: typeof import("../lib/sales/orders");
let L: typeof import("../lib/sales/lifecycle");
let W: typeof import("../lib/sales/wallet-server");
let C: typeof import("../lib/sales/coupon-server");
let Order: typeof import("../models/Order").Order;
let User: typeof import("../models/User").User;
let WalletTxn: typeof import("../models/Wallet").WalletTxn;

before(async () => {
  db = await startTestDb();
  env.AQAYEPARDAKHT_SANDBOX = "1";
  env.PAYMENT_LOG = "0";
  delete env.IPPANEL_API_KEY;
  O = await import("../lib/sales/orders");
  L = await import("../lib/sales/lifecycle");
  W = await import("../lib/sales/wallet-server");
  C = await import("../lib/sales/coupon-server");
  ({ Order } = await import("../models/Order"));
  ({ User } = await import("../models/User"));
  ({ WalletTxn } = await import("../models/Wallet"));
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
  await WalletTxn.syncIndexes();
});
after(async () => db.stop());

const staff = { phone: "09120000000", name: "مدیر سفارش" };
const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};
const balance = async (id: string) => (await User.findById(id).lean())?.walletBalance;

async function order(over: Record<string, unknown> = {}) {
  const u = await makeCustomer();
  const o = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online", ...over } as never, u);
  return { u, o };
}
async function paidOrder(over: Record<string, unknown> = {}) {
  const r = await order(over);
  await Order.updateOne({ orderNo: r.o.orderNo }, { $set: { paymentStatus: "paid" } });
  return r;
}

test("only the allowed transitions; history records who did it", async () => {
  const { o } = await paidOrder();
  assert.match((await fail(L.advanceOrder(o.orderNo, "shipped", staff)))?.message || "", /مجاز نیست/);
  assert.equal((await fail(L.advanceOrder(o.orderNo, "cancelled", staff)))?.status, 400);
  const c = await L.advanceOrder(o.orderNo, "confirmed", staff);
  assert.equal(c.status, "confirmed");
  /* نام/شماره‌ی کارمند به مشتری نشان داده نمی‌شود؛ در دیتابیس می‌ماند */
  assert.deepEqual(c.statusHistory.map((h) => [h.status, h.by]), [
    ["pending", "customer"],
    ["confirmed", "shop"],
  ]);
  assert.equal((await Order.findOne({ orderNo: o.orderNo }).lean())!.statusHistory.at(-1)?.by, "مدیر سفارش");
  const packed = await L.advanceOrder(o.orderNo, "packing", { phone: "09121111111", name: "" });
  assert.ok(!JSON.stringify(packed).includes("09121111111"));
  const last = (await Order.findOne({ orderNo: o.orderNo }).lean())!.statusHistory.at(-1);
  assert.equal(last?.by, "09121111111");
  assert.equal((await fail(L.advanceOrder("N999999", "confirmed", staff)))?.status, 404);
});

test("an unpaid online order cannot be confirmed; cash on delivery can", async () => {
  const { o } = await order();
  assert.match((await fail(L.advanceOrder(o.orderNo, "confirmed", staff)))?.message || "", /پرداخت نشده/);
  const cod = await order({ pay: "cod", shippingMethod: "pickup" });
  assert.equal((await L.advanceOrder(cod.o.orderNo, "confirmed", staff)).status, "confirmed");
});

test("shipping by post needs a tracking code; pickup does not", async () => {
  const { o } = await paidOrder();
  await L.advanceOrder(o.orderNo, "confirmed", staff);
  await L.advanceOrder(o.orderNo, "packing", staff);
  assert.match((await fail(L.advanceOrder(o.orderNo, "shipped", staff)))?.message || "", /کد رهگیری/);
  const s = await L.advanceOrder(o.orderNo, "shipped", staff, { trackingCode: " ۱۲۳۴۵۶ ", carrier: "" });
  assert.equal(s.trackingCode, "123456");
  assert.equal(s.carrier, "پست پیشتاز");
  const fixed = await L.setTracking(o.orderNo, "654321", "تیپاکس");
  assert.deepEqual([fixed.trackingCode, fixed.carrier], ["654321", "تیپاکس"]);
  const pick = await order({ pay: "cod", shippingMethod: "pickup" });
  for (const to of ["confirmed", "packing", "shipped"] as const) await L.advanceOrder(pick.o.orderNo, to, staff);
  assert.equal((await fail(L.setTracking(pick.o.orderNo + "x", "1", "")))?.status, 404);
  const pending = await order();
  assert.match((await fail(L.setTracking(pending.o.orderNo, "1", "")))?.message || "", /ارسال شد/);
});

test("delivered cash-on-delivery becomes paid; cashback is granted once", async () => {
  await setSettings({ "wallet.cashbackPercent": 2 });
  const { u, o } = await order({ pay: "cod", shippingMethod: "pickup" });
  for (const to of ["confirmed", "packing", "shipped", "delivered"] as const) await L.advanceOrder(o.orderNo, to, staff);
  const d = await Order.findOne({ orderNo: o.orderNo }).lean();
  assert.equal(d?.paymentStatus, "paid");
  assert.equal(d?.cashback, 4_800); // ۲٪ از ۲۴۰٬۰۰۰ (کالا، بدون ارسال)
  assert.equal(await balance(u.id), 4_800);
  await Promise.all([L.grantCashback(o.orderNo), L.grantCashback(o.orderNo)]);
  assert.equal(await balance(u.id), 4_800);
  assert.equal(await WalletTxn.countDocuments({ orderNo: o.orderNo, type: "cashback" }), 1);
  await setSettings({ "wallet.cashbackPercent": 0 });
});

test("two concurrent status changes: one wins, the other gets 409", async () => {
  const { o } = await paidOrder();
  const results = await Promise.allSettled([L.advanceOrder(o.orderNo, "confirmed", staff), L.advanceOrder(o.orderNo, "confirmed", staff)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason as { status: number }).status, 409);
  /* کلیک دوم بعد از اولی (صفحه‌ی کهنه): همان ۴۰۹، نه «از تأیید شد به تأیید شد مجاز نیست» */
  const late = await fail(L.advanceOrder(o.orderNo, "confirmed", staff));
  assert.equal(late?.status, 409);
  assert.match(late?.message || "", /همین الان/);
});

test("admin cancel of an online-paid order refunds once (even if cancelled twice at once) and frees the coupon", async () => {
  await C.createCoupon({ code: "LIFE20", percent: 20 });
  const { u, o } = await paidOrder({ couponCode: "LIFE20" });
  await L.advanceOrder(o.orderNo, "confirmed", staff);
  const results = await Promise.allSettled([
    L.adminCancelOrder(o.orderNo, staff, { refundPaid: true }),
    L.adminCancelOrder(o.orderNo, staff, { refundPaid: true }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const total = 240_000 - 48_000 + 90_000;
  assert.equal(await balance(u.id), total);
  assert.equal((await Order.findOne({ orderNo: o.orderNo }).lean())?.refundedToWallet, total);
  await C.validateCouponForOrder("LIFE20", { phone: u.phone });
  assert.match((await fail(L.adminCancelOrder(o.orderNo, staff, { refundPaid: true })))?.message || "", /قابل لغو نیست/);
});

test("admin cancel without refundPaid still returns the wallet share", async () => {
  const u = await makeCustomer();
  await W.creditWallet({ userId: u.id, amount: 50_000, type: "admin_credit", sms: false });
  const o = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online", useWallet: true }, u);
  await Order.updateOne({ orderNo: o.orderNo }, { $set: { paymentStatus: "paid" } });
  const c = await L.adminCancelOrder(o.orderNo, staff, { refundPaid: false });
  assert.equal(c.status, "cancelled");
  assert.equal(await balance(u.id), 50_000);
  const delivered = await order({ pay: "cod", shippingMethod: "pickup" });
  for (const to of ["confirmed", "packing", "shipped", "delivered"] as const) await L.advanceOrder(delivered.o.orderNo, to, staff);
  assert.equal((await fail(L.adminCancelOrder(delivered.o.orderNo, staff, { refundPaid: true })))?.status, 400);
});

test("a failing SMS panel never breaks a status change", async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(500);
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  env.IPPANEL_API_KEY = "test-key";
  env.IPPANEL_FROM = "3000";
  env.IPPANEL_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  env.IPPANEL_PATTERN_ORDER_CONFIRMED = "pat";
  const warn = console.warn;
  console.warn = () => {};
  try {
    const { o } = await paidOrder();
    assert.equal((await L.advanceOrder(o.orderNo, "confirmed", staff)).status, "confirmed");
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    console.warn = warn;
    server.close();
    for (const k of ["IPPANEL_API_KEY", "IPPANEL_FROM", "IPPANEL_BASE_URL", "IPPANEL_PATTERN_ORDER_CONFIRMED"]) delete env[k];
  }
});
