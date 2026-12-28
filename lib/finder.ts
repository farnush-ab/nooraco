/* قطعه‌یاب (سند ۳.۰، بخش ۴): برند چرخ ← مدل ← نوع قطعه. فقط سازگاری تأییدشده‌ی کارشناس فنی حساب می‌شود؛
   برند قطعه ربطی به برند چرخ ندارد. فقط سمت سرور. */
import { getCatalogMeta } from "@/lib/catalog-server";
import type { Category, Machine, MachineBrand, Product as ProductT } from "@/lib/catalog-types";
import { toEnDigits } from "@/lib/phone";
import { escapeRegex, normalizeFaText } from "@/lib/text";
import { Product } from "@/models/Product";
import { ready } from "@/lib/admin/common";
import { toProduct, toPublicProduct, type PublicView } from "@/lib/product-shape";

export interface FinderQuery {
  brand?: string;
  model?: string;
  /** id دسته؛ «all» = همه‌ی قطعات این مدل */
  type?: string;
  /** جستجوی سریع کد مدل */
  q?: string;
}

export interface FinderBrand extends MachineBrand {
  models: number;
  parts: number;
}
export interface FinderModel extends Machine {
  parts: number;
  brandName: string;
}
export interface FinderType {
  category: Category;
  count: number;
}

export interface FinderState {
  brands: FinderBrand[];
  brand: MachineBrand | null;
  models: FinderModel[];
  machine: FinderModel | null;
  types: FinderType[];
  type: Category | "all" | null;
  products: ProductT[];
  /** نتیجه‌ی جستجوی کد مدل */
  matches: FinderModel[];
  q: string;
}

const VERIFIED = { compatStatus: "verified" } as const;

export async function getFinder(query: FinderQuery, view: PublicView = { wholesale: false }): Promise<FinderState> {
  await ready();
  const meta = await getCatalogMeta();
  const brandName = new Map(meta.machineBrands.map((b) => [b.id, b.name]));

  /* تعداد قطعه‌ی تأییدشده برای هر مدل */
  const perMachine = await Product.aggregate<{ _id: string; n: number }>([
    { $match: VERIFIED },
    { $unwind: "$compatibleMachines" },
    { $group: { _id: "$compatibleMachines", n: { $sum: 1 } } },
  ]);
  const partsOf = new Map(perMachine.map((r) => [r._id, r.n]));
  const asModel = (m: Machine): FinderModel => ({ ...m, parts: partsOf.get(m.id) || 0, brandName: brandName.get(m.brand) || "" });
  const byModel = (a: FinderModel, b: FinderModel) => b.parts - a.parts || a.model.localeCompare(b.model);

  const brands: FinderBrand[] = meta.machineBrands
    .map((b) => {
      const ms = meta.machines.filter((m) => m.brand === b.id);
      return { ...b, models: ms.length, parts: ms.reduce((s, m) => s + (partsOf.get(m.id) || 0), 0) };
    })
    .filter((b) => b.models > 0)
    .sort((a, b) => b.parts - a.parts || a.sort - b.sort);

  const q = toEnDigits(normalizeFaText(query.q || "")).trim().slice(0, 40);
  const matches = q
    ? meta.machines
        .filter((m) => new RegExp(escapeRegex(q).replace(/[-\s]+/g, "[-\\s]*"), "i").test(`${brandName.get(m.brand) || ""} ${m.model}`))
        .map(asModel)
        .sort(byModel)
        .slice(0, 20)
    : [];

  const machineRaw = query.model ? meta.machines.find((m) => m.id === query.model) || null : null;
  const brand = meta.machineBrands.find((b) => b.id === (machineRaw?.brand || query.brand)) || null;
  const models = brand ? meta.machines.filter((m) => m.brand === brand.id).map(asModel).sort(byModel) : [];
  const machine = machineRaw && brand ? asModel(machineRaw) : null;

  let types: FinderType[] = [];
  let type: FinderState["type"] = null;
  let products: ProductT[] = [];
  if (machine) {
    const base = { ...VERIFIED, compatibleMachines: machine.id };
    const counts = await Product.aggregate<{ _id: string; n: number }>([{ $match: base }, { $group: { _id: "$category", n: { $sum: 1 } } }]);
    types = counts
      .map((c) => ({ category: meta.categories.find((x) => x.id === c._id), count: c.n }))
      .filter((t): t is FinderType => !!t.category)
      .sort((a, b) => b.count - a.count || a.category.sort - b.category.sort);
    type = query.type === "all" ? "all" : types.find((t) => t.category.id === query.type)?.category || null;
    /* یک نوع فقط → مستقیم نتیجه؛ قدمی که انتخابی ندارد پرسیده نمی‌شود */
    if (!type && types.length === 1) type = types[0].category;
    if (type) {
      const filter = type === "all" ? base : { ...base, category: type.id };
      const docs = await Product.find(filter).sort({ available: -1, featured: -1, sort: 1 }).limit(120).lean();
      products = docs.map((d) => toPublicProduct(toProduct(d), view));
    }
  }
  return { brands, brand, models, machine, types, type, products, matches, q };
}
