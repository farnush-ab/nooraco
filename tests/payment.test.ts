/* ---------------------------------------------------------
   تست‌های یکپارچه‌ی پرداخت آنلاین (منتقل از پرودید، روی مدل سفارش نوراکو).
   توابع واقعی سرور و route بازگشت روی MongoDB واقعیِ درون‌حافظه‌ای و درگاه ساختگی
   محلی اجرا می‌شوند. هیچ درخواستی به درگاه واقعی نمی‌رود و هیچ پین واقعی این‌جا نیست.
   --------------------------------------------------------- */
import { test, before, after, beforeEach, describe } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { startMockGateway, type MockGateway } from "./helpers/mock-gateway";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let gw: MockGateway;
let O: typeof import("../lib/sales/orders");
let P: typeof import("../lib/sales/payments");
let W: typeof import("../lib/sales/wallet-server");
let OrderModel: typeof import("../models/Order").Order;
let TxnModel: typeof import("../models/Wallet").WalletTxn;
let UserModel: typeof import("../models/User").User;
let callbackRoute: typeof import("../app/api/payments/aqayepardakht/callback/route");
const APP = "http://shop.test";
const AMOUNT = 330_000; // ۲ × ۱۲۰٬۰۰۰ + پست ۹۰٬۰۰۰

before(async () => {
  db = await startTestDb();
  gw = await startMockGateway();
  env.NEXTAUTH_URL = APP;
  env.AQAYEPARDAKHT_BASE_URL = gw.url;
  env.AQAYEPARDAKHT_SANDBOX = "1";
  env.AQAYEPARDAKHT_TIMEOUT_MS = "400";
  env.PAYMENT_LOG = "0";
  delete env.AQAYEPARDAKHT_PIN;
  delete env.ZARINPAL_MERCHANT_ID;
  delete env.IPPANEL_API_KEY;
  O = await import("../lib/sales/orders");
  P = await import("../lib/sales/payments");
  W = await import("../lib/sales/wallet-server");
  OrderModel = (await import("../models/Order")).Order;
  TxnModel = (await import("../models/Wallet")).WalletTxn;
  UserModel = (await import("../models/User")).User;
  callbackRoute = await import("../app/api/payments/aqayepardakht/callback/route");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
  await TxnModel.syncIndexes();
});
after(async () => {
  await gw.close();
  await db.stop();
});
beforeEach(() => {
  gw.createMode = "ok";
  gw.verifyMode = "ok";
  gw.createErrorCode = null;
  env.AQAYEPARDAKHT_SANDBOX = "1";
  delete env.AQAYEPARDAKHT_PIN;
});

function transidFromUrl(url: string) {
  const m = url.match(/\/startpay\/(?:sandbox\/)?([A-Za-z0-9_-]+)$/);
  assert.ok(m, `payment url shape: ${url}`);
  return m[1];
}
async function newOnlineOrder() {
  const user = await makeCustomer();
  const order = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, user);
  const r = await P.startOnlinePaymentForOrder(order.orderNo, user, APP);
  return { user, order: r.order, paymentUrl: r.paymentUrl, transid: transidFromUrl(r.paymentUrl) };
}
async function orderDoc(orderNo: string) {
  const d = await OrderModel.findOne({ orderNo }).lean();
  assert.ok(d);
  return d;
}
const verifyCalls = (transid?: string) => gw.calls.filter((c) => c.path === "/api/v2/verify" && (!transid || c.body.transid === transid));
const balance = async (id: string) => (await UserModel.findById(id).lean())?.walletBalance;

/** همان درخواستی که مرورگر بعد از درگاه به سایت می‌فرستد */
async function hitCallback(url: string, method: "GET" | "POST" = "GET") {
  const u = new URL(url);
  const req =
    method === "POST"
      ? new Request(new URL(u.pathname, APP), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: u.searchParams.toString() })
      : new Request(new URL(u.pathname + u.search, APP));
  const res = method === "POST" ? await callbackRoute.POST(req) : await callbackRoute.GET(req);
  return { status: res.status, location: new URL(res.headers.get("location") || "", APP) };
}

describe("starting a payment", () => {
  test("create is built from the server's own amount and the startpay url is right", async () => {
    const { order, paymentUrl, transid } = await newOnlineOrder();
    const call = gw.calls.find((c) => c.path === "/api/v2/create" && c.body.invoice_id === order.orderNo);
    assert.ok(call);
    assert.equal(call.body.pin, "sandbox");
    assert.equal(call.body.amount, AMOUNT);
    assert.equal(call.body.callback, `${APP}/api/payments/aqayepardakht/callback`);
    assert.equal(call.body.mobile, order.customer.phone);
    assert.match(String(call.body.description), /نوراکو/);
    assert.equal(paymentUrl, `${gw.url}/startpay/sandbox/${transid}`);
    const d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "unpaid");
    assert.equal(d.gatewayTransId, transid);
    assert.deepEqual(
      d.payAttempts.map((a) => [a.transid, a.amount, a.sandbox, a.status]),
      [[transid, AMOUNT, true, "pending"]]
    );
    assert.equal(order.payPending, true);
  });

  test("only the owner can start, never for a paid, cancelled or non-online order", async () => {
    const { user, order, transid } = await newOnlineOrder();
    const stranger = await makeCustomer();
    assert.equal((await P.startOnlinePaymentForOrder(order.orderNo, stranger, APP).catch((e) => e)).status, 404);
    gw.pay(transid);
    await hitCallback(gw.callbackUrl(transid, "1"));
    await assert.rejects(P.startOnlinePaymentForOrder(order.orderNo, user, APP), /قبلاً پرداخت شده/);
    const cod = await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }], shippingMethod: "pickup", pay: "cod" }, user);
    await assert.rejects(P.startOnlinePaymentForOrder(cod.orderNo, user, APP), /پرداخت آنلاین ندارد/);
  });

  test("gateway refusal and outage give a clear Persian error and keep the order", async () => {
    gw.createErrorCode = -11;
    await assert.rejects(newOnlineOrder(), /غیرفعال/);
    gw.createErrorCode = null;
    gw.createMode = "down";
    await assert.rejects(newOnlineOrder(), /در دسترس نیست|قابل خواندن/);
  });
});

describe("callback and server-side verify", () => {
  test("paid: verify with the stored amount → paid with the bank reference, redirect to the order page", async () => {
    const { order, transid } = await newOnlineOrder();
    gw.pay(transid);
    const r = await hitCallback(gw.callbackUrl(transid, "1"));
    assert.equal(r.status, 303);
    assert.equal(r.location.pathname, `/account/orders/${order.orderNo}`);
    assert.equal(r.location.searchParams.get("pay"), "ok");
    /* توکن لینک پیامک هیچ‌وقت در ریدایرکت بازگشت نیست؛ مشتری با نشست خودش سفارش را می‌بیند */
    assert.equal(r.location.searchParams.get("t"), null);
    const d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "paid");
    assert.equal(d.payRef, `TRK${transid}`);
    assert.ok(d.payVerifiedAt);
    const v = verifyCalls(transid);
    assert.equal(v.length, 1);
    assert.equal(v[0].body.amount, AMOUNT);
  });

  test("form POST callback is accepted too", async () => {
    const { order, transid } = await newOnlineOrder();
    gw.pay(transid);
    const r = await hitCallback(gw.callbackUrl(transid, "1"), "POST");
    assert.equal(r.location.searchParams.get("pay"), "ok");
    assert.equal((await orderDoc(order.orderNo)).paymentStatus, "paid");
  });

  test("refresh and ten concurrent callbacks change nothing twice and move no wallet money", async () => {
    const { order, transid } = await newOnlineOrder();
    gw.pay(transid);
    await hitCallback(gw.callbackUrl(transid, "1"));
    const again = await hitCallback(gw.callbackUrl(transid, "1"));
    assert.equal(again.location.searchParams.get("pay"), "ok");
    assert.equal(verifyCalls(transid).length, 1);
    const b = await newOnlineOrder();
    gw.pay(b.transid);
    const results = await Promise.all(Array.from({ length: 10 }, () => P.finalizeAqayepardakhtOrder({ transid: b.transid, status: "1", trackingNumber: `TRK${b.transid}` })));
    assert.ok(results.every((r) => r.paid));
    assert.equal((await orderDoc(b.order.orderNo)).payAttempts.filter((a) => a.status === "paid").length, 1);
    assert.equal(await TxnModel.countDocuments({ orderNo: { $in: [order.orderNo, b.order.orderNo] } }), 0);
  });

  test("forged status=1 without paying: verify refuses, order is not paid", async () => {
    const { order, transid } = await newOnlineOrder();
    const r = await hitCallback(`${APP}/api/payments/aqayepardakht/callback?transid=${transid}&status=1&tracking_number=FAKE&invoice_id=${order.orderNo}`);
    assert.equal(r.location.searchParams.get("pay"), "failed");
    const d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "failed");
    assert.equal(d.payRef, "");
    assert.equal(d.payAttempts[0].status, "failed");
  });

  test("cancel at the gateway (status=0): failed, no verify", async () => {
    const { order, transid } = await newOnlineOrder();
    const r = await hitCallback(gw.callbackUrl(transid, "0"));
    assert.equal(r.location.searchParams.get("pay"), "failed");
    assert.equal((await orderDoc(order.orderNo)).paymentStatus, "failed");
    assert.equal(verifyCalls(transid).length, 0);
  });

  test("empty, unknown or injected params go to a failed page; redirect never follows a gateway param", async () => {
    for (const q of ["", "?transid=NOPE123&status=1", "?transid[$ne]=x&status=1", "?transid=T1&invoice_id=https://evil.test&status=1"]) {
      const r = await hitCallback(`${APP}/api/payments/aqayepardakht/callback${q}`);
      assert.equal(r.location.origin, APP);
      assert.equal(r.location.pathname, "/account");
      assert.equal(r.location.searchParams.get("pay"), "failed");
    }
  });

  test("anonymous callback with only an order number changes nothing and reveals nothing", async () => {
    const { order } = await newOnlineOrder();
    const paid = await newOnlineOrder();
    gw.pay(paid.transid);
    await hitCallback(gw.callbackUrl(paid.transid, "1"));
    for (const o of [order, paid.order]) {
      for (const q of [`?invoice_id=${o.orderNo}`, `?invoice_id=${o.orderNo}&status=1`, `?invoice_id=${o.orderNo}&status=0`]) {
        const r = await hitCallback(`${APP}/api/payments/aqayepardakht/callback${q}`);
        assert.equal(r.location.pathname, "/account");
        assert.equal(r.location.searchParams.get("pay"), "failed");
        assert.ok(!r.location.href.includes(o.viewToken!));
      }
    }
    const d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "unpaid");
    assert.equal(d.payAttempts[0].status, "pending");
    await assert.rejects(P.finalizeAqayepardakhtOrder({ transid: "", invoiceId: order.orderNo, status: "0" }), (e: { status?: number }) => e.status === 404);
  });

  test("invoice_id that does not match the transaction is refused and nothing changes", async () => {
    const a = await newOnlineOrder();
    const b = await newOnlineOrder();
    gw.pay(a.transid);
    await assert.rejects(P.finalizeAqayepardakhtOrder({ transid: a.transid, invoiceId: b.order.orderNo, status: "1" }), /هم‌خوانی/);
    assert.equal((await orderDoc(a.order.orderNo)).paymentStatus, "unpaid");
    assert.equal((await orderDoc(b.order.orderNo)).paymentStatus, "unpaid");
  });
});

describe("network trouble", () => {
  test("gateway down at verify: stays pending, never failed; a recheck confirms it", async () => {
    const { order, transid } = await newOnlineOrder();
    gw.pay(transid);
    gw.verifyMode = "down";
    const r = await hitCallback(gw.callbackUrl(transid, "1"));
    assert.equal(r.location.searchParams.get("pay"), "pending");
    let d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "unpaid");
    assert.equal(d.payAttempts[0].status, "pending");
    assert.ok(d.payAttempts[0].error);
    gw.verifyMode = "ok";
    assert.equal((await P.recheckOrderPayment(order.orderNo, { staff: true })).paid, true);
    d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "paid");
  });

  test("verify timeout and connection reset are transient", async () => {
    for (const mode of ["hang", "reset"] as const) {
      const { order, transid } = await newOnlineOrder();
      gw.pay(transid);
      gw.verifyMode = mode;
      const started = Date.now();
      const r = await P.finalizeAqayepardakhtOrder({ transid, status: "1" });
      assert.ok(Date.now() - started < 5000);
      assert.deepEqual([r.paid, r.pending], [false, true]);
      assert.equal((await orderDoc(order.orderNo)).paymentStatus, "unpaid");
      gw.verifyMode = "ok";
    }
  });

  test("customer recheck: owner or token only, with a cooldown", async () => {
    const { user, order, transid } = await newOnlineOrder();
    const stranger = await makeCustomer();
    assert.equal((await P.recheckOrderPayment(order.orderNo, { user: stranger }).catch((e) => e)).status, 404);
    assert.equal((await P.recheckOrderPayment(order.orderNo, { user })).paid, false);
    await assert.rejects(P.recheckOrderPayment(order.orderNo, { token: order.viewToken }), /چند ثانیه/);
    gw.pay(transid);
    assert.equal((await P.recheckOrderPayment(order.orderNo, { staff: true })).paid, true);
  });
});

describe("retries, old transactions and double payment", () => {
  test("lost callback: paying again first asks the gateway about the last attempt", async () => {
    const { user, order, transid } = await newOnlineOrder();
    gw.pay(transid);
    const creates = gw.calls.filter((c) => c.path === "/api/v2/create").length;
    const r = await P.startOnlinePaymentForOrder(order.orderNo, user, APP);
    assert.equal(r.paymentUrl, "");
    assert.equal(r.order.paymentStatus, "paid");
    assert.equal(gw.calls.filter((c) => c.path === "/api/v2/create").length, creates);
  });

  test("after a cancel, a retry makes a new attempt and keeps the old one", async () => {
    const { user, order, transid } = await newOnlineOrder();
    await hitCallback(gw.callbackUrl(transid, "0"));
    const t2 = transidFromUrl((await P.startOnlinePaymentForOrder(order.orderNo, user, APP)).paymentUrl);
    assert.notEqual(t2, transid);
    const d = await orderDoc(order.orderNo);
    assert.equal(d.paymentStatus, "unpaid");
    assert.equal(d.gatewayTransId, t2);
    assert.deepEqual(d.payAttempts.map((a) => [a.transid, a.status]), [
      [transid, "failed"],
      [t2, "pending"],
    ]);
    gw.pay(transid); // تب قدیمی را پرداخت کرد
    assert.equal((await hitCallback(gw.callbackUrl(transid, "1"))).location.searchParams.get("pay"), "ok");
    assert.equal((await orderDoc(order.orderNo)).paymentStatus, "paid");
  });

  test("two paid attempts for one order: the second goes back to the wallet exactly once", async () => {
    const { user, order, transid } = await newOnlineOrder();
    await hitCallback(gw.callbackUrl(transid, "0"));
    const t2 = transidFromUrl((await P.startOnlinePaymentForOrder(order.orderNo, user, APP)).paymentUrl);
    gw.pay(transid);
    gw.pay(t2);
    await hitCallback(gw.callbackUrl(t2, "1"));
    await hitCallback(gw.callbackUrl(transid, "1"));
    await hitCallback(gw.callbackUrl(transid, "1"));
    await Promise.all([1, 2, 3].map(() => P.finalizeAqayepardakhtOrder({ transid, status: "1" })));
    assert.equal((await orderDoc(order.orderNo)).paymentStatus, "paid");
    const refunds = await TxnModel.find({ orderNo: order.orderNo, type: "refund" }).lean();
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].amount, AMOUNT);
    assert.equal(await balance(user.id), AMOUNT);
  });

  test("verify uses the attempt's amount even if the order total changed later", async () => {
    const { order, transid } = await newOnlineOrder();
    await OrderModel.updateOne({ orderNo: order.orderNo }, { $set: { total: 999_000 } });
    gw.pay(transid);
    assert.equal((await P.finalizeAqayepardakhtOrder({ transid, status: "1" })).paid, true);
    assert.equal(verifyCalls(transid)[0].body.amount, AMOUNT);
  });

  test("customer cancelled mid-payment: the money that arrives goes to their wallet", async () => {
    const { user, order, transid } = await newOnlineOrder();
    await O.cancelOrderByCustomer(order.orderNo, user);
    gw.pay(transid);
    assert.equal((await P.finalizeAqayepardakhtOrder({ transid, status: "1" })).paid, true);
    const d = await orderDoc(order.orderNo);
    assert.equal(d.status, "cancelled");
    assert.equal(d.refundedToWallet, AMOUNT);
    assert.equal(await balance(user.id), AMOUNT);
  });

  test("partial wallet: the gateway is asked only for the remainder", async () => {
    const user = await makeCustomer();
    await W.creditWallet({ userId: user.id, amount: 30_000, type: "admin_credit", sms: false });
    const order = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online", useWallet: true }, user);
    const r = await P.startOnlinePaymentForOrder(order.orderNo, user, APP);
    assert.equal(gw.calls.find((c) => c.path === "/api/v2/create" && c.body.invoice_id === order.orderNo)?.body.amount, AMOUNT - 30_000);
    assert.ok(r.paymentUrl);
  });
});

describe("ZarinPal (fallback gateway)", () => {
  /* درگاه ساختگی زرین‌پال: verify همیشه موفق، مگر خاموش باشد */
  async function fakeZarinpal() {
    const http = await import("node:http");
    const calls: string[] = [];
    const server = http.createServer((req, res) => {
      calls.push(req.url || "");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: { code: 100, ref_id: 778899, card_pan: "6037**1234" }, errors: [] }));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    return { calls, url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => server.close(() => r())) };
  }
  async function zarinpalOrder(sandbox: boolean) {
    const user = await makeCustomer();
    const order = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, user);
    const authority = `A${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    await OrderModel.updateOne(
      { orderNo: order.orderNo },
      {
        $set: { gateway: "zarinpal", gatewayTransId: authority },
        $push: { payAttempts: { transid: authority, amount: AMOUNT, sandbox, status: "pending", trackingNumber: "", error: "", createdAt: new Date() } },
      }
    );
    return { order, authority };
  }
  const zEnv = ["ZARINPAL_MERCHANT_ID", "ZARINPAL_SANDBOX", "ZARINPAL_BASE_URL"];
  const clearZ = () => zEnv.forEach((k) => delete env[k]);

  test("paid with the stored amount; a sandbox attempt is refused once sandbox is off", async () => {
    const fake = await fakeZarinpal();
    try {
      env.ZARINPAL_MERCHANT_ID = "00000000-0000-0000-0000-000000000000";
      env.ZARINPAL_BASE_URL = fake.url;
      const real = await zarinpalOrder(false);
      const ok = await P.finalizeZarinpalCallback(real.authority, "OK");
      assert.equal(ok.paid, true);
      assert.equal((await orderDoc(real.order.orderNo)).payRef, "778899");
      const before = fake.calls.length;
      const sand = await zarinpalOrder(true);
      const r = await P.finalizeZarinpalCallback(sand.authority, "OK");
      assert.equal(r.paid, false);
      assert.equal(fake.calls.length, before, "never sent to the gateway");
      assert.notEqual((await orderDoc(sand.order.orderNo)).paymentStatus, "paid");
    } finally {
      clearZ();
      await fake.close();
    }
  });

  test("a network error at verify keeps the order pending, not failed", async () => {
    env.ZARINPAL_MERCHANT_ID = "00000000-0000-0000-0000-000000000000";
    env.ZARINPAL_BASE_URL = "http://127.0.0.1:9"; // هیچ‌کس گوش نمی‌دهد
    try {
      const { order, authority } = await zarinpalOrder(false);
      const r = await P.finalizeZarinpalCallback(authority, "OK");
      assert.deepEqual([r.paid, r.pending], [false, true]);
      const d = await orderDoc(order.orderNo);
      assert.equal(d.paymentStatus, "unpaid");
      assert.equal(d.payAttempts[0].status, "pending");
    } finally {
      clearZ();
    }
  });
});

describe("sandbox and pin", () => {
  test("a sandbox transaction is not verified once sandbox is turned off", async () => {
    const { order, transid } = await newOnlineOrder();
    gw.pay(transid);
    env.AQAYEPARDAKHT_SANDBOX = "";
    env.AQAYEPARDAKHT_PIN = "TEST-PIN-NOT-REAL";
    const r = await P.finalizeAqayepardakhtOrder({ transid, status: "1" });
    assert.equal(r.paid, false);
    assert.notEqual((await orderDoc(order.orderNo)).paymentStatus, "paid");
    assert.equal(verifyCalls(transid).length, 0);
  });

  test("real mode: the pin is sent from env and never appears in logs, redirects or the order", async () => {
    const PIN = "TEST-PIN-NOT-REAL";
    env.AQAYEPARDAKHT_SANDBOX = "";
    env.AQAYEPARDAKHT_PIN = PIN;
    gw.pins.add(PIN);
    const logs: string[] = [];
    const orig = { log: console.log, info: console.info, warn: console.warn, error: console.error };
    console.log = console.info = console.warn = console.error = (...a: unknown[]) => void logs.push(a.map(String).join(" "));
    env.PAYMENT_LOG = "1";
    try {
      const { order, paymentUrl, transid } = await newOnlineOrder();
      assert.equal(paymentUrl, `${gw.url}/startpay/${transid}`);
      assert.equal(gw.calls.find((c) => c.body.invoice_id === order.orderNo)?.body.pin, PIN);
      gw.pay(transid);
      const r = await hitCallback(gw.callbackUrl(transid, "1"));
      assert.ok(!r.location.href.includes(PIN));
      assert.equal((await orderDoc(order.orderNo)).paymentStatus, "paid");
      assert.ok(!JSON.stringify(await OrderModel.findOne({ orderNo: order.orderNo }).lean()).includes(PIN));
    } finally {
      Object.assign(console, orig);
      env.PAYMENT_LOG = "0";
    }
    assert.ok(logs.some((l) => l.includes("[payment] verify.paid")));
    assert.ok(!logs.join("\n").includes(PIN));
    assert.ok(!logs.join("\n").includes("603799"));
  });
});

describe("wallet top-up through the callback route", () => {
  test("paid top-up redirects to the account with wallet=ok; cancel → failed", async () => {
    const user = await makeCustomer();
    const r = await W.startTopup(user, 100_000, APP);
    const transid = transidFromUrl(r.paymentUrl);
    gw.pay(transid);
    const ok = await hitCallback(gw.callbackUrl(transid, "1"));
    assert.equal(ok.location.pathname, "/account");
    assert.equal(ok.location.searchParams.get("wallet"), "ok");
    assert.equal(await balance(user.id), 100_000);
    const r2 = await W.startTopup(user, 100_000, APP);
    const cancel = await hitCallback(gw.callbackUrl(transidFromUrl(r2.paymentUrl), "0"));
    assert.equal(cancel.location.searchParams.get("wallet"), "failed");
    assert.equal(await balance(user.id), 100_000);
  });
});
