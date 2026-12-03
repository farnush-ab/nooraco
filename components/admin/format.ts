/* قالب‌بندی مشترک بخش‌های فروش پنل */
export const fa = (n: number) => n.toLocaleString("fa-IR");
export const toman = (n: number) => `${fa(Math.round(n))} تومان`;
export function faDate(iso: string, withTime = true): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(d);
}
