import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { notify, SMS_PATTERNS, patternEnvName, type SmsPattern } from "../lib/sms";

const ENV_KEYS = ["IPPANEL_API_KEY", "IPPANEL_FROM", "IPPANEL_BASE_URL", "IPPANEL_PATTERN_ORDER_SHIPPED"];
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

test("every pattern has its own env variable", () => {
  const expected: SmsPattern[] = [
    "otp",
    "orderPlaced",
    "ownerNewOrder",
    "orderConfirmed",
    "orderPacking",
    "orderShipped",
    "orderDelivered",
    "orderCancelled",
    "payPaid",
    "payFailed",
    "walletCredit",
    "walletDebit",
    "wholesaleApproved",
    "wholesaleRejected",
    "partRequestAnswered",
    "winback",
    "restock",
  ];
  assert.deepEqual([...SMS_PATTERNS], expected);
  assert.equal(patternEnvName("orderShipped"), "IPPANEL_PATTERN_ORDER_SHIPPED");
  assert.equal(patternEnvName("otp"), "IPPANEL_PATTERN_OTP");
  assert.equal(patternEnvName("partRequestAnswered"), "IPPANEL_PATTERN_PART_REQUEST_ANSWERED");
});

test("without IPPanel every notify resolves false and never throws", async () => {
  for (const k of ENV_KEYS) delete process.env[k];
  for (const p of SMS_PATTERNS) assert.equal(await notify(p, "09120000001", { orderNo: "N100001" }), false);
});

function fakePanel(status: number) {
  const bodies: Record<string, unknown>[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      bodies.push(JSON.parse(raw || "{}"));
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(status === 200 ? { meta: { status: true } } : { message: "down" }));
    });
  });
  return new Promise<{ bodies: typeof bodies; close: () => void; url: string }>((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({ bodies, close: () => server.close(), url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
    )
  );
}

test("orderShipped sends its pattern with the tracking code", async () => {
  const panel = await fakePanel(200);
  process.env.IPPANEL_API_KEY = "test-key";
  process.env.IPPANEL_FROM = "3000";
  process.env.IPPANEL_BASE_URL = panel.url;
  process.env.IPPANEL_PATTERN_ORDER_SHIPPED = "pat-ship";
  try {
    assert.equal(await notify("orderShipped", "09120000001", { orderNo: "N100001", tracking: "TPX-12", carrier: "تیپاکس" }), true);
    assert.equal(panel.bodies.length, 1);
    assert.equal(panel.bodies[0].code, "pat-ship");
    assert.deepEqual(panel.bodies[0].recipients, ["09120000001"]);
    assert.deepEqual(panel.bodies[0].params, { orderNo: "N100001", tracking: "TPX-12", carrier: "تیپاکس" });
    /* پترن تنظیم‌نشده: هیچ درخواستی نمی‌رود */
    assert.equal(await notify("orderDelivered", "09120000001", { orderNo: "N100001" }), false);
    assert.equal(panel.bodies.length, 1);
  } finally {
    panel.close();
  }
});

test("a failing SMS panel resolves false instead of throwing", async () => {
  const panel = await fakePanel(500);
  process.env.IPPANEL_BASE_URL = panel.url;
  try {
    assert.equal(await notify("orderShipped", "09120000001", { orderNo: "N1", tracking: "T", carrier: "پست" }), false);
  } finally {
    panel.close();
  }
});
