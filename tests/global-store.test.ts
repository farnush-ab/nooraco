import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
before(async () => {
  db = await startTestDb();
});
after(async () => db.stop());

test("two copies of catalog-server share one cache", async () => {
  // دو نمونه‌ی جدای ماژول، مثل دو bundle در Next
  type CS = typeof import("../lib/catalog-server");
  const path = "../lib/catalog-server.ts";
  const a = (await import(`${path}?copy=a`)) as CS;
  const b = (await import(`${path}?copy=b`)) as CS;
  assert.notEqual(a, b, "test needs two module instances");
  const { Category } = await import("../models/Category");
  await a.getCatalogMeta();
  await Category.updateOne({ id: "needles" }, { $set: { name: "x" } });
  b.invalidateStoreCache();
  assert.equal((await a.getCatalogMeta()).categories.find((c) => c.id === "needles")?.name, "x");
});

test("globalSingleton returns the same value for a key", async () => {
  const { globalSingleton } = await import("../lib/global-store");
  const first = globalSingleton("t", () => ({ n: 1 }));
  const second = globalSingleton("t", () => ({ n: 2 }));
  assert.equal(first, second);
});
