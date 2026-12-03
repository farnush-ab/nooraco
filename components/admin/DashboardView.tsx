"use client";

import Link from "next/link";
import { Box, Factory, FolderTree, Tag, Users, type LucideIcon } from "lucide-react";
import type { AdminSection } from "@/lib/roles";
import type { SectionViewProps } from "./sections";

const fa = (n: number) => n.toLocaleString("fa-IR");

type CountKey = "products" | "categories" | "brands" | "machines" | "customers";

const STATS: { key: CountKey; label: string; icon: LucideIcon }[] = [
  { key: "products", label: "محصولات", icon: Box },
  { key: "categories", label: "دسته‌ها", icon: FolderTree },
  { key: "brands", label: "برندها", icon: Tag },
  { key: "machines", label: "مدل‌های چرخ", icon: Factory },
  { key: "customers", label: "مشتریان", icon: Users },
];

export function DashboardView({ state }: SectionViewProps) {
  const b = state.settings.brand;
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>داشبورد</h1>
          <p>نمای کلی فروشگاه {b.name}</p>
        </div>
      </div>

      {state.alerts ? <SalesAlerts alerts={state.alerts} sections={state.sections} /> : null}

      <div className="adm-stat-grid">
        {STATS.filter(({ key }) => state.counts[key] !== null).map(({ key, label, icon: Icon }) => (
          <div key={key} className="adm-stat-card" data-stat={key}>
            <span className="adm-stat-label">
              <Icon aria-hidden />
              {label}
            </span>
            <span className="adm-stat-value">{fa(state.counts[key] ?? 0)}</span>
          </div>
        ))}
      </div>

      <section className="adm-card">
        <div className="adm-card-head">
          <h2>اطلاعات فروشگاه</h2>
        </div>
        <dl className="adm-card-pad adm-info-list">
          <div>
            <dt>نام</dt>
            <dd>{b.name}</dd>
          </div>
          <div>
            <dt>شعار</dt>
            <dd>{b.slogan || "—"}</dd>
          </div>
          <div>
            <dt>تلفن</dt>
            <dd dir="ltr" style={{ textAlign: "right" }}>{b.phone || "—"}</dd>
          </div>
          <div>
            <dt>ایمیل</dt>
            <dd dir="ltr" style={{ textAlign: "right" }}>{b.email || "—"}</dd>
          </div>
          <div>
            <dt>آدرس</dt>
            <dd>{b.address || "—"}</dd>
          </div>
          <div>
            <dt>اینستاگرام</dt>
            <dd dir="ltr" style={{ textAlign: "right" }}>{b.instagram || "—"}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function SalesAlerts({ alerts, sections }: { alerts: NonNullable<SectionViewProps["state"]["alerts"]>; sections: AdminSection[] }) {
  const items: { section: AdminSection; label: string; n: number }[] = [
    { section: "orders", label: "سفارش منتظر تأیید", n: alerts.pendingOrders },
    { section: "payments", label: "پرداخت در انتظار بررسی", n: alerts.payPending },
    { section: "part-requests", label: "درخواست قطعه‌ی بی‌پاسخ", n: alerts.newPartRequests },
    { section: "customers", label: "درخواست عمده‌ی منتظر", n: alerts.pendingWholesale },
  ];
  return (
    <>
      <div className="adm-stat-grid">
        <div className="adm-stat-card">
          <span className="adm-stat-label">سفارش امروز</span>
          <span className="adm-stat-value">{fa(alerts.today.orders)}</span>
        </div>
        <div className="adm-stat-card">
          <span className="adm-stat-label">فروش پرداخت‌شده‌ی امروز (تومان)</span>
          <span className="adm-stat-value">{fa(alerts.today.revenue)}</span>
        </div>
      </div>
      <div className="adm-alerts" aria-label="کارهای منتظر">
        {items
          .filter((i) => sections.includes(i.section))
          .map((i) => (
            <Link key={i.section} href={`/admin?s=${i.section}`} className={`adm-alert${i.n ? " hot" : ""}`}>
              <span>{i.label}</span>
              <strong>{fa(i.n)}</strong>
            </Link>
          ))}
      </div>
    </>
  );
}
