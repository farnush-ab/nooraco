import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let seed: typeof import("../lib/seed");
let M: {
  Category: typeof import("../models/Category").Category;
  Brand: typeof import("../models/Brand").Brand;
  Machine: typeof import("../models/Machine").Machine;
  Product: typeof import("../models/Product").Product;
  Settings: typeof import("../models/Settings").Settings;
  User: typeof import("../models/User").User;
};

before(async () => {
  db = await startTestDb();
  process.env.ADMIN_PHONES = "۰۹۱۲۰۰۰۰۰۰۱, +989120000002";
  seed = await import("../lib/seed");
  M = {
    Category: (await import("../models/Category")).Category,
    Brand: (await import("../models/Brand")).Brand,
    Machine: (await import("../models/Machine")).Machine,
    Product: (await import("../models/Product")).Product,
    Settings: (await import("../models/Settings")).Settings,
    User: (await import("../models/User")).User,
  };
});
after(async () => db.stop());

test("seeds an empty database from landing data", async () => {
  await seed.ensureSeeded();
  assert.equal(await M.Category.countDocuments(), 7);
  assert.equal(await M.Brand.countDocuments(), 10);
  assert.equal(await M.Brand.countDocuments({ inHouse: true }), 2);
  assert.equal(await M.Product.countDocuments({ featured: true }), 4);
  assert.equal(await M.Machine.countDocuments(), 1, "the JACK A5-AMH pilot");
  assert.ok(await M.Settings.findOne({ key: "store" }));
  assert.equal((await M.User.findOne({ phone: "09120000001" }))?.role, "owner");
  assert.equal((await M.User.findOne({ phone: "09120000002" }))?.role, "owner");
  const needle = await M.Product.findOne({ sku: "PIN-DBX1-100" }).lean();
  assert.equal(needle?.price, 280000);
  assert.equal(needle?.oldPrice, 320000);
  assert.equal(needle?.category, "needles");
  assert.equal(needle?.brand, "pin");
});

test("new customers default to retail with no wholesale request", async () => {
  const u = await M.User.create({ phone: "09129998877" });
  assert.equal(u.role, "customer");
  assert.equal(u.customerType, "retail");
  assert.equal(u.wholesalePercent, 0);
  assert.equal(u.wholesaleRequest.status, "none");
});

test("does not reseed a collection that already has data", async () => {
  await M.Product.deleteOne({ sku: "PIN-SC-10" });
  seed.resetSeedForTests();
  await seed.ensureSeeded();
  assert.equal(await M.Product.countDocuments(), 3);
});

test("product sku is unique", async () => {
  await M.Product.init();
  const p = await M.Product.findOne({ sku: "PIN-DBX1-100" }).lean();
  const { _id, ...rest } = p!;
  await assert.rejects(M.Product.create({ ...rest, id: "dup" }));
});

test("an ADMIN_PHONES owner demoted in the panel stays demoted after a restart", async () => {
  await M.User.updateOne({ phone: "09120000001" }, { $set: { role: "customer" } });
  seed.resetSeedForTests();
  await seed.ensureSeeded();
  assert.equal((await M.User.findOne({ phone: "09120000001" }))?.role, "customer");
});
