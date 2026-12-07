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

/* ---------- درخواست‌های هم‌زمان (بازبینی نهایی: C1، I1، I2) ---------- */

test("parallel wrong guesses cannot exceed the 5-attempt limit", async () => {
  const phone = "09131110001";
  const code = await requestAndCaptureCode(phone);
  const wrong = code === "000000" ? "111111" : "000000";
  const results = await Promise.all(Array.from({ length: 20 }, () => verifyOtpLogin(phone, wrong)));
  assert.ok(results.every((r) => r === null));
  assert.equal((await Otp.findOne({ phone }))?.attempts, 5);
  assert.equal(await verifyOtpLogin(phone, code), null, "the right code must be locked after 5 claimed attempts");
});

test("parallel resends of an existing code send exactly once", async () => {
  const phone = "09131110002";
  await requestAndCaptureCode(phone);
  await Otp.updateOne({ phone }, { $set: { lastSentAt: new Date(Date.now() - 61_000) } });
  const original = console.log;
  console.log = () => {};
  try {
    const rs = await Promise.all(Array.from({ length: 20 }, () => issueOtp(phone)));
    assert.equal(rs.filter((r) => r.ok).length, 1);
    assert.ok(rs.every((r) => r.ok || r.status === 429));
  } finally {
    console.log = original;
  }
  assert.equal((await Otp.findOne({ phone }))?.sendCount, 2);
});

test("parallel first-ever requests send once and never throw", async () => {
  const phone = "09131110003";
  const original = console.log;
  console.log = () => {};
  try {
    const rs = await Promise.all(Array.from({ length: 10 }, () => issueOtp(phone)));
    assert.equal(rs.filter((r) => r.ok).length, 1);
    assert.ok(rs.every((r) => r.ok || r.status === 429));
  } finally {
    console.log = original;
  }
});

test("letting codes expire does not reset the hourly send window", async () => {
  const phone = "09131110004";
  for (let i = 0; i < 5; i++) {
    await requestAndCaptureCode(phone);
    await Otp.updateOne({ phone }, { $set: { expiresAt: new Date(Date.now() - 1000), lastSentAt: new Date(Date.now() - 61_000) } });
    assert.equal(await verifyOtpLogin(phone, "123456"), null);
  }
  const r = await issueOtp(phone);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 429);
});

test("a too-early resend is refused and logged as throttled, not blocked", async () => {
  const phone = "09131110005";
  await requestAndCaptureCode(phone);
  const r = await issueOtp(phone);
  assert.equal(r.ok, false);
  assert.ok(await OtpLog.findOne({ phone, result: "throttled" }));
  assert.equal(await OtpLog.countDocuments({ phone, result: "blocked" }), 0);
});

/* ورود مدیر بدون پنل پیامک: فقط ADMIN_PHONES، فقط با OWNER_LOGIN_CODE، فقط وقتی پیامک تنظیم نیست */
async function inProductionWithOwnerCode<T>(fn: () => Promise<T>): Promise<T> {
  const prev = { NODE_ENV: env.NODE_ENV, ADMIN_PHONES: env.ADMIN_PHONES, OWNER_LOGIN_CODE: env.OWNER_LOGIN_CODE };
  env.NODE_ENV = "production";
  env.ADMIN_PHONES = "09927000001";
  env.OWNER_LOGIN_CODE = "482913";
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  }
}

test("without SMS, an ADMIN_PHONES number logs in with OWNER_LOGIN_CODE", async () => {
  await inProductionWithOwnerCode(async () => {
    const r = await issueOtp("09927000001");
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(await verifyOtpLogin("09927000001", "111111"), null);
    const user = await verifyOtpLogin("09927000001", "482913");
    assert.equal(user?.phone, "09927000001");
  });
});

test("without SMS, other numbers still cannot get a code", async () => {
  await inProductionWithOwnerCode(async () => {
    const r = await issueOtp("09927000002");
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 503);
  });
});

test("an OWNER_LOGIN_CODE that is not 6 digits is ignored", async () => {
  await inProductionWithOwnerCode(async () => {
    env.OWNER_LOGIN_CODE = "12345";
    const r = await issueOtp("09927000001");
    assert.equal(r.ok, false);
  });
});
