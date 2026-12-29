import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let B: typeof import("../lib/admin/backup");
let Product: typeof import("../models/Product").Product;
let Order: typeof import("../models/Order").Order;
let root = "";
const owner = { phone: "09120000001", name: "مدیر", role: "owner" as const };

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "nooraco-backup-"));
  process.env.UPLOAD_ROOT = root;
  delete process.env.BLOB_STORE_ID;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  db = await startTestDb();
  B = await import("../lib/admin/backup");
  ({ Product } = await import("../models/Product"));
  ({ Order } = await import("../models/Order"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => {
  await db.stop();
  await rm(root, { recursive: true, force: true });
});

test("a backup holds every business collection with types intact, but no OTP codes", async () => {
  const { Otp } = await import("../models/Otp");
  await Otp.create({ phone: "09120000009", codeHash: "x", expiresAt: new Date(Date.now() + 60_000) }).catch(() => null);
  const snap = await B.createSnapshot();
  const parsed = B.parseSnapshot(snap.buffer);
  assert.equal(parsed.meta.format, "nooraco-backup");
  assert.ok(parsed.collections.products.length > 0);
  assert.equal(parsed.meta.counts.products, await Product.countDocuments());
  assert.equal("otps" in parsed.collections, false, "OTP codes are never backed up");
  const p = parsed.collections.products[0] as { createdAt: unknown; _id: unknown };
  assert.ok(p.createdAt instanceof Date, "dates survive as dates");
  assert.equal(typeof (p._id as { toHexString?: () => string }).toHexString, "function", "ObjectIds survive");
});

test("run: stores the file, runs a restore test, keeps a log and lists it", async () => {
  const run = await B.runBackup(owner, "manual");
  assert.equal(run.test.ok, true, run.test.problems.join(" | "));
  assert.ok(run.file.name.endsWith(".json.gz"));
  const list = await B.listBackups();
  assert.equal(list.files[0].name, run.file.name);
  assert.equal(list.lastTest?.ok, true);
  assert.equal(list.lastBackup?.file, run.file.name);
});

test("restore test catches a document that would no longer load", async () => {
  const snap = await B.createSnapshot();
  const parsed = B.parseSnapshot(snap.buffer);
  (parsed.collections.products[0] as Record<string, unknown>).price = "not-a-number";
  const broken = B.encodeSnapshot(parsed);
  const t = await B.testSnapshot(broken);
  assert.equal(t.ok, false);
  assert.match(t.problems[0], /products/);
  const garbage = await B.testSnapshot(Buffer.from("hello"));
  assert.equal(garbage.ok, false);
});

test("restore brings data back exactly, after taking a safety backup first", async () => {
  const run = await B.runBackup(owner, "manual");
  const before = await Product.find().sort({ id: 1 }).lean();
  const first = before[0];
  await Product.updateOne({ id: first.id }, { $set: { name: "خراب‌شده" } });
  await Product.deleteOne({ id: before[1].id });
  await Order.collection.insertOne({ no: 999999, phone: "09120000005", items: [], status: "pending" });

  await assert.rejects(B.restoreBackup(owner, run.file.name, "اشتباه"), /تأیید/);
  const res = await B.restoreBackup(owner, run.file.name, B.RESTORE_CONFIRM);
  assert.ok(res.safety.name.endsWith(".json.gz"));
  const after = await Product.find().sort({ id: 1 }).lean();
  assert.equal(after.length, before.length);
  assert.equal(after[0].name, first.name);
  assert.equal(await Order.countDocuments({ no: 999999 }), 0);
  const list = await B.listBackups();
  assert.ok(list.files.some((f) => f.name === res.safety.name), "safety backup is kept");
});

test("only the newest 14 automatic backups are kept; manual ones are kept too", async () => {
  for (let i = 0; i < 16; i++) await B.runBackup(null, "daily", new Date(Date.UTC(2026, 0, 1 + i, 1, 0)));
  const list = await B.listBackups();
  assert.equal(list.files.filter((f) => f.kind === "daily").length, 14);
  assert.ok(list.files.some((f) => f.kind === "manual"));
});

test("file names are checked: no path tricks", async () => {
  await assert.rejects(B.readBackup("../../etc/passwd"), /پیدا نشد/);
});
