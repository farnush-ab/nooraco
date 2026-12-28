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

const SCHEMA_JOBS: OneTimeJob[] = [{ id: "schema:roles-v3", run: migrateLegacyRoles }];

/** مهاجرت‌های ساختاری؛ برخلاف درون‌ریزی کاتالوگ در تست هم اجرا می‌شوند */
export async function runSchemaMigrations(extra: OneTimeJob[] = []): Promise<void> {
  await runOneTimeJobs([...SCHEMA_JOBS, ...extra], "migration");
}
