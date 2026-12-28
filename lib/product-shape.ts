/* شکل محصول برای پنل (کامل) و برای سایت (بدون داده‌ی داخلی). فقط سرور. */
import { PRODUCT_V3_DEFAULTS, type Product } from "@/lib/catalog-types";

/* بدون وابستگی به lib/admin تا catalog-server ← product-shape حلقه نسازد */
function clean(doc: unknown): Record<string, unknown> {
  const plain = ((doc as { toObject?: () => object }).toObject?.() ?? doc) as Record<string, unknown>;
  const { _id, __v, createdAt, updatedAt, ...rest } = plain;
  void _id; void __v; void createdAt; void updatedAt;
  return rest;
}

const iso = (d: unknown): string | null => (d ? new Date(d as string).toISOString() : null);

/** سند Mongo → محصول کامل؛ سند قدیمی که فیلدهای تازه را ندارد پیش‌فرض می‌گیرد */
export function toProduct(doc: unknown): Product {
  const raw = clean(doc);
  const p = { ...PRODUCT_V3_DEFAULTS, ...raw } as unknown as Product & { compatVerifiedAt: unknown };
  return {
    ...p,
    location: { shelf: "", level: "", drawer: "", ...((p.location || {}) as Partial<Product["location"]>) },
    compatVerifiedAt: iso(p.compatVerifiedAt),
    priceHistory: (p.priceHistory || []).map((h) => ({ ...h, at: iso(h.at) as string })),
  };
}

export interface PublicView {
  /** مشتری عمده‌ی تأییدشده: قیمت عمده و پله‌ها را می‌بیند */
  wholesale: boolean;
}

/** محصول برای سایت: بهای تمام‌شده، تاریخچه، جای انبار و سازگاریِ تأییدنشده حذف می‌شوند */
export function toPublicProduct(p: Product, view: PublicView = { wholesale: false }): Product {
  const verified = p.compatStatus === "verified";
  return {
    ...p,
    costPrice: null,
    priceHistory: [],
    location: { shelf: "", level: "", drawer: "" },
    compatVerifiedBy: "",
    compatibleMachines: verified ? p.compatibleMachines : [],
    alternatives: verified ? p.alternatives : [],
    complements: verified ? p.complements : [],
    wholesalePrice: view.wholesale ? p.wholesalePrice : null,
    tiers: view.wholesale ? p.tiers : [],
  };
}

/** فقط مدیر و حسابدار بهای تمام‌شده را می‌بینند */
export function hideCost(p: Product): Product {
  return { ...p, costPrice: null, priceHistory: p.priceHistory.map((h) => ({ ...h, costPrice: null })) };
}
