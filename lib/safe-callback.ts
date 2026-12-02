/** فقط مسیر داخلی سایت؛ هر چیز دیگر (آدرس بیرونی، //host) → صفحه‌ی اصلی */
export function safeCallback(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  return raw;
}
