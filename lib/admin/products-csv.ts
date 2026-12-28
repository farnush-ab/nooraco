/* ورود/خروج گروهی محصولات با CSV (برای اکسل). ورود «همه یا هیچ»: اول همه‌ی سطرها سنجیده می‌شوند. */
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { parseCsv, toCsv } from "@/lib/csv";
import { normalizeFaText, normalizeSku, slugify } from "@/lib/text";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL, type MachineType, type Product as ProductT } from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { MachineBrand } from "@/models/MachineBrand";
import { Product } from "@/models/Product";
import { clean, nextSort, ready } from "./common";
import { sanitizeProduct, type ProductFields, type ProductLookup } from "./products";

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

export const CSV_MAX_ROWS = 20000;
export const CSV_MAX_BYTES = 15 * 1024 * 1024;

export interface CsvImportResult {
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

const yes = (b: boolean) => (b ? "بله" : "خیر");

/* سلولی که با = + - @ شروع شود را اکسل فرمول اجرا می‌کند؛ با «'» خنثی می‌شود و موقع ورود برداشته می‌شود */
const FORMULA_START = /^[=+\-@\t\r]/;
const safeCell = (v: string) => (FORMULA_START.test(v) ? `'${v}` : v);
const unsafeCell = (v: string) => (v.startsWith("'") && FORMULA_START.test(v.slice(1)) ? v.slice(1) : v);

export async function exportProductsCsv(): Promise<string> {
  await ready();
  const [products, machines, brands, machineBrands] = await Promise.all([
    Product.find().sort({ sort: 1, createdAt: 1 }).lean(),
    Machine.find().lean(),
    Brand.find().lean(),
    MachineBrand.find().lean(),
  ]);
  const brandName = new Map(brands.map((b) => [b.id, b.name]));
  const machineBrandName = new Map(machineBrands.map((b) => [b.id, b.name]));
  const machineName = new Map(machines.map((m) => [m.id, `${machineBrandName.get(m.brand) || m.brand} ${m.model}`]));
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
  return toCsv([[...PRODUCT_CSV_COLUMNS], ...rows.map((r) => r.map(safeCell))]);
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
  const fail = (message: string, row = 0): CsvImportResult => ({ created: 0, updated: 0, errors: [{ row, message }] });
  if (Buffer.byteLength(text, "utf8") > CSV_MAX_BYTES) return fail("حجم فایل حداکثر ۱۵ مگابایت است");
  /* اکسلِ ویندوز با «CSV (Comma delimited)» فارسی را در کدپیج ویندوز ذخیره می‌کند؛ این‌جا به «����» تبدیل می‌شود */
  if (text.includes("\uFFFD")) return fail("فایل باید با «CSV UTF-8» ذخیره شده باشد (در اکسل: Save As ← CSV UTF-8)؛ وگرنه نوشته‌های فارسی خراب می‌شوند");
  const rows = parseCsv(text);
  const header = (rows[0] || []).map((h) => h.trim());
  const col = new Map(header.map((h, i) => [h, i]));
  if (!col.has("sku") || !col.has("name") || !col.has("category")) {
    return fail("سطر اول باید سربرگ قالب باشد (دست‌کم ستون‌های sku، name و category)", 1);
  }
  if (rows.length - 1 > CSV_MAX_ROWS) return fail(`حداکثر ${CSV_MAX_ROWS.toLocaleString("fa-IR")} سطر در هر فایل`);

  const [categories, brands, machines, existing] = await Promise.all([
    Category.find().lean(),
    Brand.find().lean(),
    Machine.find().lean(),
    Product.find().lean(),
  ]);
  const norm = (s: string) => normalizeFaText(s).toLowerCase();

  /* نام → idها (نام تکراری = مبهم)؛ id → خودش */
  const catByName = new Map<string, string[]>();
  categories.forEach((c) => catByName.set(norm(c.name), [...(catByName.get(norm(c.name)) || []), c.id]));
  const catIds = new Set(categories.map((c) => c.id));
  const brandBy = new Map<string, string>();
  brands.forEach((b) => {
    brandBy.set(norm(b.id), b.id);
    brandBy.set(norm(b.name), b.id);
  });
  const brandNameById = new Map(brands.map((b) => [b.id, b.name]));
  const machineBrandNameById = new Map((await MachineBrand.find().lean()).map((b) => [b.id, b.name]));
  const machineBy = new Map<string, string>();
  machines.forEach((m) => {
    machineBy.set(norm(m.id), m.id);
    machineBy.set(norm(`${machineBrandNameById.get(m.brand) || m.brand} ${m.model}`), m.id);
  });
  const machineIds = new Set(machines.map((m) => m.id));
  const typeBy = new Map<string, MachineType>();
  MACHINE_TYPES.forEach((t) => {
    typeBy.set(t, t);
    typeBy.set(norm(MACHINE_TYPE_LABEL[t]), t);
  });

  /* همه‌ی کدهای موجود (محصول و گونه) → id صاحبشان؛ برای سنجش درون‌حافظه‌ای */
  const skuOwner = new Map<string, string>();
  existing.forEach((p) => {
    skuOwner.set(p.sku, p.id);
    p.variants?.forEach((v) => v.sku && skuOwner.set(v.sku, p.id));
  });
  const bySku = new Map(existing.map((p) => [p.sku, clean<ProductT>(p)]));
  const usedIds = new Set(existing.map((p) => p.id));
  const lookup: ProductLookup = {
    categoryExists: (id) => catIds.has(id),
    brandExists: (id) => brandNameById.has(id),
    missingMachine: (ids) => ids.find((id) => !machineIds.has(id)),
    skuOwner: (sku) => skuOwner.get(sku),
  };

  const errors: CsvImportResult["errors"] = [];
  const plan: { id?: string; fields: ProductFields }[] = [];
  const seen = new Set<string>();

  for (let r = 1; r < rows.length; r++) {
    const excelRow = r + 1;
    const cell = (c: Column) => (col.has(c) ? unsafeCell(rows[r][col.get(c)!] ?? "") : "");
    const has = (c: Column) => col.has(c);
    try {
      const sku = normalizeSku(cell("sku"));
      if (seen.has(sku)) throw new AdminError("کد قطعه در همین فایل تکراری است", 400);
      seen.add(sku);
      const current = bySku.get(sku);

      const category = cell("category").trim();
      let categoryId = "";
      if (category) {
        if (catIds.has(category)) categoryId = category;
        else {
          const matches = catByName.get(norm(category)) || [];
          if (matches.length > 1) {
            throw new AdminError(`نام دسته‌ی «${category}» به چند دسته می‌خورد؛ به‌جای نام، شناسه‌ی دسته را بنویسید (${matches.join("، ")})`, 400);
          }
          categoryId = matches[0] || "";
        }
        if (!categoryId) throw new AdminError(`دسته‌بندی پیدا نشد: ${category}`, 400);
      }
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
        category: categoryId,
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
      const fields = await sanitizeProduct(input, current ? "update" : "create", current?.id, lookup);
      plan.push({ id: current?.id, fields });
    } catch (err) {
      errors.push({ row: excelRow, message: err instanceof Error ? err.message : "سطر نامعتبر" });
    }
  }

  if (errors.length) return { created: 0, updated: 0, errors };

  /* idهای تازه در حافظه یکتا می‌شوند (به کد بسته نیستند؛ کدی که عوض شده id قدیمی‌اش را نگه می‌دارد) */
  let sort = await nextSort(Product as never);
  const ops = plan.map((p) => {
    if (p.id) return { updateOne: { filter: { id: p.id }, update: { $set: p.fields } } };
    const root = slugify(p.fields.sku) || `p-${usedIds.size}`;
    let id = root;
    for (let i = 2; usedIds.has(id); i++) id = `${root}-${i}`;
    usedIds.add(id);
    return { insertOne: { document: { ...p.fields, id, sort: p.fields.sort ?? sort++ } } };
  });
  try {
    if (ops.length) await Product.bulkWrite(ops as never[], { ordered: true });
  } catch (err) {
    /* برخورد هم‌زمان با ویرایشی از فرم (E11000) یا قطع دیتابیس وسط کار */
    console.error("[csv-import]", err);
    invalidateStoreCache();
    return fail("ذخیره‌ی فایل کامل نشد (احتمالاً هم‌زمان محصولی از فرم ثبت شد)؛ دوباره فایل را بفرستید — سطرهای ثبت‌شده به‌روز می‌شوند، تکراری ساخته نمی‌شوند");
  }
  invalidateStoreCache();
  const created = plan.filter((p) => !p.id).length;
  return { created, updated: plan.length - created, errors: [] };
}
