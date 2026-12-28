/* فروشگاه مشتری: فهرست با جستجو/فیلتر/مرتب‌سازی و صفحه‌ی محصول. فقط سمت سرور. */
import { getCatalogMeta } from "@/lib/catalog-server";
import { MACHINE_TYPES, type Brand, type Category, type Machine, type MachineType, type Product as ProductT } from "@/lib/catalog-types";
import { toEnDigits } from "@/lib/phone";
import { escapeRegex, normalizeFaText } from "@/lib/text";
import { Machine as MachineModel } from "@/models/Machine";
import { Product } from "@/models/Product";
import { ready } from "@/lib/admin/common";
import { toProduct, toPublicProduct, type PublicView } from "@/lib/product-shape";

export const SHOP_SORTS = { new: "تازه‌ترین", price_asc: "ارزان‌ترین", price_desc: "گران‌ترین" } as const;
export type ShopSort = keyof typeof SHOP_SORTS;

export interface ShopQuery {
  q?: string;
  category?: string;
  brand?: string;
  machine?: string;
  type?: string;
  available?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface ShopPage {
  items: ProductT[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listShopProducts(query: ShopQuery, view: PublicView = { wholesale: false }): Promise<ShopPage> {
  await ready();
  const pageSize = Math.min(48, Math.max(1, Math.floor(Number(query.pageSize) || 24)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const meta = await getCatalogMeta();
  const filter: Record<string, unknown> = {};
  if (query.category) {
    const children = meta.categories.filter((c) => c.parent === query.category).map((c) => c.id);
    filter.category = { $in: [query.category, ...children] };
  }
  if (query.brand) filter.brand = query.brand;
  /* سازگاری فقط وقتی کارشناس فنی تأییدش کرده روی سایت حساب می‌شود */
  if (query.machine) Object.assign(filter, { compatibleMachines: query.machine, compatStatus: "verified" });
  if (query.type && MACHINE_TYPES.includes(query.type as MachineType)) filter.machineTypes = query.type;
  if (query.available) filter.available = true;
  const q = toEnDigits(normalizeFaText(query.q || "")).slice(0, 60);
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    const machineIds = (await MachineModel.find({ model: re }).select("id").lean()).map((m) => m.id);
    filter.$or = [
      { name: re },
      { sku: re },
      { partNumber: re },
      { "variants.sku": re },
      ...(machineIds.length ? [{ compatibleMachines: { $in: machineIds }, compatStatus: "verified" }] : []),
    ];
  }
  /* قیمت روی تماس (null) همیشه آخر */
  const sort: Record<string, 1 | -1> =
    query.sort === "price_asc" ? { _p: 1, _id: -1 } : query.sort === "price_desc" ? { _p: -1, _id: -1 } : { available: -1, createdAt: -1, _id: -1 };
  const priceKey = query.sort === "price_desc" ? -1 : 1e15;
  const [docs, total] = await Promise.all([
    Product.aggregate([
      { $match: filter },
      { $addFields: { _p: { $ifNull: ["$price", priceKey] } } },
      { $sort: sort },
      { $skip: (page - 1) * pageSize },
      { $limit: pageSize },
      { $project: { _p: 0 } },
    ]),
    Product.countDocuments(filter),
  ]);
  return { items: docs.map((d) => toPublicProduct(toProduct(d), view)), total, page, pageSize };
}

export interface ShopProduct {
  product: ProductT;
  brand: Brand | null;
  category: Category | null;
  parentCategory: Category | null;
  machines: Machine[];
  related: ProductT[];
  /** قطعات جایگزین و مکمل تأییدشده */
  alternatives: ProductT[];
  complements: ProductT[];
  /** این کالا قیمت عمده دارد (برای دعوت مشتری عادی به حساب عمده؛ خود قیمت پنهان است) */
  wholesaleOffered: boolean;
}

export async function getShopProduct(id: string, view: PublicView = { wholesale: false }): Promise<ShopProduct | null> {
  await ready();
  const doc = await Product.findOne({ id: String(id || "") }).lean();
  if (!doc) return null;
  const full = toProduct(doc);
  const product = toPublicProduct(full, view);
  const linkedIds = [...product.alternatives, ...product.complements];
  const linked = linkedIds.length ? (await Product.find({ id: { $in: linkedIds } }).lean()).map((d) => toPublicProduct(toProduct(d), view)) : [];
  const pick = (ids: string[]) => ids.map((i) => linked.find((p) => p.id === i)).filter((p): p is ProductT => !!p);
  const meta = await getCatalogMeta();
  const category = meta.categories.find((c) => c.id === product.category) || null;
  const relatedDocs = await Product.find({ category: product.category, id: { $ne: product.id }, available: true }).sort({ featured: -1, sort: 1 }).limit(4).lean();
  return {
    product,
    brand: meta.brands.find((b) => b.id === product.brand) || null,
    category,
    parentCategory: category?.parent ? meta.categories.find((c) => c.id === category.parent) || null : null,
    machines: meta.machines.filter((m) => product.compatibleMachines.includes(m.id)),
    related: relatedDocs.filter((d) => !linkedIds.includes(d.id)).map((d) => toPublicProduct(toProduct(d), view)),
    alternatives: pick(product.alternatives),
    complements: pick(product.complements),
    wholesaleOffered: full.wholesalePrice !== null || full.tiers.length > 0,
  };
}
