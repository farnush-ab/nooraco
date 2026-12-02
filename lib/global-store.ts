/**
 * مقداری که همه‌ی bundleهای Next در یک پروسه با هم شریک‌اند.
 * Next هر route را جدا bundle می‌کند و هر کدام نسخه‌ی خودشان از متغیرهای ماژول را دارند؛
 * کش یا قفلی که باید یکی باشد (کش کاتالوگ، seed) باید روی globalThis بنشیند.
 */
export function globalSingleton<T>(key: string, init: () => T): T {
  const g = globalThis as unknown as Record<string, unknown>;
  const k = `__nooraco_${key}`;
  if (!(k in g)) g[k] = init();
  return g[k] as T;
}
