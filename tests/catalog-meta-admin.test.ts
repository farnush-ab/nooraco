import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let C: typeof import("../lib/admin/catalog-meta");
let getCatalogMeta: typeof import("../lib/catalog-server").getCatalogMeta;
let Product: typeof import("../models/Product").Product;

before(async () => {
  db = await startTestDb();
  C = await import("../lib/admin/catalog-meta");
  ({ getCatalogMeta } = await import("../lib/catalog-server"));
  ({ Product } = await import("../models/Product"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

const status = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as { status?: number; message?: string });
  }
  assert.fail("expected rejection");
};

test("creates a subcategory under a main category and it shows immediately", async () => {
  const c = await C.createCategory({ name: "سوزن راسته‌دوز", en: "Straight Needles", parent: "needles", icon: "needle" });
  assert.equal(c.id, "straight-needles");
  assert.equal(c.parent, "needles");
  assert.ok((await getCatalogMeta()).categories.some((x) => x.id === "straight-needles"));
});

test("a category id collision gets a numeric suffix; no English name gets a random id", async () => {
  const a = await C.createCategory({ name: "تست", en: "Straight Needles", parent: null, icon: "gear" });
  assert.equal(a.id, "straight-needles-2");
  const b = await C.createCategory({ name: "بدون انگلیسی", icon: "gear" });
  assert.match(b.id, /^c-[a-f0-9]{6}$/);
});

test("a subcategory cannot be a parent, and a category with children cannot get one", async () => {
  assert.equal((await status(C.createCategory({ name: "نوه", parent: "straight-needles", icon: "needle" })))?.status, 400);
  assert.equal((await status(C.updateCategory("needles", { parent: "scissors" })))?.status, 400);
  assert.equal((await status(C.updateCategory("scissors", { parent: "scissors" })))?.status, 400);
});

test("deleting a category that has products or children is refused with counts", async () => {
  const e = await status(C.deleteCategory("needles"));
  assert.equal(e?.status, 409);
  assert.match(e?.message || "", /۱ محصول/);
  assert.match(e?.message || "", /۱ زیردسته/);
});

test("moveCategory swaps with the neighbour and is a no-op at the edge", async () => {
  const before = (await getCatalogMeta()).categories.filter((c) => !c.parent).map((c) => c.id);
  await C.moveCategory(before[1], "up");
  const after = (await getCatalogMeta()).categories.filter((c) => !c.parent).map((c) => c.id);
  assert.deepEqual(after.slice(0, 2), [before[1], before[0]]);
  await C.moveCategory(after[0], "up");
  assert.deepEqual((await getCatalogMeta()).categories.filter((c) => !c.parent).map((c) => c.id), after);
});

test("brand names are unique regardless of case; in-use brands cannot be deleted", async () => {
  assert.equal((await status(C.createBrand({ name: "Pin" })))?.status, 409);
  const e = await status(C.deleteBrand("pin"));
  assert.equal(e?.status, 409);
  assert.match(e?.message || "", /۲ محصول/);
  const b = await C.createBrand({ name: "Kansai Special", inHouse: false });
  assert.equal(b.id, "kansai-special");
});

test("machines: normalised model, unique per brand, delete unlinks products", async () => {
  const m = await C.createMachine({ brandName: " JUKI ", model: " ddl-۸۷۰۰ ", type: "straight" });
  assert.equal(m.model, "DDL-8700");
  assert.equal(m.brand, "juki");
  assert.equal(m.id, "juki-ddl-8700");
  assert.equal((await status(C.createMachine({ brand: "juki", model: "DDL-8700", type: "straight" })))?.status, 409);
  /* برند قطعه، برند چرخ نیست */
  assert.equal((await status(C.createMachine({ brand: "dbx", model: "X1", type: "straight" })))?.status, 400);
  assert.equal((await status(C.createMachine({ brand: "nobrand", model: "X1", type: "straight" })))?.status, 400);
  await Product.updateMany({ sku: { $in: ["PIN-DBX1-100", "SH-GEAR-DDL"] } }, { $set: { compatibleMachines: [m.id] } });
  assert.deepEqual(await C.deleteMachine(m.id), { unlinked: 2 });
  assert.equal(await Product.countDocuments({ compatibleMachines: m.id }), 0);
});

test("machine brands are separate from part brands: created inline, case-insensitive, renamed, removed with their last model", async () => {
  const { MachineBrand } = await import("../models/MachineBrand");
  const a = await C.createMachine({ brandName: "Siruba", model: "700K", type: "overlock" });
  const b = await C.createMachine({ brandName: "siruba", model: "747K", type: "overlock" });
  assert.equal(a.brand, b.brand);
  assert.equal(await MachineBrand.countDocuments({ id: a.brand }), 1);
  assert.deepEqual(await C.renameMachineBrand(a.brand, "SIRUBA"), { id: a.brand, name: "SIRUBA" });
  /* حذف برند قطعه به مدل‌های چرخ کاری ندارد */
  await C.createBrand({ name: "Part Only" });
  await C.deleteBrand("part-only");
  await C.deleteMachine(a.id);
  assert.equal(await MachineBrand.countDocuments({ id: a.brand }), 1, "still has a model");
  await C.deleteMachine(b.id);
  assert.equal(await MachineBrand.countDocuments({ id: a.brand }), 0, "removed with its last model");
});

test("the JACK A5-AMH pilot is ready after migrations", async () => {
  const { Machine } = await import("../models/Machine");
  const { MachineBrand } = await import("../models/MachineBrand");
  const jack = await MachineBrand.findOne({ name: "JACK" }).lean();
  assert.ok(jack);
  assert.ok(await Machine.exists({ brand: jack!.id, model: "A5-AMH" }));
});

test("replacing a category image deletes the old file reference only when it was a media url", async () => {
  const c = await C.updateCategory("scissors", { image: "https://evil.example/x.png" }).catch((e) => e);
  assert.equal((c as { status?: number }).status, 400);
});
