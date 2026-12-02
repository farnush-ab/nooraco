export const STAFF_ROLES = ["owner", "orders", "catalog", "support"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type UserRole = "customer" | StaffRole;

export const TEAM_ROLE_LABEL: Record<StaffRole, string> = {
  owner: "مالک — دسترسی کامل",
  orders: "مدیر سفارش‌ها",
  catalog: "مدیر کاتالوگ",
  support: "پشتیبانی",
};

export type AdminSection =
  | "dashboard"
  | "orders"
  | "payments"
  | "wallet"
  | "coupons"
  | "products"
  | "categories"
  | "brands"
  | "machines"
  | "customers"
  | "insights"
  | "team"
  | "shipping"
  | "part-requests"
  | "content"
  | "security"
  | "settings"
  | "reports";

/** کارهای تغییردهنده. «داشبورد» و «گزارش‌ها» فقط دیدنی‌اند. */
export type MutateAction = Exclude<AdminSection, "dashboard" | "reports"> | "orders.cancel" | "customers.wholesale";

const ALL_SECTIONS: AdminSection[] = [
  "dashboard",
  "orders",
  "payments",
  "wallet",
  "coupons",
  "products",
  "categories",
  "brands",
  "machines",
  "customers",
  "insights",
  "team",
  "shipping",
  "part-requests",
  "content",
  "security",
  "settings",
  "reports",
];

export const ROLE_SECTIONS: Record<StaffRole, AdminSection[]> = {
  owner: ALL_SECTIONS,
  orders: ["dashboard", "orders", "payments", "wallet", "coupons", "customers", "insights", "shipping", "part-requests", "reports"],
  catalog: ["dashboard", "products", "categories", "brands", "machines", "content", "insights", "reports"],
  support: ["dashboard", "orders", "wallet", "coupons", "customers", "insights", "part-requests", "reports"],
};

/** چه کسی (غیر از مالک) چه کاری می‌تواند بکند. مالک همه‌چیز را می‌تواند. */
const MUTATORS: Record<MutateAction, Exclude<StaffRole, "owner">[]> = {
  orders: ["orders", "support"],
  "orders.cancel": ["orders"],
  payments: ["orders"],
  /* پول جابه‌جا می‌کند: فقط مالک و مدیر سفارش‌ها. پشتیبانی فقط می‌بیند. */
  wallet: ["orders"],
  coupons: ["orders"],
  products: ["catalog"],
  categories: ["catalog"],
  brands: ["catalog"],
  machines: ["catalog"],
  customers: ["orders", "support"],
  /* تأیید حساب عمده و درصد تخفیف روی پول اثر دارد */
  "customers.wholesale": ["orders"],
  insights: ["orders", "support"],
  shipping: ["orders"],
  "part-requests": ["orders", "support"],
  content: ["catalog"],
  team: [],
  security: [],
  settings: [],
};

export function isStaffRole(role?: string | null): role is StaffRole {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

export function canAccessSection(role: StaffRole, section: AdminSection): boolean {
  return ROLE_SECTIONS[role].includes(section);
}

export function canMutate(role: StaffRole, action: MutateAction): boolean {
  if (role === "owner") return true;
  return MUTATORS[action].includes(role);
}
