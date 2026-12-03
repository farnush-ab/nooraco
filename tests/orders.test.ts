import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let O: typeof import("../lib/sales/orders");
let W: typeof import("../lib/sales/wallet-server");
let C: typeof import("../lib/sales/coupon-server");
let Order: typeof import("../models/Order").Order;
let User: typeof import("../models/User").User;

before(async () => {
  db = await startTestDb();
  env.AQAYEPARDAKHT_SANDBOX = "1";
  env.PAYMENT_LOG = "0";
  delete env.IPPANEL_API_KEY;
  O = await import("../lib/sales/orders");
  W = await import("../lib/sales/wallet-server");
  C = await import("../lib/sales/coupon-server");
  ({ Order } = await import("../models/Order"));
  ({ User } = await import("../models/User"));
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await (await import("../models/Wallet")).WalletTxn.syncIndexes();
  await (await import("../models/CouponRedemption")).CouponRedemption.syncIndexes();
});
after(async () => db.stop());
beforeEach(async () => setSettings({ "features.maintenance": false, "features.onlinePay": true }));

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};
const two = [{ productId: "t-belt", qty: 2 }];
const input = (over: Record<string, unknown> = {}) => ({ lines: two, address: ADDRESS, shippingMethod: "post", pay: "online", ...over });
const balance = async (id: string) => (await User.findById(id).lean())?.walletBalance;

test("post to Isfahan: total = goods + 90,000; prices come from the server", async () => {
  const u = await makeCustomer();
  const o = await O.createOrder(
    input({ lines: [{ productId: "t-belt", qty: 2, price: 1, unitPrice: 1 }], total: 1, discount: 999_999, shippingFee: 0 }) as never,
    u
  );
  assert.match(o.orderNo, /^N1\d{5}$/);
  assert.equal(o.subtotal, 240_000);
  assert.equal(o.shippingFee, 90_000);
  assert.equal(o.total, 330_000);
  assert.equal(o.due, 330_000);
  assert.equal(o.status, "pending");
  assert.equal(o.paymentMethod, "online");
  assert.equal(o.paymentStatus, "unpaid");
  assert.equal(o.shippingMethod.label, "پست پیشتاز");
  assert.deepEqual(o.address, { ...ADDRESS, postalCode: "8134876543", recipientPhone: "09123456789" });
  assert.equal(o.customer.phone, u.phone);
  assert.ok(o.viewToken);
  assert.deepEqual(o.statusHistory.map((h) => [h.status, h.by]), [["pending", "customer"]]);
  const doc = await Order.findOne({ orderNo: o.orderNo }).lean();
  assert.equal(String(doc?.userId), u.id);
});

test("wholesale 10% beats a 5% coupon and the coupon is not used", async () => {
  const u = await makeCustomer({ customerType: "wholesale", wholesalePercent: 10 });
  await C.createCoupon({ code: "OFF5X", percent: 5 });
  const o = await O.createOrder(input({ couponCode: "off5x" }) as never, u);
  assert.deepEqual(o.discount, { kind: "wholesale", code: "", percent: 10, amount: 24_000 });
  assert.equal(o.total, 240_000 - 24_000 + 90_000);
  await C.validateCouponForOrder("OFF5X", { phone: u.phone });
  /* درصد عمده فقط برای مشتری با customerType عمده */
  const r = await makeCustomer({ customerType: "retail", wholesalePercent: 10 });
  assert.equal((await O.createOrder(input() as never, r)).discount, null);
});

test("a bigger coupon is applied and consumed", async () => {
  const u = await makeCustomer();
  await C.createCoupon({ code: "OFF20X", percent: 20 });
  const o = await O.createOrder(input({ couponCode: "OFF20X" }) as never, u);
  assert.deepEqual(o.discount, { kind: "coupon", code: "OFF20X", percent: 20, amount: 48_000 });
  assert.match((await fail(C.validateCouponForOrder("OFF20X", { phone: u.phone })))?.message || "", /قبلاً/);
});

test("shipping and payment combinations", async () => {
  const u = await makeCustomer();
  assert.match((await fail(O.createOrder(input({ pay: "cod" }) as never, u)))?.message || "", /پرداخت در محل/);
  const fars = await fail(O.createOrder(input({ shippingMethod: "tehran-courier", address: { ...ADDRESS, province: "فارس" } }) as never, u));
  assert.equal(fars?.status, 400);
  assert.match(fars?.message || "", /فارس/);
  const cod = await O.createOrder(input({ pay: "cod", shippingMethod: "tehran-courier", address: { ...ADDRESS, province: "تهران" } }) as never, u);
  assert.equal(cod.shippingFee, 80_000);
  assert.equal(cod.paymentMethod, "cod");
  /* تحویل حضوری: آدرس لازم نیست، هزینه صفر */
  const pickup = await O.createOrder(input({ pay: "cod", shippingMethod: "pickup", address: undefined }) as never, u);
  assert.equal(pickup.address, null);
  assert.equal(pickup.total, 240_000);
  await setSettings({ "features.onlinePay": false });
  assert.match((await fail(O.createOrder(input() as never, u)))?.message || "", /پرداخت آنلاین/);
  await setSettings({ "features.maintenance": true });
  assert.equal((await fail(O.createOrder(input({ pay: "cod", shippingMethod: "pickup" }) as never, u)))?.status, 400);
});

test("address is validated", async () => {
  const u = await makeCustomer();
  const bad = async (a: Record<string, unknown>, re: RegExp) =>
    assert.match((await fail(O.createOrder(input({ address: { ...ADDRESS, ...a } }) as never, u)))?.message || "", re);
  await bad({ province: "تهرون" }, /استان/);
  await bad({ postalCode: "123" }, /کد پستی/);
  await bad({ recipientPhone: "12345" }, /موبایل گیرنده/);
  await bad({ address: "" }, /آدرس/);
  await bad({ city: "" }, /شهر/);
  await bad({ recipientName: "" }, /نام گیرنده/);
  assert.match((await fail(O.createOrder(input({ address: undefined }) as never, u)))?.message || "", /آدرس/);
});

test("saved addresses: used by id, and a new one is kept when asked", async () => {
  const u = await makeCustomer();
  await O.createOrder(input({ saveAddress: true }) as never, u);
  const saved = (await User.findById(u.id).lean())?.addresses || [];
  assert.equal(saved.length, 1);
  const o = await O.createOrder(input({ address: { savedAddressId: saved[0].id } }) as never, u);
  assert.equal(o.address?.city, "اصفهان");
  assert.equal((await fail(O.createOrder(input({ address: { savedAddressId: "nope" } }) as never, u)))?.status, 400);
});

test("6th order within an hour → 429", async () => {
  const u = await makeCustomer();
  for (let i = 0; i < 5; i++) await O.createOrder(input() as never, u);
  assert.equal((await fail(O.createOrder(input() as never, u)))?.status, 429);
});

test("blocked customers cannot order", async () => {
  const u = await makeCustomer({ blocked: true });
  assert.equal((await fail(O.createOrder(input() as never, u)))?.status, 403);
});

test("wallet covering everything → paid by wallet; partial wallet lowers the due", async () => {
  const u = await makeCustomer();
  await W.creditWallet({ userId: u.id, amount: 400_000, type: "admin_credit", sms: false });
  const full = await O.createOrder(input({ useWallet: true }) as never, u);
  assert.equal(full.paymentMethod, "wallet");
  assert.equal(full.paymentStatus, "paid");
  assert.equal(full.walletUsed, 330_000);
  assert.equal(full.due, 0);
  assert.equal(await balance(u.id), 70_000);
  const part = await O.createOrder(input({ useWallet: true }) as never, u);
  assert.equal(part.paymentMethod, "online");
  assert.equal(part.walletUsed, 70_000);
  assert.equal(part.due, 260_000);
  assert.equal(await balance(u.id), 0);
  assert.match((await fail(O.createOrder(input({ pay: "wallet" }) as never, u)))?.message || "", /کافی نیست/);
});

test("two concurrent orders with wallet enough for one: one succeeds, no orphan order", async () => {
  const u = await makeCustomer();
  await W.creditWallet({ userId: u.id, amount: 330_000, type: "admin_credit", sms: false });
  const results = await Promise.allSettled([O.createOrder(input({ pay: "wallet" }) as never, u), O.createOrder(input({ pay: "wallet" }) as never, u)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
  assert.equal(rejected.reason.status, 400);
  assert.equal(await Order.countDocuments({ "customer.phone": u.phone }), 1);
  assert.equal(await balance(u.id), 0);
});

test("viewing: owner and token holder see it, anyone else gets 404", async () => {
  const u = await makeCustomer();
  const other = await makeCustomer();
  const o = await O.createOrder(input() as never, u);
  assert.equal((await O.findOrderForViewer(o.orderNo, { user: u })).orderNo, o.orderNo);
  assert.equal((await O.findOrderForViewer(o.orderNo, { token: o.viewToken })).orderNo, o.orderNo);
  assert.equal((await fail(O.findOrderForViewer(o.orderNo, { user: other })))?.status, 404);
  assert.equal((await fail(O.findOrderForViewer(o.orderNo, { token: "wrong" })))?.status, 404);
  assert.equal((await fail(O.findOrderForViewer("N999999", { user: u })))?.status, 404);
  const mine = await O.listOrdersForUser(u.id);
  assert.deepEqual(mine.map((x) => x.orderNo), [o.orderNo]);
  assert.equal(mine[0].viewToken, undefined);
  assert.deepEqual(await O.listOrdersForUser(other.id), []);
});

test("customer cancel: pending only, wallet share and coupon come back, paid-online is refused", async () => {
  const u = await makeCustomer();
  await W.creditWallet({ userId: u.id, amount: 100_000, type: "admin_credit", sms: false });
  await C.createCoupon({ code: "OFF20Y", percent: 20 });
  const o = await O.createOrder(input({ useWallet: true, couponCode: "OFF20Y" }) as never, u);
  assert.equal(await balance(u.id), 0);
  const c = await O.cancelOrderByCustomer(o.orderNo, u);
  assert.equal(c.status, "cancelled");
  assert.equal(await balance(u.id), 100_000);
  await O.cancelOrderByCustomer(o.orderNo, u).catch(() => {});
  assert.equal(await balance(u.id), 100_000);
  await C.validateCouponForOrder("OFF20Y", { phone: u.phone });

  const other = await makeCustomer();
  const o2 = await O.createOrder(input() as never, u);
  assert.equal((await fail(O.cancelOrderByCustomer(o2.orderNo, other)))?.status, 404);
  await Order.updateOne({ orderNo: o2.orderNo }, { $set: { paymentStatus: "paid" } });
  assert.match((await fail(O.cancelOrderByCustomer(o2.orderNo, u)))?.message || "", /پشتیبانی/);
  const o3 = await O.createOrder(input() as never, u);
  await Order.updateOne({ orderNo: o3.orderNo }, { $set: { status: "confirmed" } });
  assert.match((await fail(O.cancelOrderByCustomer(o3.orderNo, u)))?.message || "", /قابل لغو نیست/);
});

test("customer cancel of a wallet-paid pending order refunds the wallet", async () => {
  const u = await makeCustomer();
  await W.creditWallet({ userId: u.id, amount: 330_000, type: "admin_credit", sms: false });
  const o = await O.createOrder(input({ pay: "wallet" }) as never, u);
  assert.equal(o.paymentStatus, "paid");
  await O.cancelOrderByCustomer(o.orderNo, u);
  assert.equal(await balance(u.id), 330_000);
});

test("partial wallet never leaves an online remainder below the gateway minimum", async () => {
  const u = await makeCustomer();
  await W.creditWallet({ userId: u.id, amount: 329_500, type: "admin_credit", sms: false });
  const o = await O.createOrder(input({ useWallet: true }) as never, u);
  assert.equal(o.paymentMethod, "online");
  assert.equal(o.due, 1_000);
  assert.equal(o.walletUsed, 329_000);
  assert.equal(await balance(u.id), 500);
});
