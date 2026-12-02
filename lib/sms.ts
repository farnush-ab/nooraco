import { IppanelError, isIppanelConfigured, sendIppanelPattern } from "@/lib/ippanel";

/* پترن‌های پیامک؛ کد هرکدام در متغیر IPPANEL_PATTERN_<نام با حروف بزرگ و _> */
export const SMS_PATTERNS = [
  "otp",
  "orderPlaced",
  "ownerNewOrder",
  "orderConfirmed",
  "orderPacking",
  "orderShipped",
  "orderDelivered",
  "orderCancelled",
  "payPaid",
  "payFailed",
  "walletCredit",
  "walletDebit",
  "wholesaleApproved",
  "wholesaleRejected",
  "partRequestAnswered",
  "winback",
  "restock",
] as const;
export type SmsPattern = (typeof SMS_PATTERNS)[number];

export function patternEnvName(id: SmsPattern): string {
  return `IPPANEL_PATTERN_${id.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`;
}

function patternCode(id: SmsPattern) {
  return (process.env[patternEnvName(id)] || "").trim();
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
    console.warn(`[sms] پترن ${id} (${patternEnvName(id)}) تنظیم نشده؛ ارسال نشد`);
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

export type SmsParams = Record<string, string | number | null | undefined>;

/**
 * پیامک اطلاع‌رسانی «آتش و فراموش»: هیچ‌وقت خطا نمی‌دهد، شکست فقط لاگ می‌شود؛ تا سفارش یا پرداخت
 * به خاطر پنل پیامک خراب نشود. صدازننده‌ها معمولاً منتظرش نمی‌مانند (`void notify(...)`).
 * true یعنی پنل پیامک پذیرفت.
 */
export async function notify(id: SmsPattern, phone: string, params: SmsParams): Promise<boolean> {
  try {
    return await sendPatternSms(id, phone, params);
  } catch (err) {
    console.warn(`[sms] ${id} به ${phone.slice(0, 4)}… ارسال نشد: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

/** ارقام فارسی برای متن پیامک */
export const faDigits = toFaDigits;
