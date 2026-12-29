/* منطق پنل برای محصولات: اعتبارسنجی، ساخت/ویرایش/حذف، جستجو و صفحه‌بندی */
import { randomBytes } from "node:crypto";
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { deleteRemovedMedia } from "@/lib/media-server";
import { isMediaUrl } from "@/lib/media";
import type { Model } from "mongoose";
import { escapeRegex, normalizeFaText, normalizeSku, slugify } from "@/lib/text";
import { toEnDigits } from "@/lib/phone";
import {
  MACHINE_TYPES,
  PRICE_FIELDS,
  PRODUCT_DOC_KINDS,
  type MachineType,
  type PriceTier,
  type Product as ProductT,
  type ProductDoc as ProductDocT,
  type ProductDocKind,
  type ProductSpec,
  type ProductVariant,
} from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { Product } from "@/models/Product";
import { StockMove } from "@/models/StockMove";
import { toProduct } from "@/lib/product-shape";
import { canMutate, needsApproval, type StaffRole } from "@/lib/roles";
import { requestDelete, requestPriceChange, type ChangeRequestT } from "./approvals";
import { asInput, fa, money, nextSort, ready, text, uniqueId, type Input } from "./common";

/** فیلدهایی که فقط سرور عوضشان می‌کند (رزرو، وضعیت تأیید سازگاری، تاریخچه‌ی قیمت) */
export const SERVER_FIELDS = ["reserved", "compatStatus", "compatVerifiedBy", "compatVerifiedAt", "priceHistory"] as const;
type ServerField = (typeof SERVER_FIELDS)[number];
export type ProductFields = Omit<ProductT, "id" | "sort" | ServerField> & {
  sort?: number;
};

/** چه کسی این تغییر را می‌دهد؛ برای تاریخچه‌ی قیمت و تأیید سازگاری */
export interface ProductActor {
  phone: string;
  name?: string;
  role: string;
  techExpert?: boolean;
}
export const canVerifyCompat = (a?: ProductActor) => !!a && (a.role === "owner" || a.techExpert === true);

export const COMPAT_FIELDS = ["compatibleMachines", "alternatives", "complements"] as const;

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
  /** اولین id محصولی که وجود ندارد، یا undefined (قطعات جایگزین/مکمل) */
  missingProduct?(ids: string[]): Promise<string | undefined> | string | undefined;
}

export const dbLookup: ProductLookup = {
  categoryExists: async (id) => !!(await Category.exists({ id })),
  brandExists: async (id) => !!(await Brand.exists({ id })),
  missingMachine: async (ids) => {
    const found = new Set(
      (
        await Machine.find({ id: { $in: ids } })
          .select("id")
          .lean()
      ).map((m) => m.id)
    );
    return ids.find((m) => !found.has(m));
  },
  skuOwner: async (sku) =>
    (
      await Product.findOne({ $or: [{ sku }, { "variants.sku": sku }] })
        .select("id")
        .lean()
    )?.id,
  missingProduct: async (ids) => {
    const found = new Set(
      (
        await Product.find({ id: { $in: ids } })
          .select("id")
          .lean()
      ).map((p) => p.id)
    );
    return ids.find((m) => !found.has(m));
  },
};

/** عدد صحیح ≥ ۰ با ارقام فارسی؛ خالی → fallback */
export function count(v: unknown, label: string, fallback: number, max = 1_000_000): number {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(toEnDigits(String(v)).replace(/[,٬\s]/g, ""));
  if (!Number.isInteger(n) || n < 0) throw new AdminError(`${label} باید عدد صحیح و نامنفی باشد`, 400);
  if (n > max) throw new AdminError(`${label} حداکثر ${fa(max)} است`, 400);
  return n;
}

/** موجودی: «» یا null یعنی «کنترل نمی‌شود» */
export function stockField(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  return count(v, "موجودی", 0);
}

const VIDEO_HOSTS = ["aparat.com", "www.aparat.com", "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"];
/** لینک ویدیو: آپارات، یوتیوب یا فایل مستقیم mp4/webm روی https */
export function videoField(v: unknown): string {
  const s = String(v ?? "").trim();
  if (!s) return "";
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new AdminError("لینک ویدیو نامعتبر است", 400);
  }
  if (u.protocol !== "https:") throw new AdminError("لینک ویدیو باید با https شروع شود", 400);
  if (s.length > 300) throw new AdminError("لینک ویدیو خیلی بلند است", 400);
  if (!VIDEO_HOSTS.includes(u.hostname) && !/\.(mp4|webm)$/i.test(u.pathname)) {
    throw new AdminError("ویدیو باید لینک آپارات، یوتیوب یا فایل mp4 باشد", 400);
  }
  return u.toString();
}

function idList(v: unknown, label: string, self: string | undefined, max = 20): string[] {
  const ids = [
    ...new Set(
      list<unknown>(v)
        .map((x) => String(x).trim())
        .filter(Boolean)
    ),
  ];
  if (ids.length > max) throw new AdminError(`${label}: حداکثر ${fa(max)} مورد`, 400);
  if (self && ids.includes(self)) throw new AdminError(`${label}: محصول نمی‌تواند جایگزین یا مکمل خودش باشد`, 400);
  return ids;
}

function tiersField(v: unknown, retail: number | null): PriceTier[] {
  const raw = list<unknown>(v)
    .map((t) => asInput(t))
    .filter((t) => String(t.minQty ?? "").trim() || String(t.price ?? "").trim());
  if (raw.length > 5) throw new AdminError("حداکثر ۵ پله‌ی تخفیف", 400);
  const tiers = raw.map((t) => {
    const minQty = count(t.minQty, "تعداد پله", 0, 100_000);
    const price = money(t.price, "قیمت پله");
    if (minQty < 2) throw new AdminError("هر پله از دست‌کم ۲ عدد شروع می‌شود", 400);
    if (price === null) throw new AdminError("قیمت هر پله لازم است", 400);
    return { minQty, price };
  });
  tiers.sort((a, b) => a.minQty - b.minQty);
  for (let i = 0; i < tiers.length; i++) {
    if (i && tiers[i].minQty === tiers[i - 1].minQty) throw new AdminError("دو پله با یک تعداد تعریف شده است", 400);
    if (i && tiers[i].price >= tiers[i - 1].price) throw new AdminError("قیمت پله‌ی بالاتر باید کمتر از پله‌ی قبل باشد", 400);
    if (retail !== null && tiers[i].price >= retail) throw new AdminError("قیمت پله باید کمتر از قیمت عادی باشد", 400);
  }
  return tiers;
}

function docsField(v: unknown): ProductDocT[] {
  const raw = list<unknown>(v);
  if (raw.length > 10) throw new AdminError("حداکثر ۱۰ فایل", 400);
  return raw.map((r) => {
    const d = asInput(r);
    if (!isMediaUrl(d.url, "docs")) throw new AdminError("فایل نامعتبر است؛ دوباره آپلود کنید", 400);
    const kind = (PRODUCT_DOC_KINDS.includes(d.kind as ProductDocKind) ? d.kind : "other") as ProductDocKind;
    return {
      kind,
      label: text(d.label, 60, "عنوان فایل"),
      url: d.url as string,
    };
  });
}

function list<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/**
 * ورودی خام پنل → فیلدهای معتبر محصول. در update ورودی با مقدار فعلی ادغام شده می‌آید و
 * selfId همان محصول است تا کد خودش تکراری حساب نشود.
 */
export async function sanitizeProduct(raw: unknown, mode: "create" | "update", selfId?: string, lookup: ProductLookup = dbLookup): Promise<ProductFields> {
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

  const wholesalePrice = money(input.wholesalePrice, "قیمت عمده");
  if (wholesalePrice !== null && price !== null && wholesalePrice > price) throw new AdminError("قیمت عمده نباید از قیمت عادی بیشتر باشد", 400);
  const incomingEta = String(input.incomingEta ?? "").trim();
  if (incomingEta && !/^\d{4}-\d{2}-\d{2}$/.test(incomingEta)) throw new AdminError("تاریخ رسیدن کالا نامعتبر است", 400);
  const loc = asInput(input.location);
  const alternatives = idList(input.alternatives, "قطعات جایگزین", selfId);
  const complements = idList(input.complements, "قطعات مکمل", selfId);
  const related = [...alternatives, ...complements];
  if (related.length && lookup.missingProduct) {
    const missing = await lookup.missingProduct(related);
    if (missing) throw new AdminError(`محصول مرتبط پیدا نشد: ${missing}`, 400);
  }

  const sortRaw = input.sort === undefined || input.sort === "" ? undefined : Number(toEnDigits(String(input.sort)));
  if (sortRaw !== undefined && (!Number.isInteger(sortRaw) || sortRaw < 0)) throw new AdminError("ترتیب نامعتبر است", 400);

  return {
    sku,
    name,
    desc: text(input.desc, 4000, "توضیح"),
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
    partNumber: text(input.partNumber, 60, "پارت‌نامبر"),
    country: text(input.country, 40, "کشور سازنده"),
    usage: text(input.usage, 2000, "کاربرد"),
    costPrice: money(input.costPrice, "بهای تمام‌شده"),
    wholesalePrice,
    wholesaleMinQty: count(input.wholesaleMinQty, "حداقل تعداد عمده", 0, 100_000),
    tiers: tiersField(input.tiers, price),
    stock: stockField(input.stock),
    minStock: count(input.minStock, "حداقل موجودی", 0),
    incoming: count(input.incoming, "کالای در راه", 0),
    incomingEta: incomingEta,
    location: {
      shelf: text(loc.shelf, 20, "قفسه"),
      level: text(loc.level, 20, "طبقه"),
      drawer: text(loc.drawer, 20, "کشو"),
    },
    alternatives,
    complements,
    videoUrl: videoField(input.videoUrl),
    docs: docsField(input.docs),
    seoTitle: text(input.seoTitle, 70, "عنوان سئو"),
    seoDescription: text(input.seoDescription, 170, "توضیح سئو"),
  };
}

export const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const actorName = (a?: ProductActor) => (a ? a.name || a.phone : "");

export function priceEntry(f: Pick<ProductT, "price" | "wholesalePrice" | "costPrice">, by: string, approvedBy = "") {
  return {
    at: new Date(),
    by,
    price: f.price,
    wholesalePrice: f.wholesalePrice,
    costPrice: f.costPrice,
    approvedBy,
  };
}

export async function createProduct(input: unknown, actor?: ProductActor): Promise<ProductT> {
  await ready();
  const f = await sanitizeProduct(input, "create");
  /* id از کد ساخته می‌شود ولی به آن بسته نیست: اگر کدی بعداً عوض شد، کد قدیمی دوباره قابل استفاده است */
  const id = await uniqueId(Product as unknown as Model<{ id: string }>, slugify(f.sku), "p");
  const verify = canVerifyCompat(actor) && asInput(input).verifyCompat === true;
  const hasPrice = f.price !== null || f.wholesalePrice !== null || f.costPrice !== null;
  const doc = await Product.create({
    ...f,
    id,
    sort: f.sort ?? (await nextSort(Product as never)),
    reserved: 0,
    compatStatus: verify ? "verified" : "draft",
    compatVerifiedBy: verify ? actorName(actor) : "",
    compatVerifiedAt: verify ? new Date() : null,
    priceHistory: hasPrice ? [priceEntry(f, actorName(actor))] : [],
  });
  if (f.stock) {
    await StockMove.create({
      at: new Date(),
      productId: id,
      sku: f.sku,
      name: f.name,
      type: "in",
      delta: f.stock,
      before: 0,
      after: f.stock,
      by: actorName(actor),
      note: "موجودی اولیه",
      ref: "",
    });
  }
  invalidateStoreCache();
  return toProduct(doc);
}

export async function getProduct(id: string): Promise<ProductT> {
  await ready();
  const doc = await Product.findOne({ id }).lean();
  if (!doc) throw new AdminError("محصول پیدا نشد", 404);
  return toProduct(doc);
}

export interface UpdateOptions {
  /** برای تغییر قیمتی که از صف تأیید می‌آید: چه کسی پیشنهاد داد */
  requestedBy?: string;
}

/**
 * ویرایش مستقیم (بدون صف تأیید): ورودی روی مقدار فعلی ادغام می‌شود؛ id عوض نمی‌شود.
 * تغییر قیمت در تاریخچه می‌نشیند؛ تغییر سازگاری توسط غیرکارشناس، وضعیت را «در انتظار تأیید» می‌کند.
 */
export async function updateProduct(id: string, input: unknown, actor?: ProductActor, opts: UpdateOptions = {}): Promise<ProductT> {
  await ready();
  const currentDoc = await Product.findOne({ id }).lean();
  if (!currentDoc) throw new AdminError("محصول پیدا نشد", 404);
  const current = toProduct(currentDoc);
  const raw = asInput(input);
  const f = await sanitizeProduct({ ...current, ...raw }, "update", id);
  const { stock, ...rest } = f;
  const set: Record<string, unknown> = { ...rest };
  const update: Record<string, unknown> = { $set: set };

  if (raw.verifyCompat === true) {
    if (!canVerifyCompat(actor)) throw new AdminError("تأیید سازگاری فقط با کارشناس فنی یا مدیر است", 403);
    Object.assign(set, {
      compatStatus: "verified",
      compatVerifiedBy: actorName(actor),
      compatVerifiedAt: new Date(),
    });
  } else if (COMPAT_FIELDS.some((k) => !sameJson(current[k], f[k])) && !canVerifyCompat(actor)) {
    Object.assign(set, {
      compatStatus: "draft",
      compatVerifiedBy: "",
      compatVerifiedAt: null,
    });
  }

  const priceChanged = (["price", "wholesalePrice", "costPrice"] as const).some((k) => current[k] !== f[k]);
  if (priceChanged) {
    const entry = opts.requestedBy ? priceEntry(f, opts.requestedBy, actorName(actor)) : priceEntry(f, actorName(actor));
    update.$push = {
      priceHistory: { $each: [entry], $position: 0, $slice: 50 },
    };
  }

  let stockMove: { delta: number; before: number } | null = null;
  if (stock !== current.stock) {
    if (stock === null || current.stock === null) {
      set.stock = stock;
      if (stock === null) set.reserved = 0;
    } else {
      update.$inc = { stock: stock - current.stock };
      stockMove = { delta: stock - current.stock, before: current.stock };
    }
  }

  const doc = await Product.findOneAndUpdate({ id }, update, {
    returnDocument: "after",
  });
  if (stockMove) {
    await StockMove.create({
      at: new Date(),
      productId: id,
      sku: f.sku,
      name: f.name,
      type: "adjust",
      delta: stockMove.delta,
      before: stockMove.before,
      after: stockMove.before + stockMove.delta,
      by: actorName(actor),
      note: "ویرایش محصول",
      ref: "",
    });
  }
  await deleteRemovedMedia(current.images || [], f.images);
  await deleteRemovedMedia(
    (current.docs || []).map((d) => d.url),
    f.docs.map((d) => d.url)
  );
  invalidateStoreCache();
  return toProduct(doc);
}

export async function deleteProduct(id: string): Promise<void> {
  await ready();
  const current = await Product.findOne({ id }).lean();
  if (!current) throw new AdminError("محصول پیدا نشد", 404);
  if ((current.reserved || 0) > 0) throw new AdminError("این محصول در سفارش‌های ارسال‌نشده رزرو است؛ اول آن سفارش‌ها را تعیین تکلیف کنید", 409);
  await Product.deleteOne({ id });
  /* از فهرست جایگزین/مکمل بقیه هم پاک شود */
  await Product.updateMany({ $or: [{ alternatives: id }, { complements: id }] }, { $pull: { alternatives: id, complements: id } });
  await deleteRemovedMedia(current.images || [], []);
  await deleteRemovedMedia(
    (current.docs || []).map((d) => d.url),
    []
  );
  invalidateStoreCache();
}

/** فیلدهای انبار؛ تغییرشان از فرم محصول اجازه‌ی «انبار» می‌خواهد */
export const INVENTORY_FIELDS = ["stock", "minStock", "incoming", "incomingEta", "location"] as const;

export interface EditResult {
  product: ProductT;
  /** تغییر قیمتی که به صف تأیید مدیر رفت */
  pending: ChangeRequestT | null;
}

/**
 * ویرایش از پنل با قواعد نقش: فیلد عادی «محصولات»، فیلد انبار «انبار» و قیمت «قیمت» می‌خواهد؛
 * قیمتِ پیشنهادیِ غیرمدیر به صف تأیید می‌رود و بقیه‌ی تغییرات همان لحظه ثبت می‌شود.
 */
export async function editProduct(actor: ProductActor, id: string, body: unknown): Promise<EditResult> {
  const current = await getProduct(id);
  const input = { ...asInput(body) };
  const role = actor.role as StaffRole;
  /* مقایسه بعد از یکدست‌سازی، تا «۱۲۰٬۰۰۰» و 120000 تغییر حساب نشوند؛ کل پیشنهاد همین‌جا سنجیده می‌شود */
  const f = (await sanitizeProduct({ ...current, ...input }, "update", id)) as unknown as Input;
  const cur = current as unknown as Input;
  const changed = Object.keys(f).filter((k) => k in input && !sameJson(cur[k], f[k]));
  const priceKeys = changed.filter((k) => (PRICE_FIELDS as readonly string[]).includes(k));
  const invKeys = changed.filter((k) => (INVENTORY_FIELDS as readonly string[]).includes(k));
  const otherKeys = changed.filter((k) => !priceKeys.includes(k) && !invKeys.includes(k));
  if (otherKeys.length && !canMutate(role, "products")) throw new AdminError("اجازه‌ی ویرایش مشخصات محصول را ندارید", 403);
  if (invKeys.length && !canMutate(role, "inventory")) throw new AdminError("اجازه‌ی تغییر موجودی و انبار را ندارید", 403);
  if (priceKeys.length && !canMutate(role, "products.price")) throw new AdminError("اجازه‌ی تغییر قیمت را ندارید", 403);
  if (input.verifyCompat === true && !canVerifyCompat(actor)) throw new AdminError("تأیید سازگاری فقط با کارشناس فنی یا مدیر است", 403);

  let pending: ChangeRequestT | null = null;
  if (priceKeys.length && needsApproval(role)) {
    pending = await requestPriceChange(actor, current, Object.fromEntries(priceKeys.map((k) => [k, f[k]])));
    for (const k of priceKeys) delete input[k];
  }
  const apply = Object.keys(input).some((k) => (k === "verifyCompat" && input[k] === true) || (changed.includes(k) && !(pending && priceKeys.includes(k))));
  const product = apply ? await updateProduct(id, input, actor) : current;
  return { product, pending };
}

/** حذف از پنل: غیرمدیر فقط درخواست حذف می‌دهد */
export async function removeProduct(actor: ProductActor, id: string): Promise<{ ok: true; pending: ChangeRequestT | null }> {
  const current = await getProduct(id);
  if (needsApproval(actor.role as StaffRole)) return { ok: true, pending: await requestDelete(actor, current) };
  await deleteProduct(id);
  return { ok: true, pending: null };
}

export interface ProductQuery {
  q?: string;
  category?: string;
  brand?: string;
  machine?: string;
  available?: "yes" | "no";
  featured?: boolean;
  /** وضعیت موجودی قابل فروش (فقط محصولات کنترل‌شده): کم، تمام، کافی */
  stock?: "low" | "out" | "in";
  compat?: "draft" | "verified";
  country?: string;
  page?: number;
  pageSize?: number;
}

/** شرط Mongo برای موجودی قابل فروش = stock − reserved */
export function stockFilter(state: "low" | "out" | "in"): Record<string, unknown> {
  const sellable = { $subtract: ["$stock", { $ifNull: ["$reserved", 0] }] };
  if (state === "out")
    return {
      $or: [{ available: false }, { stock: { $ne: null }, $expr: { $lte: [sellable, 0] } }],
    };
  if (state === "low")
    return {
      available: true,
      stock: { $ne: null },
      $expr: {
        $and: [{ $gt: [sellable, 0] }, { $lte: [sellable, { $ifNull: ["$minStock", 0] }] }],
      },
    };
  return {
    available: true,
    $or: [{ stock: null }, { $expr: { $gt: [sellable, { $ifNull: ["$minStock", 0] }] } }],
  };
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
  if (query.compat === "verified") filter.compatStatus = "verified";
  if (query.compat === "draft") filter.compatStatus = { $ne: "verified" };
  if (query.country) filter.country = query.country;
  const and: Record<string, unknown>[] = [];
  if (query.stock) and.push(stockFilter(query.stock));

  const q = toEnDigits(normalizeFaText(query.q || ""));
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    const machineIds = (await Machine.find({ model: re }).select("id").lean()).map((m) => m.id);
    and.push({
      $or: [{ name: re }, { sku: re }, { partNumber: re }, { "variants.sku": re }, ...(machineIds.length ? [{ compatibleMachines: { $in: machineIds } }] : [])],
    });
  }
  if (and.length) filter.$and = and;

  const [docs, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Product.countDocuments(filter),
  ]);
  return { items: docs.map((d) => toProduct(d)), total, page, pageSize };
}

export { fa };

export interface ProductLink {
  id: string;
  name: string;
  sku: string;
}

/** نام و کد محصولات جایگزین/مکمل، برای نمایش در فرم */
export async function productLinks(ids: string[]): Promise<ProductLink[]> {
  if (!ids.length) return [];
  await ready();
  const docs = await Product.find({ id: { $in: ids } }).select("id name sku").lean();
  return docs.map((d) => ({ id: d.id, name: d.name, sku: d.sku }));
}
