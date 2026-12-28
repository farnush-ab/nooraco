"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import type { ChangeRequestT } from "@/lib/admin/approvals";
import { TEAM_ROLE_LABEL, type StaffRole } from "@/lib/roles";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { toast } from "./ui/toast";
import { faDate, toman } from "./format";

type Tab = "pending" | "approved" | "rejected";
const TABS: { id: Tab; label: string }[] = [
  { id: "pending", label: "در انتظار تأیید" },
  { id: "approved", label: "تأییدشده" },
  { id: "rejected", label: "ردشده" },
];

const FIELD_LABEL: Record<string, string> = {
  price: "قیمت",
  oldPrice: "قیمت قبل از تخفیف",
  wholesalePrice: "قیمت عمده",
  wholesaleMinQty: "حداقل تعداد عمده",
  tiers: "پله‌های تخفیف",
  costPrice: "بهای تمام‌شده",
};

function show(key: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return key === "price" ? "روی تماس" : "—";
  if (key === "tiers") {
    const t = v as { minQty: number; price: number }[];
    return t.length ? t.map((x) => `از ${x.minQty.toLocaleString("fa-IR")}: ${toman(x.price)}`).join("، ") : "بدون پله";
  }
  if (key === "wholesaleMinQty") return `${Number(v).toLocaleString("fa-IR")} عدد`;
  return typeof v === "number" ? toman(v) : String(v);
}

/** خلاصه‌ی خوانا: «قیمت: ۱۰۰٬۰۰۰ ← ۱۲۰٬۰۰۰ تومان» */
export function changeSummary(r: Pick<ChangeRequestT, "kind" | "changes" | "before">): string[] {
  if (r.kind === "delete") return ["حذف محصول از فروشگاه"];
  if (r.kind === "customer") {
    const g = (x: Record<string, unknown>) => (x.customerType === "wholesale" ? `عمده${Number(x.wholesalePercent) ? ` ${Number(x.wholesalePercent).toLocaleString("fa-IR")}٪` : ""}` : "عادی");
    return [`گروه مشتری: ${g(r.before)} ← ${g(r.changes)}`];
  }
  return Object.keys(r.changes).map((k) => `${FIELD_LABEL[k] || k}: ${show(k, r.before[k])} ← ${show(k, r.changes[k])}`);
}

const roleName = (r: string) => TEAM_ROLE_LABEL[r as StaffRole]?.split("—")[0].trim() || r;

export function ApprovalsView({ reload }: SectionViewProps) {
  const [tab, setTab] = useState<Tab>("pending");
  const [rows, setRows] = useState<ChangeRequestT[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [rejecting, setRejecting] = useState<ChangeRequestT | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      setRows((await adminFetch<{ requests: ChangeRequestT[] }>(`/api/admin/approvals?status=${tab}`)).requests);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن درخواست‌ها انجام نشد");
    }
  }, [tab]);
  useEffect(() => {
    setRows(null);
    void load();
  }, [load]);

  async function decide(r: ChangeRequestT, decision: "approve" | "reject", why = "") {
    setBusy(r.id);
    try {
      await adminFetch(`/api/admin/approvals/${r.id}`, { method: "PATCH", body: JSON.stringify({ decision, note: why }) });
      toast(decision === "approve" ? "تأیید و اعمال شد" : "رد شد");
      await Promise.all([load(), reload()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "انجام نشد", "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>تأیید تغییرات</h1>
          <p>تغییر قیمت و حذف محصول توسط همکاران، تا تأیید شما روی سایت نمی‌رود. هر تأیید در تاریخچه‌ی قیمت محصول ثبت می‌شود.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="وضعیت درخواست">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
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
          rows={rows}
          rowKey={(r) => r.id}
          caption="درخواست‌های تغییر"
          empty={tab === "pending" ? "درخواستی منتظر تأیید نیست." : "موردی نیست."}
          columns={[
            {
              key: "product",
              label: "محصول",
              primary: true,
              render: (r) => (
                <span>
                  {r.productName} <small className="adm-muted" dir="ltr">{r.sku}</small>
                </span>
              ),
            },
            {
              key: "change",
              label: "تغییر",
              render: (r) => (
                <span className="adm-change-lines">
                  {changeSummary(r).map((l) => (
                    <span key={l}>{l}</span>
                  ))}
                </span>
              ),
            },
            { key: "by", label: "درخواست‌دهنده", render: (r) => `${r.requestedBy.name || r.requestedBy.phone} (${roleName(r.requestedBy.role)})` },
            { key: "at", label: "زمان", render: (r) => faDate(r.requestedAt), desktopOnly: true },
            ...(tab === "pending"
              ? []
              : [{ key: "decided", label: "تصمیم", render: (r: ChangeRequestT) => `${r.decidedBy}${r.note ? ` — ${r.note}` : ""}` }]),
          ]}
          actions={
            tab === "pending"
              ? (r) => (
                  <>
                    <Button size="sm" variant="primary" disabled={busy === r.id} onClick={() => void decide(r, "approve")} aria-label={`تأیید تغییر ${r.productName}`}>
                      تأیید
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy === r.id}
                      onClick={() => {
                        setNote("");
                        setRejecting(r);
                      }}
                      aria-label={`رد تغییر ${r.productName}`}
                    >
                      رد
                    </Button>
                  </>
                )
              : undefined
          }
        />
      ) : (
        <p className="adm-muted">در حال خواندن…</p>
      )}
      <ConfirmDialog
        open={!!rejecting}
        title="رد درخواست"
        message={rejecting ? `درخواست «${rejecting.productName}» رد شود؟ چیزی تغییر نمی‌کند.` : ""}
        confirmLabel="رد درخواست"
        tone="danger"
        busy={!!busy}
        onCancel={() => setRejecting(null)}
        onConfirm={() => {
          const r = rejecting;
          setRejecting(null);
          if (r) void decide(r, "reject", note);
        }}
      >
        <Field label="دلیل (اختیاری)" htmlFor="ap-note" hint="به درخواست‌دهنده در همین صفحه نشان داده می‌شود">
          <input id="ap-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </div>
  );
}
