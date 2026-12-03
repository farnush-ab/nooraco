import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { startMockGateway, type MockGateway } from "./helpers/mock-gateway";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let gw: MockGateway;
let A: typeof import("../lib/admin/payments");
before(async () => {
  db = await startTestDb();
  gw = await startMockGateway();
  env.AQAYEPARDAKHT_BASE_URL = gw.url;
  env.AQAYEPARDAKHT_SANDBOX = "1";
  env.PAYMENT_LOG = "0";
  delete env.IPPANEL_API_KEY;
  A = await import("../lib/admin/payments");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
});
after(async () => {
  await gw.close();
  await db.stop();
});

test("payments list shows order attempts and wallet top-ups; recheck asks the gateway", async () => {
  const u = await makeCustomer();
  const O = await import("../lib/sales/orders");
  const P = await import("../lib/sales/payments");
  const W = await import("../lib/sales/wallet-server");
  const o = await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, u);
  const start = await P.startOnlinePaymentForOrder(o.orderNo, u, "http://shop.test");
  const top = await W.startTopup(u, 100_000, "http://shop.test");
  const rows = await A.listPayments();
  assert.deepEqual(rows.map((r) => [r.kind, r.ref, r.status]).sort(), [["order", o.orderNo, "pending"], ["topup", top.invoiceId, "pending"]].sort());
  gw.pay(start.paymentUrl.split("/").pop()!);
  assert.deepEqual(await A.recheckPayment({ kind: "order", ref: o.orderNo }), { paid: true, pending: false });
  await assert.rejects(A.recheckPayment({ kind: "x", ref: "1" }), /نامعتبر/);
});

test("wallet settings: out-of-range values are refused, not silently clamped", async () => {
  await assert.rejects(A.saveWalletSettings({ cashbackPercent: 50 }), (e: { status?: number }) => e.status === 400);
  await assert.rejects(A.saveWalletSettings({ minTopup: 10 }), /۱٬۰۰۰/);
  const s = await A.saveWalletSettings({ cashbackPercent: "۲", enabled: false });
  assert.equal(s.cashbackPercent, 2);
  assert.equal(s.enabled, false);
  assert.equal((await A.getWalletSettings()).minTopup, s.minTopup);
});
