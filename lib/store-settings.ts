import { OTP_DEFAULTS, type OtpLimits } from "@/lib/otp-config";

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

export interface StoreSettings {
  brand: BrandInfo;
  otp: OtpLimits;
  features: StoreFeatures;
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
  blockedPhones: [],
};
