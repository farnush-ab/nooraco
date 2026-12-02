/* منطق پنل برای تنظیمات فروشگاه و امنیت ورود */
import { AdminError } from "@/lib/admin-error";
import { getStoreSettings, invalidateStoreCache } from "@/lib/catalog-server";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import type { BrandInfo, StoreFeatures } from "@/lib/store-settings";
import type { OtpLimits } from "@/lib/otp-config";
import { OtpLog, type OtpLogResult } from "@/models/OtpLog";
import { Settings } from "@/models/Settings";
import { User } from "@/models/User";
import { asInput, money, ready, text } from "./common";

/** فقط فیلدهای داده‌شده عوض می‌شوند؛ بقیه‌ی تنظیمات (مثل content) دست نمی‌خورند */
async function setPath(path: string, value: unknown) {
  await Settings.updateOne({ key: "store" }, { $set: { [path]: value } });
  invalidateStoreCache();
}

export async function saveBrand(raw: unknown): Promise<BrandInfo> {
  await ready();
  const input = asInput(raw);
  const has = (k: string) => k in input;
  const current = (await getStoreSettings()).brand;
  const phone = has("phone") ? toEnDigits(String(input.phone ?? "")).trim().replace(/\s+/g, " ") : current.phone;
  if (phone && !/^[0-9+ -]{4,20}$/.test(phone)) throw new AdminError("شماره تماس فقط می‌تواند عدد، فاصله، + و - داشته باشد", 400);
  const email = has("email") ? text(input.email, 80, "ایمیل") : current.email;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminError("ایمیل نامعتبر است", 400);
  let instagram = has("instagram") ? text(input.instagram, 40, "اینستاگرام").replace(/\s/g, "") : current.instagram;
  if (instagram && !instagram.startsWith("@")) instagram = `@${instagram}`;
  const minOrder = has("minOrder") ? money(input.minOrder, "حداقل مبلغ سفارش") ?? 0 : current.minOrder;

  const brand: BrandInfo = {
    name: has("name") ? text(input.name, 40, "نام فروشگاه", true) : current.name,
    slogan: has("slogan") ? text(input.slogan, 120, "شعار") : current.slogan,
    address: has("address") ? text(input.address, 200, "آدرس") : current.address,
    phone,
    email,
    instagram,
    minOrder,
  };
  await setPath("brand", brand);
  return brand;
}

export async function saveFeatures(raw: unknown): Promise<StoreFeatures> {
  await ready();
  const input = asInput(raw);
  const current = (await getStoreSettings()).features;
  const pick = (k: keyof StoreFeatures) => (typeof input[k] === "boolean" ? (input[k] as boolean) : current[k]);
  const features: StoreFeatures = { maintenance: pick("maintenance"), onlinePay: pick("onlinePay"), vpnNotice: pick("vpnNotice") };
  await setPath("features", features);
  return features;
}

const OTP_RANGES: Record<keyof OtpLimits, [number, number, string]> = {
  ttlMinutes: [1, 10, "اعتبار کد (دقیقه)"],
  resendSeconds: [30, 300, "فاصله‌ی ارسال دوباره (ثانیه)"],
  windowHours: [1, 24, "بازه‌ی شمارش (ساعت)"],
  maxSends: [1, 20, "حداکثر ارسال در بازه"],
  maxAttempts: [3, 10, "حداکثر تلاش برای هر کد"],
};

export async function saveOtpLimits(raw: unknown): Promise<OtpLimits> {
  await ready();
  const input = asInput(raw);
  const current = (await getStoreSettings()).otp;
  const next = { ...current };
  for (const [k, [min, max, label]] of Object.entries(OTP_RANGES) as [keyof OtpLimits, [number, number, string]][]) {
    if (!(k in input)) continue;
    const n = Number(toEnDigits(String(input[k])));
    if (!Number.isInteger(n) || n < min || n > max) {
      throw new AdminError(`${label} باید بین ${min.toLocaleString("fa-IR")} و ${max.toLocaleString("fa-IR")} باشد`, 400);
    }
    next[k] = n;
  }
  await setPath("otp", next);
  return next;
}

export async function setBlockedPhones(raw: unknown): Promise<string[]> {
  await ready();
  if (!Array.isArray(raw)) throw new AdminError("فهرست شماره‌ها نامعتبر است", 400);
  if (raw.length > 500) throw new AdminError("حداکثر ۵۰۰ شماره", 400);
  const out: string[] = [];
  for (const v of raw) {
    const p = normalizePhone(String(v ?? ""));
    if (!p) throw new AdminError(`شماره‌ی نامعتبر: ${String(v)}`, 400);
    if (!out.includes(p)) out.push(p);
  }
  /* مسدودکردن شماره‌ی یک مالک فعال یعنی قفل‌شدن پنل بعد از تمام‌شدن نشست؛ بازگشتش فقط با دسترسی مستقیم به دیتابیس است */
  const owner = await User.findOne({ phone: { $in: out }, role: "owner", staffActive: { $ne: false }, blocked: { $ne: true } }).select("phone").lean();
  if (owner) throw new AdminError(`شماره‌ی ${owner.phone} مال یک مالک فعال است و مسدود نمی‌شود؛ اگر لازم است، اول از «تیم ادمین» نقشش را عوض کنید`, 400);
  await setPath("blockedPhones", out);
  return out;
}

export interface OtpLogEntry {
  phone: string;
  result: OtpLogResult;
  attempts: number;
  at: string;
}

export async function recentOtpLog(limit = 80): Promise<OtpLogEntry[]> {
  await ready();
  const rows = await OtpLog.find().sort({ createdAt: -1, _id: -1 }).limit(Math.min(500, Math.max(1, limit))).lean();
  return rows.map((r) => ({ phone: r.phone, result: r.result, attempts: r.attempts, at: new Date(r.createdAt).toISOString() }));
}
