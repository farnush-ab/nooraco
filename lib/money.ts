/* خواندن مبلغ تومان — یک قاعده برای سرور (اعتبارسنجی) و فرم (راهنمای زنده‌ی زیر فیلد).
   بدون وابستگی سرور تا مرورگر هم از همین استفاده کند. */
import { toEnDigits } from "@/lib/phone";

export type ParsedToman = { ok: true; value: number | null } | { ok: false; error: "decimal" | "invalid" };

/**
 * «۲۵۰۰۰۰»، «۲۵۰٬۰۰۰»، «250,000» و «۲۵۰.۰۰۰» همه ۲۵۰ هزارند (در ایران نقطه جداکننده‌ی هزارگان است).
 * تومان اعشار ندارد: «12.5» و «۱۲٫۵» رد می‌شوند. خالی = null («قیمت روی تماس»).
 */
export function parseToman(v: unknown): ParsedToman {
  if (v === null || v === undefined) return { ok: true, value: null };
  let s = toEnDigits(String(v)).replace(/[٬,،\s]/g, "");
  if (!s) return { ok: true, value: null };
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else if (/[.٫]/.test(s)) return { ok: false, error: "decimal" };
  if (!/^\d+$/.test(s)) return { ok: false, error: "invalid" };
  return { ok: true, value: Number(s) };
}
