import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { makeCustomer, seedSalesProducts } from "./helpers/sales";

let db: Awaited<ReturnType<typeof startTestDb>>;
let B: typeof import("../lib/sales/b2b");
before(async () => {
  db = await startTestDb();
  B = await import("../lib/sales/b2b");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
});
after(async () => db.stop());

test("quick order: codes match sku, part number and variant sku regardless of case, dashes and Persian digits", async () => {
  const { Product } = await import("../models/Product");
  await Product.updateOne({ id: "t-belt" }, { $set: { partNumber: "JK-A5 1100" } });
  const r = await B.resolveQuickOrder("tbelt1 ۳\nTNDL-90\t12\njka51100, 2\nNOPE-1 4\ntbelt-1 2");
  assert.deepEqual(r.notFound, ["NOPE-1"]);
  /* کد تکراری جمع می‌شود؛ پارت‌نامبر همان کالا را پیدا می‌کند */
  const belt = r.lines.filter((l) => l.productId === "t-belt");
  assert.deepEqual(belt.map((l) => l.qty), [5, 2], "same code merged; part number is its own line");
  const needle = r.lines.find((l) => l.productId === "t-needle")!;
  assert.deepEqual([needle.variantId, needle.qty, needle.price, needle.problem], ["s90", 12, 60_000, null]);
  await assert.rejects(B.resolveQuickOrder("  \n "), /دست‌کم یک کد/);
});

test("a product with sizes needs a size; out-of-stock is flagged, not dropped", async () => {
  const { Product } = await import("../models/Product");
  const r = await B.resolveQuickOrder("TNDL 2");
  assert.equal(r.lines[0].problem, "needsVariant");
  await Product.updateOne({ id: "t-belt" }, { $set: { stock: 3, reserved: 3 } });
  const h = await B.hydrateLines([{ productId: "t-belt", qty: 2 }, { productId: "gone", qty: 1 }]);
  assert.equal(h.missing, 1);
  assert.deepEqual([h.lines[0].problem, h.lines[0].sellable], ["unavailable", 0]);
  await Product.updateOne({ id: "t-belt" }, { $set: { stock: null, reserved: 0 } });
});

test("saved lists: create, same name replaces, merge duplicate lines, delete", async () => {
  const c = await makeCustomer();
  const a = await B.saveList(c, { name: " خرید ماهانه ", lines: [{ productId: "t-belt", qty: 2 }, { productId: "t-belt", qty: "۳" }] });
  assert.equal(a.name, "خرید ماهانه");
  assert.deepEqual(a.lines, [{ productId: "t-belt", variantId: "", qty: 5 }]);
  await B.saveList(c, { name: "خرید ماهانه", lines: [{ productId: "t-needle", variantId: "s90", qty: 1 }] });
  const lists = await B.listSavedLists(c);
  assert.equal(lists.length, 1);
  assert.equal(lists[0].lines[0].productId, "t-needle");
  await assert.rejects(B.saveList(c, { name: "", lines: [{ productId: "t-belt", qty: 1 }] }), /نام/);
  await assert.rejects(B.saveList(c, { name: "x", lines: [] }), /خالی/);
  await B.deleteList(c, lists[0].id);
  assert.equal((await B.listSavedLists(c)).length, 0);
  await assert.rejects(B.deleteList(c, "nope"), /پیدا نشد/);
});

test("purchase history: only paid, non-cancelled orders, newest first with totals", async () => {
  const O = await import("../lib/sales/orders");
  const { Order } = await import("../models/Order");
  const c = await makeCustomer();
  const a = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], shippingMethod: "pickup", pay: "cod" }, c);
  const b = await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }, { productId: "t-needle", variantId: "s90", qty: 4 }], shippingMethod: "pickup", pay: "cod" }, c);
  const x = await O.createOrder({ lines: [{ productId: "t-belt", qty: 9 }], shippingMethod: "pickup", pay: "cod" }, c);
  await Order.updateOne({ orderNo: a.orderNo }, { $set: { paymentStatus: "paid", createdAt: new Date(Date.now() - 86_400_000) } });
  await Order.updateOne({ orderNo: b.orderNo }, { $set: { paymentStatus: "paid" } });
  await Order.updateOne({ orderNo: x.orderNo }, { $set: { paymentStatus: "paid", status: "cancelled" } });
  const items = await B.purchasedItems(c.id);
  const belt = items.find((i) => i.productId === "t-belt")!;
  assert.deepEqual([belt.qty, belt.orders, belt.lastQty, belt.lastOrderNo], [3, 2, 1, b.orderNo]);
  const needle = items.find((i) => i.productId === "t-needle")!;
  assert.deepEqual([needle.variantId, needle.qty], ["s90", 4]);
  assert.deepEqual(await B.purchasedItems("not-an-id"), []);
});
