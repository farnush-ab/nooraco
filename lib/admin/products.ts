/* منطق پنل برای محصولات: اعتبارسنجی، ساخت/ویرایش/حذف، جستجو و صفحه‌بندی */
import { randomBytes } from "node:crypto";
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { deleteRemovedMedia } from "@/lib/media-server";
import { isMediaUrl } from "@/lib/media";
import type { Model } from "mongoose";
import { escapeRegex, normalizeFaText, normalizeSku, slugify } from "@/lib/text";
import { toEnDigits } from "@/lib/phone";
import { MACHINE_TYPES, type MachineType, type Product as ProductT, type ProductSpec, type ProductVariant } from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { Product } from "@/models/Product";
import { asInput, clean, fa, money, nextSort, ready, text, uniqueId } from "./common";

export type ProductFields = Omit<ProductT, "id" | "sort"> & { sort?: number };

const DUP_SKU = () => new AdminError("کد قطعه تکراری است", 409);

/**
 * پرسش‌هایی که اعتبارسنجی از دیتابیس دارد. پیش‌فرض مستقیم از Mongo می‌پرسد؛ ورود CSV نسخه‌ی
 * درون‌حافظه‌ای می‌دهد تا هزاران سطر بدون هزاران query سنجیده شوند.
 */
export interface ProductLookup {
  categoryExists(id: string): Promise<boolean> | boolean;
  brandExists(id: string): Promise<boolean> | boolean;
  /** اولین id مدل چرخی که وجود ندارد، یا undefined */
  missingMachine(ids: string[]): Promise<string | undefined> | string | undefined;
  /** id محصولی که این کد (به‌عنوان کد محصول یا کد گونه) مال اوست، یا undefined */
  skuOwner(sku: string): Promise<string | undefined> | string | undefined;
}

export const dbLookup: ProductLookup = {
  categoryExists: async (id) => !!(await Category.exists({ id })),
  brandExists: async (id) => !!(await Brand.exists({ id })),
  missingMachine: async (ids) => {
    const found = new Set((await Machine.find({ id: { $in: ids } }).select("id").lean()).map((m) => m.id));
    return ids.find((m) => !found.has(m));
  },
  skuOwner: async (sku) => (await Product.findOne({ $or: [{ sku }, { "variants.sku": sku }] }).select("id").lean())?.id,
};

function list<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/**
 * ورودی خام پنل → فیلدهای معتبر محصول. در update ورودی با مقدار فعلی ادغام شده می‌آید و
 * selfId همان محصول است تا کد خودش تکراری حساب نشود.
 */
export async function sanitizeProduct(
  raw: unknown,
  mode: "create" | "update",
  selfId?: string,
  lookup: ProductLookup = dbLookup
): Promise<ProductFields> {
  const input = asInput(raw);
  const self = mode === "update" ? selfId : undefined;
  const skuTaken = async (code: string) => {
    const owner = await lookup.skuOwner(code);
    return !!owner && owner !== self;
  };
  const sku = normalizeSku(String(input.sku ?? ""));
  if (await skuTaken(sku)) throw DUP_SKU();

  const name = text(input.name, 120, "نام محصول", true);
  const category = String(input.category || "");
  if (!category || !(await lookup.categoryExists(category))) throw new AdminError("دسته‌بندی پیدا نشد", 400);
  const brand = String(input.brand || "");
  if (brand && !(await lookup.brandExists(brand))) throw new AdminError("برند پیدا نشد", 400);

  const machineTypes = [...new Set(list<string>(input.machineTypes))];
  if (machineTypes.some((t) => !MACHINE_TYPES.includes(t as MachineType))) throw new AdminError("نوع چرخ نامعتبر است", 400);
  const compatibleMachines = [...new Set(list<string>(input.compatibleMachines).map(String))];
  if (compatibleMachines.length) {
    const missing = await lookup.missingMachine(compatibleMachines);
    if (missing) throw new AdminError(`مدل چرخ پیدا نشد: ${missing}`, 400);
  }

  const price = money(input.price, "قیمت");
  const oldPrice = money(input.oldPrice, "قیمت قبل از تخفیف");
  if (oldPrice !== null && (price === null || oldPrice <= price)) {
    throw new AdminError("قیمت قبل از تخفیف باید از قیمت فعلی بیشتر باشد", 400);
  }

  const rawVariants = list<unknown>(input.variants);
  if (rawVariants.length > 30) throw new AdminError("حداکثر ۳۰ گونه", 400);
  const seen = new Set([sku]);
  const variants: ProductVariant[] = [];
  for (const rv of rawVariants) {
    const v = asInput(rv);
    const label = text(v.label, 60, "عنوان گونه", true);
    const vsku = v.sku ? normalizeSku(String(v.sku)) : "";
    if (vsku) {
      if (seen.has(vsku) || (await skuTaken(vsku))) throw DUP_SKU();
      seen.add(vsku);
    }
    variants.push({
      id: typeof v.id === "string" && /^[a-z0-9-]{1,40}$/.test(v.id) ? v.id : `v-${randomBytes(3).toString("hex")}`,
      label,
      sku: vsku,
      price: money(v.price, `قیمت «${label}»`),
      available: v.available !== false,
    });
  }

  const rawSpecs = list<unknown>(input.specs);
  if (rawSpecs.length > 30) throw new AdminError("حداکثر ۳۰ ردیف مشخصات", 400);
  const specs: ProductSpec[] = rawSpecs
    .map((rs) => asInput(rs))
    .filter((s) => String(s.key ?? "").trim() || String(s.value ?? "").trim())
    .map((s) => {
      const key = text(s.key, 40, "عنوان مشخصه", true);
      const value = text(s.value, 120, "مقدار مشخصه");
      /* این دو نویسه جداکننده‌ی مشخصات در فایل اکسل‌اند؛ اجازه‌شان یعنی خراب‌شدن در خروجی/ورود */
      if (key.includes(":")) throw new AdminError(`عنوان مشخصه نمی‌تواند «:» داشته باشد (${key})`, 400);
      if (value.includes("|")) throw new AdminError(`مقدار مشخصه نمی‌تواند «|» داشته باشد (${key})`, 400);
      return { key, value };
    });

  const images = list<unknown>(input.images);
  if (images.length > 8) throw new AdminError("حداکثر ۸ عکس", 400);
  if (images.some((u) => !isMediaUrl(u, "products"))) throw new AdminError("عکس نامعتبر است؛ دوباره آپلود کنید", 400);

  const sortRaw = input.sort === undefined || input.sort === "" ? undefined : Number(toEnDigits(String(input.sort)));
  if (sortRaw !== undefined && (!Number.isInteger(sortRaw) || sortRaw < 0)) throw new AdminError("ترتیب نامعتبر است", 400);

  return {
    sku,
    name,
    desc: text(input.desc, 2000, "توضیح"),
    category,
    brand,
    machineTypes: machineTypes as MachineType[],
    compatibleMachines,
    price,
    oldPrice,
    unitLabel: text(input.unitLabel, 30, "واحد فروش") || "عدد",
    available: input.available !== false,
    variants,
    specs,
    genuine: input.genuine !== false,
    warranty: text(input.warranty, 80, "گارانتی"),
    featured: input.featured === true,
    badge: text(input.badge, 24, "برچسب"),
    images: images as string[],
    ...(sortRaw !== undefined ? { sort: sortRaw } : {}),
  };
}

export async function createProduct(input: unknown): Promise<ProductT> {
  await ready();
  const f = await sanitizeProduct(input, "create");
  /* id از کد ساخته می‌شود ولی به آن بسته نیست: اگر کدی بعداً عوض شد، کد قدیمی دوباره قابل استفاده است */
  const id = await uniqueId(Product as unknown as Model<{ id: string }>, slugify(f.sku), "p");
  const doc = await Product.create({ ...f, id, sort: f.sort ?? (await nextSort(Product as never)) });
  invalidateStoreCache();
  return clean<ProductT>(doc);
}

export async function getProduct(id: string): Promise<ProductT> {
  await ready();
  const doc = await Product.findOne({ id }).lean();
  if (!doc) throw new AdminError("محصول پیدا نشد", 404);
  return clean<ProductT>(doc);
}

/** ویرایش: ورودی روی مقدار فعلی ادغام می‌شود؛ id عوض نمی‌شود (حتی اگر کد قطعه عوض شود) */
export async function updateProduct(id: string, input: unknown): Promise<ProductT> {
  await ready();
  const current = await Product.findOne({ id }).lean();
  if (!current) throw new AdminError("محصول پیدا نشد", 404);
  const merged = { ...clean<ProductT>(current), ...asInput(input) };
  const f = await sanitizeProduct(merged, "update", id);
  const doc = await Product.findOneAndUpdate({ id }, { $set: f }, { returnDocument: "after" });
  await deleteRemovedMedia(current.images || [], f.images);
  invalidateStoreCache();
  return clean<ProductT>(doc);
}

export async function deleteProduct(id: string): Promise<void> {
  await ready();
  const current = await Product.findOne({ id }).lean();
  if (!current) throw new AdminError("محصول پیدا نشد", 404);
  await Product.deleteOne({ id });
  await deleteRemovedMedia(current.images || [], []);
  invalidateStoreCache();
}

export interface ProductQuery {
  q?: string;
  category?: string;
  brand?: string;
  machine?: string;
  available?: "yes" | "no";
  featured?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ProductPage {
  items: ProductT[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listProducts(query: ProductQuery): Promise<ProductPage> {
  await ready();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 20)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const filter: Record<string, unknown> = {};

  if (query.category) {
    const children = (await Category.find({ parent: query.category }).select("id").lean()).map((c) => c.id);
    filter.category = { $in: [query.category, ...children] };
  }
  if (query.brand) filter.brand = query.brand;
  if (query.machine) filter.compatibleMachines = query.machine;
  if (query.available === "yes") filter.available = true;
  if (query.available === "no") filter.available = false;
  if (query.featured) filter.featured = true;

  const q = toEnDigits(normalizeFaText(query.q || ""));
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    const machineIds = (await Machine.find({ model: re }).select("id").lean()).map((m) => m.id);
    filter.$or = [{ name: re }, { sku: re }, { "variants.sku": re }, ...(machineIds.length ? [{ compatibleMachines: { $in: machineIds } }] : [])];
  }

  const [docs, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Product.countDocuments(filter),
  ]);
  return { items: docs.map((d) => clean<ProductT>(d)), total, page, pageSize };
}

export { fa };
