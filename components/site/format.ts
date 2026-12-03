export const fa = (n: number) => n.toLocaleString("fa-IR");
export const toman = (n: number) => `${fa(Math.round(n))} تومان`;
export const faDate = (iso: string) =>
  new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));
