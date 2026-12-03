"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import type { PublicPartRequest } from "@/lib/sales/requests";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { toast } from "./ui/toast";
import { fa, faDate } from "./format";

type Status = PublicPartRequest["status"];
const LABEL: Record<Status, string> = { new: "جدید", answered: "پاسخ‌داده", closed: "بسته" };
interface Page {
  items: PublicPartRequest[];
  total: number;
  counts: Partial<Record<Status, number>>;
}

export function PartRequestsView(_props: SectionViewProps) {
  const [status, setStatus] = useState<Status | "">("new");
  const [data, setData] = useState<Page | null>(null);
  const [open, setOpen] = useState<PublicPartRequest | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await adminFetch<Page>(`/api/admin/part-requests?status=${status}`));
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن درخواست‌ها انجام نشد", "error");
    }
  }, [status]);
  useEffect(() => void load(), [load]);

  async function act(body: Record<string, unknown>, success: string) {
    if (!open) return;
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/api/admin/part-requests/${encodeURIComponent(open.no)}`, { method: "PATCH", body: JSON.stringify(body) });
      toast(success);
      setOpen(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>درخواست قطعه</h1>
          <p>قطعه‌هایی که مشتری در سایت پیدا نکرده؛ پاسخ با پیامک به او می‌رسد.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="وضعیت درخواست">
        {([["new", LABEL.new], ["answered", LABEL.answered], ["closed", LABEL.closed], ["", "همه"]] as [Status | "", string][]).map(([id, label]) => (
          <button key={id || "all"} type="button" role="tab" aria-selected={status === id} className={status === id ? "on" : ""} onClick={() => setStatus(id)}>
            {label}
            {id && data?.counts[id] ? ` (${fa(data.counts[id]!)})` : ""}
          </button>
        ))}
      </div>
      {data ? (
        <DataList
          rows={data.items}
          rowKey={(r) => r.no}
          onRowClick={(r) => {
            setError("");
            setAnswer(r.answer);
            setOpen(r);
          }}
          caption="درخواست‌های قطعه"
          empty="درخواستی در این فهرست نیست."
          columns={[
            {
              key: "what",
              label: "درخواست",
              primary: true,
              render: (r) => (
                <span>
                  {r.description.slice(0, 60)}
                  {r.description.length > 60 ? "…" : ""}
                  <small className="adm-sub">
                    {r.no} — {faDate(r.createdAt)}
                  </small>
                </span>
              ),
            },
            { key: "machine", label: "مدل چرخ", render: (r) => r.machine || "—" },
            { key: "who", label: "مشتری", render: (r) => r.name || r.phone },
            { key: "status", label: "وضعیت", render: (r) => LABEL[r.status] },
          ]}
        />
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}

      <Sheet
        open={!!open}
        title={open ? `درخواست ${open.no}` : ""}
        onClose={() => setOpen(null)}
        footer={
          open && open.status !== "closed" ? (
            <>
              <Button onClick={() => void act({ action: "close" }, "درخواست بسته شد")} disabled={busy}>
                بستن
              </Button>
              <Button variant="primary" onClick={() => void act({ action: "answer", answer }, "پاسخ ثبت شد")} disabled={busy}>
                ثبت پاسخ و پیامک
              </Button>
            </>
          ) : null
        }
      >
        {open ? (
          <>
            {error ? (
              <p className="adm-form-error" role="alert">
                {error}
              </p>
            ) : null}
            <dl className="adm-info-list">
              <div>
                <dt>مشتری</dt>
                <dd>
                  {open.name || "—"}{" "}
                  <a href={`tel:${open.phone}`} dir="ltr">
                    {open.phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt>مدل چرخ</dt>
                <dd>{open.machine || "—"}</dd>
              </div>
            </dl>
            <p className="adm-order-block">{open.description}</p>
            {open.images.length ? (
              <div className="adm-images adm-order-block">
                {open.images.map((src) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="adm-image">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="عکس قطعه" />
                  </a>
                ))}
              </div>
            ) : null}
            {open.status !== "closed" ? (
              <Field label="پاسخ" htmlFor="pr-answer" hint="مثلاً «موجود است، کد DT-3، قیمت …»" className="adm-order-block">
                <textarea id="pr-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={4} />
              </Field>
            ) : (
              <p className="adm-order-block">پاسخ: {open.answer || "—"}</p>
            )}
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
