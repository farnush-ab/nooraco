/* نوع‌ها و ثابت‌های عکس — بدون وابستگی سرور، تا کلاینت هم استفاده کند. */
import type { MutateAction } from "@/lib/roles";

export const MEDIA_KINDS = ["products", "categories", "brands", "posts", "requests"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** چه دسترسی‌ای برای آپلود هر نوع لازم است */
export const MEDIA_KIND_ACTION: Record<MediaKind, MutateAction> = {
  products: "products",
  categories: "categories",
  brands: "brands",
  posts: "content",
  /* عکس فرم «درخواست قطعه»؛ مشتری از route خودش آپلود می‌کند، نه از پنل */
  requests: "part-requests",
};

export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp";

const URL_RE = /^\/api\/media\/(products|categories|brands|posts|requests)\/[0-9]+-[a-f0-9]{12}\.(jpg|png|webp)$/;

export function isMediaKind(v: unknown): v is MediaKind {
  return typeof v === "string" && (MEDIA_KINDS as readonly string[]).includes(v);
}

export function isMediaUrl(url: unknown, kind?: MediaKind): url is string {
  if (typeof url !== "string") return false;
  const m = URL_RE.exec(url);
  return !!m && (!kind || m[1] === kind);
}
