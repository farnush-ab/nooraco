import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import { startTestDb } from "./helpers/db";
import { normalizeCouponCode } from "../lib/sales/coupon";

let db: Awaited<ReturnType<typeof startTestDb>>;
let C: typeof import("../lib/sales/coupon-server");
let Coupon: typeof import("../models/Coupon").Coupon;
let CouponRedemption: typeof import("../models/CouponRedemption").CouponRedemption;
let Order: typeof import("../models/Order").Order;

before(async () => {
  db = await startTestDb();
  C = await import("../lib/sales/coupon-server");
  ({ Coupon } = await import("../models/Coupon"));
  ({ CouponRedemption } = await import("../models/CouponRedemption"));
  ({ Order } = await import("../models/Order"));
  await (await import("../lib/mongodb")).dbConnect();
  await CouponRedemption.init();
});
after(async () => db.stop());
beforeEach(async () => {
  await Promise.all([Coupon.deleteMany({}), CouponRedemption.deleteMany({}), Order.deleteMany({})]);
});

const A = "09120000001";
const B = "09120000002";
const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};

async function deliveredOrders(phone: string, n: number, status: "delivered" | "shipped" = "delivered") {
  for (let i = 0; i < n; i++) {
    await Order.create({
      orderNo: `N${phone.slice(-3)}${status}${i}`,
      viewToken: "t",
      userId: new Types.ObjectId(),
      customer: { name: "", phone },
      items: [{ productId: "p", sku: "P", name: "p", qty: 1, unitPrice: 1, lineTotal: 1 }],
      subtotal: 1,
      shippingMethod: { id: "post", label: "پست", eta: "" },
      shippingFee: 0,
      total: 1,
      paymentMethod: "online",
      status,
    });
  }
}

test("normalizeCouponCode", () => {
  assert.equal(normalizeCouponCode(" off-۱۰ "), "OFF10");
  assert.equal(normalizeCouponCode("a".repeat(30)).length, 16);
});

test("create, list, update, delete", async () => {
  const c = await C.createCoupon({ code: "spring10", percent: "10", kind: "public", expiresAt: "2099-01-01", note: "بهار" });
  assert.equal(c.code, "SPRING10");
  assert.equal(c.percent, 10);
  assert.equal((await C.listAllCoupons()).length, 1);
  assert.equal((await fail(C.createCoupon({ code: "spring10", percent: 5 })))?.status, 409);
  assert.match((await fail(C.createCoupon({ code: "ab", percent: 5 })))?.message || "", /حداقل ۴/);
  assert.match((await fail(C.createCoupon({ code: "BIGONE", percent: 95 })))?.message || "", /۱ تا ۹۰/);
  assert.match((await fail(C.createCoupon({ code: "BDAY10", percent: 10, kind: "birthday" })))?.message || "", /نوع/);
  const u = await C.updateCoupon("spring10", { percent: 15, active: false });
  assert.equal(u.percent, 15);
  assert.equal(u.active, false);
  assert.equal(u.note, "بهار");
  await C.deleteCoupon("SPRING10");
  assert.equal((await C.listAllCoupons()).length, 0);
  assert.equal((await fail(C.deleteCoupon("SPRING10")))?.status, 404);
});

test("expired and inactive codes are refused", async () => {
  await Coupon.create({ code: "OLD10", percent: 10, kind: "public", expiresAt: new Date(Date.now() - 1000) });
  await Coupon.create({ code: "OFF10", percent: 10, kind: "public", active: false });
  assert.match((await fail(C.validateCouponForOrder("old10", { phone: A })))?.message || "", /مهلت/);
  assert.match((await fail(C.validateCouponForOrder("off10", { phone: A })))?.message || "", /غیرفعال/);
  assert.equal((await fail(C.validateCouponForOrder("NOPE1", { phone: A })))?.status, 400);
});

test("each phone uses a code once; concurrent redemptions let exactly one through", async () => {
  await C.createCoupon({ code: "ONCE10", percent: 10 });
  assert.deepEqual(await C.validateCouponForOrder("once10", { phone: A }), { code: "ONCE10", percent: 10, products: [], categories: [] });
  const results = await Promise.allSettled([
    C.recordCouponRedemption({ code: "ONCE10", phone: A, orderNo: "N1" }),
    C.recordCouponRedemption({ code: "ONCE10", phone: A, orderNo: "N2" }),
    C.recordCouponRedemption({ code: "ONCE10", phone: A, orderNo: "N3" }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await Coupon.findOne({ code: "ONCE10" }))?.usageCount, 1);
  assert.match((await fail(C.validateCouponForOrder("ONCE10", { phone: A })))?.message || "", /قبلاً/);
  await C.validateCouponForOrder("ONCE10", { phone: B });
});

test("total-use cap is atomic", async () => {
  await C.createCoupon({ code: "FIRST2", percent: 10, maxUses: 2 });
  const phones = ["09120000011", "09120000012", "09120000013", "09120000014", "09120000015"];
  const results = await Promise.allSettled(phones.map((phone, i) => C.recordCouponRedemption({ code: "FIRST2", phone, orderNo: `M${i}` })));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 2);
  assert.equal((await Coupon.findOne({ code: "FIRST2" }))?.usageCount, 2);
  assert.match((await fail(C.validateCouponForOrder("FIRST2", { phone: "09120000019" })))?.message || "", /ظرفیت/);
});

test("personal codes belong to one phone", async () => {
  await C.createCoupon({ code: "COMEBACK", percent: 15, kind: "personal", phone: "۰۹۱۲۰۰۰۰۰۰۱" });
  await C.validateCouponForOrder("COMEBACK", { phone: A });
  assert.match((await fail(C.validateCouponForOrder("COMEBACK", { phone: B })))?.message || "", /مشتری دیگری/);
  assert.match((await fail(C.createCoupon({ code: "NOPHONE", percent: 15, kind: "personal" })))?.message || "", /موبایل/);
});

test("loyalty codes need N delivered orders", async () => {
  await C.createCoupon({ code: "LOYAL3", percent: 10, kind: "loyalty", minOrders: 3 });
  await deliveredOrders(A, 2);
  await deliveredOrders(A, 3, "shipped");
  assert.match((await fail(C.validateCouponForOrder("LOYAL3", { phone: A })))?.message || "", /۳ سفارش/);
  await deliveredOrders(B, 3);
  await C.validateCouponForOrder("LOYAL3", { phone: B });
});

test("release gives the use back", async () => {
  await C.createCoupon({ code: "BACK10", percent: 10 });
  await C.recordCouponRedemption({ code: "BACK10", phone: A, orderNo: "N9" });
  await C.releaseCouponForOrder("N9");
  await C.releaseCouponForOrder("N9");
  assert.equal((await Coupon.findOne({ code: "BACK10" }))?.usageCount, 0);
  await C.validateCouponForOrder("BACK10", { phone: A });
});

test("offers: public for everyone, personal/loyalty only when eligible", async () => {
  await C.createCoupon({ code: "PUBLIC10", percent: 10 });
  await C.createCoupon({ code: "COMEBACK", percent: 15, kind: "personal", phone: A });
  await C.createCoupon({ code: "LOYAL3", percent: 10, kind: "loyalty", minOrders: 3 });
  assert.deepEqual((await C.listOffersFor({ phone: null })).map((o) => o.code), ["PUBLIC10"]);
  assert.deepEqual((await C.listOffersFor({ phone: A })).map((o) => o.code).sort(), ["COMEBACK", "PUBLIC10"]);
  assert.deepEqual((await C.listOffersFor({ phone: B })).map((o) => o.code), ["PUBLIC10"]);
  const preview = await C.previewCoupon("public10", { phone: B });
  assert.equal(preview.percent, 10);
  assert.equal(preview.eligible, true);
});
