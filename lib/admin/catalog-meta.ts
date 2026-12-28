/* منطق پنل برای دسته‌ها، برندها و مدل‌های چرخ. ورودی‌ها unknown اند و این‌جا sanitize می‌شوند. */
import type { Model } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { deleteRemovedMedia } from "@/lib/media-server";
import { escapeRegex, normalizeFaText, slugify } from "@/lib/text";
import { toEnDigits } from "@/lib/phone";
import { MACHINE_TYPES, type Brand as BrandT, type Category as CategoryT, type CategoryIcon, type Machine as MachineT, type MachineType } from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { MachineBrand } from "@/models/MachineBrand";
import { Product } from "@/models/Product";
import { asInput, clean, fa, mediaField, nextSort, ready, text, uniqueId } from "./common";

const ICONS: CategoryIcon[] = ["scissor", "needle", "foot", "machine", "blade", "bobbin", "gear"];

/** جابه‌جایی با همسایه در همان گروه (فیلتر)، بر اساس sort */
async function swapSort(model: Model<{ id: string; sort: number }>, id: string, dir: "up" | "down", filter: object) {
  const list = await model.find(filter).sort({ sort: 1 }).select("id sort").lean();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new AdminError("پیدا نشد", 404);
  const j = dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  /* ترتیب را از نو شماره‌گذاری می‌کنیم تا sortهای تکراری هم درست شوند */
  const ids = list.map((x) => x.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((x, k) => model.updateOne({ id: x }, { $set: { sort: k } })));
}

/* ---------------- دسته‌ها ---------------- */

async function categoryFields(raw: unknown, current: CategoryT | null) {
  const input = asInput(raw);
  const has = (k: string) => k in input;
  const name = has("name") || !current ? text(input.name, 60, "نام دسته", true) : current.name;
  const en = has("en") ? text(input.en, 60, "نام انگلیسی") : current?.en ?? "";
  const icon = has("icon") ? input.icon : current?.icon ?? "gear";
  if (!ICONS.includes(icon as CategoryIcon)) throw new AdminError("آیکون نامعتبر است", 400);
  const image = has("image") ? mediaField(input.image, "categories") : current?.image ?? "";
  const soon = has("soon") ? input.soon === true : current?.soon ?? false;
  let parent = has("parent") ? (input.parent ? String(input.parent) : null) : current?.parent ?? null;
  if (parent) {
    if (current && parent === current.id) throw new AdminError("دسته نمی‌تواند والد خودش باشد", 400);
    const p = await Category.findOne({ id: parent }).lean();
    if (!p) throw new AdminError("دسته‌ی والد پیدا نشد", 400);
    if (p.parent) throw new AdminError("والد باید یک دسته‌ی اصلی باشد", 400);
    if (current && (await Category.exists({ parent: current.id }))) {
      throw new AdminError("دسته‌ای که زیردسته دارد نمی‌تواند زیرمجموعه شود", 400);
    }
  } else parent = null;
  return { name, en, icon: icon as CategoryIcon, image, soon, parent };
}

export async function createCategory(input: unknown): Promise<CategoryT> {
  await ready();
  const f = await categoryFields(input, null);
  const id = await uniqueId(Category as unknown as Model<{ id: string }>, slugify(f.en), "c");
  const doc = await Category.create({ ...f, id, sort: await nextSort(Category as never, { parent: f.parent }) });
  invalidateStoreCache();
  return clean<CategoryT>(doc);
}

export async function updateCategory(id: string, input: unknown): Promise<CategoryT> {
  await ready();
  const current = await Category.findOne({ id }).lean();
  if (!current) throw new AdminError("دسته پیدا نشد", 404);
  const f = await categoryFields(input, clean<CategoryT>(current));
  const doc = await Category.findOneAndUpdate({ id }, { $set: f }, { returnDocument: "after" });
  await deleteRemovedMedia(current.image ? [current.image] : [], f.image ? [f.image] : []);
  invalidateStoreCache();
  return clean<CategoryT>(doc);
}

export async function deleteCategory(id: string): Promise<void> {
  await ready();
  const current = await Category.findOne({ id }).lean();
  if (!current) throw new AdminError("دسته پیدا نشد", 404);
  const [products, children] = await Promise.all([Product.countDocuments({ category: id }), Category.countDocuments({ parent: id })]);
  if (products || children) {
    throw new AdminError(`این دسته ${fa(products)} محصول و ${fa(children)} زیردسته دارد؛ اول آن‌ها را جابه‌جا کنید`, 409);
  }
  await Category.deleteOne({ id });
  await deleteRemovedMedia(current.image ? [current.image] : [], []);
  invalidateStoreCache();
}

export async function moveCategory(id: string, dir: "up" | "down"): Promise<void> {
  await ready();
  const current = await Category.findOne({ id }).lean();
  if (!current) throw new AdminError("دسته پیدا نشد", 404);
  await swapSort(Category as never, id, dir, { parent: current.parent ?? null });
  invalidateStoreCache();
}

/* ---------------- برندها ---------------- */

async function brandFields(raw: unknown, current: BrandT | null) {
  const input = asInput(raw);
  const has = (k: string) => k in input;
  const name = has("name") || !current ? text(input.name, 40, "نام برند", true) : current.name;
  const dup = await Brand.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, "i"), ...(current ? { id: { $ne: current.id } } : {}) }).lean();
  if (dup) throw new AdminError("برندی با این نام وجود دارد", 409);
  return {
    name,
    tagline: has("tagline") ? text(input.tagline, 60, "شعار") : current?.tagline ?? "",
    en: has("en") ? text(input.en, 60, "نام انگلیسی") : current?.en ?? "",
    desc: has("desc") ? text(input.desc, 400, "توضیح") : current?.desc ?? "",
    logo: has("logo") ? mediaField(input.logo, "brands") : current?.logo ?? "",
    inHouse: has("inHouse") ? input.inHouse === true : current?.inHouse ?? false,
  };
}

export async function createBrand(input: unknown): Promise<BrandT> {
  await ready();
  const f = await brandFields(input, null);
  const id = await uniqueId(Brand as unknown as Model<{ id: string }>, slugify(f.name), "b");
  const doc = await Brand.create({ ...f, id, sort: await nextSort(Brand as never) });
  invalidateStoreCache();
  return clean<BrandT>(doc);
}

export async function updateBrand(id: string, input: unknown): Promise<BrandT> {
  await ready();
  const current = await Brand.findOne({ id }).lean();
  if (!current) throw new AdminError("برند پیدا نشد", 404);
  const f = await brandFields(input, clean<BrandT>(current));
  const doc = await Brand.findOneAndUpdate({ id }, { $set: f }, { returnDocument: "after" });
  await deleteRemovedMedia(current.logo ? [current.logo] : [], f.logo ? [f.logo] : []);
  invalidateStoreCache();
  return clean<BrandT>(doc);
}

export async function deleteBrand(id: string): Promise<void> {
  await ready();
  const current = await Brand.findOne({ id }).lean();
  if (!current) throw new AdminError("برند پیدا نشد", 404);
  const products = await Product.countDocuments({ brand: id });
  if (products) {
    throw new AdminError(`این برند ${fa(products)} محصول دارد؛ اول آن‌ها را جابه‌جا یا حذف کنید`, 409);
  }
  await Brand.deleteOne({ id });
  await deleteRemovedMedia(current.logo ? [current.logo] : [], []);
  invalidateStoreCache();
}

export async function moveBrand(id: string, dir: "up" | "down"): Promise<void> {
  await ready();
  await swapSort(Brand as never, id, dir, {});
  invalidateStoreCache();
}

/* ---------------- مدل‌های چرخ ---------------- */

/** کد مدل: ارقام انگلیسی، حروف بزرگ، یک فاصله بین کلمات */
function normalizeModel(v: unknown): string {
  const s = toEnDigits(normalizeFaText(typeof v === "string" ? v : "")).toUpperCase();
  if (!s) throw new AdminError("کد مدل لازم است", 400);
  if (s.length > 40) throw new AdminError("کد مدل حداکثر ۴۰ نویسه است", 400);
  return s;
}

/** برند چرخ با نام؛ اگر هم‌نامش (بی‌توجه به حروف بزرگ و کوچک) هست همان برمی‌گردد */
export async function ensureMachineBrand(rawName: unknown): Promise<string> {
  const name = toEnDigits(normalizeFaText(typeof rawName === "string" ? rawName : "")).replace(/\s+/g, " ").trim();
  if (!name) throw new AdminError("نام برند چرخ لازم است", 400);
  if (name.length > 40) throw new AdminError("نام برند چرخ حداکثر ۴۰ نویسه است", 400);
  const existing = await MachineBrand.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, "i") }).lean();
  if (existing) return existing.id;
  const id = await uniqueId(MachineBrand as unknown as Model<{ id: string }>, slugify(name), "mb");
  await MachineBrand.create({ id, name, sort: await nextSort(MachineBrand as never) });
  return id;
}

async function machineFields(raw: unknown, current: MachineT | null) {
  const input = asInput(raw);
  const has = (k: string) => k in input;
  /* برند چرخ: یا id برند موجود، یا brandName برای ساختن برند تازه از همان فرم */
  let brand = has("brand") || !current ? String(input.brand || "") : current.brand;
  if (typeof input.brandName === "string" && input.brandName.trim()) brand = await ensureMachineBrand(input.brandName);
  if (!brand || !(await MachineBrand.exists({ id: brand }))) throw new AdminError("برند چرخ پیدا نشد", 400);
  const model = has("model") || !current ? normalizeModel(input.model) : current.model;
  const type = (has("type") || !current ? input.type : current.type) as MachineType;
  if (!MACHINE_TYPES.includes(type)) throw new AdminError("نوع چرخ نامعتبر است", 400);
  const dup = await Machine.findOne({ brand, model, ...(current ? { id: { $ne: current.id } } : {}) }).lean();
  if (dup) throw new AdminError("این مدل برای این برند چرخ ثبت شده است", 409);
  return { brand, model, type };
}

export async function createMachine(input: unknown): Promise<MachineT> {
  await ready();
  const f = await machineFields(input, null);
  const id = await uniqueId(Machine as unknown as Model<{ id: string }>, slugify(`${f.brand}-${f.model}`), "m");
  const doc = await Machine.create({ ...f, id, sort: await nextSort(Machine as never) });
  invalidateStoreCache();
  return clean<MachineT>(doc);
}

/** تغییر نام برند چرخ */
export async function renameMachineBrand(id: string, rawName: unknown): Promise<{ id: string; name: string }> {
  await ready();
  const name = toEnDigits(normalizeFaText(typeof rawName === "string" ? rawName : "")).replace(/\s+/g, " ").trim();
  if (!name || name.length > 40) throw new AdminError("نام برند چرخ باید ۱ تا ۴۰ نویسه باشد", 400);
  const dup = await MachineBrand.findOne({ id: { $ne: id }, name: new RegExp(`^${escapeRegex(name)}$`, "i") }).lean();
  if (dup) throw new AdminError("برند چرخی با این نام هست", 409);
  const doc = await MachineBrand.findOneAndUpdate({ id }, { $set: { name } }, { returnDocument: "after" }).lean();
  if (!doc) throw new AdminError("برند چرخ پیدا نشد", 404);
  invalidateStoreCache();
  return { id: doc.id, name: doc.name };
}

export async function updateMachine(id: string, input: unknown): Promise<MachineT> {
  await ready();
  const current = await Machine.findOne({ id }).lean();
  if (!current) throw new AdminError("مدل چرخ پیدا نشد", 404);
  const f = await machineFields(input, clean<MachineT>(current));
  const doc = await Machine.findOneAndUpdate({ id }, { $set: f }, { returnDocument: "after" });
  invalidateStoreCache();
  return clean<MachineT>(doc);
}

/** حذف مدل و جدا کردنش از همه‌ی محصولات سازگار */
export async function deleteMachine(id: string): Promise<{ unlinked: number }> {
  await ready();
  if (!(await Machine.exists({ id }))) throw new AdminError("مدل چرخ پیدا نشد", 404);
  const res = await Product.updateMany({ compatibleMachines: id }, { $pull: { compatibleMachines: id } });
  const gone = await Machine.findOneAndDelete({ id }).lean();
  /* برند چرخی که دیگر مدلی ندارد، خودش هم می‌رود تا فهرست‌ها تمیز بمانند */
  if (gone && !(await Machine.exists({ brand: gone.brand }))) await MachineBrand.deleteOne({ id: gone.brand });
  invalidateStoreCache();
  return { unlinked: res.modifiedCount };
}
