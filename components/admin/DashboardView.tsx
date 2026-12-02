"use client";

import { Box, Factory, FolderTree, Tag, Users, type LucideIcon } from "lucide-react";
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
