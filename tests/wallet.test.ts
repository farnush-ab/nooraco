import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { startMockGateway, type MockGateway } from "./helpers/mock-gateway";
import { walletShare, sanitizeWalletSettings, DEFAULT_WALLET_SETTINGS } from "../lib/sales/wallet";

const env = process.env as Record<string, string | undefined>;
let db: Awaited<ReturnType<typeof startTestDb>>;
let gw: MockGateway;
let W: typeof import("../lib/sales/wallet-server");
let User: typeof import("../models/User").User;
let WalletTxn: typeof import("../models/Wallet").WalletTxn;
let WalletTopup: typeof import("../models/Wallet").WalletTopup;
const APP = "http://shop.test";

before(async () => {
  db = await startTestDb();
  gw = await startMockGateway();
  env.AQAYEPARDAKHT_BASE_URL = gw.url;
  env.AQAYEPARDAKHT_SANDBOX = "1";
  env.AQAYEPARDAKHT_TIMEOUT_MS = "400";
  env.PAYMENT_LOG = "0";
  delete env.AQAYEPARDAKHT_PIN;
  delete env.IPPANEL_API_KEY;
  W = await import("../lib/sales/wallet-server");
  ({ User } = await import("../models/User"));
  ({ WalletTxn, WalletTopup } = await import("../models/Wallet"));
  await (await import("../lib/mongodb")).dbConnect();
  await WalletTxn.syncIndexes();
});
after(async () => {
  await gw.close();
  await db.stop();
});
beforeEach(() => gw.reset());

let seq = 0;
async function user(balance = 0) {
  const u = await W.ensureUserByPhone(`0912100${String(++seq).padStart(4, "0")}`);
  if (balance) await W.creditWallet({ userId: u._id, amount: balance, type: "admin_credit", note: "شروع", sms: false });
  return { id: String(u._id), phone: u.phone };
}
const balance = async (id: string) => (await User.findById(id).lean())?.walletBalance ?? -1;
const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};

test("walletShare and settings sanitising", () => {
  assert.equal(walletShare(300_000, 50_000.7), 50_000);
  assert.equal(walletShare(300_000, 900_000), 300_000);
  assert.equal(walletShare(300_000, -5), 0);
  const s = sanitizeWalletSettings({ minTopup: 5, cashbackPercent: 99, presets: [1, 200_000, 200_000] });
  assert.equal(s.minTopup, 1_000);
  assert.equal(s.cashbackPercent, 30);
  assert.deepEqual(s.presets, [200_000]);
  assert.equal(sanitizeWalletSettings(undefined).enabled, DEFAULT_WALLET_SETTINGS.enabled);
});

test("20 concurrent 10,000 debits from 50,000: exactly 5 succeed, balance never negative", async () => {
  const u = await user(50_000);
  const results = await Promise.allSettled(
    Array.from({ length: 20 }, (_, i) => W.debitWallet({ userId: u.id, amount: 10_000, type: "order", orderNo: `N${i}` }))
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 5);
  const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
  assert.equal(rejected.reason.status, 400);
  assert.match(rejected.reason.message, /کافی نیست/);
  assert.equal(await balance(u.id), 0);
  assert.deepEqual(await W.walletReconcile(u.phone), { balance: 0, ledger: 0, ok: true });
});

test("dedupe: the same key credits once", async () => {
  const u = await user();
  const a = await W.creditWallet({ userId: u.id, amount: 7_000, type: "refund", orderNo: "N1", dedupe: "refund:N1" });
  const results = await Promise.all(
    Array.from({ length: 5 }, () => W.creditWallet({ userId: u.id, amount: 7_000, type: "refund", orderNo: "N1", dedupe: "refund:N1" }))
  );
  assert.equal(a.duplicate, false);
  assert.ok(results.every((r) => r.duplicate));
  assert.equal(await balance(u.id), 7_000);
  assert.equal(await WalletTxn.countDocuments({ dedupe: "refund:N1" }), 1);
  assert.equal((await W.walletReconcile(u.phone)).ok, true);
});

test("amounts must be positive whole numbers", async () => {
  const u = await user(10_000);
  for (const amount of [0, -5, Number.NaN]) {
    assert.equal((await fail(W.creditWallet({ userId: u.id, amount, type: "admin_credit" })))?.status, 400);
  }
  assert.equal(await balance(u.id), 10_000);
});

test("admin adjustments need a reason and cannot overdraw", async () => {
  const u = await user(10_000);
  assert.match((await fail(W.adminAdjustWallet({ phone: u.phone, amount: 1_000, direction: "credit", note: "", by: "09120000000", sms: false })))?.message || "", /دلیل/);
  const over = await fail(W.adminAdjustWallet({ phone: u.phone, amount: 20_000, direction: "debit", note: "اصلاح", by: "09120000000", sms: false }));
  assert.equal(over?.status, 400);
  assert.equal(await balance(u.id), 10_000);
  await W.adminAdjustWallet({ phone: u.phone, amount: 4_000, direction: "debit", note: "اصلاح", by: "09120000000", sms: false });
  await W.adminAdjustWallet({ phone: "۰۹۱۲۹۹۹۹۹۹۹", amount: 2_000, direction: "credit", note: "هدیه", by: "09120000000", sms: false });
  assert.equal(await balance(u.id), 6_000);
  assert.equal((await User.findOne({ phone: "09129999999" }).lean())?.walletBalance, 2_000);
  const txns = await W.listWalletTxns(u.id);
  assert.deepEqual(txns.map((t) => t.amount), [-4_000, 10_000]);
  assert.equal((await W.walletReconcile(u.phone)).ok, true);
});

test("summary", async () => {
  const u = await user(25_000);
  const s = await W.getWalletSummary(u.id);
  assert.equal(s.balance, 25_000);
  assert.equal(s.enabled, true);
  assert.equal(s.canTopup, true);
  assert.equal(s.txns.length, 1);
});

/* ---------- شارژ آنلاین (بدون route؛ route بازگشت در tests/payment.test.ts) ---------- */

function transidFromUrl(url: string) {
  const m = url.match(/\/startpay\/(?:sandbox\/)?([A-Za-z0-9_-]+)$/);
  assert.ok(m, url);
  return m[1];
}
async function newTopup(amount = 100_000) {
  const u = await user();
  const r = await W.startTopup(u, amount, APP);
  return { u, invoiceId: r.invoiceId, transid: transidFromUrl(r.paymentUrl) };
}

test("top-up credits once, even with repeated and concurrent callbacks", async () => {
  const { u, invoiceId, transid } = await newTopup();
  assert.match(invoiceId, /^W[0-9A-Z]+$/);
  assert.equal(gw.calls.find((c) => c.body.invoice_id === invoiceId)?.body.amount, 100_000);
  gw.pay(transid);
  const results = await Promise.all(Array.from({ length: 8 }, () => W.finalizeTopup({ transid, invoiceId, status: "1" })));
  assert.ok(results.some((r) => r.paid));
  await W.finalizeTopup({ transid, invoiceId, status: "1" });
  assert.equal(await balance(u.id), 100_000);
  assert.equal(await WalletTxn.countDocuments({ userId: u.id, type: "topup" }), 1);
  const t = await WalletTopup.findOne({ invoiceId }).lean();
  assert.equal(t?.status, "paid");
  assert.equal(t?.sandbox, true);
});

test("cancel or forged success leaves the balance alone", async () => {
  const a = await newTopup();
  assert.equal((await W.finalizeTopup({ transid: a.transid, status: "0" })).paid, false);
  const b = await newTopup();
  assert.equal((await W.finalizeTopup({ transid: b.transid, invoiceId: b.invoiceId, status: "1" })).paid, false);
  assert.equal(await balance(a.u.id), 0);
  assert.equal(await balance(b.u.id), 0);
});

test("gateway down at verify keeps the top-up pending; a recheck completes it", async () => {
  const { u, invoiceId, transid } = await newTopup();
  gw.pay(transid);
  gw.verifyMode = "down";
  const r = await W.finalizeTopup({ transid, status: "1" });
  assert.deepEqual([r.paid, r.pending], [false, true]);
  assert.equal((await WalletTopup.findOne({ invoiceId }).lean())?.status, "pending");
  gw.verifyMode = "ok";
  assert.equal((await W.finalizeTopup({ transid, status: "1", force: true })).paid, true);
  assert.equal(await balance(u.id), 100_000);
});

test("a stuck 'verifying' row can be retried after the timeout", async () => {
  const { u, invoiceId, transid } = await newTopup();
  gw.pay(transid);
  await WalletTopup.collection.updateOne({ invoiceId }, { $set: { status: "verifying", updatedAt: new Date(Date.now() - W.STALE_VERIFYING_MS - 1000) } });
  assert.equal((await W.finalizeTopup({ transid, status: "1", force: true })).paid, true);
  assert.equal(await balance(u.id), 100_000);
});

test("mismatched invoice is refused; limits are checked before the gateway", async () => {
  const a = await newTopup();
  const b = await newTopup();
  gw.pay(a.transid);
  await assert.rejects(W.finalizeTopup({ transid: a.transid, invoiceId: b.invoiceId, status: "1" }), /هم‌خوانی/);
  assert.equal(await balance(a.u.id), 0);
  const u = await user();
  const creates = gw.calls.filter((c) => c.path === "/api/v2/create").length;
  await assert.rejects(W.startTopup(u, 10, APP), /کمترین/);
  await assert.rejects(W.startTopup(u, 999_000_000, APP), /حداکثر|سقف/);
  assert.equal(gw.calls.filter((c) => c.path === "/api/v2/create").length, creates);
});
