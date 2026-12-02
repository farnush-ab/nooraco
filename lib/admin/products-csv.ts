/* ورود/خروج گروهی محصولات با CSV (برای اکسل). ورود «همه یا هیچ»: اول همه‌ی سطرها سنجیده می‌شوند. */
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { parseCsv, toCsv } from "@/lib/csv";
import { normalizeFaText, normalizeSku } from "@/lib/text";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL, type MachineType, type Product as ProductT } from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { Product } from "@/models/Product";
import { clean, nextSort, ready } from "./common";
import { sanitizeProduct, type ProductFields } from "./products";

export const PRODUCT_CSV_COLUMNS = [
  "sku",
  "name",
  "category",
  "brand",
  "price",
  "oldPrice",
  "unitLabel",
  "available",
  "machineTypes",
  "compatibleMachines",
  "genuine",
  "warranty",
  "featured",
  "badge",
  "desc",
  "specs",
] as const;
type Column = (typeof PRODUCT_CSV_COLUMNS)[number];

export const CSV_MAX_ROWS = 5000;
export const CSV_MAX_BYTES = 5 * 1024 * 1024;

export interface CsvImportResult {
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

const yes = (b: boolean) => (b ? "بله" : "خیر");

export async function exportProductsCsv(): Promise<string> {
  await ready();
  const [products, machines, brands] = await Promise.all([
    Product.find().sort({ sort: 1, createdAt: 1 }).lean(),
    Machine.find().lean(),
    Brand.find().lean(),
  ]);
  const brandName = new Map(brands.map((b) => [b.id, b.name]));
  const machineName = new Map(machines.map((m) => [m.id, `${brandName.get(m.brand) || m.brand} ${m.model}`]));
  const rows = products.map((p) => [
    p.sku,
    p.name,
    p.category,
    p.brand,
    p.price === null ? "" : String(p.price),
    p.oldPrice === null ? "" : String(p.oldPrice),
    p.unitLabel,
    yes(p.available),
    p.machineTypes.join("|"),
    p.compatibleMachines.map((id) => machineName.get(id) || id).join("|"),
    yes(p.genuine),
    p.warranty,
    yes(p.featured),
    p.badge,
    p.desc,
    p.specs.map((s) => `${s.key}:${s.value}`).join("|"),
  ]);
  return toCsv([[...PRODUCT_CSV_COLUMNS], ...rows]);
}

export function productsCsvTemplate(): string {
  return toCsv([
    [...PRODUCT_CSV_COLUMNS],
    ["SAMPLE-001", "سوزن نمونه", "needles", "PIN", "250000", "", "بسته‌ی ۱۰ عددی", "بله", "راسته‌دوز", "", "بله", "", "خیر", "", "توضیح کوتاه", "جنس:فولاد|سایز:۹۰"],
  ]);
}

function parseBool(v: string, fallback: boolean): boolean {
  const s = v.trim().toLowerCase();
  if (!s) return fallback;
  if (["1", "بله", "true", "yes", "y", "آره"].includes(s)) return true;
  if (["0", "خیر", "false", "no", "n", "نه"].includes(s)) return false;
  throw new AdminError(`مقدار «${v}» باید بله یا خیر باشد`, 400);
}

const listCell = (v: string) => v.split("|").map((x) => x.trim()).filter(Boolean);

export async function importProductsCsv(text: string): Promise<CsvImportResult> {
  await ready();
  if (Buffer.byteLength(text, "utf8") > CSV_MAX_BYTES) return { created: 0, updated: 0, errors: [{ row: 0, message: "حجم فایل حداکثر ۵ مگابایت است" }] };
  const rows = parseCsv(text);
  const header = (rows[0] || []).map((h) => h.trim());
  const col = new Map(header.map((h, i) => [h, i]));
  if (!col.has("sku") || !col.has("name") || !col.has("category")) {
    return { created: 0, updated: 0, errors: [{ row: 1, message: "سطر اول باید سربرگ قالب باشد (دست‌کم ستون‌های sku، name و category)" }] };
  }
  if (rows.length - 1 > CSV_MAX_ROWS) return { created: 0, updated: 0, errors: [{ row: 0, message: "حداکثر ۵۰۰۰ سطر در هر فایل" }] };

  const [categories, brands, machines, existing] = await Promise.all([
    Category.find().lean(),
    Brand.find().lean(),
    Machine.find().lean(),
    Product.find().lean(),
  ]);
  const norm = (s: string) => normalizeFaText(s).toLowerCase();
  const catBy = new Map<string, string>();
  categories.forEach((c) => {
    catBy.set(norm(c.id), c.id);
    catBy.set(norm(c.name), c.id);
  });
  const brandBy = new Map<string, string>();
  brands.forEach((b) => {
    brandBy.set(norm(b.id), b.id);
    brandBy.set(norm(b.name), b.id);
  });
  const brandNameById = new Map(brands.map((b) => [b.id, b.name]));
  const machineBy = new Map<string, string>();
  machines.forEach((m) => {
    machineBy.set(norm(m.id), m.id);
    machineBy.set(norm(`${brandNameById.get(m.brand) || m.brand} ${m.model}`), m.id);
  });
  const typeBy = new Map<string, MachineType>();
  MACHINE_TYPES.forEach((t) => {
    typeBy.set(t, t);
    typeBy.set(norm(MACHINE_TYPE_LABEL[t]), t);
  });
  const bySku = new Map(existing.map((p) => [p.sku, clean<ProductT>(p)]));

  const errors: CsvImportResult["errors"] = [];
  const plan: { id?: string; fields: ProductFields }[] = [];
  const seen = new Set<string>();

  for (let r = 1; r < rows.length; r++) {
    const excelRow = r + 1;
    const cell = (c: Column) => (col.has(c) ? (rows[r][col.get(c)!] ?? "") : "");
    const has = (c: Column) => col.has(c);
    try {
      const sku = normalizeSku(cell("sku"));
      if (seen.has(sku)) throw new AdminError("کد قطعه در همین فایل تکراری است", 400);
      seen.add(sku);
      const current = bySku.get(sku);

      const category = cell("category").trim();
      const categoryId = category ? catBy.get(norm(category)) : undefined;
      if (category && !categoryId) throw new AdminError(`دسته‌بندی پیدا نشد: ${category}`, 400);
      const brand = cell("brand").trim();
      const brandId = brand ? brandBy.get(norm(brand)) : "";
      if (brand && !brandId) throw new AdminError(`برند پیدا نشد: ${brand}`, 400);
      const types = listCell(cell("machineTypes")).map((t) => {
        const k = typeBy.get(norm(t));
        if (!k) throw new AdminError(`نوع چرخ نامعتبر: ${t}`, 400);
        return k;
      });
      const compatible = listCell(cell("compatibleMachines")).map((m) => {
        const id = machineBy.get(norm(m));
        if (!id) throw new AdminError(`مدل چرخ پیدا نشد: ${m}`, 400);
        return id;
      });
      const specs = listCell(cell("specs")).map((s) => {
        const i = s.indexOf(":");
        return i < 0 ? { key: s, value: "" } : { key: s.slice(0, i), value: s.slice(i + 1) };
      });

      /* گونه‌ها و عکس‌ها در CSV نیستند و در به‌روزرسانی دست نمی‌خورند */
      const input = {
        ...(current || {}),
        sku,
        name: cell("name"),
        category: categoryId || "",
        brand: has("brand") ? brandId : current?.brand ?? "",
        price: has("price") ? cell("price") : current?.price ?? null,
        oldPrice: has("oldPrice") ? cell("oldPrice") : current?.oldPrice ?? null,
        unitLabel: has("unitLabel") ? cell("unitLabel") : current?.unitLabel,
        available: parseBool(cell("available"), current?.available ?? true),
        machineTypes: has("machineTypes") ? types : current?.machineTypes ?? [],
        compatibleMachines: has("compatibleMachines") ? compatible : current?.compatibleMachines ?? [],
        genuine: parseBool(cell("genuine"), current?.genuine ?? true),
        warranty: has("warranty") ? cell("warranty") : current?.warranty ?? "",
        featured: parseBool(cell("featured"), current?.featured ?? false),
        badge: has("badge") ? cell("badge") : current?.badge ?? "",
        desc: has("desc") ? cell("desc") : current?.desc ?? "",
        specs: has("specs") ? specs : current?.specs ?? [],
        variants: current?.variants ?? [],
        images: current?.images ?? [],
      };
      const fields = await sanitizeProduct(input, current ? "update" : "create", current?.id);
      plan.push({ id: current?.id, fields });
    } catch (err) {
      errors.push({ row: excelRow, message: err instanceof Error ? err.message : "سطر نامعتبر" });
    }
  }

  if (errors.length) return { created: 0, updated: 0, errors };

  let created = 0;
  let updated = 0;
  let sort = await nextSort(Product as never);
  for (const p of plan) {
    if (p.id) {
      await Product.updateOne({ id: p.id }, { $set: p.fields });
      updated++;
    } else {
      await Product.create({ ...p.fields, id: p.fields.sku.toLowerCase(), sort: p.fields.sort ?? sort++ });
      created++;
    }
  }
  invalidateStoreCache();
  return { created, updated, errors: [] };
}
