/* ورود/خروج گروهی محصولات با اکسل (xlsx) یا CSV. ورود «همه یا هیچ»: اول همه‌ی سطرها سنجیده می‌شوند.
   قواعد نقش مثل فرم محصول: مشخصات «محصولات»، انبار «انبار» و قیمت «قیمت» می‌خواهد؛ قیمتِ غیرمدیر به صف تأیید می‌رود. */
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache } from "@/lib/catalog-server";
import { parseCsv, toCsv } from "@/lib/csv";
import { normalizeFaText, normalizeSku, slugify } from "@/lib/text";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL, type MachineType, type Product as ProductT } from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { MachineBrand } from "@/models/MachineBrand";
import { PRICE_FIELDS } from "@/lib/catalog-types";
import { canMutate, canSeeCost, needsApproval, type StaffRole } from "@/lib/roles";
import { Product } from "@/models/Product";
import { StockMove } from "@/models/StockMove";
import { requestPriceChange } from "./approvals";
import { clean, nextSort, ready } from "./common";
import {
  COMPAT_FIELDS,
  INVENTORY_FIELDS,
  canVerifyCompat,
  priceEntry,
  sameJson,
  sanitizeProduct,
  type ProductActor,
  type ProductFields,
  type ProductLookup,
} from "./products";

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
  "partNumber",
  "country",
  "wholesalePrice",
  "wholesaleMinQty",
  "costPrice",
  "stock",
  "minStock",
  "shelf",
  "level",
  "drawer",
  "seoTitle",
  "seoDescription",
  "videoUrl",
] as const;
type Column = (typeof PRODUCT_CSV_COLUMNS)[number];

/** ستون‌هایی که بعداً اضافه شدند: خانه‌ی خالی یعنی «دست نزن»، تا فایل‌های قدیمی چیزی را پاک نکنند */
const KEEP_IF_EMPTY = new Set<Column>(["partNumber", "country", "wholesalePrice", "wholesaleMinQty", "costPrice", "stock", "minStock", "shelf", "level", "drawer", "seoTitle", "seoDescription", "videoUrl"]);

export const COLUMN_LABEL: Record<Column, string> = {
  sku: "کد قطعه",
  name: "نام",
  category: "دسته",
  brand: "برند",
  price: "قیمت",
  oldPrice: "قیمت قبل",
  unitLabel: "واحد",
  available: "موجود برای فروش",
  machineTypes: "نوع چرخ",
  compatibleMachines: "مدل‌های سازگار",
  genuine: "اصل",
  warranty: "گارانتی",
  featured: "ویژه",
  badge: "برچسب",
  desc: "توضیح",
  specs: "مشخصات",
  partNumber: "پارت‌نامبر",
  country: "کشور سازنده",
  wholesalePrice: "قیمت عمده",
  wholesaleMinQty: "حداقل تعداد عمده",
  costPrice: "بهای تمام‌شده",
  stock: "موجودی",
  minStock: "حداقل موجودی",
  shelf: "قفسه",
  level: "طبقه",
  drawer: "کشو",
  seoTitle: "عنوان سئو",
  seoDescription: "توضیح سئو",
  videoUrl: "لینک ویدیو",
};

const COLUMN_HELP: Partial<Record<Column, string>> = {
  sku: "کلید هر سطر. کد موجود به‌روز می‌شود، کد تازه ساخته می‌شود.",
  category: "نام یا شناسه‌ی دسته.",
  brand: "نام یا شناسه‌ی برند؛ خالی یعنی بدون برند.",
  price: "تومان، بدون اعشار. خالی یعنی «تماس بگیرید». تغییر قیمت توسط غیرمدیر به صف تأیید می‌رود.",
  available: "بله یا خیر.",
  machineTypes: "چند مقدار را با | جدا کنید؛ مثلاً «راسته‌دوز|سردوز».",
  compatibleMachines: "نام کامل مدل، مثلاً «JACK A5-AMH»؛ چند مدل با |. تغییرش توسط غیرکارشناس، سازگاری را «در انتظار تأیید» می‌کند.",
  specs: "کلید:مقدار، با | جدا؛ مثلاً «جنس:فولاد|سایز:۹۰».",
  wholesalePrice: "خالی یعنی دست نزن.",
  costPrice: "فقط مدیر و حسابدار می‌بینند. خالی یعنی دست نزن.",
  stock: "عدد. خالی یعنی دست نزن. هر تغییر در تاریخچه‌ی انبار ثبت می‌شود.",
  minStock: "زیر این عدد هشدار «موجودی کم» می‌آید.",
};

const STRUCTURAL = ["variants", "images", "docs", "tiers", "alternatives", "complements"] as const;

export const CSV_MAX_ROWS = 20000;
export const CSV_MAX_BYTES = 15 * 1024 * 1024;

export interface CsvImportResult {
  created: number;
  updated: number;
  /** تغییر قیمت‌هایی که به صف تأیید مدیر رفت */
  pendingPrices: number;
  errors: { row: number; message: string }[];
}

const yes = (b: boolean) => (b ? "بله" : "خیر");

/* سلولی که با = + - @ شروع شود را اکسل فرمول اجرا می‌کند؛ با «'» خنثی می‌شود و موقع ورود برداشته می‌شود */
const FORMULA_START = /^[=+\-@\t\r]/;
const safeCell = (v: string) => (FORMULA_START.test(v) ? `'${v}` : v);
const unsafeCell = (v: string) => (v.startsWith("'") && FORMULA_START.test(v.slice(1)) ? v.slice(1) : v);

export interface ExportViewer {
  seeCost: boolean;
}

const columnsFor = (viewer: ExportViewer): Column[] => PRODUCT_CSV_COLUMNS.filter((c) => c !== "costPrice" || viewer.seeCost);
const num = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

/** سطرهای خروجی (سطر اول کلید ستون‌ها)؛ مبنای CSV و اکسل */
export async function exportProductRows(viewer: ExportViewer = { seeCost: true }): Promise<string[][]> {
  await ready();
  const [products, machines, machineBrands] = await Promise.all([Product.find().sort({ sort: 1, createdAt: 1 }).lean(), Machine.find().lean(), MachineBrand.find().lean()]);
  const machineBrandName = new Map(machineBrands.map((b) => [b.id, b.name]));
  const machineName = new Map(machines.map((m) => [m.id, `${machineBrandName.get(m.brand) || m.brand} ${m.model}`]));
  const cols = columnsFor(viewer);
  const rows = products.map((p) => {
    const v: Record<Column, string> = {
      sku: p.sku,
      name: p.name,
      category: p.category,
      brand: p.brand,
      price: num(p.price),
      oldPrice: num(p.oldPrice),
      unitLabel: p.unitLabel,
      available: yes(p.available),
      machineTypes: p.machineTypes.join("|"),
      compatibleMachines: p.compatibleMachines.map((id) => machineName.get(id) || id).join("|"),
      genuine: yes(p.genuine),
      warranty: p.warranty,
      featured: yes(p.featured),
      badge: p.badge,
      desc: p.desc,
      specs: p.specs.map((x) => `${x.key}:${x.value}`).join("|"),
      partNumber: p.partNumber || "",
      country: p.country || "",
      wholesalePrice: num(p.wholesalePrice),
      wholesaleMinQty: p.wholesaleMinQty ? String(p.wholesaleMinQty) : "",
      costPrice: num(p.costPrice),
      stock: num(p.stock),
      minStock: p.minStock ? String(p.minStock) : "",
      shelf: p.location?.shelf || "",
      level: p.location?.level || "",
      drawer: p.location?.drawer || "",
      seoTitle: p.seoTitle || "",
      seoDescription: p.seoDescription || "",
      videoUrl: p.videoUrl || "",
    };
    return cols.map((c) => v[c]);
  });
  return [[...cols], ...rows];
}

export async function exportProductsCsv(viewer: ExportViewer = { seeCost: true }): Promise<string> {
  const rows = await exportProductRows(viewer);
  return toCsv([rows[0], ...rows.slice(1).map((r) => r.map(safeCell))]);
}

const TEMPLATE_ROW: Partial<Record<Column, string>> = {
  sku: "SAMPLE-001",
  name: "سوزن نمونه",
  category: "needles",
  brand: "PIN",
  price: "250000",
  unitLabel: "بسته‌ی ۱۰ عددی",
  available: "بله",
  machineTypes: "راسته‌دوز",
  genuine: "بله",
  featured: "خیر",
  desc: "توضیح کوتاه",
  specs: "جنس:فولاد|سایز:۹۰",
};

export function productsCsvTemplate(): string {
  return toCsv([[...PRODUCT_CSV_COLUMNS], PRODUCT_CSV_COLUMNS.map((c) => TEMPLATE_ROW[c] || "")]);
}

const BOOL_COLUMNS: Column[] = ["available", "genuine", "featured"];
const NUMBER_COLUMNS: Column[] = ["price", "oldPrice", "wholesalePrice", "wholesaleMinQty", "costPrice", "stock", "minStock"];

async function buildWorkbook(rows: string[][]): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Nooraco";
  const cols = rows[0] as Column[];
  const ws = wb.addWorksheet("محصولات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: `${COLUMN_LABEL[c]} (${c})`, key: c, width: c === "name" || c === "desc" ? 36 : c === "compatibleMachines" || c === "specs" ? 30 : 16 }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102B42" } };
  head.height = 24;
  for (const r of rows.slice(1)) {
    ws.addRow(r.map((v, i) => (NUMBER_COLUMNS.includes(cols[i]) && v !== "" && /^\d+$/.test(v) ? Number(v) : v)));
  }
  const last = Math.max(rows.length, 2) + 500;
  cols.forEach((c, i) => {
    const letter = ws.getColumn(i + 1).letter;
    if (BOOL_COLUMNS.includes(c)) {
      for (let r = 2; r <= last; r++) ws.getCell(`${letter}${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"بله,خیر"'] };
    }
    if (NUMBER_COLUMNS.includes(c)) ws.getColumn(i + 1).numFmt = "#,##0";
  });
  const guide = wb.addWorksheet("راهنما", { views: [{ rightToLeft: true }] });
  guide.columns = [
    { header: "ستون", key: "label", width: 22 },
    { header: "کلید", key: "key", width: 18 },
    { header: "توضیح", key: "help", width: 90 },
  ];
  guide.getRow(1).font = { bold: true };
  guide.addRow({ label: "قاعده‌ی کلی", key: "", help: "اگر حتی یک سطر خطا داشته باشد هیچ‌چیز ذخیره نمی‌شود و شماره‌ی سطرهای خطادار نمایش داده می‌شود. عکس‌ها و گونه‌ها از پنل وارد می‌شوند." });
  for (const c of cols) guide.addRow({ label: COLUMN_LABEL[c], key: c, help: COLUMN_HELP[c] || "" });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function exportProductsXlsx(viewer: ExportViewer = { seeCost: true }): Promise<Buffer> {
  return buildWorkbook(await exportProductRows(viewer));
}

export async function productsXlsxTemplate(viewer: ExportViewer = { seeCost: true }): Promise<Buffer> {
  const cols = columnsFor(viewer);
  return buildWorkbook([[...cols], cols.map((c) => TEMPLATE_ROW[c] || "")]);
}

/** متن یک خانه‌ی اکسل: عدد، فرمول (نتیجه‌اش)، متن غنی و لینک */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return yes(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; result?: unknown; text?: string; error?: string };
    if (o.richText) return o.richText.map((t) => t.text).join("");
    if ("result" in o) return cellText(o.result);
    if (typeof o.text === "string") return o.text;
    if (o.error) return "";
  }
  return String(v);
}

async function readXlsxRows(buf: Buffer): Promise<string[][]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as never);
  } catch {
    throw new AdminError("فایل اکسل خوانده نشد؛ آن را دوباره با پسوند xlsx ذخیره کنید", 400);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new AdminError("فایل اکسل برگه‌ای ندارد", 400);
  const width = ws.getRow(1).cellCount;
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const r: string[] = [];
    for (let i = 1; i <= width; i++) r.push(cellText(row.getCell(i).value).trim());
    rows[n - 1] = r;
  });
  /* سطرهای کاملاً خالی (مثلاً قالب‌بندی‌شده) کنار می‌روند؛ شماره‌ی سطر اکسل حفظ می‌شود */
  return Array.from(rows, (r) => r || []);
}

/** «کد قطعه (sku)» → sku؛ ستون فارسی تنها هم پذیرفته است */
function headerKey(h: string): string {
  const t = h.trim();
  const m = /\(([A-Za-z]+)\)\s*$/.exec(t);
  if (m) return m[1];
  const byLabel = (Object.entries(COLUMN_LABEL) as [Column, string][]).find(([, l]) => l === t);
  return byLabel ? byLabel[0] : t;
}

function parseBool(v: string, fallback: boolean): boolean {
  const s = v.trim().toLowerCase();
  if (!s) return fallback;
  if (["1", "بله", "true", "yes", "y", "آره"].includes(s)) return true;
  if (["0", "خیر", "false", "no", "n", "نه"].includes(s)) return false;
  throw new AdminError(`مقدار «${v}» باید بله یا خیر باشد`, 400);
}

const listCell = (v: string) => v.split("|").map((x) => x.trim()).filter(Boolean);

const fail = (message: string, row = 0): CsvImportResult => ({ created: 0, updated: 0, pendingPrices: 0, errors: [{ row, message }] });
const SYSTEM: ProductActor = { phone: "", name: "سیستم", role: "owner" };

export async function importProductsCsv(text: string, actor: ProductActor = SYSTEM): Promise<CsvImportResult> {
  if (Buffer.byteLength(text, "utf8") > CSV_MAX_BYTES) return fail("حجم فایل حداکثر ۱۵ مگابایت است");
  /* اکسلِ ویندوز با «CSV (Comma delimited)» فارسی را در کدپیج ویندوز ذخیره می‌کند؛ این‌جا به «����» تبدیل می‌شود */
  if (text.includes("\uFFFD")) return fail("فایل باید با «CSV UTF-8» ذخیره شده باشد (در اکسل: Save As ← CSV UTF-8)؛ وگرنه نوشته‌های فارسی خراب می‌شوند");
  return importProductRows(parseCsv(text), actor);
}

/** فایل بارگذاری‌شده: xlsx یا csv (بر اساس پسوند و امضای فایل) */
export async function importProductsFile(buf: Buffer, filename: string, actor: ProductActor): Promise<CsvImportResult> {
  if (buf.byteLength > CSV_MAX_BYTES) return fail("حجم فایل حداکثر ۱۵ مگابایت است");
  const name = filename.toLowerCase();
  const isZip = buf.length > 3 && buf[0] === 0x50 && buf[1] === 0x4b;
  if (name.endsWith(".xlsx") || isZip) return importProductRows(await readXlsxRows(buf), actor);
  if (name.endsWith(".csv") || name.endsWith(".txt")) return importProductsCsv(buf.toString("utf8").replace(/^\uFEFF/, ""), actor);
  throw new AdminError("فقط فایل اکسل (xlsx) یا CSV پذیرفته می‌شود", 400);
}

export async function importProductRows(rows: string[][], actor: ProductActor = SYSTEM): Promise<CsvImportResult> {
  await ready();
  const role = actor.role as StaffRole;
  const header = (rows[0] || []).map((h) => headerKey(h || ""));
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
  interface Planned {
    id?: string;
    current?: ProductT;
    fields: ProductFields;
    priceChanged: boolean;
    pendingPrice: Record<string, unknown> | null;
    compatDraft: boolean;
  }
  const plan: Planned[] = [];
  const seen = new Set<string>();
  const seeCost = canSeeCost(role);
  const by = actor.name || actor.phone || "سیستم";

  for (let r = 1; r < rows.length; r++) {
    const excelRow = r + 1;
    if (!rows[r] || rows[r].every((v) => !String(v ?? "").trim())) continue;
    const cell = (c: Column) => (col.has(c) ? unsafeCell(String(rows[r][col.get(c)!] ?? "")) : "");
    /* ستون‌های تازه: خالی یعنی دست نزن؛ بها برای کسی که نمی‌بیندش نادیده گرفته می‌شود */
    const has = (c: Column) => col.has(c) && !(c === "costPrice" && !seeCost) && !(KEEP_IF_EMPTY.has(c) && !cell(c).trim());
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

      /* گونه‌ها، عکس‌ها، سندها و پله‌های قیمت در فایل نیستند و دست نمی‌خورند */
      const loc = current?.location || { shelf: "", level: "", drawer: "" };
      const input = {
        ...(current || {}),
        sku,
        name: cell("name"),
        category: categoryId,
        brand: col.has("brand") ? brandId : current?.brand ?? "",
        price: col.has("price") ? cell("price") : current?.price ?? null,
        oldPrice: col.has("oldPrice") ? cell("oldPrice") : current?.oldPrice ?? null,
        unitLabel: col.has("unitLabel") ? cell("unitLabel") : current?.unitLabel,
        available: parseBool(cell("available"), current?.available ?? true),
        machineTypes: col.has("machineTypes") ? types : current?.machineTypes ?? [],
        compatibleMachines: col.has("compatibleMachines") ? compatible : current?.compatibleMachines ?? [],
        genuine: parseBool(cell("genuine"), current?.genuine ?? true),
        warranty: col.has("warranty") ? cell("warranty") : current?.warranty ?? "",
        featured: parseBool(cell("featured"), current?.featured ?? false),
        badge: col.has("badge") ? cell("badge") : current?.badge ?? "",
        desc: col.has("desc") ? cell("desc") : current?.desc ?? "",
        specs: col.has("specs") ? specs : current?.specs ?? [],
        partNumber: has("partNumber") ? cell("partNumber") : current?.partNumber ?? "",
        country: has("country") ? cell("country") : current?.country ?? "",
        wholesalePrice: has("wholesalePrice") ? cell("wholesalePrice") : current?.wholesalePrice ?? null,
        wholesaleMinQty: has("wholesaleMinQty") ? cell("wholesaleMinQty") : current?.wholesaleMinQty ?? 0,
        costPrice: has("costPrice") ? cell("costPrice") : current?.costPrice ?? null,
        stock: has("stock") ? cell("stock") : current?.stock ?? null,
        minStock: has("minStock") ? cell("minStock") : current?.minStock ?? 0,
        location: {
          shelf: has("shelf") ? cell("shelf") : loc.shelf,
          level: has("level") ? cell("level") : loc.level,
          drawer: has("drawer") ? cell("drawer") : loc.drawer,
        },
        seoTitle: has("seoTitle") ? cell("seoTitle") : current?.seoTitle ?? "",
        seoDescription: has("seoDescription") ? cell("seoDescription") : current?.seoDescription ?? "",
        videoUrl: has("videoUrl") ? cell("videoUrl") : current?.videoUrl ?? "",
        variants: current?.variants ?? [],
        images: current?.images ?? [],
      };
      const fields = await sanitizeProduct(input, current ? "update" : "create", current?.id, lookup);

      /* قواعد نقش، مثل فرم محصول */
      const f = fields as unknown as Record<string, unknown>;
      const cur = (current || {}) as unknown as Record<string, unknown>;
      const changed = current
        ? Object.keys(f).filter((k) => !(STRUCTURAL as readonly string[]).includes(k) && !sameJson(cur[k], f[k]))
        : Object.keys(f).filter((k) => f[k] !== null && f[k] !== "" && f[k] !== 0 && !(Array.isArray(f[k]) && !(f[k] as unknown[]).length));
      const priceKeys = changed.filter((k) => (PRICE_FIELDS as readonly string[]).includes(k));
      const invKeys = changed.filter((k) => (INVENTORY_FIELDS as readonly string[]).includes(k));
      const otherKeys = changed.filter((k) => !priceKeys.includes(k) && !invKeys.includes(k));
      if ((otherKeys.length || !current) && !canMutate(role, "products")) throw new AdminError(current ? "اجازه‌ی ویرایش مشخصات محصول را ندارید (فقط ستون‌های انبار)" : "اجازه‌ی افزودن محصول را ندارید", 403);
      if (invKeys.length && !canMutate(role, "inventory")) throw new AdminError("اجازه‌ی تغییر موجودی و انبار را ندارید", 403);
      if (priceKeys.length && !canMutate(role, "products.price")) throw new AdminError("اجازه‌ی تغییر قیمت را ندارید", 403);

      let pendingPrice: Record<string, unknown> | null = null;
      if (current && priceKeys.length && needsApproval(role)) {
        pendingPrice = Object.fromEntries(priceKeys.map((k) => [k, f[k]]));
        for (const k of priceKeys) f[k] = cur[k] ?? null;
      }
      const priceChanged = !pendingPrice && (["price", "wholesalePrice", "costPrice"] as const).some((k) => (current ? current[k] !== fields[k] : fields[k] !== null));
      const compatDraft = !!current && COMPAT_FIELDS.some((k) => !sameJson(cur[k], f[k])) && !canVerifyCompat(actor);
      plan.push({ id: current?.id, current, fields, priceChanged, pendingPrice, compatDraft });
    } catch (err) {
      errors.push({ row: excelRow, message: err instanceof Error ? err.message : "سطر نامعتبر" });
    }
  }

  if (errors.length) return { created: 0, updated: 0, pendingPrices: 0, errors };

  /* idهای تازه در حافظه یکتا می‌شوند (به کد بسته نیستند؛ کدی که عوض شده id قدیمی‌اش را نگه می‌دارد) */
  let sort = await nextSort(Product as never);
  const now = new Date();
  const moves: Record<string, unknown>[] = [];
  const ops = plan.map((p) => {
    const { stock, ...rest } = p.fields;
    if (p.id && p.current) {
      const update: Record<string, unknown> = { $set: { ...rest } };
      const set = update.$set as Record<string, unknown>;
      if (stock !== p.current.stock) {
        if (stock === null || p.current.stock === null) {
          set.stock = stock;
          if (stock === null) set.reserved = 0;
        } else {
          update.$inc = { stock: stock - p.current.stock };
          moves.push({ at: now, productId: p.id, sku: p.fields.sku, name: p.fields.name, type: "adjust", delta: stock - p.current.stock, before: p.current.stock, after: stock, by, note: "ورود از اکسل", ref: "" });
        }
      }
      if (p.priceChanged) update.$push = { priceHistory: { $each: [priceEntry(p.fields, by)], $position: 0, $slice: 50 } };
      if (p.compatDraft) Object.assign(set, { compatStatus: "draft", compatVerifiedBy: "", compatVerifiedAt: null });
      return { updateOne: { filter: { id: p.id }, update } };
    }
    const root = slugify(p.fields.sku) || `p-${usedIds.size}`;
    let id = root;
    for (let i = 2; usedIds.has(id); i++) id = `${root}-${i}`;
    usedIds.add(id);
    if (stock) moves.push({ at: now, productId: id, sku: p.fields.sku, name: p.fields.name, type: "in", delta: stock, before: 0, after: stock, by, note: "ورود از اکسل", ref: "" });
    return { insertOne: { document: { ...p.fields, id, sort: p.fields.sort ?? sort++, priceHistory: p.priceChanged ? [priceEntry(p.fields, by)] : [] } } };
  });
  try {
    if (ops.length) await Product.bulkWrite(ops as never[], { ordered: true });
  } catch (err) {
    /* برخورد هم‌زمان با ویرایشی از فرم (E11000) یا قطع دیتابیس وسط کار */
    console.error("[csv-import]", err);
    invalidateStoreCache();
    return fail("ذخیره‌ی فایل کامل نشد (احتمالاً هم‌زمان محصولی از فرم ثبت شد)؛ دوباره فایل را بفرستید — سطرهای ثبت‌شده به‌روز می‌شوند، تکراری ساخته نمی‌شوند");
  }
  if (moves.length) await StockMove.insertMany(moves).catch((err) => console.error("[csv-import] stock moves", err));
  let pendingPrices = 0;
  for (const p of plan) {
    if (!p.pendingPrice || !p.current) continue;
    await requestPriceChange(actor, p.current, p.pendingPrice);
    pendingPrices += 1;
  }
  invalidateStoreCache();
  const created = plan.filter((p) => !p.id).length;
  return { created, updated: plan.length - created, pendingPrices, errors: [] };
}
