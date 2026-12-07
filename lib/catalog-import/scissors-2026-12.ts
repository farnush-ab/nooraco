/* دسته‌بندی نوراکو (نمودار «دسته‌بندی محصولات نورا») و فهرست قیچی‌ها (Nooraco_scissors_codes_updated.docx).
   قیمت‌ها در فایل کوتاه‌شده بودند (هزار تومان)؛ این‌جا به تومان کامل‌اند. عکس‌ها در
   public/catalog-import/scissors-2026-12/ هستند و هنگام درون‌ریزی برای هر کالا جدا آپلود می‌شوند. */
import type { CategoryIcon } from "@/lib/catalog-types";

export interface ImportCategory {
  id: string;
  name: string;
  en: string;
  icon: CategoryIcon;
  parent: string | null;
}

/** ترتیب همین آرایه ترتیب نمایش است (ریشه‌ها و فرزندان هر ریشه جدا مرتب می‌شوند). */
export const CATEGORIES: ImportCategory[] = [
  { id: "cutting-tools", name: "ابزار برش", en: "Cutting Tools", icon: "blade", parent: null },
  { id: "measuring-tools", name: "ابزار اندازه‌گیری", en: "Measuring Tools", icon: "gear", parent: null },
  { id: "spare-parts", name: "قطعات یدکی چرخ خیاطی", en: "Spare Parts", icon: "gear", parent: null },
  { id: "accessories", name: "اکسسوری‌های خیاطی", en: "Sewing Accessories", icon: "bobbin", parent: null },
  { id: "folders-feet", name: "فولدر و پایه", en: "Folders & Feet", icon: "foot", parent: null },
  { id: "needles", name: "سوزن‌ها", en: "Needles", icon: "needle", parent: null },
  { id: "machines", name: "ماشین‌آلات", en: "Machines", icon: "machine", parent: null },

  /* پنل فقط دو سطح دارد؛ «تیغ‌ها» و «قیچی‌ها»ی نمودار به‌صورت زیردسته‌های مستقیم «ابزار برش» آمده‌اند */
  { id: "blades-vertical", name: "تیغ قیچی عمودبر", en: "Straight Knife Blades", icon: "blade", parent: "cutting-tools" },
  { id: "blades-sewing", name: "تیغ چرخ خیاطی", en: "Sewing Machine Blades", icon: "blade", parent: "cutting-tools" },
  { id: "blades-machinery", name: "تیغ ماشین‌آلات", en: "Machinery Blades", icon: "blade", parent: "cutting-tools" },
  { id: "scissors-thread", name: "قیچی‌های سرنخ‌زن", en: "Thread Clippers", icon: "scissor", parent: "cutting-tools" },
  { id: "scissors", name: "قیچی‌های خیاطی", en: "Tailoring Scissors", icon: "scissor", parent: "cutting-tools" },
  { id: "scissors-other", name: "سایر قیچی‌ها", en: "Other Scissors", icon: "scissor", parent: "cutting-tools" },

  { id: "rulers", name: "خط‌کش", en: "Rulers", icon: "gear", parent: "measuring-tools" },
  { id: "tape-measures", name: "متر", en: "Tape Measures", icon: "gear", parent: "measuring-tools" },

  { id: "folders", name: "فولدرها", en: "Folders", icon: "foot", parent: "folders-feet" },
  { id: "presser-feet", name: "پایه‌های چرخ خیاطی", en: "Presser Feet", icon: "foot", parent: "folders-feet" },

  { id: "machine-needles", name: "سوزن چرخ خیاطی", en: "Machine Needles", icon: "needle", parent: "needles" },
  { id: "pins", name: "سوزن ته‌گرد", en: "Pins", icon: "needle", parent: "needles" },
];

/** کالاهای نمایشیِ لندینگ قدیم که با کاتالوگ واقعی جایگزین می‌شوند */
export const DEMO_PRODUCT_IDS = ["pin-dbx1-100", "pin-sc-10", "sh-bob-25", "sh-gear-ddl"];

export interface ImportProduct {
  sku: string;
  name: string;
  price: number;
  category: string;
  brand: string;
  image: string;
  featured?: boolean;
}

const T = 1000; // قیمت‌های فایل به هزار تومان بود
const p = (sku: string, name: string, k: number, category: string, image: number, extra: Partial<ImportProduct> = {}): ImportProduct => ({
  sku,
  name,
  price: k * T,
  category,
  brand: "pin",
  image: `image${image}.jpg`,
  ...extra,
});

export const PRODUCTS: ImportProduct[] = [
  p("1084", "قیچی قرمز پین ۸", 1600, "scissors", 1),
  p("1094", "قیچی قرمز پین ۹", 1700, "scissors", 2),
  p("1104", "قیچی قرمز پین ۱۰", 1800, "scissors", 3, { featured: true }),
  p("1114", "قیچی قرمز پین ۱۱", 1900, "scissors", 3),
  p("1124", "قیچی قرمز پین ۱۲", 2100, "scissors", 3),
  p("08", "قیچی مشکی پین ۸", 1300, "scissors", 4),
  p("09", "قیچی مشکی پین ۹", 1350, "scissors", 4),
  p("10", "قیچی مشکی پین ۱۰", 1450, "scissors", 4),
  p("11", "قیچی مشکی پین ۱۱", 1550, "scissors", 4),
  p("12", "قیچی مشکی پین ۱۲", 1650, "scissors", 4),
  p("BRT-8", "قیچی برزیل پین ۸", 1300, "scissors", 5),
  p("BRT-9", "قیچی برزیل پین ۹", 1350, "scissors", 5),
  p("BRT-10", "قیچی برزیل پین ۱۰", 1500, "scissors", 5),
  p("BRT-12", "قیچی برزیل پین ۱۲", 2000, "scissors", 5),
  p("7205", "قیچی ژاپنی جدید پین ۸", 1750, "scissors", 6),
  p("7230", "قیچی ژاپنی جدید پین ۹", 1900, "scissors", 6),
  p("7250", "قیچی ژاپنی جدید پین ۱۰", 2150, "scissors", 6, { featured: true }),
  p("7280", "قیچی ژاپنی جدید پین ۱۱", 2200, "scissors", 7),
  p("7300", "قیچی ژاپنی جدید پین ۱۲", 2300, "scissors", 7),
  p("JPT-10", "قیچی پین JPT ۱۰", 1850, "scissors", 8),
  p("JPT-11", "قیچی پین JPT ۱۱", 2100, "scissors", 8),
  p("JPT-12", "قیچی پین JPT ۱۲", 2200, "scissors", 8),
  p("1104L", "قیچی چپ‌دست پین", 1700, "scissors", 9),
  p("230", "قیچی دالبر پین", 1350, "scissors", 10),
  p("S10", "قیچی پین S10", 1550, "scissors", 11),
  p("4073", "قیچی سراجی پین ۴۰۷۳", 1000, "scissors-other", 12),
  p("4083", "قیچی سراجی پین ۴۰۸۳", 1050, "scissors-other", 13),
  p("4093", "قیچی سراجی پین ۴۰۹۳", 1100, "scissors-other", 13),
  p("D8", "قیچی سراجی جدید پین", 1130, "scissors-other", 14),
  p("5293", "قیچی سوییچی جدید پین", 400, "scissors-other", 15),
  p("1455", "قیچی سرنخ‌زن پین با تیغ اضافه", 200, "scissors-thread", 16, { featured: true }),
  p("TC-111", "قیچی سرنخ‌زن", 100, "scissors-thread", 17, { brand: "" }),
  p("1052", "قیچی سرنخ‌زن پین", 150, "scissors-thread", 18),
  p("696A", "قیچی شارژی پین", 14000, "scissors-other", 19),
  p("696-PRO", "قیچی شارژی پین ۶۹۶ پرو", 19000, "scissors-other", 22, { featured: true }),
  p("696", "قیچی شارژی پین معمولی", 12500, "scissors-other", 20),
];

export const IMAGE_DIR = "catalog-import/scissors-2026-12";
