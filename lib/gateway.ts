/* انتخاب درگاه: آقای پرداخت اصلی، زرین‌پال پشتیبان (اگر پین آقای پرداخت روی سرور نیست). فقط سمت سرور. */
import { isAqayepardakhtConfigured } from "@/lib/aqayepardakht";
import { isZarinpalConfigured } from "@/lib/zarinpal";

export type GatewayId = "aqayepardakht" | "zarinpal";

export function activeGateway(): GatewayId | null {
  if (isAqayepardakhtConfigured()) return "aqayepardakht";
  if (isZarinpalConfigured()) return "zarinpal";
  return null;
}
