import { OTP_DEFAULTS, type OtpLimits } from "@/lib/otp-config";
import type { SiteStat } from "@/lib/catalog-types";
import { DEFAULT_SHIPPING, type ShippingSettings } from "@/lib/sales/shipping";
import { DEFAULT_WALLET_SETTINGS, type WalletSettings } from "@/lib/sales/wallet";

export interface BrandInfo {
  name: string;
  slogan: string;
  address: string;
  phone: string;
  email: string;
  instagram: string;
  /** حداقل مبلغ سفارش (تومان)؛ ۰ = بدون حداقل */
  minOrder: number;
}

export interface StoreFeatures {
  /** حالت تعمیر: فروشگاه برای مشتری قابل خرید نیست */
  maintenance: boolean;
  /** پرداخت آنلاین به مشتری نشان داده شود */
  onlinePay: boolean;
  /** اطلاعیه‌ی «VPN را خاموش کنید» قبل از درگاه */
  vpnNotice: boolean;
}

export interface SiteContentSettings {
  /** چهار عدد بخش آمار صفحه‌ی اصلی */
  stats: SiteStat[];
}

export interface StoreSettings {
  brand: BrandInfo;
  otp: OtpLimits;
  features: StoreFeatures;
  content: SiteContentSettings;
  shipping: ShippingSettings;
  wallet: WalletSettings;
  blockedPhones: string[];
}

export const DEFAULT_SETTINGS: StoreSettings = {
  brand: {
    name: "نوراکو",
    slogan: "مرجع تخصصی قطعات چرخ‌های خیاطی صنعتی",
    address: "تهران، خ. جمهوری، پاساژ علاءالدین، ط. ۲",
    phone: "",
    email: "hello@nooraco.ir",
    instagram: "@nooraco.ir",
    minOrder: 0,
  },
  otp: { ...OTP_DEFAULTS },
  features: { maintenance: false, onlinePay: false, vpnNotice: false },
  /* همان اعداد components/Stats.tsx */
  content: {
    stats: [
      { value: 12, suffix: "+", label: "سال سابقه", en: "years" },
      { value: 6000, suffix: "+", label: "کد کالا", en: "SKUs" },
      { value: 32, suffix: "", label: "استان", en: "provinces" },
      { value: 99, suffix: "٪", label: "رضایت", en: "satisfaction" },
    ],
  },
  shipping: DEFAULT_SHIPPING,
  wallet: DEFAULT_WALLET_SETTINGS,
  blockedPhones: [],
};
