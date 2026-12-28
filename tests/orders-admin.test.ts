import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let A: typeof import("../lib/admin/orders");
let O: typeof import("../lib/sales/orders");
before(async () => {
  db = await startTestDb();
  env.AQAYEPARDAKHT_SANDBOX = "1";
  delete env.IPPANEL_API_KEY;
  A = await import("../lib/admin/orders");
  O = await import("../lib/sales/orders");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
});
after(async () => db.stop());

const staff = { phone: "09120000000", name: "مدیر سفارش" };
const place = async (over: Record<string, unknown> = {}) => {
  const u = await makeCustomer({ name: "مریم کاظمی" });
  return { u, o: await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }], address: ADDRESS, shippingMethod: "post", pay: "online", ...over } as never, u) };
};

test("list: search by phone or order number, filter, counts", async () => {
  const a = await place();
  const b = await place({ pay: "cod", shippingMethod: "pickup" });
  const all = await A.listOrders({});
  assert.equal(all.counts.all, 2);
  assert.equal(all.counts.pending, 2);
  assert.equal(all.counts.unpaid, 1);
  assert.equal((await A.listOrders({ q: a.u.phone.slice(-6) })).items[0].orderNo, a.o.orderNo);
  assert.equal((await A.listOrders({ q: b.o.orderNo })).total, 1);
  assert.equal((await A.listOrders({ q: "مریم" })).total, 2);
  assert.deepEqual((await A.listOrders({ filter: "unpaid" })).items.map((x) => x.orderNo), [a.o.orderNo]);
  assert.equal((await A.listOrders({ filter: "shipped" })).total, 0);
});

test("markPaid unlocks an unpaid online order; history keeps the staff name in the panel only", async () => {
  const { o } = await place();
  await assert.rejects(A.adminOrderAction(o.orderNo, { action: "advance" }, staff), /پرداخت نشده/);
  const paid = await A.adminOrderAction(o.orderNo, { action: "markPaid", note: "کارت به کارت" }, staff);
  assert.equal(paid.paymentStatus, "paid");
  assert.equal(paid.payRef, "دستی: کارت به کارت");
  await assert.rejects(A.adminOrderAction(o.orderNo, { action: "markPaid" }, staff), /قبلاً پرداخت/);
  const c = await A.adminOrderAction(o.orderNo, { action: "advance" }, staff);
  assert.equal(c.status, "confirmed");
  assert.equal(c.history.at(-1)?.by, "مدیر سفارش");
  assert.equal(c.statusHistory.at(-1)?.by, "shop");
  /* سند ۳.۰: بعد از تأیید مستقیم ارسال؛ بدون کد رهگیری پذیرفته نمی‌شود */
  await assert.rejects(A.adminOrderAction(o.orderNo, { action: "advance" }, staff), /کد رهگیری/);
  const s = await A.adminOrderAction(o.orderNo, { action: "advance", trackingCode: "PT-1", carrier: "" }, staff);
  assert.deepEqual([s.status, s.trackingCode], ["shipped", "PT-1"]);
  const fixed = await A.adminOrderAction(o.orderNo, { action: "tracking", trackingCode: "PT-2" }, staff);
  assert.equal(fixed.trackingCode, "PT-2");
  await assert.rejects(A.adminOrderAction(o.orderNo, { action: "nope" }, staff), /نامعتبر/);
});

test("cancel from the panel", async () => {
  const { o } = await place({ pay: "cod", shippingMethod: "pickup" });
  assert.equal((await A.adminOrderAction(o.orderNo, { action: "cancel", refundPaid: false }, staff)).status, "cancelled");
});

test("PAYMENT_GATEWAY picks the gateway explicitly", async () => {
  const { activeGateway } = await import("../lib/gateway");
  try {
    assert.equal(activeGateway(), "aqayepardakht");
    env.PAYMENT_GATEWAY = "zarinpal";
    assert.equal(activeGateway(), null);
    env.ZARINPAL_MERCHANT_ID = "00000000-0000-0000-0000-000000000000";
    assert.equal(activeGateway(), "zarinpal");
    env.PAYMENT_GATEWAY = "auto";
    assert.equal(activeGateway(), "aqayepardakht");
  } finally {
    delete env.PAYMENT_GATEWAY;
    delete env.ZARINPAL_MERCHANT_ID;
  }
});
