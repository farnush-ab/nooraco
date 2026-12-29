import type { ComponentType } from "react";
import {
  BadgePercent,
  BarChart3,
  Box,
  ClipboardCheck,
  History,
  CreditCard,
  Factory,
  FileText,
  FolderTree,
  Inbox,
  KeyRound,
  LayoutGrid,
  LineChart,
  Package,
  Settings,
  DatabaseBackup,
  ShieldCheck,
  Tag,
  Truck,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { AdminSection } from "@/lib/roles";
import type { AdminState } from "@/lib/admin-state";
import { DashboardView } from "./DashboardView";
import { CategoriesView } from "./CategoriesView";
import { BrandsView } from "./BrandsView";
import { MachinesView } from "./MachinesView";
import { ProductsView } from "./ProductsView";
import { ContentView } from "./ContentView";
import { SettingsView } from "./SettingsView";
import { SecurityView } from "./SecurityView";
import { TeamView } from "./TeamView";
import { OrdersView } from "./OrdersView";
import { PaymentsView } from "./PaymentsView";
import { WalletView } from "./WalletView";
import { CouponsView } from "./CouponsView";
import { ShippingView } from "./ShippingView";
import { CustomersView } from "./CustomersView";
import { PartRequestsView } from "./PartRequestsView";
import { InsightsView } from "./InsightsView";
import { ReportsView } from "./ReportsView";
import { BackupView } from "./BackupView";
import { ApprovalsView } from "./ApprovalsView";
import { ActivityView } from "./ActivityView";
import { InventoryView } from "./InventoryView";

export interface SectionViewProps {
  state: AdminState;
  reload: () => Promise<void>;
}

export interface SectionDef {
  id: AdminSection;
  label: string;
  icon: LucideIcon;
  group: string;
  /** بخشی که هنوز View ندارد در منو نمی‌آید — هیچ لینک مرده‌ای نداریم. */
  View?: ComponentType<SectionViewProps>;
}

export const SECTIONS: SectionDef[] = [
  { id: "dashboard", label: "داشبورد", icon: LayoutGrid, group: "کلی", View: DashboardView },
  { id: "orders", label: "سفارش‌ها", icon: Package, group: "فروش", View: OrdersView },
  { id: "payments", label: "پرداخت‌ها", icon: CreditCard, group: "فروش", View: PaymentsView },
  { id: "wallet", label: "کیف پول مشتریان", icon: Wallet, group: "فروش", View: WalletView },
  { id: "coupons", label: "تخفیف‌ها", icon: BadgePercent, group: "فروش", View: CouponsView },
  { id: "products", label: "محصولات", icon: Box, group: "فروشگاه", View: ProductsView },
  { id: "categories", label: "دسته‌بندی‌ها", icon: FolderTree, group: "فروشگاه", View: CategoriesView },
  { id: "brands", label: "برندها", icon: Tag, group: "فروشگاه", View: BrandsView },
  { id: "machines", label: "مدل‌های چرخ", icon: Factory, group: "فروشگاه", View: MachinesView },
  { id: "inventory", label: "انبار", icon: Warehouse, group: "فروشگاه", View: InventoryView },
  { id: "customers", label: "مشتریان", icon: Users, group: "افراد", View: CustomersView },
  { id: "insights", label: "شناخت مشتری", icon: LineChart, group: "افراد", View: InsightsView },
  { id: "team", label: "تیم ادمین", icon: ShieldCheck, group: "افراد", View: TeamView },
  { id: "approvals", label: "تأیید تغییرات", icon: ClipboardCheck, group: "افراد", View: ApprovalsView },
  { id: "activity", label: "فعالیت کارکنان", icon: History, group: "افراد", View: ActivityView },
  { id: "shipping", label: "ارسال", icon: Truck, group: "عملیات", View: ShippingView },
  { id: "part-requests", label: "درخواست قطعه", icon: Inbox, group: "عملیات", View: PartRequestsView },
  { id: "content", label: "محتوای سایت", icon: FileText, group: "محتوا", View: ContentView },
  { id: "security", label: "ورود و OTP", icon: KeyRound, group: "امنیت", View: SecurityView },
  { id: "settings", label: "تنظیمات فروشگاه", icon: Settings, group: "پلتفرم", View: SettingsView },
  { id: "reports", label: "گزارش‌ها", icon: BarChart3, group: "پلتفرم", View: ReportsView },
  { id: "backup", label: "پشتیبان‌گیری", icon: DatabaseBackup, group: "پلتفرم", View: BackupView },
];

/** بخش‌هایی که این نقش می‌بیند و View دارند، گروه‌بندی‌شده به ترتیب SECTIONS */
export function visibleGroups(allowed: AdminSection[]): { group: string; items: SectionDef[] }[] {
  const out: { group: string; items: SectionDef[] }[] = [];
  for (const s of SECTIONS) {
    if (!s.View || !allowed.includes(s.id)) continue;
    const last = out[out.length - 1];
    if (last && last.group === s.group) last.items.push(s);
    else out.push({ group: s.group, items: [s] });
  }
  return out;
}
