/* مقدار فرم محصول و کمک‌کارهای خالص آن (بدون JSX، تا تست شوند) */
import type { MachineType, Product, ProductSpec, ProductVariant } from "@/lib/catalog-types";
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
});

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
});

export const draftToBody = (d: ProductDraft) => ({ ...d, id: undefined });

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
  if (message.includes("کد قطعه")) return { field: "sku" };
  if (message.includes("نام محصول")) return { field: "name" };
  if (message.includes("دسته")) return { field: "category" };
  if (message.includes("برند")) return { field: "brand" };
  if (message.includes("قبل از تخفیف")) return { field: "oldPrice" };
  if (message.includes("قیمت")) return { field: "price" };
  return { field: "" };
}
