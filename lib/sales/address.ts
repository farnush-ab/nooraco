/* اعتبارسنجی آدرس سفارش و آدرس ذخیره‌شده — یک قاعده برای هر دو */
import { AdminError } from "@/lib/admin-error";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { normalizeFaText } from "@/lib/text";
import { isProvince } from "./provinces";
import type { OrderAddress } from "./order-types";

type Input = Record<string, unknown>;
const bad = (m: string) => new AdminError(m, 400);

function field(v: unknown, max: number, label: string): string {
  const s = normalizeFaText(typeof v === "string" ? v : "");
  if (!s) throw bad(`${label} را وارد کنید`);
  if (s.length > max) throw bad(`${label} حداکثر ${max.toLocaleString("fa-IR")} نویسه است`);
  return s;
}

export function parseAddress(raw: unknown): OrderAddress {
  const a: Input = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Input) : {};
  if (!isProvince(a.province)) throw bad("استان را از فهرست انتخاب کنید");
  const city = field(a.city, 40, "شهر");
  const address = field(a.address, 300, "آدرس");
  const postalCode = toEnDigits(String(a.postalCode ?? "")).replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(postalCode)) throw bad("کد پستی باید ۱۰ رقم باشد");
  const recipientName = field(a.recipientName, 60, "نام گیرنده");
  const recipientPhone = normalizePhone(String(a.recipientPhone ?? ""));
  if (!recipientPhone) throw bad("شماره موبایل گیرنده نامعتبر است");
  return { province: a.province, city, address, postalCode, recipientName, recipientPhone };
}
