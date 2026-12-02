import { toEnDigits } from "@/lib/phone";
import { AdminError } from "@/lib/admin-error";

/** یکدست‌کردن متن فارسی: «ي/ى»→«ی»، «ك»→«ک»، فاصله‌های اضافه حذف */
export function normalizeFaText(s: string): string {
  return String(s ?? "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/‌{2,}/g, "‌")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** کد قطعه: ارقام انگلیسی، بدون فاصله، حروف بزرگ؛ فقط A-Z 0-9 . _ / - */
export function normalizeSku(s: string): string {
  const v = toEnDigits(String(s ?? "")).replace(/\s+/g, "").toUpperCase();
  if (!v) throw new AdminError("کد قطعه لازم است", 400);
  if (v.length > 40 || !/^[A-Z0-9._/-]+$/.test(v)) {
    throw new AdminError("کد قطعه فقط می‌تواند حروف انگلیسی، عدد و - . / _ داشته باشد (حداکثر ۴۰ نویسه)", 400);
  }
  return v;
}

export function slugify(s: string): string {
  return toEnDigits(String(s ?? ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
