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
  /** شماره‌ی واتساپ پشتیبانی (۰۹… یا ۹۸…)؛ «» = دکمه‌ی واتساپ نشان داده نمی‌شود */
  whatsapp: string;
}

/** مالیات بر ارزش افزوده (سند ۳.۰، بخش ۱۱) — تا تأیید واحد مالی خاموش */
export interface TaxSettings {
  enabled: boolean;
  /** درصد روی کالا پس از تخفیف (هزینه‌ی ارسال مشمول نیست) */
  percent: number;
  /** عنوان سطر در سبد و فاکتور */
  label: string;
}

/** معیار پیشنهاد حساب عمده (سند ۳.۰، بخش ۵). فعال‌سازی همیشه با تأیید مدیر است. ۰ = این معیار خاموش */
export interface WholesaleRules {
  minOrders: number;
  minSpend: number;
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
  tax: TaxSettings;
  wholesale: WholesaleRules;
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
    whatsapp: "",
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
  tax: { enabled: false, percent: 10, label: "مالیات بر ارزش افزوده" },
  wholesale: { minOrders: 0, minSpend: 0 },
  blockedPhones: [],
};

/** درصد مالیاتی که الان اعمال می‌شود */
export const activeTaxPercent = (s: Pick<StoreSettings, "tax">) => (s.tax.enabled ? s.tax.percent : 0);
