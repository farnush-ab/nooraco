/* درون‌ریزی‌های یک‌باره‌ی کاتالوگ. هر کدام یک‌بار روی هر دیتابیس اجرا می‌شود (نشان در Migration)،
   تکرارش بی‌خطر است (دسته با id، کالا با کد قطعه) و بعدش همه‌چیز مثل بقیه از پنل ویرایش می‌شود. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { dbConnect } from "@/lib/mongodb";
import { deleteMedia, saveMedia } from "@/lib/media-server";
import { Category } from "@/models/Category";
import { Migration } from "@/models/Migration";
import { Product } from "@/models/Product";
import * as scissors from "./scissors-2026-12";

const STALE_MS = 10 * 60 * 1000;

/** عکس از پوشه‌ی public (Docker/محلی) و اگر نبود از خود سایت (ورسل، که public در تابع نیست) */
async function loadImage(rel: string): Promise<Buffer> {
  try {
    return await readFile(path.join(process.cwd(), "public", rel));
  } catch {
    const base = (process.env.NEXTAUTH_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "")).replace(/\/$/, "");
    if (!base) throw new Error(`عکس ${rel} پیدا نشد`);
    const res = await fetch(`${base}/${rel}`);
    if (!res.ok) throw new Error(`عکس ${rel}: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
}

async function importScissors() {
  /* دسته‌ها: ساخت یا به‌روزکردن با id؛ ترتیب از آرایه */
  const order = new Map<string | null, number>();
  for (const c of scissors.CATEGORIES) {
    const sort = order.get(c.parent) ?? 0;
    order.set(c.parent, sort + 1);
    await Category.updateOne(
      { id: c.id },
      { $set: { name: c.name, en: c.en, icon: c.icon, parent: c.parent, sort, soon: false }, $setOnInsert: { image: "" } },
      { upsert: true }
    );
  }
  /* دسته‌های قدیمیِ بیرون از نمودار که خالی‌اند حذف می‌شوند */
  const keep = scissors.CATEGORIES.map((c) => c.id);
  for (const c of await Category.find({ id: { $nin: keep } }).lean()) {
    const used = (await Product.exists({ category: c.id })) || (await Category.exists({ parent: c.id }));
    if (!used) await Category.deleteOne({ id: c.id });
  }

  await Product.deleteMany({ id: { $in: scissors.DEMO_PRODUCT_IDS } });

  let sort = (await Product.countDocuments()) + 1;
  for (const item of scissors.PRODUCTS) {
    if (await Product.exists({ $or: [{ sku: item.sku }, { "variants.sku": item.sku }] })) continue;
    const buf = await loadImage(`${scissors.IMAGE_DIR}/${item.image}`);
    /* هر کالا نسخه‌ی خودش را دارد؛ حذف عکس یک کالا عکس دیگری را خراب نمی‌کند */
    const url = await saveMedia("products", new File([new Uint8Array(buf)], item.image, { type: "image/jpeg" }));
    let id = item.sku.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "p";
    for (let i = 2; await Product.exists({ id }); i++) id = `${item.sku.toLowerCase()}-${i}`;
    try {
      await Product.create({
        id,
        sku: item.sku,
        name: item.name,
        category: item.category,
        brand: item.brand,
        price: item.price,
        unitLabel: "عدد",
        available: true,
        genuine: true,
        featured: Boolean(item.featured),
        images: [url],
        sort: sort++,
      });
    } catch (err) {
      await deleteMedia(url);
      throw err;
    }
  }
}

const IMPORTS: { id: string; run: () => Promise<void> }[] = [{ id: "catalog:scissors-2026-12", run: importScissors }];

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

/** همه‌ی درون‌ریزی‌های اجرانشده را اجرا می‌کند. خطا فقط لاگ می‌شود تا سایت بالا بماند؛ دفعه‌ی بعد دوباره تلاش می‌شود. */
export async function runCatalogImports(): Promise<void> {
  await dbConnect();
  for (const imp of IMPORTS) {
    if (await Migration.exists({ id: imp.id, status: "done" })) continue;
    if (!(await claim(imp.id))) continue;
    try {
      await imp.run();
      await Migration.updateOne({ id: imp.id }, { $set: { status: "done", finishedAt: new Date() } });
    } catch (err) {
      console.error(`[catalog-import] ${imp.id}`, err);
      await Migration.deleteOne({ id: imp.id, status: "running" });
    }
  }
}
