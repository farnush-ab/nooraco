import { IppanelError, isIppanelConfigured, sendIppanelPattern } from "@/lib/ippanel";

/* پترن‌های پیامک. برنامه‌های بعدی (سفارش، کیف پول، …) پترن خودشان را این‌جا اضافه می‌کنند. */
export type SmsPattern = "otp";

const PATTERN_ENV: Record<SmsPattern, string> = {
  otp: "IPPANEL_PATTERN_OTP",
};

function patternCode(id: SmsPattern) {
  return (process.env[PATTERN_ENV[id]] || "").trim();
}

const toFaDigits = (v: string | number) => String(v).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const isProduction = () => process.env.NODE_ENV === "production";

/** آیا می‌شود کد ورود را به دست کاربر رساند؟ در توسعه بدون پنل پیامک، کد در کنسول لاگ می‌شود. */
export function smsAvailable(): boolean {
  return isIppanelConfigured() || !isProduction();
}

export async function sendPatternSms(id: SmsPattern, phone: string, params: Record<string, string | number | null | undefined>) {
  if (!isIppanelConfigured()) return false;
  const code = patternCode(id);
  if (!code) {
    console.warn(`[sms] پترن ${id} (${PATTERN_ENV[id]}) تنظیم نشده؛ ارسال نشد`);
    return false;
  }
  await sendIppanelPattern({ patternCode: code, recipient: phone, params });
  return true;
}

/**
 * کد ورود را می‌فرستد. بدون پنل پیامک: بیرون از production کد را لاگ می‌کند و true برمی‌گرداند؛
 * در production false برمی‌گرداند (برخلاف پرودید، کد هیچ‌وقت در لاگ سرور واقعی نوشته نمی‌شود).
 */
export async function sendOtpSms(phone: string, code: string, ttlMinutes: number): Promise<boolean> {
  if (!isIppanelConfigured()) {
    if (isProduction()) return false;
    console.log(`[nooraco OTP] ${phone} → ${code}  (اعتبار ${ttlMinutes} دقیقه) — پنل پیامک تنظیم نشده`);
    return true;
  }
  if (!patternCode("otp")) {
    throw new IppanelError("کد پترن OTP در IPPANEL_PATTERN_OTP تنظیم نشده است", 503);
  }
  try {
    return await sendPatternSms("otp", phone, { code, ttlMinutes: toFaDigits(ttlMinutes) });
  } catch (err) {
    if (err instanceof IppanelError) throw err;
    throw new IppanelError("ارسال پیامک کد تایید انجام نشد");
  }
}
