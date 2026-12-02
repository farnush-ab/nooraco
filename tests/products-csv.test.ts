import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let X: typeof import("../lib/admin/products-csv");
let Product: typeof import("../models/Product").Product;
let HEADER = "";

before(async () => {
  db = await startTestDb();
  X = await import("../lib/admin/products-csv");
  ({ Product } = await import("../models/Product"));
  await (await import("../lib/seed")).ensureSeeded();
  HEADER = X.PRODUCT_CSV_COLUMNS.join(",");
});
after(async () => db.stop());

test("the template has the header and one valid example row", async () => {
  const rows = (await import("../lib/csv")).parseCsv(X.productsCsvTemplate());
  assert.deepEqual(rows[0], [...X.PRODUCT_CSV_COLUMNS]);
  assert.equal(rows.length, 2);
});

test("round trip: export then import changes nothing", async () => {
  const before = await Product.find().sort({ id: 1 }).lean();
  const r = await X.importProductsCsv(await X.exportProductsCsv());
  assert.deepEqual(r.errors, []);
  assert.equal(r.created, 0);
  assert.equal(r.updated, before.length);
  const after = await Product.find().sort({ id: 1 }).lean();
  assert.deepEqual(
    after.map((p) => [p.sku, p.price, p.oldPrice, p.category, p.brand, p.featured, p.unitLabel]),
    before.map((p) => [p.sku, p.price, p.oldPrice, p.category, p.brand, p.featured, p.unitLabel])
  );
});

test("imports Persian digits, names instead of ids, and Persian labels", async () => {
  const csv = `${HEADER}\nFA-1,سوزن فارسی,سوزن,pin,۹۰٬۰۰۰,,عدد,بله,راسته‌دوز|سردوز,,خیر,,بله,جدید,,جنس:فولاد|سایز:۹۰`;
  const r = await X.importProductsCsv(csv);
  assert.deepEqual(r.errors, []);
  assert.equal(r.created, 1);
  const p = await Product.findOne({ sku: "FA-1" }).lean();
  assert.equal(p?.category, "needles");
  assert.equal(p?.brand, "pin");
  assert.equal(p?.price, 90000);
  assert.deepEqual(p?.machineTypes, ["straight", "overlock"]);
  assert.equal(p?.genuine, false);
  assert.equal(p?.featured, true);
  assert.deepEqual(p?.specs, [
    { key: "جنس", value: "فولاد" },
    { key: "سایز", value: "۹۰" },
  ]);
});

test("one bad row writes nothing and reports Excel row numbers", async () => {
  const r = await X.importProductsCsv(`${HEADER}\nNEW-1,محصول خوب,needles,,1000\nNEW-2,,needles,,1000\n`);
  assert.equal(r.created, 0);
  assert.deepEqual(r.errors.map((e) => e.row), [3]);
  assert.match(r.errors[0].message, /نام محصول/);
  assert.equal(await Product.countDocuments({ sku: "NEW-1" }), 0);
});

test("duplicate sku inside the file is an error on the later row", async () => {
  const r = await X.importProductsCsv(`${HEADER}\nNEW-9,الف,needles\nnew-9,ب,needles`);
  assert.deepEqual(r.errors.map((e) => e.row), [3]);
  assert.match(r.errors[0].message, /تکراری/);
});

test("a file with a wrong header is refused clearly", async () => {
  const r = await X.importProductsCsv("نام,قیمت\nx,1");
  assert.equal(r.errors[0].row, 1);
  assert.match(r.errors[0].message, /sku/);
});

test("images and variants survive an import update", async () => {
  await Product.updateOne({ sku: "PIN-SC-10" }, { $set: { variants: [{ id: "v-1", label: "بزرگ", sku: "PIN-SC-10-L", price: 1, available: true }] } });
  const r = await X.importProductsCsv(`${HEADER}\nPIN-SC-10,قیچی تغییرکرده,scissors,pin,1500000`);
  assert.deepEqual(r.errors, []);
  const p = await Product.findOne({ sku: "PIN-SC-10" }).lean();
  assert.equal(p?.name, "قیچی تغییرکرده");
  assert.equal(p?.variants.length, 1);
});

/* ---------- بازبینی نهایی برنامه‌ی ۲ ---------- */

test("an id clash after a code rename neither half-writes nor 500s", async () => {
  const P = await import("../lib/admin/products");
  const old = await P.createProduct({ name: "قدیمی", sku: "CLASH-OLD", category: "needles" });
  await P.updateProduct(old.id, { sku: "CLASH-NEW" });
  const before = await Product.countDocuments();
  const r = await X.importProductsCsv(`${HEADER}\nCLASH-AAA,الف,needles\nCLASH-OLD,ب,needles\nCLASH-ZZZ,ج,needles`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.created, 3);
  assert.equal(await Product.countDocuments(), before + 3);
});

test("a file that is not UTF-8 (Excel's Windows code page) is refused, not saved as «����»", async () => {
  const r = await X.importProductsCsv(`${HEADER}\nENC-1,���,needles`);
  assert.equal(r.created, 0);
  assert.match(r.errors[0].message, /UTF-8/);
  assert.equal(await Product.countDocuments({ sku: "ENC-1" }), 0);
});

test("exported cells that look like formulas are neutralised and come back unchanged", async () => {
  const P = await import("../lib/admin/products");
  await P.createProduct({ name: '=HYPERLINK("http://x","y")', sku: "FORMULA-1", category: "needles" });
  const csv = await X.exportProductsCsv();
  assert.ok(csv.includes(`'=HYPERLINK`), "formula cell is prefixed with an apostrophe");
  const r = await X.importProductsCsv(csv);
  assert.deepEqual(r.errors, []);
  assert.equal((await Product.findOne({ sku: "FORMULA-1" }).lean())?.name, '=HYPERLINK("http://x","y")');
});

test("a category name shared by two categories is ambiguous and reported", async () => {
  const C = await import("../lib/admin/catalog-meta");
  await C.createCategory({ name: "لوازم جانبی", en: "acc a", parent: "needles", icon: "gear" });
  await C.createCategory({ name: "لوازم جانبی", en: "acc b", parent: "scissors", icon: "gear" });
  const r = await X.importProductsCsv(`${HEADER}\nAMB-1,مبهم,لوازم جانبی`);
  assert.equal(r.created, 0);
  assert.match(r.errors[0].message, /چند دسته|شناسه/);
});

test("6000 rows import within the limit and in reasonable time", async () => {
  const rows = Array.from({ length: 6000 }, (_, i) => `BULK-${i},محصول ${i},needles,pin,${1000 + i}`);
  const t0 = Date.now();
  const r = await X.importProductsCsv(`${HEADER}\n${rows.join("\n")}`);
  const ms = Date.now() - t0;
  assert.deepEqual(r.errors, []);
  assert.equal(r.created, 6000);
  assert.ok(ms < 20_000, `took ${ms}ms`);
});
