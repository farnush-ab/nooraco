/* درخواست قطعه (سند ۳.۰، بخش ۹) — نوع‌ها و برچسب‌ها، بی وابستگی سرور تا سایت و پنل هر دو استفاده کنند. */

export const PART_REQUEST_STATUSES = ["new", "reviewing", "identified", "quoted", "ordered", "closed"] as const;
export type PartRequestStatus = (typeof PART_REQUEST_STATUSES)[number];

/** برچسب پنل */
export const PART_REQUEST_STATUS_LABEL: Record<PartRequestStatus, string> = {
  new: "جدید",
  reviewing: "در حال بررسی",
  identified: "قطعه شناسایی شد",
  quoted: "قیمت اعلام شد",
  ordered: "تبدیل به سفارش",
  closed: "بسته",
};

/** آنچه مشتری در حسابش می‌بیند */
export const PART_REQUEST_CUSTOMER_LABEL: Record<PartRequestStatus, string> = {
  new: "ثبت شد",
  reviewing: "کارشناس در حال بررسی است",
  identified: "قطعه پیدا شد",
  quoted: "قیمت اعلام شد",
  ordered: "سفارش ثبت شد",
  closed: "بسته شد",
};

/** درخواست‌های باز (هنوز به نتیجه نرسیده) */
export const OPEN_PART_REQUEST_STATUSES: PartRequestStatus[] = ["new", "reviewing", "identified", "quoted"];

export const PART_REQUEST_SOURCES = ["site", "whatsapp", "phone", "store"] as const;
export type PartRequestSource = (typeof PART_REQUEST_SOURCES)[number];
export const PART_REQUEST_SOURCE_LABEL: Record<PartRequestSource, string> = {
  site: "فرم سایت",
  whatsapp: "واتساپ",
  phone: "تماس تلفنی",
  store: "حضوری",
};

export type TimelineKind = "created" | "status" | "assign" | "note" | "whatsapp" | "call";
export interface TimelineEntry {
  at: string;
  by: string;
  kind: TimelineKind;
  text: string;
  status?: PartRequestStatus;
}

export const isPartRequestStatus = (v: unknown): v is PartRequestStatus => typeof v === "string" && (PART_REQUEST_STATUSES as readonly string[]).includes(v);

/** شماره‌ی موبایل ایران → لینک wa.me (۰۹… → 989…) */
export function whatsappLink(phone: string, text = ""): string {
  const digits = String(phone || "").replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `98${digits.slice(1)}` : digits.startsWith("98") ? digits : digits ? `98${digits}` : "";
  if (!intl) return "";
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
