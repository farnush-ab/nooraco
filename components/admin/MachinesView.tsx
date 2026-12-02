"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL, type Machine, type MachineType } from "@/lib/catalog-types";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { useAdminAction } from "./ui/useAdminAction";

const fa = (n: number) => n.toLocaleString("fa-IR");

interface Draft {
  id?: string;
  brand: string;
  model: string;
  type: MachineType;
}

export function MachinesView({ state, reload }: SectionViewProps) {
  const machines = state.catalog?.machines || [];
  const brands = state.catalog?.brands || [];
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const used = (id: string) => state.counts.productsByMachine[id] || 0;

  const [brandFilter, setBrandFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Machine | null>(null);
  const { run, busy } = useAdminAction(reload);

  const rows = machines.filter((m) => (!brandFilter || m.brand === brandFilter) && (!typeFilter || m.type === typeFilter));

  async function save() {
    if (!draft) return;
    const body = { brand: draft.brand, model: draft.model, type: draft.type };
    const ok = draft.id
      ? await run(`/api/admin/machines/${encodeURIComponent(draft.id)}`, { method: "PATCH", body }, "ذخیره شد")
      : await run("/api/admin/machines", { method: "POST", body }, "ذخیره شد");
    if (ok) setDraft(null);
  }

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>مدل‌های چرخ</h1>
          <p>مدل‌هایی که محصولات با آن‌ها «سازگار» علامت می‌خورند؛ مشتری با همین‌ها جستجو می‌کند.</p>
        </div>
        <Button variant="primary" onClick={() => setDraft({ brand: brandFilter || brands[0]?.id || "", model: "", type: "straight" })}>
          <Plus aria-hidden /> افزودن مدل
        </Button>
      </div>

      <div className="adm-toolbar">
        <Field label="فیلتر بر اساس برند" htmlFor="mf-brand">
          <select id="mf-brand" value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
            <option value="">همه‌ی برندها</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="فیلتر بر اساس نوع" htmlFor="mf-type">
          <select id="mf-type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">همه‌ی نوع‌ها</option>
            {MACHINE_TYPES.map((t) => (
              <option key={t} value={t}>
                {MACHINE_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <DataList
        rows={rows}
        rowKey={(m) => m.id}
        onRowClick={(m) => setDraft({ id: m.id, brand: m.brand, model: m.model, type: m.type })}
        caption="مدل‌های چرخ"
        empty={machines.length ? "مدلی با این فیلتر نیست." : "هنوز مدلی ثبت نشده است. با «افزودن مدل» شروع کنید."}
        columns={[
          { key: "model", label: "مدل", primary: true, render: (m) => <span dir="ltr">{`${brandName(m.brand)} ${m.model}`}</span> },
          { key: "type", label: "نوع", render: (m) => MACHINE_TYPE_LABEL[m.type] },
          { key: "used", label: "محصول سازگار", render: (m) => fa(used(m.id)) },
        ]}
        actions={(m) => (
          <Button size="sm" variant="ghost" aria-label={`حذف ${brandName(m.brand)} ${m.model}`} onClick={() => setRemoving(m)}>
            <Trash2 aria-hidden />
          </Button>
        )}
      />

      <Sheet
        open={!!draft}
        title={draft?.id ? "ویرایش مدل" : "افزودن مدل"}
        onClose={() => setDraft(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              انصراف
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={busy}>
              ذخیره
            </Button>
          </>
        }
      >
        {draft ? (
          <form
            className="adm-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field label="برند" htmlFor="m-brand">
              <select id="m-brand" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })}>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="کد مدل" htmlFor="m-model" hint="مثلاً DDL-8700 — با حروف بزرگ ذخیره می‌شود">
              <input id="m-model" dir="ltr" value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} required />
            </Field>
            <Field label="نوع چرخ" htmlFor="m-type" className="span-2">
              <select id="m-type" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as MachineType })}>
                {MACHINE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {MACHINE_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </Field>
          </form>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={!!removing}
        title="حذف مدل چرخ"
        message={
          removing
            ? `«${brandName(removing.brand)} ${removing.model}» حذف شود؟` +
              (used(removing.id) ? ` از ${fa(used(removing.id))} محصول جدا می‌شود.` : "")
            : ""
        }
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const m = removing;
          setRemoving(null);
          if (m) await run(`/api/admin/machines/${encodeURIComponent(m.id)}`, { method: "DELETE" }, "حذف شد");
        }}
      />
    </div>
  );
}
