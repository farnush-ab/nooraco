"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import type { PaymentRow } from "@/lib/admin/payments";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { toast } from "./ui/toast";
import { faDate, toman } from "./format";

const STATUS_LABEL: Record<PaymentRow["status"], string> = { pending: "در انتظار", paid: "موفق", failed: "ناموفق" };
const TABS: { id: "" | PaymentRow["status"]; label: string }[] = [
  { id: "", label: "همه" },
  { id: "pending", label: "در انتظار" },
  { id: "paid", label: "موفق" },
  { id: "failed", label: "ناموفق" },
];

export function PaymentsView(_props: SectionViewProps) {
  const [rows, setRows] = useState<PaymentRow[] | null>(null);
  const [tab, setTab] = useState<"" | PaymentRow["status"]>("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setRows((await adminFetch<{ payments: PaymentRow[] }>("/api/admin/payments")).payments);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن پرداخت‌ها انجام نشد");
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function recheck(r: PaymentRow) {
    setBusy(r.transid);
    try {
      const res = await adminFetch<{ paid: boolean; pending: boolean }>("/api/admin/payments", { method: "POST", body: JSON.stringify({ kind: r.kind, ref: r.ref }) });
      toast(res.paid ? "پرداخت تأیید شد" : res.pending ? "درگاه هنوز جواب نداده؛ کمی بعد دوباره بررسی کنید" : "پرداخت انجام نشده است", res.paid ? undefined : "error");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "بررسی انجام نشد", "error");
    } finally {
      setBusy("");
    }
  }

  const shown = (rows || []).filter((r) => !tab || r.status === tab);
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>پرداخت‌ها</h1>
          <p>هر بار رفتن مشتری به درگاه (سفارش یا شارژ کیف پول). پرداختی که «در انتظار» مانده را از خود درگاه بپرسید.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="وضعیت پرداخت">
        {TABS.map((t) => (
          <button key={t.id || "all"} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {rows ? (
        <DataList
          rows={shown}
          rowKey={(r) => `${r.kind}-${r.transid}`}
          caption="پرداخت‌ها"
          empty="پرداختی نیست."
          columns={[
            {
              key: "ref",
              label: "مورد",
              primary: true,
              render: (r) => (
                <span>
                  {r.kind === "order" ? "سفارش" : "شارژ کیف پول"} <span dir="ltr">{r.ref}</span>
                  <small className="adm-sub">
                    {r.name || r.phone} — {faDate(r.createdAt)}
                  </small>
                </span>
              ),
            },
            { key: "amount", label: "مبلغ", render: (r) => toman(r.amount) },
            { key: "status", label: "وضعیت", render: (r) => `${STATUS_LABEL[r.status]}${r.sandbox ? " (آزمایشی)" : ""}` },
            { key: "gw", label: "درگاه", desktopOnly: true, render: (r) => (r.gateway === "zarinpal" ? "زرین‌پال" : "آقای پرداخت") },
          ]}
          actions={(r) =>
            r.status !== "paid" ? (
              <Button size="sm" disabled={!!busy} onClick={() => void recheck(r)} aria-label={`بررسی دوباره‌ی ${r.ref}`}>
                بررسی دوباره
              </Button>
            ) : null
          }
        />
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}
    </div>
  );
}
