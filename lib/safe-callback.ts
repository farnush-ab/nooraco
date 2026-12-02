/**
 * فقط مقصدی روی همین سایت؛ هر چیز دیگر → صفحه‌ی اصلی.
 * با پارسرِ URL خودِ مرورگر سنجیده می‌شود، چون مرورگر tab/newline را حذف و «\» را «/»
 * می‌خواند و «/\t/evil.com» در عمل به evil.com می‌رود (بازبینی نهایی، I3).
 */
export function safeCallback(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "/";
  const base = "http://nooraco.invalid";
  try {
    if (!raw.startsWith("/")) {
      /* next-auth گاهی آدرس کامل همین سایت را می‌فرستد */
      const site = process.env.NEXTAUTH_URL;
      if (!site) return "/";
      const u = new URL(raw);
      return u.origin === new URL(site).origin ? u.pathname + u.search + u.hash : "/";
    }
    const u = new URL(raw, base);
    return u.origin === base ? u.pathname + u.search + u.hash : "/";
  } catch {
    return "/";
  }
}
