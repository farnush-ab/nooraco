import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let A: typeof import("../lib/admin/audit");
let P: typeof import("../lib/admin/products");

before(async () => {
  db = await startTestDb();
  A = await import("../lib/admin/audit");
  P = await import("../lib/admin/products");
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

test("price log lists every change across products, newest first, with the previous value", async () => {
  const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
  const list = await P.listProducts({});
  const [a, b] = list.items;
  await P.editProduct(owner, a.id, { price: 111_000, oldPrice: null });
  await P.editProduct(owner, a.id, { price: 122_000, costPrice: 90_000 });
  await P.editProduct(owner, b.id, { price: 50_000, oldPrice: null });

  const r = await A.priceChanges({ seeCost: true });
  assert.equal(r.items[0].productId, b.id);
  assert.equal(r.items[0].price, 50_000);
  const second = r.items[1];
  assert.equal(second.productId, a.id);
  assert.deepEqual([second.price, second.prevPrice, second.costPrice, second.by], [122_000, 111_000, 90_000, "مدیر"]);

  const hidden = await A.priceChanges({ seeCost: false });
  assert.equal(hidden.items[1].costPrice, null, "cost hidden");
  const found = await A.priceChanges({ seeCost: true, q: b.sku });
  assert.ok(found.items.length >= 1);
  assert.ok(found.items.every((i) => i.productId === b.id));
});
