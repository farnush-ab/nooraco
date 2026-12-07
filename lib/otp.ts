import { createHash, randomInt, timingSafeEqual } from "crypto";
import { OTP_DEFAULTS } from "@/lib/otp-config";
import { getStoreSettings } from "@/lib/catalog-server";
import { dbConnect } from "@/lib/mongodb";
import { normalizePhone } from "@/lib/phone";
import { isPhoneBlocked } from "@/lib/blocklist";
import { IppanelError } from "@/lib/ippanel";
import { sendOtpSms, smsAvailable } from "@/lib/sms";
import { Otp } from "@/models/Otp";
import { OtpLog, type OtpLogResult } from "@/models/OtpLog";

export { OTP_DEFAULTS };

export interface OtpLimitsMs {
  ttlMs: number;
  resendMs: number;
  windowMs: number;
  maxSends: number;
  maxAttempts: number;
}

function toMs(otp: typeof OTP_DEFAULTS): OtpLimitsMs {
  return {
    ttlMs: Math.max(1, otp.ttlMinutes) * 60 * 1000,
    resendMs: Math.max(10, otp.resendSeconds) * 1000,
    windowMs: Math.max(1, otp.windowHours) * 60 * 60 * 1000,
    maxSends: Math.max(1, otp.maxSends),
    maxAttempts: Math.max(1, otp.maxAttempts),
  };
}

export async function getOtpLimits(): Promise<OtpLimitsMs> {
  try {
    return toMs((await getStoreSettings()).otp);
  } catch {
    return toMs(OTP_DEFAULTS);
  }
}

export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtp(phone: string, code: string): string {
  const secret = process.env.NEXTAUTH_SECRET || "nooraco-otp";
  return createHash("sha256").update(`${phone}:${code}:${secret}`).digest("hex");
}

export function otpMatches(phone: string, code: string, codeHash: string): boolean {
  const next = Buffer.from(hashOtp(phone, code));
  const prev = Buffer.from(codeHash);
  if (next.length !== prev.length) return false;
  return timingSafeEqual(next, prev);
}

export async function logOtp(phone: string, result: OtpLogResult, attempts = 1) {
  try {
    await OtpLog.create({ phone, result, attempts });
  } catch (err) {
    console.error("[otp-log]", err);
  }
}

/**
 * ورود مدیر وقتی پنل پیامک هنوز تنظیم نیست (مثلاً نسخه‌ی موقت روی ورسل): فقط برای شماره‌های
 * ADMIN_PHONES و فقط اگر OWNER_LOGIN_CODE شش رقم باشد. همان محدودیت‌های ارسال و حدس اعمال می‌شود.
 */
function ownerFallbackCode(phone: string): string | null {
  const code = (process.env.OWNER_LOGIN_CODE || "").trim();
  if (!/^\d{6}$/.test(code)) return null;
  const owners = (process.env.ADMIN_PHONES || "")
    .split(/[,\s،]+/)
    .map((p) => normalizePhone(p))
    .filter(Boolean);
  return owners.includes(phone) ? code : null;
}

export type IssueOtpResult = { ok: true; resendIn: number } | { ok: false; status: number; error: string; wait?: number };

/** درخواست کد ورود: اعتبارسنجی شماره، مسدودی، محدودیت ارسال، ساخت کد و ارسال پیامک. */
export async function issueOtp(rawPhone: string): Promise<IssueOtpResult> {
  const phone = normalizePhone(rawPhone || "");
  if (!phone) return { ok: false, status: 400, error: "شماره موبایل معتبر نیست" };

  try {
    await dbConnect();
  } catch {
    return { ok: false, status: 503, error: "اتصال به پایگاه داده برقرار نشد" };
  }

  const ownerCode = smsAvailable() ? null : ownerFallbackCode(phone);
  if (!smsAvailable() && !ownerCode) return { ok: false, status: 503, error: "سرویس پیامک تنظیم نشده است" };

  if (await isPhoneBlocked(phone)) {
    await logOtp(phone, "blocked");
    return { ok: false, status: 403, error: "امکان ورود با این شماره وجود ندارد" };
  }

  const limits = await getOtpLimits();
  const now = Date.now();
  const existing = await Otp.findOne({ phone });
  const code = ownerCode ?? generateOtp();

  const busy = (): IssueOtpResult => {
    const wait = Math.ceil(limits.resendMs / 1000);
    return { ok: false, status: 429, error: `لطفا ${wait} ثانیه دیگر دوباره تلاش کنید`, wait };
  };

  if (existing) {
    const since = now - existing.lastSentAt.getTime();
    if (since < limits.resendMs) {
      const wait = Math.ceil((limits.resendMs - since) / 1000);
      await logOtp(phone, "throttled", existing.sendCount);
      return { ok: false, status: 429, error: `لطفا ${wait} ثانیه دیگر دوباره تلاش کنید`, wait };
    }
    const windowExpired = now - existing.windowStart.getTime() >= limits.windowMs;
    const sendCount = windowExpired ? 1 : existing.sendCount + 1;
    if (!windowExpired && sendCount > limits.maxSends) {
      await logOtp(phone, "blocked", sendCount);
      return { ok: false, status: 429, error: "تعداد درخواست کد برای این شماره بیش از حد مجاز است" };
    }
    /* برداشتنِ اتمیِ نوبت ارسال: فقط درخواستی برنده است که همان سندی را که خوانده
       عوض کند؛ بقیه‌ی درخواست‌های هم‌زمان ۴۲۹ می‌گیرند (بازبینی نهایی، I1). */
    const claimed = await Otp.updateOne(
      { _id: existing._id, lastSentAt: existing.lastSentAt, sendCount: existing.sendCount },
      {
        $set: {
          codeHash: hashOtp(phone, code),
          expiresAt: new Date(now + limits.ttlMs),
          attempts: 0,
          lastSentAt: new Date(now),
          windowStart: windowExpired ? new Date(now) : existing.windowStart,
          sendCount,
        },
      }
    );
    if (claimed.modifiedCount !== 1) return busy();
  } else {
    try {
      await Otp.create({
        phone,
        codeHash: hashOtp(phone, code),
        expiresAt: new Date(now + limits.ttlMs),
        attempts: 0,
        lastSentAt: new Date(now),
        windowStart: new Date(now),
        sendCount: 1,
      });
    } catch (err) {
      /* درخواست هم‌زمانِ دیگری همین الان سند را ساخت */
      if ((err as { code?: number })?.code === 11000) return busy();
      throw err;
    }
  }
  await logOtp(phone, "ok");
  if (ownerCode) return { ok: true, resendIn: Math.round(limits.resendMs / 1000) };

  try {
    const sent = await sendOtpSms(phone, code, Math.round(limits.ttlMs / 60000));
    if (!sent) return { ok: false, status: 503, error: "سرویس پیامک تنظیم نشده است" };
  } catch (err) {
    if (err instanceof IppanelError) return { ok: false, status: err.status, error: err.message };
    throw err;
  }
  return { ok: true, resendIn: Math.round(limits.resendMs / 1000) };
}
