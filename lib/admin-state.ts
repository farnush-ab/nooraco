import { getCatalogMeta, getStoreSettings, type CatalogMeta } from "@/lib/catalog-server";
import { ROLE_SECTIONS, canAccessSection, type AdminSection, type StaffRole } from "@/lib/roles";
import type { StoreSettings } from "@/lib/store-settings";
import type { Faq, Post } from "@/lib/catalog-types";
import { listFaqs, listPosts } from "@/lib/admin/content";
import { listTeam, type TeamMember } from "@/lib/admin/team";
import type { StaffUser } from "@/lib/admin-auth";
import { Product } from "@/models/Product";
import { dashboardAlerts, type DashboardAlerts } from "@/lib/admin/reports";
import { User } from "@/models/User";
import { pendingCount } from "@/lib/admin/approvals";

export interface AdminState {
  me: { name: string; phone: string; role: StaffRole; techExpert: boolean };
  /** تعداد تغییرهای منتظر تأیید — فقط برای مدیر */
  pendingApprovals?: number;
  sections: AdminSection[];
  counts: {
    products: number;
    categories: number;
    brands: number;
    machines: number;
    /** فقط برای نقش‌هایی که بخش مشتریان را می‌بینند؛ وگرنه null */
    customers: number | null;
    productsByCategory: Record<string, number>;
    productsByBrand: Record<string, number>;
    productsByMachine: Record<string, number>;
  };
  /** دسته/برند/مدل چرخ — برای نقش‌هایی که یکی از بخش‌های کاتالوگ را می‌بینند */
  catalog?: CatalogMeta;
  /** همه‌ی مطالب (با پیش‌نویس‌ها) و سؤالات — برای نقش‌هایی که بخش محتوا را می‌بینند */
  content?: { posts: Post[]; faqs: Faq[] };
  /** هشدارهای فروش داشبورد — برای نقش‌هایی که سفارش یا درخواست قطعه می‌بینند */
  alerts?: DashboardAlerts;
  /** فقط برای کسی که بخش تیم را می‌بیند (مالک) */
  team?: TeamMember[];
  /** otp و blockedPhones فقط برای کسی که بخش «ورود و OTP» را می‌بیند */
  settings: Pick<StoreSettings, "brand" | "features" | "content" | "tax" | "wholesale"> & Partial<Pick<StoreSettings, "otp" | "blockedPhones">>;
}

const CATALOG_SECTIONS: AdminSection[] = ["products", "categories", "brands", "machines", "content"];

async function countBy(field: "category" | "brand" | "compatibleMachines"): Promise<Record<string, number>> {
  const ref = "$" + field;
  const pipeline: object[] = field === "compatibleMachines" ? [{ $unwind: ref }] : [];
  pipeline.push({ $group: { _id: ref, n: { $sum: 1 } } });
  const rows = (await Product.aggregate(pipeline as never[])) as { _id: string; n: number }[];
  return Object.fromEntries(rows.filter((r) => r._id).map((r) => [r._id, r.n]));
}

export async function buildAdminState(user: StaffUser): Promise<AdminState> {
  const [meta, settings, products, customers, byCategory, byBrand, byMachine] = await Promise.all([
    getCatalogMeta(),
    getStoreSettings(),
    Product.countDocuments(),
    canAccessSection(user.role, "customers") ? User.countDocuments({ role: "customer" }) : Promise.resolve(null),
    countBy("category"),
    countBy("brand"),
    countBy("compatibleMachines"),
  ]);
  return {
    me: { name: user.name || "", phone: user.phone, role: user.role, techExpert: user.techExpert === true },
    sections: [...ROLE_SECTIONS[user.role]],
    counts: {
      products,
      categories: meta.categories.length,
      brands: meta.brands.length,
      machines: meta.machines.length,
      customers,
      productsByCategory: byCategory,
      productsByBrand: byBrand,
      productsByMachine: byMachine,
    },
    ...(CATALOG_SECTIONS.some((s) => canAccessSection(user.role, s)) ? { catalog: meta } : {}),
    ...(canAccessSection(user.role, "content") ? { content: { posts: await listPosts(), faqs: await listFaqs() } } : {}),
    ...(canAccessSection(user.role, "team") ? { team: await listTeam() } : {}),
    ...(canAccessSection(user.role, "approvals") ? { pendingApprovals: await pendingCount() } : {}),
    ...(canAccessSection(user.role, "orders") || canAccessSection(user.role, "part-requests") ? { alerts: await dashboardAlerts() } : {}),
    settings: {
      brand: settings.brand,
      features: settings.features,
      content: settings.content,
      tax: settings.tax,
      wholesale: settings.wholesale,
      ...(canAccessSection(user.role, "security") ? { otp: settings.otp, blockedPhones: settings.blockedPhones } : {}),
    },
  };
}
