/* منطق پنل برای دسته‌ها، برندها و مدل‌های چرخ. ورودی‌ها unknown اند و این‌جا sanitize می‌شوند. */
import { randomBytes } from "node:crypto";
import type { Model } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { dbConnect } from "@/lib/mongodb";
import { ensureSeeded } from "@/lib/seed";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { deleteRemovedMedia } from "@/lib/media-server";
import { isMediaUrl, type MediaKind } from "@/lib/media";
import { escapeRegex, normalizeFaText, slugify } from "@/lib/text";
import { toEnDigits } from "@/lib/phone";
import { MACHINE_TYPES, type Brand as BrandT, type Category as CategoryT, type CategoryIcon, type Machine as MachineT, type MachineType } from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { Product } from "@/models/Product";

const ICONS: CategoryIcon[] = ["scissor", "needle", "foot", "machine", "blade", "bobbin", "gear"];
const fa = (n: number) => n.toLocaleString("fa-IR");

type Input = Record<string, unknown>;
function asInput(v: unknown): Input {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Input) : {};
}

async function ready() {
  await dbConnect();
  await ensureSeeded();
}

function text(v: unknown, max: number, label: string, required = false): string {
  const s = normalizeFaText(typeof v === "string" ? v : v == null ? "" : String(v));
  if (required && !s) throw new AdminError(`${label} لازم است`, 400);
  if (s.length > max) throw new AdminError(`${label} حداکثر ${fa(max)} نویسه است`, 400);
  return s;
}

function mediaField(v: unknown, kind: MediaKind): string {
  if (v === undefined || v === null || v === "") return "";
  if (!isMediaUrl(v, kind)) throw new AdminError("عکس نامعتبر است؛ دوباره آپلود کنید", 400);
  return v;
}

/** id یکتا از روی پایه؛ در برخورد «-2»، «-3»… ؛ پایه‌ی خالی → prefix-hex */
async function uniqueId(model: Model<{ id: string }>, base: string, prefix: string): Promise<string> {
  const root = base || `${prefix}-${randomBytes(3).toString("hex")}`;
  let id = root;
  for (let i = 2; await model.exists({ id }); i++) id = `${root}-${i}`;
  return id;
}

function clean<T>(doc: unknown): T {
  const plain = ((doc as { toObject?: () => object }).toObject?.() ?? doc) as Record<string, unknown>;
  const { _id, __v, createdAt, updatedAt, ...rest } = plain;
  void _id; void __v; void createdAt; void updatedAt;
  return rest as T;
}

async function nextSort(model: Model<{ sort: number }>, filter: object = {}): Promise<number> {
  const last = await model.findOne(filter).sort({ sort: -1 }).select("sort").lean();
  return (last?.sort ?? -1) + 1;
}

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
  const doc = await Category.findOneAndUpdate({ id }, { $set: f }, { new: true });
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
  const doc = await Brand.findOneAndUpdate({ id }, { $set: f }, { new: true });
  await deleteRemovedMedia(current.logo ? [current.logo] : [], f.logo ? [f.logo] : []);
  invalidateStoreCache();
  return clean<BrandT>(doc);
}

export async function deleteBrand(id: string): Promise<void> {
  await ready();
  const current = await Brand.findOne({ id }).lean();
  if (!current) throw new AdminError("برند پیدا نشد", 404);
  const [products, machines] = await Promise.all([Product.countDocuments({ brand: id }), Machine.countDocuments({ brand: id })]);
  if (products || machines) {
    throw new AdminError(`این برند ${fa(products)} محصول و ${fa(machines)} مدل چرخ دارد؛ اول آن‌ها را جابه‌جا یا حذف کنید`, 409);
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

async function machineFields(raw: unknown, current: MachineT | null) {
  const input = asInput(raw);
  const has = (k: string) => k in input;
  const brand = has("brand") || !current ? String(input.brand || "") : current.brand;
  if (!brand || !(await Brand.exists({ id: brand }))) throw new AdminError("برند پیدا نشد", 400);
  const model = has("model") || !current ? normalizeModel(input.model) : current.model;
  const type = (has("type") || !current ? input.type : current.type) as MachineType;
  if (!MACHINE_TYPES.includes(type)) throw new AdminError("نوع چرخ نامعتبر است", 400);
  const dup = await Machine.findOne({ brand, model, ...(current ? { id: { $ne: current.id } } : {}) }).lean();
  if (dup) throw new AdminError("این مدل برای این برند ثبت شده است", 409);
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

export async function updateMachine(id: string, input: unknown): Promise<MachineT> {
  await ready();
  const current = await Machine.findOne({ id }).lean();
  if (!current) throw new AdminError("مدل چرخ پیدا نشد", 404);
  const f = await machineFields(input, clean<MachineT>(current));
  const doc = await Machine.findOneAndUpdate({ id }, { $set: f }, { new: true });
  invalidateStoreCache();
  return clean<MachineT>(doc);
}

/** حذف مدل و جدا کردنش از همه‌ی محصولات سازگار */
export async function deleteMachine(id: string): Promise<{ unlinked: number }> {
  await ready();
  if (!(await Machine.exists({ id }))) throw new AdminError("مدل چرخ پیدا نشد", 404);
  const res = await Product.updateMany({ compatibleMachines: id }, { $pull: { compatibleMachines: id } });
  await Machine.deleteOne({ id });
  invalidateStoreCache();
  return { unlinked: res.modifiedCount };
}
