import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let P: typeof import("../lib/admin/products");
let A: typeof import("../lib/admin/approvals");
let Audit: typeof import("../lib/admin/audit");

before(async () => {
  db = await startTestDb();
  P = await import("../lib/admin/products");
  A = await import("../lib/admin/approvals");
  Audit = await import("../lib/admin/audit");
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
const content = { phone: "09120000002", name: "محتوا", role: "content" };
const accountant = { phone: "09120000003", name: "حسابدار", role: "accountant" };
const warehouse = { phone: "09120000004", name: "انبار", role: "warehouse" };
const expert = { ...content, phone: "09120000005", name: "کارشناس", techExpert: true };
const base = { name: "قیچی تست", category: "needles", brand: "pin", price: 100000 };

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};

test("owner edits price directly and it lands in the price history", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-1", costPrice: 60000 }, owner);
  assert.equal(p.priceHistory.length, 1);
  const r = await P.editProduct(owner, p.id, { price: "۱۲۰٬۰۰۰" });
  assert.equal(r.pending, null);
  assert.equal(r.product.price, 120000);
  assert.equal(r.product.priceHistory[0].price, 120000);
  assert.equal(r.product.priceHistory[0].by, "مدیر");
  assert.equal(r.product.priceHistory.length, 2);
});

test("a non-owner's price change waits for the owner; other fields apply at once", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-2" }, owner);
  const r = await P.editProduct(content, p.id, { price: 150000, name: "قیچی تازه" });
  assert.ok(r.pending);
  assert.equal(r.product.price, 100000, "price unchanged until approved");
  assert.equal(r.product.name, "قیچی تازه");
  assert.equal((await A.listChangeRequests("pending")).filter((x) => x.productId === p.id).length, 1);

  const decided = await A.decideChange(owner, r.pending!.id, { decision: "approve" });
  assert.equal(decided.status, "approved");
  const after = await P.getProduct(p.id);
  assert.equal(after.price, 150000);
  assert.equal(after.priceHistory[0].by, "محتوا");
  assert.equal(after.priceHistory[0].approvedBy, "مدیر");
  /* دوباره تأیید نمی‌شود */
  assert.equal((await fail(A.decideChange(owner, r.pending!.id, { decision: "approve" }))).status, 409);
});

test("sending the same price in another format is not a change and creates no request", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-3" }, owner);
  const r = await P.editProduct(content, p.id, { price: "100,000", name: base.name });
  assert.equal(r.pending, null);
});

test("an invalid proposal is refused straight away, not queued", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-4" }, owner);
  const e = await fail(P.editProduct(content, p.id, { wholesalePrice: 200000 }));
  assert.equal(e.status, 400);
  assert.equal((await A.listChangeRequests("pending")).filter((x) => x.productId === p.id).length, 0);
});

test("rejecting leaves the product as it was; a newer proposal supersedes the older one", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-5" }, owner);
  const first = (await P.editProduct(content, p.id, { price: 110000 })).pending!;
  const second = (await P.editProduct(accountant, p.id, { price: 90000 })).pending!;
  const all = await A.listChangeRequests("all");
  assert.equal(all.find((x) => x.id === first.id)?.status, "rejected");
  await A.decideChange(owner, second.id, { decision: "reject", note: "زیادی ارزان" });
  assert.equal((await P.getProduct(p.id)).price, 100000);
  assert.equal((await A.listChangeRequests("rejected")).find((x) => x.id === second.id)?.note, "زیادی ارزان");
});

test("only the owner decides", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-6" }, owner);
  const req = (await P.editProduct(content, p.id, { price: 1 })).pending!;
  assert.equal((await fail(A.decideChange(content, req.id, { decision: "approve" }))).status, 403);
});

test("role limits: accountant changes only prices, warehouse only stock fields", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-7", stock: 5 }, owner);
  assert.equal((await fail(P.editProduct(accountant, p.id, { name: "x" }))).status, 403);
  assert.equal((await fail(P.editProduct(warehouse, p.id, { price: 5 }))).status, 403);
  assert.equal((await fail(P.editProduct(content, p.id, { stock: 9 }))).status, 403);
  const r = await P.editProduct(warehouse, p.id, { stock: 9, minStock: 2, location: { shelf: "A", level: "2", drawer: "" } });
  assert.equal(r.product.stock, 9);
  assert.equal(r.product.location.shelf, "A");
});

test("a non-owner's delete becomes a request; approving deletes", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-8" }, owner);
  const r = await P.removeProduct(content, p.id);
  assert.ok(r.pending);
  assert.ok(await P.getProduct(p.id));
  await A.decideChange(owner, r.pending!.id, { decision: "approve" });
  assert.equal((await fail(P.getProduct(p.id))).status, 404);
});

test("compatibility edited by a non-expert goes back to draft; an expert verifies", async () => {
  const p = await P.createProduct({ ...base, sku: "AP-9" }, owner);
  const alt = await P.createProduct({ ...base, sku: "AP-9B" }, owner);
  const v = await P.editProduct(expert, p.id, { alternatives: [alt.id], verifyCompat: true });
  assert.equal(v.product.compatStatus, "verified");
  assert.equal(v.product.compatVerifiedBy, "کارشناس");
  const d = await P.editProduct(content, p.id, { alternatives: [] });
  assert.equal(d.product.compatStatus, "draft");
  assert.equal((await fail(P.editProduct(content, p.id, { verifyCompat: true }))).status, 403);
  assert.equal((await fail(P.editProduct(owner, p.id, { alternatives: [p.id] }))).status, 400, "not its own alternative");
});

test("activity log and staff performance", async () => {
  await Audit.logActivity(content, "products", "ویرایش محصول «x»", "x");
  await Audit.logActivity(content, "products", "ویرایش محصول «y»", "y");
  const log = await Audit.listActivity({ actor: content.phone });
  assert.equal(log.total, 2);
  assert.equal(log.items[0].summary, "ویرایش محصول «y»");
  const { User } = await import("../models/User");
  await User.create({ phone: content.phone, name: content.name, role: "content" });
  const perf = await Audit.staffPerformance(30);
  const me = perf.find((r) => r.phone === content.phone)!;
  assert.equal(me.actions, 2);
  assert.equal(me.byAction.products, 2);
});
