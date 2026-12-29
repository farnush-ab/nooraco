import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let X: typeof import("../lib/admin/products-csv");
let Product: typeof import("../models/Product").Product;

const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
const content = { phone: "09120000002", name: "محتوا", role: "content" };
const warehouse = { phone: "09120000003", name: "انباردار", role: "warehouse" };
const accountant = { phone: "09120000004", name: "حسابدار", role: "accountant" };

before(async () => {
  db = await startTestDb();
  X = await import("../lib/admin/products-csv");
  ({ Product } = await import("../models/Product"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

/** یک سطر با ستون‌های دلخواه؛ بقیه‌ی ستون‌ها از مقدار فعلی کالا */
async function rowsFor(sku: string, changes: Record<string, string>, viewer = { seeCost: true }): Promise<string[][]> {
  const all = await X.exportProductRows(viewer);
  const header = all[0];
  const row = all.find((r) => r[header.indexOf("sku")] === sku);
  assert.ok(row, `row for ${sku}`);
  const next = [...row];
  for (const [k, v] of Object.entries(changes)) next[header.indexOf(k)] = v;
  return [header, next];
}

test("xlsx: export has Persian headers with keys, RTL sheet and a guide; it imports back unchanged", async () => {
  const buf = await X.exportProductsXlsx({ seeCost: true });
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as never);
  const ws = wb.worksheets[0];
  assert.equal(String(ws.getCell(1, 1).value), "کد قطعه (sku)");
  assert.equal(ws.views[0]?.rightToLeft, true);
  assert.ok(wb.getWorksheet("راهنما"), "guide sheet");
  const count = await Product.countDocuments();
  const r = await X.importProductsFile(buf, "products.xlsx", owner);
  assert.deepEqual(r.errors, []);
  assert.equal(r.updated, count);
  assert.equal(r.created, 0);
  assert.equal(r.pendingPrices, 0);
});

test("cost is neither exported nor imported for roles that cannot see it", async () => {
  const rows = await X.exportProductRows({ seeCost: false });
  assert.equal(rows[0].includes("costPrice"), false);
  const p = await Product.findOne().lean();
  await Product.updateOne({ id: p!.id }, { $set: { costPrice: 50_000 } });
  const withCost = await rowsFor(p!.sku, { costPrice: "1" });
  const r = await X.importProductRows(withCost, content);
  assert.deepEqual(r.errors, []);
  assert.equal((await Product.findOne({ id: p!.id }).lean())?.costPrice, 50_000, "ignored");
});

test("owner price change applies with price history; non-owner goes to the approval queue", async () => {
  const p = await Product.findOne({ price: { $gt: 0 } }).lean();
  const r1 = await X.importProductRows(await rowsFor(p!.sku, { price: "333000", oldPrice: "" }), owner);
  assert.deepEqual(r1.errors, []);
  const after1 = await Product.findOne({ id: p!.id }).lean();
  assert.equal(after1?.price, 333_000);
  assert.equal(after1?.priceHistory[0].price, 333_000);
  assert.equal(after1?.priceHistory[0].by, "مدیر");

  const r2 = await X.importProductRows(await rowsFor(p!.sku, { price: "444000", name: `${p!.name} نو` }), content);
  assert.deepEqual(r2.errors, []);
  assert.equal(r2.pendingPrices, 1);
  const after2 = await Product.findOne({ id: p!.id }).lean();
  assert.equal(after2?.price, 333_000, "price waits for approval");
  assert.equal(after2?.name, `${p!.name} نو`, "other fields apply");
  const { ChangeRequest } = await import("../models/ChangeRequest");
  const cr = await ChangeRequest.findOne({ productId: p!.id, status: "pending", kind: "price" }).lean();
  assert.equal((cr?.changes as { price?: number })?.price, 444_000);
  assert.equal((cr?.requestedBy as { name?: string })?.name, "محتوا");
});

test("roles: warehouse may change stock and location but not names or prices", async () => {
  const p = await Product.findOne().lean();
  const bad = await X.importProductRows(await rowsFor(p!.sku, { name: "نام تازه" }), warehouse);
  assert.match(bad.errors[0]?.message || "", /مشخصات/);
  const badPrice = await X.importProductRows(await rowsFor(p!.sku, { price: "1000" }), warehouse);
  assert.match(badPrice.errors[0]?.message || "", /قیمت/);
  const noStock = await X.importProductRows(await rowsFor(p!.sku, { stock: "7" }), accountant);
  assert.match(noStock.errors[0]?.message || "", /موجودی/);

  await Product.updateOne({ id: p!.id }, { $set: { stock: 4 } });
  const ok = await X.importProductRows(await rowsFor(p!.sku, { stock: "10", minStock: "3", shelf: "C" }), warehouse);
  assert.deepEqual(ok.errors, []);
  const after = await Product.findOne({ id: p!.id }).lean();
  assert.deepEqual([after?.stock, after?.minStock, after?.location?.shelf], [10, 3, "C"]);
  const { StockMove } = await import("../models/StockMove");
  const move = await StockMove.findOne({ productId: p!.id }).sort({ at: -1 }).lean();
  assert.deepEqual([move?.delta, move?.before, move?.after, move?.by], [6, 4, 10, "انباردار"]);
});

test("empty cells in the new columns keep the current value; bad numbers are row errors", async () => {
  const p = await Product.findOne().lean();
  await Product.updateOne({ id: p!.id }, { $set: { stock: 9, wholesalePrice: 80_000, partNumber: "PN-9" } });
  const r = await X.importProductRows(await rowsFor(p!.sku, { stock: "", wholesalePrice: "", partNumber: "" }), owner);
  assert.deepEqual(r.errors, []);
  const after = await Product.findOne({ id: p!.id }).lean();
  assert.deepEqual([after?.stock, after?.wholesalePrice, after?.partNumber], [9, 80_000, "PN-9"]);
  const bad = await X.importProductRows(await rowsFor(p!.sku, { stock: "چند" }), owner);
  assert.match(bad.errors[0]?.message || "", /موجودی/);
  assert.equal(bad.errors[0]?.row, 2);
});

test("a csv file still imports through the same path", async () => {
  const csv = await X.exportProductsCsv({ seeCost: true });
  const r = await X.importProductsFile(Buffer.from(csv, "utf8"), "x.csv", owner);
  assert.deepEqual(r.errors, []);
  await assert.rejects(X.importProductsFile(Buffer.from("x"), "x.pdf", owner), /اکسل/);
});
