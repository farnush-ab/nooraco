/* مقدار فرم محصول و کمک‌کارهای خالص آن (بدون JSX، تا تست شوند) */
import type { MachineType, Product, ProductDoc, ProductSpec, ProductVariant } from "@/lib/catalog-types";
import { parseToman } from "@/lib/money";

/** مقدار فرم: قیمت‌ها رشته‌اند تا کاربر بتواند ارقام فارسی و جداکننده بنویسد */
export interface ProductDraft {
  id?: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price: string;
  oldPrice: string;
  unitLabel: string;
  available: boolean;
  machineTypes: MachineType[];
  compatibleMachines: string[];
  images: string[];
  specs: ProductSpec[];
  variants: (Omit<ProductVariant, "price"> & { price: string })[];
  featured: boolean;
  badge: string;
  genuine: boolean;
  warranty: string;
  desc: string;
  sort: string;
  /* سند ۳.۰ */
  partNumber: string;
  country: string;
  usage: string;
  costPrice: string;
  wholesalePrice: string;
  wholesaleMinQty: string;
  tiers: { minQty: string; price: string }[];
  /** «» = موجودی کنترل نمی‌شود */
  stock: string;
  minStock: string;
  incoming: string;
  incomingEta: string;
  location: { shelf: string; level: string; drawer: string };
  alternatives: string[];
  complements: string[];
  videoUrl: string;
  docs: ProductDoc[];
  seoTitle: string;
  seoDescription: string;
  /** فقط برای ارسال: کارشناس فنی سازگاری را تأیید می‌کند */
  verifyCompat?: boolean;
}

export const emptyDraft = (category = ""): ProductDraft => ({
  sku: "",
  name: "",
  category,
  brand: "",
  price: "",
  oldPrice: "",
  unitLabel: "عدد",
  available: true,
  machineTypes: [],
  compatibleMachines: [],
  images: [],
  specs: [],
  variants: [],
  featured: false,
  badge: "",
  genuine: true,
  warranty: "",
  desc: "",
  sort: "",
  partNumber: "",
  country: "",
  usage: "",
  costPrice: "",
  wholesalePrice: "",
  wholesaleMinQty: "",
  tiers: [],
  stock: "",
  minStock: "",
  incoming: "",
  incomingEta: "",
  location: { shelf: "", level: "", drawer: "" },
  alternatives: [],
  complements: [],
  videoUrl: "",
  docs: [],
  seoTitle: "",
  seoDescription: "",
});

const num = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export const draftFromProduct = (p: Product): ProductDraft => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  category: p.category,
  brand: p.brand,
  price: p.price === null ? "" : String(p.price),
  oldPrice: p.oldPrice === null ? "" : String(p.oldPrice),
  unitLabel: p.unitLabel,
  available: p.available,
  machineTypes: p.machineTypes,
  compatibleMachines: p.compatibleMachines,
  images: p.images,
  specs: p.specs,
  variants: p.variants.map((v) => ({ ...v, price: v.price === null ? "" : String(v.price) })),
  featured: p.featured,
  badge: p.badge,
  genuine: p.genuine,
  warranty: p.warranty,
  desc: p.desc,
  sort: String(p.sort),
  partNumber: p.partNumber || "",
  country: p.country || "",
  usage: p.usage || "",
  costPrice: num(p.costPrice),
  wholesalePrice: num(p.wholesalePrice),
  wholesaleMinQty: p.wholesaleMinQty ? String(p.wholesaleMinQty) : "",
  tiers: (p.tiers || []).map((t) => ({ minQty: String(t.minQty), price: String(t.price) })),
  stock: num(p.stock),
  minStock: p.minStock ? String(p.minStock) : "",
  incoming: p.incoming ? String(p.incoming) : "",
  incomingEta: p.incomingEta || "",
  location: { shelf: p.location?.shelf || "", level: p.location?.level || "", drawer: p.location?.drawer || "" },
  alternatives: p.alternatives || [],
  complements: p.complements || [],
  videoUrl: p.videoUrl || "",
  docs: p.docs || [],
  seoTitle: p.seoTitle || "",
  seoDescription: p.seoDescription || "",
});

/** «ذخیره و افزودن مشابه»: آنچه برای محصول بعدیِ هم‌خانواده می‌ماند */
export const similarDraft = (d: ProductDraft): ProductDraft => ({
  ...emptyDraft(d.category),
  brand: d.brand,
  unitLabel: d.unitLabel,
  machineTypes: d.machineTypes,
  compatibleMachines: d.compatibleMachines,
  genuine: d.genuine,
  warranty: d.warranty,
  country: d.country,
});

/**
 * بدنه‌ی ذخیره. برای محصول موجود فقط فیلدهای تغییرکرده فرستاده می‌شوند: نقشی که اجازه‌ی قیمت ندارد با
 * ذخیره‌ی توضیح، قیمت را «تغییر» نمی‌دهد، و بهای تمام‌شده‌ی پنهان (برای فروشنده) دست نمی‌خورد.
 */
export function draftToBody(d: ProductDraft, original?: ProductDraft | null) {
  const { id: _id, ...rest } = d;
  void _id;
  if (!original) return rest;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (k === "verifyCompat") {
      if (v) out[k] = true;
      continue;
    }
    if (JSON.stringify(v) !== JSON.stringify((original as unknown as Record<string, unknown>)[k])) out[k] = v;
  }
  return out;
}

/** چیزی برای ذخیره نیست */
export const isUnchanged = (d: ProductDraft, original: ProductDraft | null) => !!original && Object.keys(draftToBody(d, original)).length === 0;

/** راهنمای زنده‌ی زیر فیلد قیمت — با همان قاعده‌ای که سرور ذخیره می‌کند */
export function priceHint(v: string): string {
  const r = parseToman(v);
  if (!r.ok) return r.error === "decimal" ? "قیمت اعشار ندارد؛ مثلاً ۲۵۰۰۰۰ یا ۲۵۰٬۰۰۰" : "قیمت نامعتبر است";
  return r.value === null ? "خالی = «قیمت روی تماس»" : `${r.value.toLocaleString("fa-IR")} تومان`;
}

export type ErrorField = { field: keyof ProductDraft | "" } | { field: "variantPrice"; index: number };

/** خطای سرور را به فیلد مربوط نسبت می‌دهد؛ خطای قیمت یک گونه به همان گونه */
export function fieldOfError(message: string, variants: { label: string }[]): ErrorField {
  const variant = /^قیمت «(.+?)»/.exec(message);
  if (variant) {
    const index = variants.findIndex((v) => v.label.trim() === variant[1].trim());
    if (index >= 0) return { field: "variantPrice", index };
  }
  if (message.includes("پارت")) return { field: "partNumber" };
  if (message.includes("پله")) return { field: "tiers" };
  if (message.includes("عمده") && message.includes("تعداد")) return { field: "wholesaleMinQty" };
  if (message.includes("عمده")) return { field: "wholesalePrice" };
  if (message.includes("تمام‌شده")) return { field: "costPrice" };
  if (message.includes("حداقل موجودی")) return { field: "minStock" };
  if (message.includes("در راه") || message.includes("تاریخ رسیدن")) return { field: "incoming" };
  if (message.includes("موجودی")) return { field: "stock" };
  if (message.includes("ویدیو")) return { field: "videoUrl" };
  if (message.includes("جایگزین") || message.includes("مکمل")) return { field: "alternatives" };
  if (message.includes("عنوان سئو")) return { field: "seoTitle" };
  if (message.includes("توضیح سئو")) return { field: "seoDescription" };
  if (message.includes("کد قطعه")) return { field: "sku" };
  if (message.includes("نام محصول")) return { field: "name" };
  if (message.includes("دسته")) return { field: "category" };
  if (message.includes("برند")) return { field: "brand" };
  if (message.includes("قبل از تخفیف")) return { field: "oldPrice" };
  if (message.includes("قیمت")) return { field: "price" };
  return { field: "" };
}
