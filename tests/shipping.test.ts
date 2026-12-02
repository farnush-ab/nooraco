import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { DEFAULT_SHIPPING, resolveShipping, shippingOptionsFor, type ShippingSettings } from "../lib/sales/shipping";
import { saveShippingSettings } from "../lib/sales/shipping-server";
import { getStoreSettings } from "../lib/catalog-server";
import { ensureSeeded } from "../lib/seed";

const ids = (list: { id: string }[]) => list.map((m) => m.id);
const rejects = async (p: Promise<unknown> | (() => unknown), re: RegExp) =>
  assert.rejects(async () => (typeof p === "function" ? p() : p), (e: Error & { status?: number }) => e.status === 400 && re.test(e.message));

test("defaults: Tehran sees four methods, other provinces three (no courier)", () => {
  assert.deepEqual(ids(shippingOptionsFor("تهران", DEFAULT_SHIPPING)), ["tehran-courier", "post", "tipax", "pickup"]);
  assert.deepEqual(ids(shippingOptionsFor("خراسان رضوی", DEFAULT_SHIPPING)), ["post", "tipax", "pickup"]);
  const courier = DEFAULT_SHIPPING.methods[0];
  assert.equal(courier.fee, 80_000);
  assert.equal(courier.codAllowed, true);
  const pickup = DEFAULT_SHIPPING.methods.find((m) => m.id === "pickup")!;
  assert.equal(pickup.fee, 0);
  assert.equal(pickup.needsAddress, false);
  assert.equal(DEFAULT_SHIPPING.freeShippingOver, 0);
});

test("resolveShipping refuses disabled, unknown and out-of-area methods", async () => {
  assert.equal(resolveShipping("post", "اصفهان", DEFAULT_SHIPPING).fee, 90_000);
  await rejects(() => resolveShipping("tehran-courier", "فارس", DEFAULT_SHIPPING), /«پیک تهران» به استان فارس ارسال نمی‌کند/);
  await rejects(() => resolveShipping("drone", "تهران", DEFAULT_SHIPPING), /روش ارسال انتخاب‌شده در دسترس نیست/);
  const off: ShippingSettings = { ...DEFAULT_SHIPPING, methods: DEFAULT_SHIPPING.methods.map((m) => (m.id === "tipax" ? { ...m, enabled: false } : m)) };
  await rejects(() => resolveShipping("tipax", "تهران", off), /در دسترس نیست/);
  assert.deepEqual(ids(shippingOptionsFor("تهران", off)), ["tehran-courier", "post", "pickup"]);
});

let db: Awaited<ReturnType<typeof startTestDb>>;
before(async () => {
  db = await startTestDb();
  await ensureSeeded();
});
after(async () => db.stop());

const method = (over: Record<string, unknown> = {}) => ({
  id: "post",
  label: "پست پیشتاز",
  enabled: true,
  provinces: "all",
  fee: "۸۰.۰۰۰",
  eta: "۲ تا ۴ روز",
  codAllowed: false,
  needsAddress: true,
  ...over,
});

test("saveShippingSettings validates and stores", async () => {
  const saved = await saveShippingSettings({
    methods: [method(), method({ id: "", label: "Snapp Box", provinces: ["تهران", "البرز"], fee: "120000", codAllowed: true })],
    freeShippingOver: "۲٬۰۰۰٬۰۰۰",
  });
  assert.equal(saved.methods[0].fee, 80_000);
  assert.equal(saved.methods[1].id, "snapp-box");
  assert.deepEqual(saved.methods[1].provinces, ["تهران", "البرز"]);
  assert.equal(saved.freeShippingOver, 2_000_000);
  assert.deepEqual((await getStoreSettings()).shipping, saved);
});

test("saveShippingSettings refusals", async () => {
  await rejects(saveShippingSettings({ methods: [method({ enabled: false })], freeShippingOver: 0 }), /حداقل یک روش ارسال/);
  await rejects(saveShippingSettings({ methods: [method({ provinces: ["تهرون"] })], freeShippingOver: 0 }), /استان/);
  await rejects(saveShippingSettings({ methods: [method({ provinces: [] })], freeShippingOver: 0 }), /استان/);
  await rejects(saveShippingSettings({ methods: [method({ label: "" })], freeShippingOver: 0 }), /عنوان/);
  await rejects(saveShippingSettings({ methods: [method({ label: "x".repeat(61) })], freeShippingOver: 0 }), /عنوان/);
  await rejects(saveShippingSettings({ methods: [method({ fee: "-5" })], freeShippingOver: 0 }), /هزینه/);
  await rejects(saveShippingSettings({ methods: [method(), method()], freeShippingOver: 0 }), /تکراری/);
  await rejects(saveShippingSettings({ methods: [], freeShippingOver: 0 }), /حداقل یک روش ارسال/);
});
