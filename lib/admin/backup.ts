/* پشتیبان کامل دیتابیس (سند اصلاحات ۳.۰، بخش ۱۱): هر روز خودکار + دستی، با آزمون بازیابی.
   قالب: EJSON فشرده (gzip) تا تاریخ و ObjectId دست‌نخورده برگردند. کد OTP هرگز در پشتیبان نمی‌رود.
   نگه‌داری: Blob خصوصی روی ورسل، وگرنه پوشه‌ی uploads/backups. ۱۴ پشتیبان روزانه‌ی آخر نگه داشته می‌شود. */
import { gunzipSync, gzipSync } from "node:zlib";
import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { BSON } from "mongodb";
import { del as blobDel, get as blobGet, list as blobList, put as blobPut } from "@vercel/blob";
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { mediaRoot, usesBlob } from "@/lib/media-server";
import { AuditLog } from "@/models/AuditLog";
import { BackupLog } from "@/models/BackupLog";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { ChangeRequest } from "@/models/ChangeRequest";
import { Counter } from "@/models/Counter";
import { Coupon } from "@/models/Coupon";
import { CouponRedemption } from "@/models/CouponRedemption";
import { Faq } from "@/models/Faq";
import { Machine } from "@/models/Machine";
import { MachineBrand } from "@/models/MachineBrand";
import { Migration } from "@/models/Migration";
import { Order } from "@/models/Order";
import { OtpLog } from "@/models/OtpLog";
import { PartRequest } from "@/models/PartRequest";
import { Post } from "@/models/Post";
import { Product } from "@/models/Product";
import { Settings } from "@/models/Settings";
import { StockMove } from "@/models/StockMove";
import { User } from "@/models/User";
import { WalletTopup, WalletTxn } from "@/models/Wallet";
import { ready } from "./common";

/* ترتیب مهم نیست؛ همه با هم جایگزین می‌شوند. Otp (کدهای ورود) عمداً بیرون است. */
const MODELS = [Settings, User, Product, Category, Brand, MachineBrand, Machine, Order, Coupon, CouponRedemption, PartRequest, Post, Faq, StockMove, WalletTxn, WalletTopup, ChangeRequest, AuditLog, OtpLog, Counter, Migration] as unknown as mongoose.Model<unknown>[];

export const BACKUP_FORMAT = "nooraco-backup";
export const DAILY_KEEP = 14;
export const RESTORE_CONFIRM = "بازیابی";
const FILE_RE = /^nooraco-(daily|manual|safety)-\d{8}-\d{6}\.json\.gz$/;
const DIR = "backups";

export type BackupKind = "daily" | "manual" | "safety";

export interface Snapshot {
  meta: { format: string; version: 1; at: Date; counts: Record<string, number> };
  collections: Record<string, unknown[]>;
}

export interface BackupFile {
  name: string;
  kind: BackupKind;
  at: string;
  bytes: number;
}

export interface TestResult {
  ok: boolean;
  counts: Record<string, number>;
  problems: string[];
}

interface Actor {
  phone: string;
  name?: string;
}
const who = (a: Actor | null) => (a ? a.name || a.phone : "خودکار");

export function encodeSnapshot(s: Snapshot): Buffer {
  return gzipSync(Buffer.from(BSON.EJSON.stringify(s, { relaxed: false }), "utf8"));
}

export function parseSnapshot(buf: Buffer): Snapshot {
  let text: string;
  try {
    text = gunzipSync(buf).toString("utf8");
  } catch {
    throw new AdminError("فایل پشتیبان خراب است یا فشرده نیست", 400);
  }
  let s: Snapshot;
  try {
    s = BSON.EJSON.parse(text, { relaxed: true }) as Snapshot;
  } catch {
    throw new AdminError("محتوای فایل پشتیبان خوانا نیست", 400);
  }
  if (!s?.meta || s.meta.format !== BACKUP_FORMAT || typeof s.collections !== "object") throw new AdminError("این فایل پشتیبان نوراکو نیست", 400);
  return s;
}

export async function createSnapshot(now = new Date()): Promise<{ snapshot: Snapshot; buffer: Buffer }> {
  await ready();
  const collections: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  for (const m of MODELS) {
    const name = m.collection.collectionName;
    const docs = await m.collection.find({}).toArray();
    collections[name] = docs;
    counts[name] = docs.length;
  }
  const snapshot: Snapshot = { meta: { format: BACKUP_FORMAT, version: 1, at: now, counts }, collections };
  return { snapshot, buffer: encodeSnapshot(snapshot) };
}

/** آزمون بازیابی بدون نوشتن: فایل باز می‌شود، شمارش‌ها می‌خوانند و هر سند با طرح فعلی سنجیده می‌شود */
export async function testSnapshot(buf: Buffer): Promise<TestResult> {
  const problems: string[] = [];
  let s: Snapshot;
  try {
    s = parseSnapshot(buf);
  } catch (err) {
    return { ok: false, counts: {}, problems: [err instanceof Error ? err.message : "فایل خوانا نیست"] };
  }
  const counts: Record<string, number> = {};
  const byName = new Map(MODELS.map((m) => [m.collection.collectionName, m]));
  for (const [name, docs] of Object.entries(s.collections)) {
    const m = byName.get(name);
    if (!m) continue;
    if (!Array.isArray(docs)) {
      problems.push(`${name}: ساختار نامعتبر`);
      continue;
    }
    counts[name] = docs.length;
    if (s.meta.counts?.[name] !== undefined && s.meta.counts[name] !== docs.length) problems.push(`${name}: ${docs.length} سند به‌جای ${s.meta.counts[name]}`);
    for (const d of docs) {
      const ref = String((d as { id?: string }).id ?? (d as { no?: number }).no ?? (d as { _id?: unknown })._id);
      let message = "";
      try {
        const err = new m(d).validateSync();
        if (err) {
          const first = Object.values(err.errors)[0];
          message = `${first?.path || ""} ${first?.kind || err.message}`.trim();
        }
      } catch (e) {
        message = e instanceof Error ? e.message.slice(0, 120) : "سند خوانا نیست";
      }
      if (message) {
        problems.push(`${name}: سند ${ref} — ${message}`);
        if (problems.length >= 20) break;
      }
    }
    if (problems.length >= 20) break;
  }
  for (const m of [Settings, Product, User]) {
    const name = (m as unknown as mongoose.Model<unknown>).collection.collectionName;
    if (!(name in s.collections)) problems.push(`${name}: در فایل نیست`);
  }
  return { ok: problems.length === 0, counts, problems };
}

/* ——— نگه‌داری فایل ——— */

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

function fileInfo(name: string, bytes: number): BackupFile {
  const m = /^nooraco-(daily|manual|safety)-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name)!;
  return { name, kind: m[1] as BackupKind, at: new Date(Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5], +m[6], +m[7])).toISOString(), bytes };
}

async function writeBackup(name: string, buf: Buffer) {
  if (usesBlob()) {
    await blobPut(`${DIR}/${name}`, buf, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/gzip" });
    return;
  }
  const dir = path.join(mediaRoot(), DIR);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
}

export async function readBackup(name: string): Promise<Buffer> {
  if (!FILE_RE.test(name)) throw new AdminError("فایل پشتیبان پیدا نشد", 404);
  try {
    if (usesBlob()) {
      const got = await blobGet(`${DIR}/${name}`, { access: "private", useCache: false });
      if (!got || got.statusCode !== 200) throw new Error("missing");
      return Buffer.from(await new Response(got.stream).arrayBuffer());
    }
    return await readFile(path.join(mediaRoot(), DIR, name));
  } catch {
    throw new AdminError("فایل پشتیبان پیدا نشد", 404);
  }
}

async function removeBackup(name: string) {
  if (!FILE_RE.test(name)) return;
  try {
    if (usesBlob()) await blobDel(`${DIR}/${name}`);
    else await unlink(path.join(mediaRoot(), DIR, name));
  } catch {
    /* already gone */
  }
}

async function listFiles(): Promise<BackupFile[]> {
  const out: BackupFile[] = [];
  if (usesBlob()) {
    let cursor: string | undefined;
    do {
      const page = await blobList({ prefix: `${DIR}/`, cursor, limit: 1000 });
      for (const b of page.blobs) {
        const name = b.pathname.slice(DIR.length + 1);
        if (FILE_RE.test(name)) out.push(fileInfo(name, b.size));
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  } else {
    const dir = path.join(mediaRoot(), DIR);
    const names = await readdir(dir).catch(() => [] as string[]);
    for (const name of names) if (FILE_RE.test(name)) out.push(fileInfo(name, (await stat(path.join(dir, name))).size));
  }
  return out.sort((a, b) => (a.name < b.name ? 1 : -1)).sort((a, b) => b.at.localeCompare(a.at));
}

/** روزانه‌ها: ۱۴ تای آخر. دستی و ایمنی: ۱۰ تای آخر هرکدام. */
async function prune() {
  const files = await listFiles();
  const keep: Record<BackupKind, number> = { daily: DAILY_KEEP, manual: 10, safety: 10 };
  const seen: Record<BackupKind, number> = { daily: 0, manual: 0, safety: 0 };
  for (const f of files) {
    seen[f.kind] += 1;
    if (seen[f.kind] > keep[f.kind]) await removeBackup(f.name);
  }
}

/* ——— کارهای اصلی ——— */

export async function runBackup(actor: Actor | null, kind: BackupKind, now = new Date()): Promise<{ file: BackupFile; test: TestResult }> {
  const { snapshot, buffer } = await createSnapshot(now);
  const name = `nooraco-${kind}-${stamp(now)}.json.gz`;
  try {
    await writeBackup(name, buffer);
  } catch (err) {
    console.error("[backup] write", err);
    await BackupLog.create({ at: new Date(), kind: "backup", ok: false, file: name, trigger: kind, counts: snapshot.meta.counts, problems: ["ذخیره‌ی فایل نشد"], by: who(actor) });
    throw new AdminError("ذخیره‌ی فایل پشتیبان نشد؛ اتصال فضای ذخیره را بررسی کنید", 500);
  }
  await BackupLog.create({ at: new Date(), kind: "backup", ok: true, file: name, trigger: kind, counts: snapshot.meta.counts, bytes: buffer.length, by: who(actor) });
  /* آزمون بازیابی روی همان فایلی که از فضای ذخیره برمی‌گردد، نه نسخه‌ی درون حافظه */
  const test = await testSnapshot(await readBackup(name));
  await BackupLog.create({ at: new Date(), kind: "test", ok: test.ok, file: name, trigger: kind, counts: test.counts, problems: test.problems, by: who(actor) });
  await prune();
  return { file: fileInfo(name, buffer.length), test };
}

export async function testBackup(actor: Actor, name: string): Promise<TestResult> {
  const test = await testSnapshot(await readBackup(name));
  await BackupLog.create({ at: new Date(), kind: "test", ok: test.ok, file: name, counts: test.counts, problems: test.problems, by: who(actor) });
  return test;
}

/**
 * بازیابی واقعی: اول آزمون، بعد پشتیبان ایمنی از وضع فعلی، بعد هر مجموعه در یک مجموعه‌ی موقت نوشته
 * و با rename جایگزین می‌شود — اگر وسط کار خطا شود، داده‌ی فعلی دست‌نخورده می‌ماند.
 */
export async function restoreBackup(actor: Actor, name: string, confirm: string): Promise<{ safety: BackupFile; counts: Record<string, number> }> {
  if (String(confirm || "").trim() !== RESTORE_CONFIRM) throw new AdminError(`برای تأیید، کلمه‌ی «${RESTORE_CONFIRM}» را بنویسید`, 400);
  const buf = await readBackup(name);
  const test = await testSnapshot(buf);
  if (!test.ok) throw new AdminError(`این پشتیبان آزمون بازیابی را رد کرد: ${test.problems[0]}`, 400);
  const s = parseSnapshot(buf);
  const safety = await runBackup(actor, "safety");
  /* وضع فعلی ممکن است خودش خراب باشد (دلیل بازیابی)؛ کافی است پشتیبان ایمنی خوانا و کامل باشد */
  if (!Object.keys(safety.test.counts).length) throw new AdminError("پشتیبان ایمنی از وضع فعلی خوانا نبود؛ بازیابی انجام نشد", 500);

  const db = mongoose.connection.db!;
  const byName = new Map(MODELS.map((m) => [m.collection.collectionName, m]));
  const names = Object.keys(s.collections).filter((n) => byName.has(n));
  const tmp = (n: string) => `__restore_${n}`;
  try {
    for (const n of names) {
      await db.collection(tmp(n)).drop().catch(() => null);
      const docs = s.collections[n] as Record<string, unknown>[];
      if (docs.length) await db.collection(tmp(n)).insertMany(docs, { ordered: true });
      else await db.createCollection(tmp(n));
    }
  } catch (err) {
    console.error("[backup] restore staging", err);
    for (const n of names) await db.collection(tmp(n)).drop().catch(() => null);
    throw new AdminError("بازیابی کامل نشد و هیچ تغییری اعمال نشد", 500);
  }
  for (const n of names) {
    await db.collection(tmp(n)).rename(n, { dropTarget: true });
    await byName.get(n)!.syncIndexes().catch((err) => console.error("[backup] indexes", n, err));
  }
  invalidateStoreCache();
  await BackupLog.create({ at: new Date(), kind: "restore", ok: true, file: name, counts: test.counts, by: who(actor) });
  return { safety: safety.file, counts: test.counts };
}

export interface BackupLogEntry {
  at: string;
  kind: "backup" | "test" | "restore";
  ok: boolean;
  file: string;
  problems: string[];
  by: string;
}

export interface BackupOverview {
  files: BackupFile[];
  lastBackup: BackupLogEntry | null;
  lastTest: BackupLogEntry | null;
  log: BackupLogEntry[];
  storage: "blob" | "disk";
  keepDaily: number;
}

const entry = (d: { at: Date; kind: BackupLogEntry["kind"]; ok: boolean; file: string; problems?: string[]; by: string }): BackupLogEntry => ({
  at: d.at.toISOString(),
  kind: d.kind,
  ok: d.ok,
  file: d.file,
  problems: d.problems || [],
  by: d.by,
});

export async function listBackups(): Promise<BackupOverview> {
  await ready();
  const [files, lastBackup, lastTest, log] = await Promise.all([
    listFiles(),
    BackupLog.findOne({ kind: "backup", ok: true }).sort({ at: -1, _id: -1 }).lean(),
    BackupLog.findOne({ kind: "test" }).sort({ at: -1, _id: -1 }).lean(),
    BackupLog.find().sort({ at: -1, _id: -1 }).limit(20).lean(),
  ]);
  return {
    files,
    lastBackup: lastBackup ? entry(lastBackup) : null,
    lastTest: lastTest ? entry(lastTest) : null,
    log: log.map(entry),
    storage: usesBlob() ? "blob" : "disk",
    keepDaily: DAILY_KEEP,
  };
}
