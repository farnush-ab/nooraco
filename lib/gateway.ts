/* انتخاب درگاه. PAYMENT_GATEWAY=auto (پیش‌فرض: آقای پرداخت اگر تنظیم شده، وگرنه زرین‌پال)،
   یا zarinpal / aqayepardakht برای انتخاب صریح. فقط سمت سرور. */
import { isAqayepardakhtConfigured } from "@/lib/aqayepardakht";
import { isZarinpalConfigured } from "@/lib/zarinpal";

export type GatewayId = "aqayepardakht" | "zarinpal";

export function activeGateway(): GatewayId | null {
  const choice = (process.env.PAYMENT_GATEWAY || "auto").trim().toLowerCase();
  if (choice === "zarinpal") return isZarinpalConfigured() ? "zarinpal" : null;
  if (choice === "aqayepardakht") return isAqayepardakhtConfigured() ? "aqayepardakht" : null;
  if (isAqayepardakhtConfigured()) return "aqayepardakht";
  if (isZarinpalConfigured()) return "zarinpal";
  return null;
}
