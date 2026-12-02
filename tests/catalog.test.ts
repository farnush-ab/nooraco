import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let cs: typeof import("../lib/catalog-server");
let DEFAULT_SETTINGS: typeof import("../lib/store-settings").DEFAULT_SETTINGS;
let Settings: typeof import("../models/Settings").Settings;
let Category: typeof import("../models/Category").Category;

before(async () => {
  db = await startTestDb();
  cs = await import("../lib/catalog-server");
  DEFAULT_SETTINGS = (await import("../lib/store-settings")).DEFAULT_SETTINGS;
  Settings = (await import("../models/Settings")).Settings;
  Category = (await import("../models/Category")).Category;
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

test("settings merge fills missing keys from defaults", async () => {
  await Settings.updateOne({ key: "store" }, { $unset: { features: 1 }, $set: { "brand.phone": "02133334444" } });
  cs.invalidateStoreCache();
  const s = await cs.getStoreSettings();
  assert.deepEqual(s.features, DEFAULT_SETTINGS.features);
  assert.equal(s.brand.phone, "02133334444");
  assert.equal(s.brand.name, "نوراکو");
});

test("invalidateStoreCache makes admin edits visible immediately", async () => {
  await cs.getCatalogMeta();
  await Category.updateOne({ id: "needles" }, { $set: { name: "سوزن صنعتی" } });
  cs.invalidateStoreCache();
  assert.equal((await cs.getCatalogMeta()).categories.find((c) => c.id === "needles")?.name, "سوزن صنعتی");
});

test("catalog meta and featured come back sorted", async () => {
  const meta = await cs.getCatalogMeta();
  assert.deepEqual(meta.categories.map((c) => c.sort), [...meta.categories.map((c) => c.sort)].sort((a, b) => a - b));
  assert.equal(meta.brands[0].id, "pin");
  assert.deepEqual((await cs.getFeaturedProducts()).map((p) => p.sku), ["PIN-DBX1-100", "PIN-SC-10", "SH-BOB-25", "SH-GEAR-DDL"]);
});

test("api/catalog is dynamic and returns the storefront snapshot", async () => {
  const route = await import("../app/api/catalog/route");
  assert.equal(route.dynamic, "force-dynamic");
  const res = await route.GET();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.featured.length, 4);
  assert.ok(Array.isArray(body.machines));
  assert.equal(body.categories.length, 7);
  assert.equal(body.brand.name, "نوراکو");
  assert.equal(typeof body.features.maintenance, "boolean");
  assert.equal("_id" in body.featured[0], false);
});
