/* روش‌های ارسال کشوری — نوع‌ها و انتخاب، بدون وابستگی سرور (صفحه‌ی تسویه هم استفاده می‌کند). */
import { AdminError } from "@/lib/admin-error";

export interface ShippingMethod {
  id: string;
  label: string;
  enabled: boolean;
  /** "all" یا فهرست استان‌های مجاز (از IRAN_PROVINCES) */
  provinces: "all" | string[];
  /** هزینه‌ی ثابت (تومان)، موقع خرید گرفته می‌شود */
  fee: number;
  /** متن زمان تحویل، مثلاً «۲ تا ۴ روز کاری» */
  eta: string;
  /** پرداخت در محل مجاز است */
  codAllowed: boolean;
  /** آدرس لازم دارد (تحویل حضوری ندارد) */
  needsAddress: boolean;
}

export interface ShippingSettings {
  methods: ShippingMethod[];
  /** آستانه‌ی ارسال رایگان بعد از تخفیف (تومان)؛ ۰ = ندارد */
  freeShippingOver: number;
}

export const DEFAULT_SHIPPING: ShippingSettings = {
  methods: [
    { id: "tehran-courier", label: "پیک تهران", enabled: true, provinces: ["تهران"], fee: 80_000, eta: "همان روز", codAllowed: true, needsAddress: true },
    { id: "post", label: "پست پیشتاز", enabled: true, provinces: "all", fee: 90_000, eta: "۲ تا ۴ روز کاری", codAllowed: false, needsAddress: true },
    { id: "tipax", label: "تیپاکس", enabled: true, provinces: "all", fee: 150_000, eta: "۱ تا ۲ روز کاری", codAllowed: false, needsAddress: true },
    {
      id: "pickup",
      label: "تحویل حضوری از فروشگاه — پاساژ علاءالدین",
      enabled: true,
      provinces: "all",
      fee: 0,
      eta: "همان روز",
      codAllowed: true,
      needsAddress: false,
    },
  ],
  freeShippingOver: 0,
};

const servesProvince = (m: ShippingMethod, province: string) => m.provinces === "all" || m.provinces.includes(province);

/** روش‌های فعال و مجاز برای این استان، به ترتیب تنظیمات */
export function shippingOptionsFor(province: string, settings: ShippingSettings): ShippingMethod[] {
  return settings.methods.filter((m) => m.enabled && servesProvince(m, province));
}

export function resolveShipping(methodId: string, province: string, settings: ShippingSettings): ShippingMethod {
  const m = settings.methods.find((x) => x.id === methodId && x.enabled);
  if (!m) throw new AdminError("روش ارسال انتخاب‌شده در دسترس نیست", 400);
  /* تحویل حضوری به استان مشتری ربطی ندارد */
  if (m.needsAddress && !servesProvince(m, province)) throw new AdminError(`«${m.label}» به استان ${province} ارسال نمی‌کند`, 400);
  return m;
}
