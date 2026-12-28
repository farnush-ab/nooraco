/* کارهای یک‌باره روی دیتابیس (مهاجرت داده). هر کدام یک‌بار روی هر دیتابیس اجرا می‌شود (نشان در Migration)
   و تکرارش بی‌خطر است. خطا فقط لاگ می‌شود تا سایت بالا بماند؛ دفعه‌ی بعد دوباره تلاش می‌شود. */
import { dbConnect } from "@/lib/mongodb";
import { LEGACY_ROLES } from "@/lib/roles";
import { Migration } from "@/models/Migration";
import { User } from "@/models/User";

const STALE_MS = 10 * 60 * 1000;

export interface OneTimeJob {
  id: string;
  run: () => Promise<void>;
}

async function claim(id: string): Promise<boolean> {
  try {
    await Migration.create({ id, status: "running", startedAt: new Date() });
    return true;
  } catch (err) {
    if ((err as { code?: number })?.code !== 11000) throw err;
    /* اجرای قبلی وسط کار مرده بود: بعد از ۱۰ دقیقه دوباره برداشته می‌شود */
    const taken = await Migration.updateOne(
      { id, status: "running", startedAt: { $lt: new Date(Date.now() - STALE_MS) } },
      { $set: { startedAt: new Date() } }
    );
    return taken.modifiedCount === 1;
  }
}

export async function runOneTimeJobs(jobs: OneTimeJob[], tag: string): Promise<void> {
  await dbConnect();
  for (const job of jobs) {
    if (await Migration.exists({ id: job.id, status: "done" })) continue;
    if (!(await claim(job.id))) continue;
    try {
      await job.run();
      await Migration.updateOne({ id: job.id }, { $set: { status: "done", finishedAt: new Date() } });
    } catch (err) {
      console.error(`[${tag}] ${job.id}`, err);
      await Migration.deleteOne({ id: job.id, status: "running" });
    }
  }
}

/** نقش‌های نسخه‌ی قبل (orders/support/catalog) → نقش‌های سند ۳.۰ */
export async function migrateLegacyRoles(): Promise<void> {
  for (const [from, to] of Object.entries(LEGACY_ROLES)) {
    await User.collection.updateMany({ role: from }, { $set: { role: to } });
  }
}

/**
 * برند چرخ از برند قطعه جدا شد: برای هر برندی که مدل چرخ داشت، برند چرخی با همان id و نام ساخته می‌شود
 * (پیوندها دست نمی‌خورند). پایلوت سند ۳.۰ هم آماده می‌شود: JACK ← A5-AMH.
 */
export async function migrateMachineBrands(): Promise<void> {
  const { Machine } = await import("@/models/Machine");
  const { MachineBrand } = await import("@/models/MachineBrand");
  const { Brand } = await import("@/models/Brand");
  const ids = (await Machine.distinct("brand")) as string[];
  const names = new Map((await Brand.find({ id: { $in: ids } }).select("id name").lean()).map((b) => [b.id, b.name]));
  let sort = await MachineBrand.countDocuments();
  for (const id of ids) {
    await MachineBrand.updateOne({ id }, { $setOnInsert: { id, name: names.get(id) || id.toUpperCase(), sort: sort++ } }, { upsert: true });
  }
  const jack = (await MachineBrand.findOne({ name: /^jack$/i }).lean())?.id || "jack";
  await MachineBrand.updateOne({ id: jack }, { $setOnInsert: { id: jack, name: "JACK", sort: sort++ } }, { upsert: true });
  if (!(await Machine.exists({ brand: jack, model: "A5-AMH" }))) {
    const taken = await Machine.exists({ id: "jack-a5-amh" });
    await Machine.create({ id: taken ? `jack-a5-amh-${Date.now().toString(36)}` : "jack-a5-amh", brand: jack, model: "A5-AMH", type: "straight", sort: await Machine.countDocuments() });
  }
}

/** درخواست قطعه: «پاسخ‌داده»ی نسخه‌ی قبل همان «قیمت اعلام شد» است؛ منبع همه فرم سایت */
export async function migratePartRequestStatuses(): Promise<void> {
  const { PartRequest } = await import("@/models/PartRequest");
  await PartRequest.collection.updateMany({ status: "answered" }, { $set: { status: "quoted" } });
  await PartRequest.collection.updateMany({ source: { $exists: false } }, { $set: { source: "site" } });
}

/** سفارش‌های قدیمی گروه نداشتند: اگر قیمت عمده خورده، عمده؛ بقیه خرده‌فروشی */
export async function migrateOrderChannels(): Promise<void> {
  const { Order } = await import("@/models/Order");
  await Order.collection.updateMany({ channel: { $exists: false }, "items.priceKind": "wholesale" }, { $set: { channel: "wholesale" } });
  await Order.collection.updateMany({ channel: { $exists: false } }, { $set: { channel: "retail" } });
}

const SCHEMA_JOBS: OneTimeJob[] = [
  { id: "schema:roles-v3", run: migrateLegacyRoles },
  { id: "schema:machine-brands-v3", run: migrateMachineBrands },
  { id: "schema:part-request-status-v3", run: migratePartRequestStatuses },
  { id: "schema:order-channel-v3", run: migrateOrderChannels },
];

/** مهاجرت‌های ساختاری؛ برخلاف درون‌ریزی کاتالوگ در تست هم اجرا می‌شوند */
export async function runSchemaMigrations(extra: OneTimeJob[] = []): Promise<void> {
  await runOneTimeJobs([...SCHEMA_JOBS, ...extra], "migration");
}
