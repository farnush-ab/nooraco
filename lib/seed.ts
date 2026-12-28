import { dbConnect } from "@/lib/mongodb";
import { SEED_BRANDS, SEED_CATEGORIES, SEED_FAQS, SEED_POSTS, SEED_PRODUCTS } from "@/lib/seed-data";
import { Faq } from "@/models/Faq";
import { Post } from "@/models/Post";
import { DEFAULT_SETTINGS } from "@/lib/store-settings";
import { normalizePhone } from "@/lib/phone";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Product } from "@/models/Product";
import { Settings } from "@/models/Settings";
import { User } from "@/models/User";

import { globalSingleton } from "@/lib/global-store";
import { runCatalogImports } from "@/lib/catalog-import";
import { runSchemaMigrations } from "@/lib/migrations";

/* روی globalThis تا دو bundle هم‌زمان seed نکنند (E11000 در اولین بالا آمدن) */
const state = globalSingleton("seed", () => ({ seeding: null as Promise<void> | null }));

async function seedOnce() {
  await dbConnect();

  if ((await Category.countDocuments()) === 0) {
    await Category.insertMany(SEED_CATEGORIES.map((c, i) => ({ ...c, sort: i })));
  }
  if ((await Brand.countDocuments()) === 0) {
    await Brand.insertMany(SEED_BRANDS.map((b, i) => ({ ...b, sort: i })));
  }
  if ((await Product.countDocuments()) === 0) {
    await Product.insertMany(SEED_PRODUCTS.map((p, i) => ({ ...p, sort: i })));
  }
  if ((await Post.countDocuments()) === 0) {
    await Post.insertMany(SEED_POSTS.map((p) => ({ ...p, publishedAt: new Date(p.publishedAt) })));
  }
  if ((await Faq.countDocuments()) === 0) {
    await Faq.insertMany(SEED_FAQS.map((f, i) => ({ ...f, sort: i })));
  }
  if (!(await Settings.findOne({ key: "store" }))) {
    await Settings.create({ key: "store", ...DEFAULT_SETTINGS });
  }

  const phones = (process.env.ADMIN_PHONES || "")
    .split(/[,\s،]+/)
    .map((p) => normalizePhone(p))
    .filter((p): p is string => !!p);

  /* ADMIN_PHONES فقط وقتی کسی را مالک می‌کند که هیچ مالکِ فعالی نیست (اولین راه‌اندازی، یا
     بازیابی وقتی همه‌ی مالک‌ها از دست رفته‌اند). وگرنه مالکی که در پنل حذف/تنزل داده شده با هر
     ری‌استارت دوباره مالک می‌شد (بازبینی نهایی). */
  const hasOwner = await User.exists({ role: "owner", staffActive: { $ne: false }, blocked: { $ne: true } });
  if (!hasOwner) {
    for (const phone of phones) {
      const existing = await User.findOne({ phone });
      if (!existing) {
        await User.create({ phone, role: "owner", staffActive: true, blocked: false });
      } else {
        existing.role = "owner";
        existing.staffActive = true;
        existing.blocked = false;
        await existing.save();
      }
    }
  }
  await runSchemaMigrations();
  if (process.env.SKIP_CATALOG_IMPORTS !== "1") await runCatalogImports();
}

/** یک‌بار در هر پروسه: کالکشن‌های خالی را از داده‌ی لندینگ پر می‌کند و ADMIN_PHONES را مالک می‌کند. */
export async function ensureSeeded() {
  if (!state.seeding) {
    state.seeding = seedOnce().catch((err) => {
      state.seeding = null;
      throw err;
    });
  }
  await state.seeding;
}

/** فقط برای تست: اجازه می‌دهد ensureSeeded دوباره اجرا شود (مثل شروع یک پروسه‌ی تازه). */
export function resetSeedForTests() {
  state.seeding = null;
}
