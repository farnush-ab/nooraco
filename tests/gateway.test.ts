/* کلاینت درگاه‌ها روی درگاه ساختگی محلی؛ هیچ درخواستی به درگاه واقعی نمی‌رود و هیچ پین واقعی این‌جا نیست. */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startMockGateway, type MockGateway } from "./helpers/mock-gateway";

const env = process.env as Record<string, string | undefined>;
let gw: MockGateway;
let aqp: typeof import("../lib/aqayepardakht");
let zp: typeof import("../lib/zarinpal");
let g: typeof import("../lib/gateway");
let plog: typeof import("../lib/payment-log");
const APP = "http://shop.test";

before(async () => {
  gw = await startMockGateway();
  env.AQAYEPARDAKHT_BASE_URL = gw.url;
  env.AQAYEPARDAKHT_TIMEOUT_MS = "400";
  aqp = await import("../lib/aqayepardakht");
  zp = await import("../lib/zarinpal");
  g = await import("../lib/gateway");
  plog = await import("../lib/payment-log");
});
after(async () => gw.close());
beforeEach(() => {
  gw.reset();
  env.AQAYEPARDAKHT_SANDBOX = "1";
  delete env.AQAYEPARDAKHT_PIN;
  delete env.AQAYEPARDAKHT_MERCHANT_ID;
  delete env.ZARINPAL_MERCHANT_ID;
});

const create = (amountToman = 436_000) =>
  aqp.aqayepardakhtCreate({ amountToman, appUrl: APP, invoiceId: "N100001", mobile: "09120000001", description: "سفارش نوراکو N100001" });

test("create follows the v2 docs and returns the startpay url", async () => {
  const r = await create();
  const call = gw.calls.find((c) => c.path === "/api/v2/create");
  assert.ok(call);
  assert.equal(call.body.pin, "sandbox");
  assert.equal(call.body.amount, 436_000);
  assert.equal(call.body.callback, `${APP}/api/payments/aqayepardakht/callback`);
  assert.equal(call.body.callback_method, "GET");
  assert.equal(call.body.invoice_id, "N100001");
  assert.equal(r.sandbox, true);
  assert.equal(r.paymentUrl, `${gw.url}/startpay/sandbox/${r.transid}`);
});

test("create refused by the gateway gives the Persian reason", async () => {
  gw.createErrorCode = -11;
  await assert.rejects(create(), (e: unknown) => e instanceof aqp.AqayepardakhtError && e.message === aqp.FA_ERRORS[-11] && !e.transient);
  await assert.rejects(create(500), /محدوده/);
});

test("verify: paid → code 1, again → code 2; wrong amount and unknown txn are final errors", async () => {
  const { transid } = await create();
  await assert.rejects(aqp.aqayepardakhtVerify({ amountToman: 436_000, transid, sandbox: true }), (e: unknown) => e instanceof aqp.AqayepardakhtError && e.code === 0);
  gw.pay(transid);
  await assert.rejects(
    aqp.aqayepardakhtVerify({ amountToman: 1000, transid, sandbox: true }),
    (e: unknown) => e instanceof aqp.AqayepardakhtError && e.code === -10 && !e.transient
  );
  assert.deepEqual(await aqp.aqayepardakhtVerify({ amountToman: 436_000, transid, sandbox: true }), { code: 1 });
  assert.deepEqual(await aqp.aqayepardakhtVerify({ amountToman: 436_000, transid, sandbox: true }), { code: 2 });
  await assert.rejects(
    aqp.aqayepardakhtVerify({ amountToman: 5000, transid: "UNKNOWN1" }),
    (e: unknown) => e instanceof aqp.AqayepardakhtError && e.code === -8 && !e.transient
  );
  await assert.rejects(aqp.aqayepardakhtVerify({ amountToman: 5000, transid: "" }), /خالی/);
  await assert.rejects(aqp.aqayepardakhtVerify({ amountToman: 5000, transid: "../../x" }), /نامعتبر/);
});

test("gateway down (502 HTML), hanging (timeout) or reset are transient errors", async () => {
  for (const mode of ["down", "hang", "reset"] as const) {
    gw.createMode = mode;
    await assert.rejects(create(), (e: unknown) => e instanceof aqp.AqayepardakhtError && e.transient, mode);
  }
  gw.createMode = "ok";
  const { transid } = await create();
  gw.pay(transid);
  gw.verifyMode = "hang";
  await assert.rejects(aqp.aqayepardakhtVerify({ amountToman: 436_000, transid, sandbox: true }), (e: unknown) => e instanceof aqp.AqayepardakhtError && e.transient && /به‌موقع/.test(e.message));
});

test("a sandbox transaction is never verified once sandbox is off", async () => {
  const { transid } = await create();
  gw.pay(transid);
  env.AQAYEPARDAKHT_SANDBOX = "";
  env.AQAYEPARDAKHT_PIN = "TEST-PIN-NOT-REAL";
  const before = gw.calls.length;
  await assert.rejects(aqp.aqayepardakhtVerify({ amountToman: 436_000, transid, sandbox: true }), /آزمایشی/);
  assert.equal(gw.calls.length, before, "never sent to the gateway");
});

test("in production: sandbox needs a second flag, and the base URL override is ignored", () => {
  const prev = env.NODE_ENV;
  const warn = console.warn;
  console.warn = () => {};
  try {
    env.NODE_ENV = "production";
    assert.equal(aqp.isAqayepardakhtSandbox(), false);
    env.AQAYEPARDAKHT_SANDBOX_ALLOW_PRODUCTION = "1";
    assert.equal(aqp.isAqayepardakhtSandbox(), true);
    delete env.AQAYEPARDAKHT_SANDBOX_ALLOW_PRODUCTION;
    env.AQAYEPARDAKHT_SANDBOX = "";
    assert.equal(aqp.aqayepardakhtStartPayUrl("abc"), "https://panel.aqayepardakht.ir/startpay/abc");
  } finally {
    env.NODE_ENV = prev;
    delete env.AQAYEPARDAKHT_SANDBOX_ALLOW_PRODUCTION;
    console.warn = warn;
  }
});

test("ZarinPal sandbox needs a second flag in production, and its base URL override only works outside production", () => {
  const prev = env.NODE_ENV;
  const warn = console.warn;
  console.warn = () => {};
  env.ZARINPAL_MERCHANT_ID = "00000000-0000-0000-0000-000000000000";
  env.ZARINPAL_SANDBOX = "1";
  env.ZARINPAL_BASE_URL = "http://127.0.0.1:1";
  try {
    assert.equal(zp.isZarinpalSandbox(), true);
    assert.equal(zp.getZarinpalConfig().verifyUrl, "http://127.0.0.1:1/pg/v4/payment/verify.json");
    env.NODE_ENV = "production";
    assert.equal(zp.isZarinpalSandbox(), false);
    assert.equal(zp.getZarinpalConfig().verifyUrl, "https://payment.zarinpal.com/pg/v4/payment/verify.json");
    env.ZARINPAL_SANDBOX_ALLOW_PRODUCTION = "1";
    assert.equal(zp.isZarinpalSandbox(), true);
    assert.equal(zp.getZarinpalConfig().verifyUrl, "https://sandbox.zarinpal.com/pg/v4/payment/verify.json");
  } finally {
    env.NODE_ENV = prev;
    console.warn = warn;
    for (const k of ["ZARINPAL_MERCHANT_ID", "ZARINPAL_SANDBOX", "ZARINPAL_BASE_URL", "ZARINPAL_SANDBOX_ALLOW_PRODUCTION"]) delete env[k];
  }
});

test("callback params are cleaned", () => {
  assert.deepEqual(
    aqp.parseAqpCallback({ transid: "abc<script>", invoice_id: "N100001", status: "1", tracking_number: "12 34", cardnumber: "603799******1234" }),
    { transid: "", invoiceId: "N100001", status: "1", trackingNumber: "", cardNumber: "603799******1234" }
  );
});

test("activeGateway: Aqayepardakht first, ZarinPal as fallback, none otherwise", () => {
  assert.equal(g.activeGateway(), "aqayepardakht");
  env.AQAYEPARDAKHT_SANDBOX = "";
  assert.equal(g.activeGateway(), null);
  env.ZARINPAL_MERCHANT_ID = "00000000-0000-0000-0000-000000000000";
  assert.equal(g.activeGateway(), "zarinpal");
  env.AQAYEPARDAKHT_PIN = "TEST-PIN-NOT-REAL";
  assert.equal(g.activeGateway(), "aqayepardakht");
  assert.equal(zp.zarinpalCallbackUrl(APP), `${APP}/api/payments/zarinpal/callback`);
  assert.equal(zp.toZarinpalAmount(1000, "IRR"), 10_000);
});

test("the payment log drops phone, pin, card and token fields", () => {
  const lines: string[] = [];
  const info = console.info;
  console.info = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
  const prev = env.PAYMENT_LOG;
  env.PAYMENT_LOG = "1";
  try {
    plog.paymentLog("info", "verify.paid", { orderNo: "N100001", amount: 1000, phone: "09120000001", pin: "X", cardNumber: "603799", viewToken: "tok" });
  } finally {
    console.info = info;
    env.PAYMENT_LOG = prev;
  }
  assert.equal(lines.length, 1);
  assert.equal(lines[0], '[payment] verify.paid {"orderNo":"N100001","amount":1000}');
});
