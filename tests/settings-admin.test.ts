import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let S: typeof import("../lib/admin/settings");
let cs: typeof import("../lib/catalog-server");
let issueOtp: typeof import("../lib/otp").issueOtp;

before(async () => {
  db = await startTestDb();
  S = await import("../lib/admin/settings");
  cs = await import("../lib/catalog-server");
  ({ issueOtp } = await import("../lib/otp"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};

test("saveBrand normalises and validates", async () => {
  const b = await S.saveBrand({ name: "نوراکو", phone: "۰۲۱ ۳۳ ۴۴ ۵۵ ۶۶", email: "info@nooraco.ir", instagram: "nooraco.ir", minOrder: "۵۰۰٬۰۰۰" });
  assert.equal(b.phone, "021 33 44 55 66");
  assert.equal(b.instagram, "@nooraco.ir");
  assert.equal(b.minOrder, 500000);
  assert.equal((await cs.getStoreSettings()).brand.phone, "021 33 44 55 66");
  assert.equal((await fail(S.saveBrand({ name: "" }))).status, 400);
  assert.equal((await fail(S.saveBrand({ email: "bad" }))).status, 400);
  assert.equal((await fail(S.saveBrand({ phone: "abc" }))).status, 400);
});

test("saveBrand keeps other settings (content stats) intact", async () => {
  await S.saveBrand({ slogan: "شعار تازه" });
  assert.equal((await cs.getStoreSettings()).content.stats.length, 4);
});

test("saveFeatures stores only the three known switches", async () => {
  const f = await S.saveFeatures({ maintenance: true, hacker: 1 });
  assert.deepEqual(f, { maintenance: true, onlinePay: false, vpnNotice: false });
  assert.equal("hacker" in (await cs.getStoreSettings()).features, false);
  await S.saveFeatures({ maintenance: false });
});

test("otp limits are range-checked", async () => {
  assert.equal((await fail(S.saveOtpLimits({ maxAttempts: 1 }))).status, 400);
  assert.equal((await fail(S.saveOtpLimits({ ttlMinutes: 99 }))).status, 400);
  const l = await S.saveOtpLimits({ ttlMinutes: 3, resendSeconds: 90, windowHours: 2, maxSends: 4, maxAttempts: 4 });
  assert.equal(l.resendSeconds, 90);
});

test("blocked phones are normalised, invalid ones name the culprit, and take effect at once", async () => {
  const e = await fail(S.setBlockedPhones(["۰۹۱۲ ۱۲۳ ۴۵۶۷", "abc"]));
  assert.equal(e.status, 400);
  assert.match(e.message || "", /abc/);
  const list = await S.setBlockedPhones(["۰۹۱۲ ۱۲۳ ۴۵۶۷", "09121234567"]);
  assert.deepEqual(list, ["09121234567"]);
  const r = await issueOtp("09121234567");
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.status, 403);
  await S.setBlockedPhones([]);
});

test("recent otp log returns full phones, newest first", async () => {
  const original = console.log;
  console.log = () => {};
  try {
    await issueOtp("09127654321");
  } finally {
    console.log = original;
  }
  const log = await S.recentOtpLog();
  assert.equal(log[0].phone, "09127654321");
  assert.ok(log[0].at);
});

test("an active owner's phone cannot be blocked (no self lock-out)", async () => {
  const { User } = await import("../models/User");
  await User.create({ phone: "09131234567", role: "owner" });
  const e = await fail(S.setBlockedPhones(["09131234567"]));
  assert.equal(e.status, 400);
  assert.match(e.message || "", /مالک/);
});

test("two blocklist additions at the same moment both survive", async () => {
  await S.setBlockedPhones([]);
  await Promise.all([S.addBlockedPhone("09135550001"), S.addBlockedPhone("۰۹۱۳۵۵۵۰۰۰۲")]);
  cs.invalidateStoreCache();
  assert.deepEqual([...(await cs.getStoreSettings()).blockedPhones].sort(), ["09135550001", "09135550002"]);
  await S.removeBlockedPhone("09135550001");
  cs.invalidateStoreCache();
  assert.deepEqual((await cs.getStoreSettings()).blockedPhones, ["09135550002"]);
  assert.equal((await fail(S.addBlockedPhone("abc"))).status, 400);
});

test("two brand edits of different fields at the same moment both survive", async () => {
  await Promise.all([S.saveBrand({ email: "both@nooraco.ir" }), S.saveBrand({ phone: "021 5555 6666" })]);
  cs.invalidateStoreCache();
  const b = (await cs.getStoreSettings()).brand;
  assert.equal(b.email, "both@nooraco.ir");
  assert.equal(b.phone, "021 5555 6666");
});

test("tax and wholesale rules are saved and validated (Mixed fields survive strict mode)", async () => {
  const S = await import("../lib/admin/settings");
  const { getStoreSettings, invalidateStoreCache } = await import("../lib/catalog-server");
  await S.saveTax({ enabled: true, percent: "۹" });
  invalidateStoreCache();
  assert.deepEqual((await getStoreSettings()).tax, { enabled: true, percent: 9, label: "مالیات بر ارزش افزوده" });
  await assert.rejects(S.saveTax({ percent: 50 }), /۰ تا ۳۰/);
  await S.saveTax({ enabled: false });
  await S.saveWholesaleRules({ minOrders: "3", minSpend: "۵۰۰۰۰۰۰" });
  invalidateStoreCache();
  assert.deepEqual((await getStoreSettings()).wholesale, { minOrders: 3, minSpend: 5_000_000 });
  await S.saveBrand({ whatsapp: "+98 912 345 6789" });
  invalidateStoreCache();
  assert.equal((await getStoreSettings()).brand.whatsapp, "09123456789");
  await assert.rejects(S.saveBrand({ whatsapp: "12345" }), /واتساپ/);
});
