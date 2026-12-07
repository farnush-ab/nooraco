import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let dir = "";
let runCatalogImports: typeof import("../lib/catalog-import").runCatalogImports;
let ensureSeeded: typeof import("../lib/seed").ensureSeeded;
let Category: typeof import("../models/Category").Category;
let Product: typeof import("../models/Product").Product;
let readMedia: typeof import("../lib/media-server").readMedia;
let updateProduct: typeof import("../lib/admin/products").updateProduct;

before(async () => {
  db = await startTestDb();
  dir = await mkdtemp(path.join(tmpdir(), "nooraco-import-"));
  process.env.UPLOAD_ROOT = dir;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_STORE_ID;
  ({ runCatalogImports } = await import("../lib/catalog-import"));
  ({ ensureSeeded } = await import("../lib/seed"));
  ({ Category } = await import("../models/Category"));
  ({ Product } = await import("../models/Product"));
  ({ readMedia } = await import("../lib/media-server"));
  ({ updateProduct } = await import("../lib/admin/products"));
  await ensureSeeded();
  await runCatalogImports();
});
after(async () => {
  await db.stop();
  await rm(dir, { recursive: true, force: true });
});

test("categories follow the Nooraco chart: 7 roots in order, two levels", async () => {
  const roots = await Category.find({ parent: null }).sort({ sort: 1 }).lean();
  assert.deepEqual(
    roots.map((c) => c.name),
    ["ابزار برش", "ابزار اندازه‌گیری", "قطعات یدکی چرخ خیاطی", "اکسسوری‌های خیاطی", "فولدر و پایه", "سوزن‌ها", "ماشین‌آلات"]
  );
  const cutting = await Category.find({ parent: "cutting-tools" }).sort({ sort: 1 }).lean();
  assert.deepEqual(
    cutting.map((c) => c.name),
    ["تیغ قیچی عمودبر", "تیغ چرخ خیاطی", "تیغ ماشین‌آلات", "قیچی‌های سرنخ‌زن", "قیچی‌های خیاطی", "سایر قیچی‌ها"]
  );
  assert.equal(await Category.countDocuments({ parent: "needles" }), 2);
  assert.equal(await Category.countDocuments({ parent: "folders-feet" }), 2);
  assert.equal(await Category.countDocuments({ parent: "measuring-tools" }), 2);
  /* هیچ دسته‌ای زیر یک زیردسته نیست */
  const childIds = (await Category.find({ parent: { $ne: null } }).lean()).map((c) => c.id);
  assert.equal(await Category.countDocuments({ parent: { $in: childIds } }), 0);
});

test("all 36 scissors are imported with real prices, unique codes and their own photo", async () => {
  const items = await Product.find({ brand: { $in: ["pin", ""] } }).lean();
  const imported = items.filter((p) => p.name.includes("قیچی"));
  assert.equal(imported.length, 36);
  const red8 = imported.find((p) => p.sku === "1084");
  assert.equal(red8?.price, 1_600_000);
  assert.equal(red8?.category, "scissors");
  assert.ok(imported.find((p) => p.sku === "BRT-12"));
  assert.ok(imported.find((p) => p.sku === "696-PRO"));
  assert.equal(imported.find((p) => p.sku === "1052")?.category, "scissors-thread");
  assert.equal(imported.find((p) => p.sku === "696A")?.category, "scissors-other");
  const urls = imported.flatMap((p) => p.images);
  assert.equal(urls.length, 36);
  assert.equal(new Set(urls).size, 36, "shared photos are copied per product so deleting one never breaks another");
  const [, , , kind, file] = urls[0].split("/");
  assert.ok(await readMedia(kind, file));
});

test("demo products from the old landing are removed", async () => {
  assert.equal(await Product.countDocuments({ id: { $in: ["pin-dbx1-100", "pin-sc-10", "sh-bob-25", "sh-gear-ddl"] } }), 0);
});

test("running the import again changes nothing", async () => {
  const before = await Product.countDocuments();
  await runCatalogImports();
  assert.equal(await Product.countDocuments(), before);
});

test("imported products stay editable in the panel", async () => {
  const p = await Product.findOne({ sku: "1104" }).lean();
  assert.ok(p);
  const saved = await updateProduct(p.id, { ...p, price: 1_850_000 });
  assert.equal(saved.price, 1_850_000);
});
