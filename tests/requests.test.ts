import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startTestDb } from "./helpers/db";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

let db: Awaited<ReturnType<typeof startTestDb>>;
let uploads: string;
let R: typeof import("../lib/sales/requests");
let Pr: typeof import("../lib/sales/profile");
let O: typeof import("../lib/sales/orders");
let User: typeof import("../models/User").User;
let H: typeof import("../lib/sales/http");

before(async () => {
  db = await startTestDb();
  uploads = await mkdtemp(path.join(tmpdir(), "nooraco-up-"));
  process.env.UPLOAD_ROOT = uploads;
  process.env.AQAYEPARDAKHT_SANDBOX = "1";
  delete process.env.IPPANEL_API_KEY;
  R = await import("../lib/sales/requests");
  Pr = await import("../lib/sales/profile");
  O = await import("../lib/sales/orders");
  H = await import("../lib/sales/http");
  ({ User } = await import("../models/User"));
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
});
after(async () => {
  await db.stop();
  await rm(uploads, { recursive: true, force: true });
});

const staff = { phone: "09120000000", name: "مدیر" };
const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};
const customer = async (over: Record<string, unknown> = {}) => {
  const u = await makeCustomer(over);
  return H.customerFromSession({ user: { id: u.id } });
};
const png = async () => new File([await readFile(path.join(__dirname, "fixtures/logo.png"))], "a.png", { type: "image/png" });

test("wholesale request: once while pending, not for wholesale customers", async () => {
  const c = await customer();
  assert.match((await fail(R.requestWholesale(c, { shopName: "", city: "تهران" })))?.message || "", /نام کارگاه/);
  await R.requestWholesale(c, { shopName: "خیاطی نور", city: "تهران", note: "کارگاه ۲۰ چرخ" });
  const doc = await User.findById(c.id).lean();
  assert.equal(doc?.wholesaleRequest.status, "pending");
  assert.equal(doc?.wholesaleRequest.shopName, "خیاطی نور");
  assert.equal((await fail(R.requestWholesale(c, { shopName: "x", city: "y" })))?.status, 409);
  const w = await customer({ customerType: "wholesale", wholesalePercent: 8 });
  assert.equal((await fail(R.requestWholesale(w, { shopName: "x", city: "y" })))?.status, 400);
});

test("decideWholesale: percent 1..50, approval gives the discount on the next order", async () => {
  const c = await customer();
  await R.requestWholesale(c, { shopName: "کارگاه", city: "قم" });
  assert.match((await fail(R.decideWholesale(c.phone, { approve: true, percent: 60 }, staff)))?.message || "", /۱ تا ۵۰/);
  assert.equal((await fail(R.decideWholesale("09129999990", { approve: true, percent: 10 }, staff)))?.status, 404);
  await R.decideWholesale(c.phone, { approve: true, percent: "۱۰" }, staff);
  const doc = await User.findById(c.id).lean();
  assert.deepEqual([doc?.customerType, doc?.wholesalePercent, doc?.wholesaleRequest.status], ["wholesale", 10, "approved"]);
  const o = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, c);
  assert.equal(o.discount?.kind, "wholesale");
  assert.equal(o.discount?.amount, 24_000);

  const r = await customer();
  await R.requestWholesale(r, { shopName: "مغازه", city: "یزد" });
  await R.decideWholesale(r.phone, { approve: false, reason: "مدارک ناقص" }, staff);
  const rd = await User.findById(r.id).lean();
  assert.deepEqual([rd?.customerType, rd?.wholesaleRequest.status], ["retail", "rejected"]);
  /* بعد از رد، دوباره می‌شود درخواست داد */
  await R.requestWholesale(r, { shopName: "مغازه", city: "یزد" });
});

test("part requests: at most 3 open, 10 a day; a quoted one frees a slot", async () => {
  const P = await import("../lib/admin/part-requests");
  const c = await customer();
  assert.match((await fail(R.createPartRequest(c, { machine: "", description: "", images: [] })))?.message || "", /شرح/);
  const bad = await fail(R.createPartRequest(c, { machine: "JUKI", description: "پایه", images: ["/api/media/products/1700000000000-abcdef012345.png"] }));
  assert.match(bad?.message || "", /عکس/);
  const first = await R.createPartRequest(c, { machine: "JUKI DDL-8700", description: "دندانه‌ی پایه‌ی ۳ میلی", images: [] });
  assert.match(first.no, /^R1\d{5}$/);
  assert.equal(first.status, "new");
  await R.createPartRequest(c, { machine: "", description: "دو", images: [] });
  await R.createPartRequest(c, { machine: "", description: "سه", images: [] });
  assert.match((await fail(R.createPartRequest(c, { machine: "", description: "چهار", images: [] })))?.message || "", /هنوز در حال بررسی/);
  const answered = await P.partRequestAction(first.no, { action: "answer", answer: "موجود است؛ کد DT-3" }, staff);
  assert.deepEqual([answered.status, answered.answer, answered.answeredBy], ["quoted", "موجود است؛ کد DT-3", "مدیر"]);
  /* «قیمت اعلام شد» هنوز باز است: جای تازه فقط با بستن آزاد می‌شود */
  assert.match((await fail(R.createPartRequest(c, { machine: "", description: "چهار", images: [] })))?.message || "", /هنوز در حال بررسی/);
  await P.partRequestAction(first.no, { action: "close" }, staff);
  await R.createPartRequest(c, { machine: "", description: "چهار", images: [] });
  const mine = await R.listPartRequestsForUser(c);
  assert.equal(mine.length, 4);
  assert.equal(mine.find((m) => m.no === first.no)?.statusLabel, "بسته شد");
  assert.equal((await fail(P.partRequestAction("R999999", { action: "close" }, staff)))?.status, 404);
  assert.match((await fail(P.partRequestAction(mine[0].no, { action: "answer", answer: "" }, staff)))?.message || "", /پیام به مشتری/);
});

test("customer upload: only part-request photos, real images, rate limited", async () => {
  const c = await customer();
  assert.equal((await fail(R.uploadCustomerMedia(c, "products", await png())))?.status, 403);
  const url = await R.uploadCustomerMedia(c, "requests", await png());
  assert.match(url, /^\/api\/media\/requests\/\d+-[a-f0-9]{12}\.png$/);
  const fake = new File([new TextEncoder().encode("<svg></svg>")], "x.png", { type: "image/png" });
  assert.equal((await fail(R.uploadCustomerMedia(c, "requests", fake)))?.status, 400);
  const p = await R.createPartRequest(c, { machine: "", description: "با عکس", images: [url] });
  assert.deepEqual(p.images, [url]);
  for (let i = 0; i < 18; i++) await R.uploadCustomerMedia(c, "requests", await png());
  assert.equal((await fail(R.uploadCustomerMedia(c, "requests", await png())))?.status, 429);
});

test("profile: name, and up to five saved addresses", async () => {
  const c = await customer();
  assert.equal((await Pr.updateProfile(c, { name: "  زهرا  احمدی " })).name, "زهرا احمدی");
  assert.match((await fail(Pr.updateProfile(c, { name: "x".repeat(41) })))?.message || "", /نام/);
  for (let i = 0; i < 5; i++) await Pr.addAddress(c, { ...ADDRESS, label: `خانه ${i}` });
  assert.match((await fail(Pr.addAddress(c, ADDRESS)))?.message || "", /۵/);
  assert.match((await fail(Pr.addAddress(c, { ...ADDRESS, province: "تهرون" })))?.message || "", /استان/);
  const list = await Pr.listAddresses(c);
  assert.equal(list.length, 5);
  assert.equal(list[0].postalCode, "8134876543");
  await Pr.deleteAddress(c, list[0].id);
  assert.equal((await Pr.listAddresses(c)).length, 4);
  const me = await Pr.getProfile(c);
  assert.equal(me.phone, c.phone);
  assert.equal(me.customerType, "retail");
  assert.equal(me.addresses.length, 4);
});
