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
  /** id برند چرخ، یا NEW برای ساختن برند تازه */
  brand: string;
  brandName: string;
  model: string;
  type: MachineType;
}
const NEW = "__new";

export function MachinesView({ state, reload }: SectionViewProps) {
  const machines = state.catalog?.machines || [];
  /* برند چرخ (JACK، JUKI…) جدا از برند قطعه است */
  const brands = state.catalog?.machineBrands || [];
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const used = (id: string) => state.counts.productsByMachine[id] || 0;

  const [brandFilter, setBrandFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Machine | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const { run, busy } = useAdminAction(reload);

  const rows = machines.filter((m) => (!brandFilter || m.brand === brandFilter) && (!typeFilter || m.type === typeFilter));

  async function save() {
    if (!draft) return;
    const body = draft.brand === NEW ? { brandName: draft.brandName, model: draft.model, type: draft.type } : { brand: draft.brand, model: draft.model, type: draft.type };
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
          <p>برند و مدل چرخ‌ها؛ محصولات با آن‌ها «سازگار» علامت می‌خورند و مشتری در «قطعه‌یاب» با همین‌ها جستجو می‌کند.</p>
        </div>
        <Button variant="primary" onClick={() => setDraft({ brand: brandFilter || brands[0]?.id || NEW, brandName: "", model: "", type: "straight" })}>
          <Plus aria-hidden /> افزودن مدل
        </Button>
      </div>

      <div className="adm-toolbar">
        <Field label="برند چرخ" htmlFor="mf-brand">
          <select id="mf-brand" value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
            <option value="">همه‌ی برندها</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        {brandFilter ? (
          <Button size="sm" variant="ghost" onClick={() => setRenaming({ id: brandFilter, name: brandName(brandFilter) })}>
            تغییر نام برند
          </Button>
        ) : null}
        <Field label="نوع" htmlFor="mf-type">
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
        onRowClick={(m) => setDraft({ id: m.id, brand: m.brand, brandName: "", model: m.model, type: m.type })}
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
            <Field label="برند چرخ" htmlFor="m-brand" hint="برند خود چرخ، نه برند قطعه">
              <select id="m-brand" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })}>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                <option value={NEW}>+ برند تازه…</option>
              </select>
            </Field>
            {draft.brand === NEW ? (
              <Field label="نام برند تازه" htmlFor="m-brand-new" hint="مثلاً JACK یا SIRUBA">
                <input id="m-brand-new" dir="ltr" value={draft.brandName} onChange={(e) => setDraft({ ...draft, brandName: e.target.value })} required autoFocus />
              </Field>
            ) : null}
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

      <Sheet
        open={!!renaming}
        title="تغییر نام برند چرخ"
        onClose={() => setRenaming(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(null)}>
              انصراف
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={async () => {
                if (!renaming) return;
                const ok = await run(`/api/admin/machine-brands/${encodeURIComponent(renaming.id)}`, { method: "PATCH", body: { name: renaming.name } }, "ذخیره شد");
                if (ok) setRenaming(null);
              }}
            >
              ذخیره
            </Button>
          </>
        }
      >
        {renaming ? (
          <Field label="نام برند" htmlFor="mb-name">
            <input id="mb-name" dir="ltr" value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} />
          </Field>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={!!removing}
        title="حذف مدل چرخ"
        message={
          removing
            ? `«${brandName(removing.brand)} ${removing.model}» حذف شود؟` +
              (used(removing.id) ? ` از ${fa(used(removing.id))} محصول جدا می‌شود.` : "") +
              (machines.filter((x) => x.brand === removing.brand).length === 1 ? " برند این چرخ هم که مدل دیگری ندارد حذف می‌شود." : "")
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
