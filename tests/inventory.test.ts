import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let P: typeof import("../lib/admin/products");
let I: typeof import("../lib/admin/inventory");
let S: typeof import("../lib/stock");
let M: typeof import("../models/Product");

before(async () => {
  db = await startTestDb();
  P = await import("../lib/admin/products");
  I = await import("../lib/admin/inventory");
  S = await import("../lib/stock");
  M = await import("../models/Product");
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
const keeper = { phone: "09120000004", name: "انباردار" };
const base = { category: "needles", brand: "pin", price: 100000 };
const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};

test("alerts list only counted products that are low or out, out first", async () => {
  await P.createProduct({ ...base, name: "کم", sku: "INV-LOW", stock: 3, minStock: 5 }, owner);
  await P.createProduct({ ...base, name: "تمام", sku: "INV-OUT", stock: 0, minStock: 2 }, owner);
  await P.createProduct({ ...base, name: "کافی", sku: "INV-OK", stock: 50, minStock: 5 }, owner);
  await P.createProduct({ ...base, name: "بی‌شمارش", sku: "INV-UNT" }, owner);
  const r = await I.listInventory({ view: "alerts", q: "INV-" });
  assert.deepEqual(r.items.map((i) => i.sku), ["INV-OUT", "INV-LOW"]);
  assert.equal(r.items[0].state, "out");
  const all = await I.listInventory({ view: "all", q: "INV-" });
  assert.equal(all.total, 3, "untracked products are not in the warehouse");
});

test("reserved stock is not sellable and cannot be taken out", async () => {
  const p = await P.createProduct({ ...base, name: "رزروی", sku: "INV-RES", stock: 10, minStock: 0 }, owner);
  await S.reserveStock([{ productId: p.id, qty: 4 }]);
  const [row] = (await I.listInventory({ view: "all", q: "INV-RES" })).items;
  assert.equal(row.sellable, 6);
  const e = await fail(I.stockAction(keeper, p.id, { type: "out", qty: 7, note: "آسیب‌دیده" }));
  assert.match(e.message || "", /۴ عدد برای سفارش‌ها رزرو است.*حداکثر خروج: ۶/);
  const ok = await I.stockAction(keeper, p.id, { type: "out", qty: "۶", note: "آسیب‌دیده" });
  assert.equal(ok.stock, 4);
  assert.equal(ok.sellable, 0);
});

test("stock in reduces incoming; out and adjust need a reason; every move is in the history", async () => {
  const p = await P.createProduct({ ...base, name: "در راه", sku: "INV-INC", stock: 2, incoming: 20, incomingEta: "2027-01-10" }, owner);
  assert.equal((await I.listInventory({ view: "incoming", q: "INV-INC" })).total, 1);
  const r = await I.stockAction(keeper, p.id, { type: "in", qty: 15, note: "" });
  assert.equal(r.stock, 17);
  assert.equal(r.incoming, 5);
  const r2 = await I.stockAction(keeper, p.id, { type: "in", qty: 5, note: "" });
  assert.equal(r2.incoming, 0);
  assert.equal(r2.incomingEta, null, "arrived in full: no expected date left");
  assert.match((await fail(I.stockAction(keeper, p.id, { type: "out", qty: 1, note: "" }))).message || "", /دلیل خروج/);
  assert.match((await fail(I.stockAction(keeper, p.id, { type: "adjust", qty: 22, note: "شمارش" }))).message || "", /یکی است/);
  await I.stockAction(keeper, p.id, { type: "adjust", qty: 20, note: "شمارش پایان ماه" });
  const h = await I.listMoves({ productId: p.id });
  assert.deepEqual(
    h.items.map((m) => [m.type, m.delta, m.after, m.by]),
    [
      ["adjust", -2, 20, "انباردار"],
      ["in", 5, 22, "انباردار"],
      ["in", 15, 17, "انباردار"],
      ["in", 2, 2, "مدیر"],
    ],
    "opening stock from the product form is the first move"
  );
});

test("an untracked product has to be switched to counting first", async () => {
  const p = await P.createProduct({ ...base, name: "آزاد", sku: "INV-FREE" }, owner);
  assert.match((await fail(I.stockAction(keeper, p.id, { type: "in", qty: 3, note: "" }))).message || "", /شمارش موجودی/);
  assert.equal((await fail(I.stockAction(keeper, "nope", { type: "in", qty: 3, note: "" }))).status, 404);
  assert.equal((await fail(I.stockAction(keeper, p.id, { type: "steal", qty: 3, note: "" }))).status, 400);
});

test("stale report: stock on hand, older than N days, no shipment within N days", async () => {
  const old = new Date(Date.now() - 100 * 86_400_000);
  const a = await P.createProduct({ ...base, name: "راکد", sku: "INV-STALE", stock: 9 }, owner);
  const b = await P.createProduct({ ...base, name: "پرفروش", sku: "INV-SOLD", stock: 9 }, owner);
  await P.createProduct({ ...base, name: "تازه", sku: "INV-NEW", stock: 9 }, owner);
  await M.Product.collection.updateMany({ id: { $in: [a.id, b.id] } }, { $set: { createdAt: old } });
  await S.reserveStock([{ productId: b.id, qty: 1 }]);
  await S.deductStock([{ productId: b.id, qty: 1 }], "سیستم", "N-1");
  const r = await I.listInventory({ view: "stale", days: 60, q: "INV-" });
  assert.deepEqual(r.items.map((i) => i.sku), ["INV-STALE"]);
  assert.equal(r.items[0].lastSaleAt, null);
});

test("labels keep the requested order and skip unknown ids", async () => {
  const [low, stale] = await Promise.all([P.getProduct((await I.listInventory({ view: "all", q: "INV-LOW" })).items[0].id), P.getProduct((await I.listInventory({ view: "all", q: "INV-STALE" })).items[0].id)]);
  const items = await I.labelItems([stale.id, "nope", low.id]);
  assert.deepEqual(items.map((i) => i.sku), ["INV-STALE", "INV-LOW"]);
});
