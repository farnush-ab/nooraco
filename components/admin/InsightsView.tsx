"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import { SEGMENTS, SEGMENT_HINT, SEGMENT_LABEL, type InsightCustomer, type InsightsOverview } from "@/lib/admin/insights-shared";
import { canMutate } from "@/lib/roles";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { toast } from "./ui/toast";
import { fa, faDate, toman } from "./format";

export function InsightsView({ state }: SectionViewProps) {
  const [data, setData] = useState<InsightsOverview | null>(null);
  const [target, setTarget] = useState<InsightCustomer | null>(null);
  const [percent, setPercent] = useState("10");
  const [days, setDays] = useState("14");
  const [busy, setBusy] = useState(false);
  const canNudge = canMutate(state.me.role, "insights");

  const load = useCallback(async () => {
    try {
      setData(await adminFetch<InsightsOverview>("/api/admin/insights"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن انجام نشد", "error");
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function nudge() {
    if (!target) return;
    setBusy(true);
    try {
      const { coupon } = await adminFetch<{ coupon: { code: string } }>("/api/admin/insights/nudge", { method: "POST", body: JSON.stringify({ phone: target.phone, percent, days }) });
      toast(`کد ${coupon.code} ساخته و پیامک شد`);
      setTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "انجام نشد", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p className="adm-state">در حال بارگذاری…</p>;
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>شناخت مشتری</h1>
          <p>مشتری‌ها بر اساس تعداد و تازگی خرید. مشتری «در خطر» را با یک کد تخفیف شخصی برگردانید.</p>
        </div>
      </div>
      <div className="adm-stat-grid">
        {SEGMENTS.map((s) => (
          <div key={s} className="adm-stat-card" title={SEGMENT_HINT[s]}>
            <span className="adm-stat-label">{SEGMENT_LABEL[s]}</span>
            <span className="adm-stat-value">{fa(data.counts[s])}</span>
            <small className="adm-sub">{SEGMENT_HINT[s]}</small>
          </div>
        ))}
      </div>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2>در خطر — پرخریدترین اول</h2>
        </div>
        <div className="adm-card-pad">
          <DataList
            rows={data.atRisk}
            rowKey={(c) => c.phone}
            caption="مشتریان در خطر"
            empty="مشتری در خطری نیست."
            columns={[
              { key: "who", label: "مشتری", primary: true, render: (c) => (<span>{c.name || "بی‌نام"} <span dir="ltr">{c.phone}</span></span>) },
              { key: "orders", label: "سفارش", render: (c) => fa(c.orders) },
              { key: "spent", label: "خرید", render: (c) => toman(c.spent) },
              { key: "last", label: "آخرین خرید", render: (c) => `${fa(c.daysSince)} روز پیش (${faDate(c.lastOrderAt, false)})` },
            ]}
            actions={canNudge ? (c) => <Button size="sm" onClick={() => setTarget(c)} aria-label={`پیامک بازگشت به ${c.name || c.phone}`}>پیامک بازگشت</Button> : undefined}
          />
        </div>
      </section>
      <ConfirmDialog
        open={!!target}
        title="کد تخفیف شخصی و پیامک بازگشت"
        message={target ? `برای ${target.name || target.phone} یک کد شخصی ساخته و پیامک می‌شود.` : ""}
        confirmLabel="ساخت و ارسال"
        busy={busy}
        onCancel={() => setTarget(null)}
        onConfirm={() => void nudge()}
      >
        <div className="adm-form-grid">
          <Field label="درصد تخفیف" htmlFor="in-percent">
            <input id="in-percent" dir="ltr" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} />
          </Field>
          <Field label="مهلت (روز)" htmlFor="in-days">
            <input id="in-days" dir="ltr" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </div>
      </ConfirmDialog>
    </div>
  );
}
