import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let dir = "";
let P: typeof import("../lib/admin/products");
let C: typeof import("../lib/admin/catalog-meta");
let saveMedia: typeof import("../lib/media-server").saveMedia;
let Product: typeof import("../models/Product").Product;

before(async () => {
  db = await startTestDb();
  dir = await mkdtemp(path.join(tmpdir(), "nooraco-prod-"));
  process.env.UPLOAD_ROOT = dir;
  P = await import("../lib/admin/products");
  C = await import("../lib/admin/catalog-meta");
  ({ saveMedia } = await import("../lib/media-server"));
  ({ Product } = await import("../models/Product"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => {
  await db.stop();
  await rm(dir, { recursive: true, force: true });
});

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};
const base = { name: "سوزن DBx1 سایز ۹۰", category: "needles", brand: "pin", price: 120000 };

test("sku is normalised and duplicates in any form are refused", async () => {
  const p = await P.createProduct({ ...base, sku: " pin-dbx1-۹۰ " });
  assert.equal(p.sku, "PIN-DBX1-90");
  assert.equal(p.id, "pin-dbx1-90");
  for (const sku of ["pin-dbx1-90", " PIN-DBX1-90 ", "pin-dbx1-۹۰"]) {
    const e = await fail(P.createProduct({ ...base, sku }));
    assert.equal(e.status, 409, sku);
    assert.match(e.message || "", /کد قطعه تکراری است/);
  }
});

test("a variant sku may not repeat another product's sku", async () => {
  const e = await fail(P.createProduct({ ...base, sku: "NEW-1", variants: [{ label: "۱۰۰ عددی", sku: "pin-dbx1-100", price: 1 }] }));
  assert.equal(e.status, 409);
});

test("prices: Persian digits and separators, oldPrice must exceed price", async () => {
  const p = await P.createProduct({ ...base, sku: "PRICE-1", price: "۱٬۲۵۰٬۰۰۰", oldPrice: "1,500,000" });
  assert.equal(p.price, 1250000);
  assert.equal(p.oldPrice, 1500000);
  assert.equal((await fail(P.createProduct({ ...base, sku: "PRICE-2", price: 1000, oldPrice: 1000 }))).status, 400);
  assert.equal((await fail(P.createProduct({ ...base, sku: "PRICE-3", price: -5 }))).status, 400);
  const call = await P.createProduct({ ...base, sku: "PRICE-4", price: "" });
  assert.equal(call.price, null);
});

test("unknown category, brand or machine is refused", async () => {
  assert.equal((await fail(P.createProduct({ ...base, sku: "X-1", category: "nope" }))).status, 400);
  assert.equal((await fail(P.createProduct({ ...base, sku: "X-2", brand: "nope" }))).status, 400);
  const e = await fail(P.createProduct({ ...base, sku: "X-3", compatibleMachines: ["nope"] }));
  assert.match(e.message || "", /مدل چرخ پیدا نشد/);
  assert.equal((await fail(P.createProduct({ ...base, sku: "X-4", name: "" }))).status, 400);
});

test("search by name, sku and machine model; regex characters are safe", async () => {
  const m = await C.createMachine({ brandName: "JUKI", model: "DDL-8700", type: "straight" });
  await P.createProduct({ ...base, sku: "GEAR-77", name: "چرخ‌دنده‌ی تست", compatibleMachines: [m.id] });
  assert.ok((await P.listProducts({ q: "dbx" })).items.some((p) => p.sku === "PIN-DBX1-90"));
  assert.ok((await P.listProducts({ q: "سوزن" })).items.length >= 1);
  assert.deepEqual((await P.listProducts({ q: "ddl-8700" })).items.map((p) => p.sku), ["GEAR-77"]);
  assert.equal((await P.listProducts({ q: "(+" })).total, 0);
  assert.ok((await P.listProducts({ q: "علي" })).total >= 0);
});

test("a main category includes its subcategories", async () => {
  await C.createCategory({ name: "سوزن سردوز", en: "overlock needles", parent: "needles", icon: "needle" });
  await P.createProduct({ ...base, sku: "SUB-1", category: "overlock-needles" });
  assert.ok((await P.listProducts({ category: "needles" })).items.some((p) => p.sku === "SUB-1"));
});

test("paging", async () => {
  for (let i = 0; i < 25; i++) await P.createProduct({ ...base, sku: `PAGE-${i}`, brand: "strong-h" });
  const page2 = await P.listProducts({ brand: "strong-h", page: 2, pageSize: 20 });
  assert.equal(page2.total, 27); // ۲۵ تا + ۲ محصول seed برند strong-h
  assert.equal(page2.items.length, 7);
  assert.equal(page2.page, 2);
  assert.equal((await P.listProducts({ pageSize: 500 })).pageSize, 100);
});

test("update removes dropped images from disk; delete removes all", async () => {
  const png = new File([await readFile(path.join(__dirname, "fixtures/logo.png"))], "a.png", { type: "image/png" });
  const a = await saveMedia("products", png);
  const b = await saveMedia("products", png);
  const p = await P.createProduct({ ...base, sku: "IMG-1", images: [a, b] });
  await P.updateProduct(p.id, { images: [b] });
  const exists = (u: string) => access(path.join(dir, "products", path.basename(u))).then(() => true, () => false);
  assert.equal(await exists(a), false);
  assert.equal(await exists(b), true);
  await P.deleteProduct(p.id);
  assert.equal(await exists(b), false);
  assert.equal(await Product.countDocuments({ sku: "IMG-1" }), 0);
});

test("foreign image urls are refused", async () => {
  assert.equal((await fail(P.createProduct({ ...base, sku: "IMG-2", images: ["https://evil.example/x.png"] }))).status, 400);
});

test("update keeps the same sku without tripping the duplicate check, and changes availability", async () => {
  const p = await P.updateProduct("pin-dbx1-90", { sku: "pin-dbx1-90", available: false });
  assert.equal(p.available, false);
});

/* ---------- بازبینی نهایی برنامه‌ی ۲ ---------- */

test("an old code can be reused after a product's code was renamed (id is independent of the code)", async () => {
  const p = await P.createProduct({ ...base, sku: "OLD-1" });
  await P.updateProduct(p.id, { sku: "NEW-1" });
  const again = await P.createProduct({ ...base, sku: "OLD-1" });
  assert.equal(again.sku, "OLD-1");
  assert.notEqual(again.id, p.id);
});

test("parallel creates of the same code give one success and one clean 409", async () => {
  const { adminErrorResponse } = await import("../lib/admin-auth");
  const rs = await Promise.allSettled([P.createProduct({ ...base, sku: "RACE-1" }), P.createProduct({ ...base, sku: " race-1 " })]);
  assert.equal(rs.filter((r) => r.status === "fulfilled").length, 1);
  const rejected = rs.find((r) => r.status === "rejected") as PromiseRejectedResult;
  const res = adminErrorResponse(rejected.reason);
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /تکراری|دوباره/);
});

test("prices written with a dot as thousands separator are read as thousands, decimals refused", async () => {
  const p = await P.createProduct({ ...base, sku: "DOT-1", price: "۲۵۰.۰۰۰", oldPrice: "1.250.000" });
  assert.equal(p.price, 250000);
  assert.equal(p.oldPrice, 1250000);
  assert.equal((await fail(P.createProduct({ ...base, sku: "DOT-2", price: "12.5" }))).status, 400);
  assert.equal((await fail(P.createProduct({ ...base, sku: "DOT-3", price: "۱۲٫۵" }))).status, 400);
});

test("spec keys may not contain ':' and values may not contain '|'", async () => {
  assert.equal((await fail(P.createProduct({ ...base, sku: "SPEC-1", specs: [{ key: "سایز", value: "90|100" }] }))).status, 400);
  assert.equal((await fail(P.createProduct({ ...base, sku: "SPEC-2", specs: [{ key: "a:b", value: "x" }] }))).status, 400);
});
