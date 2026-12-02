import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let issueOtp: typeof import("../lib/otp").issueOtp;
let verifyOtpLogin: typeof import("../lib/auth").verifyOtpLogin;
let Otp: typeof import("../models/Otp").Otp;
let OtpLog: typeof import("../models/OtpLog").OtpLog;
let Settings: typeof import("../models/Settings").Settings;
let invalidateStoreCache: typeof import("../lib/catalog-server").invalidateStoreCache;

before(async () => {
  db = await startTestDb();
  env.NEXTAUTH_SECRET = "test-secret";
  delete env.IPPANEL_API_KEY;
  delete env.IPPANEL_FROM;
  ({ issueOtp } = await import("../lib/otp"));
  ({ verifyOtpLogin } = await import("../lib/auth"));
  ({ Otp } = await import("../models/Otp"));
  ({ OtpLog } = await import("../models/OtpLog"));
  ({ Settings } = await import("../models/Settings"));
  ({ invalidateStoreCache } = await import("../lib/catalog-server"));
});
after(async () => db.stop());

const toFa = (s: string) => s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

/** issueOtp را صدا می‌زند و کد ۶ رقمیِ لاگ‌شده (حالت توسعه، بدون پنل پیامک) را برمی‌گرداند. */
async function requestAndCaptureCode(phone: string): Promise<string> {
  const original = console.log;
  let line = "";
  console.log = (...args: unknown[]) => {
    line += args.join(" ");
  };
  try {
    const r = await issueOtp(phone);
    assert.equal(r.ok, true, JSON.stringify(r));
  } finally {
    console.log = original;
  }
  const m = line.match(/\b(\d{6})\b/);
  assert.ok(m, `no code logged: ${line}`);
  return m[1];
}

test("issues a code, then rate-limits resend within 60s", async () => {
  assert.deepEqual(await requestAndCaptureCode("۰۹۱۲۳۳۳۴۴۵۵").then(() => "sent"), "sent");
  const again = await issueOtp("09123334455");
  assert.equal(again.ok, false);
  if (!again.ok) {
    assert.equal(again.status, 429);
    assert.ok((again.wait ?? 0) > 0);
  }
});

test("first issue reports the resend delay", async () => {
  const original = console.log;
  console.log = () => {};
  try {
    assert.deepEqual(await issueOtp("09121112233"), { ok: true, resendIn: 60 });
  } finally {
    console.log = original;
  }
});

test("rejects an invalid phone with 400", async () => {
  const r = await issueOtp("0212345");
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 400);
});

test("logs in with the right code typed in Persian digits and creates a customer", async () => {
  const code = await requestAndCaptureCode("09124445566");
  const u = await verifyOtpLogin("+989124445566", toFa(code));
  assert.equal(u?.role, "customer");
  assert.equal(u?.phone, "09124445566");
  assert.equal(await Otp.countDocuments({ phone: "09124445566" }), 0);
});

test("five wrong guesses lock the code even if the sixth is right", async () => {
  const code = await requestAndCaptureCode("09125556677");
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) assert.equal(await verifyOtpLogin("09125556677", wrong), null);
  assert.equal(await verifyOtpLogin("09125556677", code), null);
  assert.ok(await OtpLog.findOne({ phone: "09125556677", result: "blocked" }));
});

test("expired code is rejected", async () => {
  const code = await requestAndCaptureCode("09126667788");
  await Otp.updateOne({ phone: "09126667788" }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal(await verifyOtpLogin("09126667788", code), null);
  assert.ok(await OtpLog.findOne({ phone: "09126667788", result: "expired" }));
});

test("blocked phone cannot request a code", async () => {
  await Settings.updateOne({ key: "store" }, { $set: { blockedPhones: ["09127778899"] } });
  invalidateStoreCache();
  const r = await issueOtp("09127778899");
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 403);
});

test("sixth send in the hour window is refused", async () => {
  const phone = "09128889900";
  for (let i = 0; i < 5; i++) {
    await requestAndCaptureCode(phone);
    await Otp.updateOne({ phone }, { $set: { lastSentAt: new Date(Date.now() - 61_000) } });
  }
  const r = await issueOtp(phone);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 429);
});

test("in production without IPPanel, issueOtp returns 503 and stores no code", async () => {
  const prev = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    const r = await issueOtp("09129990011");
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 503);
    assert.equal(await Otp.countDocuments({ phone: "09129990011" }), 0);
  } finally {
    env.NODE_ENV = prev;
  }
});
