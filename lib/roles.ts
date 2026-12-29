/* نقش‌های کارکنان (سند اصلاحات ۳.۰، بخش ۱۱): مدیر، فروشنده، حسابدار، انباردار، مسئول محتوا.
   «کارشناس فنی» نقش نیست؛ علامتی روی عضو تیم است (تأیید سازگاری و جایگزینی). */
export const STAFF_ROLES = ["owner", "sales", "accountant", "warehouse", "content"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type UserRole = "customer" | StaffRole;

/** نقش‌های نسخه‌ی قبل → نقش امروز (مهاجرت یک‌باره و نشست‌های کهنه) */
export const LEGACY_ROLES: Record<string, StaffRole> = { orders: "sales", support: "sales", catalog: "content" };

export const TEAM_ROLE_LABEL: Record<StaffRole, string> = {
  owner: "مدیر — دسترسی کامل",
  sales: "فروشنده",
  accountant: "حسابدار",
  warehouse: "انباردار",
  content: "مسئول محتوا",
};

/** یک خط توضیح برای فرم تیم */
export const TEAM_ROLE_HINT: Record<StaffRole, string> = {
  owner: "همه‌ی بخش‌ها، تأیید تغییرات حساس، تیم و تنظیمات",
  sales: "سفارش‌ها، مشتریان، تخفیف‌ها، ارسال و درخواست قطعه",
  accountant: "پرداخت‌ها، کیف پول، گزارش‌ها و پیشنهاد قیمت",
  warehouse: "انبار، موجودی، برچسب کالا و ارسال سفارش",
  content: "محصولات، دسته‌ها، برندها، مدل‌ها، سئو و مقاله‌ها",
};

export type AdminSection =
  | "dashboard"
  | "orders"
  | "payments"
  | "wallet"
  | "coupons"
  | "products"
  | "inventory"
  | "categories"
  | "brands"
  | "machines"
  | "customers"
  | "insights"
  | "team"
  | "approvals"
  | "activity"
  | "shipping"
  | "part-requests"
  | "content"
  | "security"
  | "settings"
  | "backup"
  | "reports";

/** کارهای تغییردهنده. «داشبورد»، «گزارش‌ها» و «تاریخچه‌ی فعالیت» فقط دیدنی‌اند. */
export type MutateAction =
  | Exclude<AdminSection, "dashboard" | "reports" | "activity">
  | "orders.cancel"
  | "customers.wholesale"
  /** پیشنهاد/ثبت قیمت محصول؛ غیر از مدیر به صف تأیید می‌رود */
  | "products.price";

export const ALL_SECTIONS: AdminSection[] = [
  "dashboard",
  "orders",
  "payments",
  "wallet",
  "coupons",
  "products",
  "inventory",
  "categories",
  "brands",
  "machines",
  "customers",
  "insights",
  "team",
  "approvals",
  "activity",
  "shipping",
  "part-requests",
  "content",
  "security",
  "settings",
  "backup",
  "reports",
];

export const ROLE_SECTIONS: Record<StaffRole, AdminSection[]> = {
  owner: ALL_SECTIONS,
  sales: ["dashboard", "orders", "payments", "wallet", "coupons", "products", "inventory", "customers", "insights", "shipping", "part-requests", "reports"],
  accountant: ["dashboard", "orders", "payments", "wallet", "coupons", "products", "customers", "reports"],
  warehouse: ["dashboard", "orders", "products", "inventory", "part-requests", "reports"],
  content: ["dashboard", "products", "inventory", "categories", "brands", "machines", "content", "reports"],
};

/** چه کسی (غیر از مدیر) چه کاری می‌تواند بکند. مدیر همه‌چیز را می‌تواند. */
const MUTATORS: Record<MutateAction, Exclude<StaffRole, "owner">[]> = {
  /* تأیید و ارسال سفارش؛ انباردار مرسوله را می‌فرستد */
  orders: ["sales", "warehouse"],
  "orders.cancel": ["sales"],
  payments: ["accountant"],
  /* پول جابه‌جا می‌کند: مدیر و حسابدار */
  wallet: ["accountant"],
  coupons: ["sales"],
  products: ["content"],
  /* پیشنهاد قیمت؛ اعمالش با تأیید مدیر */
  "products.price": ["content", "accountant"],
  inventory: ["warehouse"],
  categories: ["content"],
  brands: ["content"],
  machines: ["content"],
  customers: ["sales"],
  /* تأیید حساب عمده و درصد تخفیف روی پول اثر دارد */
  "customers.wholesale": ["sales"],
  insights: ["sales"],
  shipping: ["sales"],
  "part-requests": ["sales", "warehouse"],
  content: ["content"],
  team: [],
  approvals: [],
  security: [],
  settings: [],
  backup: [],
};

export function isStaffRole(role?: string | null): role is StaffRole {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

/** نقش ذخیره‌شده (شاید قدیمی) → نقش امروز، یا null برای مشتری */
export function normalizeRole(role?: string | null): StaffRole | null {
  if (isStaffRole(role)) return role;
  return (role && LEGACY_ROLES[role]) || null;
}

export function canAccessSection(role: StaffRole, section: AdminSection): boolean {
  return ROLE_SECTIONS[role].includes(section);
}

export function canMutate(role: StaffRole, action: MutateAction): boolean {
  if (role === "owner") return true;
  return MUTATORS[action].includes(role);
}

/** بهای تمام‌شده و سود فقط برای مدیر و حسابدار */
export function canSeeCost(role: StaffRole): boolean {
  return role === "owner" || role === "accountant";
}

/** تغییر قیمت بی‌واسطه فقط مدیر؛ بقیه پیشنهاد می‌دهند */
export function needsApproval(role: StaffRole): boolean {
  return role !== "owner";
}

/** برچسب فارسی هر نوع کار، برای فیلتر و گزارش */
export const ACTION_LABEL: Record<string, string> = {
  orders: "سفارش",
  "orders.cancel": "لغو سفارش",
  payments: "پرداخت",
  wallet: "کیف پول",
  coupons: "تخفیف",
  products: "محصول",
  "products.price": "قیمت",
  inventory: "انبار",
  categories: "دسته‌بندی",
  brands: "برند",
  machines: "مدل چرخ",
  customers: "مشتری",
  "customers.wholesale": "حساب عمده",
  insights: "شناخت مشتری",
  team: "تیم",
  approvals: "تأیید تغییرات",
  shipping: "ارسال",
  "part-requests": "درخواست قطعه",
  content: "محتوا",
  security: "امنیت",
  settings: "تنظیمات",
  backup: "پشتیبان",
};
