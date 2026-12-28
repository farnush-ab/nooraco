"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import type { SalesReport } from "@/lib/admin/reports";
import type { SectionViewProps } from "./sections";
import { BarChart } from "./BarChart";
import { DataList } from "./ui/DataList";
import { fa, toman } from "./format";

const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} میلیون` : fa(n));

export function ReportsView(_props: SectionViewProps) {
  const [r, setR] = useState<SalesReport | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    adminFetch<SalesReport>("/api/admin/reports")
      .then(setR)
      .catch((err) => setError(err instanceof Error ? err.message : "خواندن گزارش انجام نشد"));
  }, []);
  if (error) return <p className="adm-form-error" role="alert">{error}</p>;
  if (!r) return <p className="adm-state">در حال بارگذاری…</p>;
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>گزارش‌ها</h1>
          <p>فروش خالص ۱۲ ماه اخیر — مبلغ کالاها پس از تخفیف، بدون ارسال و مالیات؛ فقط سفارش‌های پرداخت‌شده و لغونشده.</p>
        </div>
      </div>
      <div className="adm-stat-grid">
        <div className="adm-stat-card">
          <span className="adm-stat-label">فروش ۱۲ ماه</span>
          <span className="adm-stat-value">{short(r.totals.revenue)}</span>
        </div>
        <div className="adm-stat-card">
          <span className="adm-stat-label">تعداد سفارش</span>
          <span className="adm-stat-value">{fa(r.totals.orders)}</span>
        </div>
        <div className="adm-stat-card">
          <span className="adm-stat-label">میانگین سفارش</span>
          <span className="adm-stat-value">{short(r.totals.avg)}</span>
        </div>
      </div>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2>فروش ماهانه (تومان)</h2>
        </div>
        <div className="adm-card-pad">
          <BarChart label="فروش ماهانه" format={short} rows={r.months.map((m) => ({ name: m.label, value: m.revenue, note: m.orders ? `${fa(m.orders)} سفارش` : undefined }))} />
        </div>
      </section>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2>پرفروش‌ترین کدهای قطعه</h2>
        </div>
        <div className="adm-card-pad">
          <DataList
            rows={r.topSkus}
            rowKey={(s) => s.sku}
            caption="پرفروش‌ترین کدهای قطعه"
            empty="هنوز فروشی نیست."
            columns={[
              { key: "sku", label: "کد", primary: true, render: (s) => (<span><span dir="ltr">{s.sku}</span><small className="adm-sub">{s.name}</small></span>) },
              { key: "qty", label: "تعداد", render: (s) => fa(s.qty) },
              { key: "rev", label: "فروش", render: (s) => toman(s.revenue) },
            ]}
          />
        </div>
      </section>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2>فروش به تفکیک برند</h2>
        </div>
        <div className="adm-card-pad">
          <BarChart label="فروش برندها" format={short} rows={r.byBrand.map((b) => ({ name: b.name, value: b.revenue }))} />
        </div>
      </section>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2>فروش به تفکیک استان</h2>
        </div>
        <div className="adm-card-pad">
          <BarChart label="فروش استان‌ها" format={short} rows={r.byProvince.map((p) => ({ name: p.name, value: p.revenue, note: `${fa(p.orders)} سفارش` }))} />
        </div>
      </section>
    </div>
  );
}
