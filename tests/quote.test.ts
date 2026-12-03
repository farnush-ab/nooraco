import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { makeCustomer, seedSalesProducts } from "./helpers/sales";

let db: Awaited<ReturnType<typeof startTestDb>>;
let Q: typeof import("../lib/sales/quote");
let S: typeof import("../lib/shop-server");
before(async () => {
  db = await startTestDb();
  Q = await import("../lib/sales/quote");
  S = await import("../lib/shop-server");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  const { Product } = await import("../models/Product");
  await Product.create({ id: "t-gone", sku: "TGONE", name: "قرقره ناموجود", category: "parts", price: 10_000, available: false, machineTypes: ["overlock"] });
});
after(async () => db.stop());

test("a bad line is marked, the rest is priced", async () => {
  const q = await Q.quoteCart([{ productId: "t-belt", qty: 2 }, { productId: "t-gone", qty: 1 }, { productId: "nope", qty: 1 }], {});
  assert.equal(q.items.length, 1);
  assert.equal(q.subtotal, 240_000);
  assert.deepEqual(q.lineErrors.map((e) => e.productId), ["t-gone", "nope"]);
  assert.match(q.lineErrors[0].message, /موجود نیست/);
  assert.equal(q.total, 240_000);
});

test("wholesale applies only to a signed-in wholesale customer; shipping is priced for the province", async () => {
  const w = await makeCustomer({ customerType: "wholesale", wholesalePercent: 10 });
  const lines = [{ productId: "t-belt", qty: 2 }];
  assert.equal((await Q.quoteCart(lines, {})).discount, null);
  const q = await Q.quoteCart(lines, { userId: w.id, province: "فارس", shippingMethod: "tehran-courier" });
  assert.equal(q.discount?.kind, "wholesale");
  assert.deepEqual(q.shippingOptions.map((m) => m.id), ["post", "tipax", "pickup"]);
  assert.equal(q.shipping?.id, "post");
  assert.equal(q.total, 240_000 - 24_000 + 90_000);
  assert.equal(q.wholesalePercent, 10);
});

test("a bad coupon is reported but does not block the quote", async () => {
  const q = await Q.quoteCart([{ productId: "t-belt", qty: 1 }], { couponCode: "NOPE1" });
  assert.match(q.couponError, /پیدا نشد/);
  assert.equal(q.total, 120_000);
});

test("shop listing filters by machine type and sorts by price", async () => {
  const r = await S.listShopProducts({ type: "overlock" });
  assert.deepEqual(r.items.map((p) => p.id), ["t-gone"]);
  const cheap = await S.listShopProducts({ q: "تست", sort: "price_asc" });
  assert.ok(cheap.items.length >= 2);
  const prices = cheap.items.map((p) => p.price ?? Infinity);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  const p = await S.getShopProduct("t-needle");
  assert.equal(p?.product.variants.length, 1);
  assert.equal(await S.getShopProduct("nope"), null);
});

test("pickup needs no province; an addressed method needs one", async () => {
  const lines = [{ productId: "t-belt", qty: 1 }];
  const pickup = await Q.quoteCart(lines, { shippingMethod: "pickup" });
  assert.equal(pickup.shipping?.id, "pickup");
  assert.equal(pickup.total, 120_000);
  const post = await Q.quoteCart(lines, { shippingMethod: "post" });
  assert.equal(post.shipping, null);
  const tehran = await Q.quoteCart(lines, { shippingMethod: "tehran-courier", province: "تهران" });
  assert.equal(tehran.shipping?.id, "tehran-courier");
  assert.equal(tehran.total, 200_000);
});
