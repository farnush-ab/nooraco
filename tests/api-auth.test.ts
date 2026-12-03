/* routeهای مشتری بدون نشست ۴۰۱ می‌دهند؛ با نشست واقعی (کاربر در Mongo) کار می‌کنند */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

let db: Awaited<ReturnType<typeof startTestDb>>;
let H: typeof import("../lib/sales/http");
before(async () => {
  db = await startTestDb();
  process.env.AQAYEPARDAKHT_SANDBOX = "1";
  H = await import("../lib/sales/http");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
});
after(async () => db.stop());

const as = (id: string | null) => {
  H.sessionSource.get = async () => (id ? { user: { id } } : null);
};
const json = (body: unknown) => new Request("http://shop.test/x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const get = (url = "http://shop.test/x") => new Request(url);
const ctx = (no: string) => ({ params: { no } });

test("every customer route needs a session", async () => {
  as(null);
  const orders = await import("../app/api/orders/route");
  const one = await import("../app/api/orders/[no]/route");
  const cancel = await import("../app/api/orders/[no]/cancel/route");
  const coupons = await import("../app/api/coupons/route");
  const responses = [
    await orders.POST(json({})),
    await orders.GET(),
    await one.GET(get(), ctx("N100001")),
    await cancel.POST(get(), ctx("N100001")),
    await coupons.POST(json({ code: "X" })),
  ];
  for (const r of responses.slice(0, 2).concat(responses.slice(3))) {
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error, "ابتدا وارد حساب شوید");
  }
  /* سفارش بدون نشست و بدون توکن: ۴۰۴ (وجودش لو نمی‌رود) */
  assert.equal(responses[2].status, 404);
});

test("account, wallet, request and upload routes need a session too", async () => {
  as(null);
  const routes = [
    (await import("../app/api/me/route")).GET(),
    (await import("../app/api/me/route")).PATCH(json({ name: "x" })),
    (await import("../app/api/me/addresses/route")).GET(),
    (await import("../app/api/me/addresses/route")).POST(json({})),
    (await import("../app/api/me/addresses/route")).DELETE(get("http://shop.test/x?id=a")),
    (await import("../app/api/me/wholesale/route")).POST(json({})),
    (await import("../app/api/wallet/route")).GET(),
    (await import("../app/api/wallet/topup/route")).POST(json({ amount: 100000 })),
    (await import("../app/api/part-requests/route")).GET(),
    (await import("../app/api/part-requests/route")).POST(json({})),
    (await import("../app/api/media/upload/route")).POST(new Request("http://shop.test/x", { method: "POST", body: new FormData() })),
    (await import("../app/api/payments/start/route")).POST(json({ orderNo: "N100001" })),
  ];
  for (const r of await Promise.all(routes)) assert.equal(r.status, 401);
});

test("a blocked account gets 403; a broken body gets 400", async () => {
  const blocked = await makeCustomer({ blocked: true });
  as(blocked.id);
  const orders = await import("../app/api/orders/route");
  assert.equal((await orders.GET()).status, 403);
  const u = await makeCustomer();
  as(u.id);
  const r = await orders.POST(new Request("http://shop.test/x", { method: "POST", body: "{nope" }));
  assert.equal(r.status, 400);
});

test("with a session: place, list, view by token, cancel", async () => {
  const u = await makeCustomer();
  as(u.id);
  const orders = await import("../app/api/orders/route");
  const one = await import("../app/api/orders/[no]/route");
  const cancel = await import("../app/api/orders/[no]/cancel/route");
  const placed = await orders.POST(json({ lines: [{ productId: "t-belt", qty: 1 }], address: ADDRESS, shippingMethod: "post", pay: "online", total: 1 }));
  assert.equal(placed.status, 200);
  const { order } = await placed.json();
  assert.equal(order.total, 210_000);
  assert.equal((await (await orders.GET()).json()).orders.length, 1);
  as(null);
  const viaLink = await one.GET(get(`http://shop.test/x?t=${order.viewToken}`), ctx(order.orderNo));
  assert.equal(viaLink.status, 200);
  assert.equal((await viaLink.json()).order.viewToken, undefined);
  as(u.id);
  assert.equal((await (await cancel.POST(get(), ctx(order.orderNo))).json()).order.status, "cancelled");
});

test("shipping options and public coupon offers work without a session", async () => {
  as(null);
  const shipping = await import("../app/api/shipping/route");
  const r = await shipping.GET(get("http://shop.test/x?province=" + encodeURIComponent("فارس")));
  assert.deepEqual((await r.json()).methods.map((m: { id: string }) => m.id), ["post", "tipax", "pickup"]);
  assert.equal((await shipping.GET(get("http://shop.test/x?province=x"))).status, 400);
  const coupons = await import("../app/api/coupons/route");
  assert.equal((await coupons.GET()).status, 200);
});
