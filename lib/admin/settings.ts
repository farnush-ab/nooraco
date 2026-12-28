/* منطق پنل برای تنظیمات فروشگاه و امنیت ورود */
import { AdminError } from "@/lib/admin-error";
import { getStoreSettings, invalidateStoreCache } from "@/lib/catalog-server";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import type { BrandInfo, StoreFeatures, TaxSettings, WholesaleRules } from "@/lib/store-settings";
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
  /* فقط فیلدهای فرستاده‌شده، هرکدام جدا ($set روی brand.<فیلد>)؛ تا ویرایش هم‌زمانِ فیلد دیگری پاک نشود */
  const changes: Partial<BrandInfo> = {};
  if (has("name")) changes.name = text(input.name, 40, "نام فروشگاه", true);
  if (has("slogan")) changes.slogan = text(input.slogan, 120, "شعار");
  if (has("address")) changes.address = text(input.address, 200, "آدرس");
  if (has("phone")) {
    const phone = toEnDigits(String(input.phone ?? "")).trim().replace(/\s+/g, " ");
    if (phone && !/^[0-9+ -]{4,20}$/.test(phone)) throw new AdminError("شماره تماس فقط می‌تواند عدد، فاصله، + و - داشته باشد", 400);
    changes.phone = phone;
  }
  if (has("email")) {
    const email = text(input.email, 80, "ایمیل");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminError("ایمیل نامعتبر است", 400);
    changes.email = email;
  }
  if (has("instagram")) {
    const ig = text(input.instagram, 40, "اینستاگرام").replace(/\s/g, "");
    changes.instagram = ig && !ig.startsWith("@") ? `@${ig}` : ig;
  }
  if (has("minOrder")) changes.minOrder = money(input.minOrder, "حداقل مبلغ سفارش") ?? 0;
  if (has("whatsapp")) {
    const raw = toEnDigits(String(input.whatsapp ?? "")).replace(/[\s+-]/g, "");
    if (raw) {
      const local = normalizePhone(raw.startsWith("98") ? `0${raw.slice(2)}` : raw);
      if (!local) throw new AdminError("شماره‌ی واتساپ باید موبایل ایران باشد (مثل ۰۹۱۲…)", 400);
      changes.whatsapp = local;
    } else changes.whatsapp = "";
  }

  const set = Object.fromEntries(Object.entries(changes).map(([k, v]) => [`brand.${k}`, v]));
  if (Object.keys(set).length) await Settings.updateOne({ key: "store" }, { $set: set });
  invalidateStoreCache();
  return (await getStoreSettings()).brand;
}

export async function saveTax(raw: unknown): Promise<TaxSettings> {
  await ready();
  const input = asInput(raw);
  const current = (await getStoreSettings()).tax;
  const next: TaxSettings = { ...current };
  if (typeof input.enabled === "boolean") next.enabled = input.enabled;
  if ("percent" in input) {
    const n = Number(toEnDigits(String(input.percent ?? "")).replace("٫", "."));
    if (!Number.isFinite(n) || n < 0 || n > 30 || Math.round(n * 100) !== n * 100) throw new AdminError("درصد مالیات باید عددی از ۰ تا ۳۰ باشد", 400);
    next.percent = n;
  }
  if ("label" in input) next.label = text(input.label, 40, "عنوان مالیات", true);
  await setPath("tax", next);
  return next;
}

export async function saveWholesaleRules(raw: unknown): Promise<WholesaleRules> {
  await ready();
  const input = asInput(raw);
  const current = (await getStoreSettings()).wholesale;
  const next: WholesaleRules = { ...current };
  if ("minOrders" in input) {
    const n = Number(toEnDigits(String(input.minOrders ?? "0")) || 0);
    if (!Number.isInteger(n) || n < 0 || n > 1000) throw new AdminError("تعداد سفارش باید عددی از ۰ تا ۱۰۰۰ باشد", 400);
    next.minOrders = n;
  }
  if ("minSpend" in input) next.minSpend = money(input.minSpend, "مبلغ خرید") ?? 0;
  await setPath("wholesale", next);
  return next;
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
  await assertNotActiveOwner(out);
  await setPath("blockedPhones", out);
  return out;
}

async function assertNotActiveOwner(phones: string[]) {
  const owner = await User.findOne({ phone: { $in: phones }, role: "owner", staffActive: { $ne: false }, blocked: { $ne: true } }).select("phone").lean();
  if (owner) throw new AdminError(`شماره‌ی ${owner.phone} مال یک مالک فعال است و مسدود نمی‌شود؛ اگر لازم است، اول از «تیم ادمین» نقشش را عوض کنید`, 400);
}

/** افزودن یک شماره با $addToSet — دو افزودنِ هم‌زمان هر دو می‌مانند */
export async function addBlockedPhone(raw: unknown): Promise<string[]> {
  await ready();
  const p = normalizePhone(String(raw ?? ""));
  if (!p) throw new AdminError(`شماره‌ی نامعتبر: ${String(raw)}`, 400);
  await assertNotActiveOwner([p]);
  await Settings.updateOne({ key: "store" }, { $addToSet: { blockedPhones: p } });
  invalidateStoreCache();
  return (await getStoreSettings()).blockedPhones;
}

export async function removeBlockedPhone(raw: unknown): Promise<string[]> {
  await ready();
  const p = normalizePhone(String(raw ?? ""));
  if (!p) throw new AdminError(`شماره‌ی نامعتبر: ${String(raw)}`, 400);
  await Settings.updateOne({ key: "store" }, { $pull: { blockedPhones: p } });
  invalidateStoreCache();
  return (await getStoreSettings()).blockedPhones;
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
