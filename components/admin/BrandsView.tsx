"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { Brand } from "@/lib/catalog-types";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { ImageInput } from "./ui/ImageInput";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { useAdminAction } from "./ui/useAdminAction";

const fa = (n: number) => n.toLocaleString("fa-IR");

interface Draft {
  id?: string;
  name: string;
  tagline: string;
  en: string;
  desc: string;
  logo: string[];
  inHouse: boolean;
}
const EMPTY: Draft = { name: "", tagline: "", en: "", desc: "", logo: [], inHouse: false };

export function BrandsView({ state, reload }: SectionViewProps) {
  const brands = state.catalog?.brands || [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Brand | null>(null);
  const { run, busy } = useAdminAction(reload);

  const edit = (b: Brand) =>
    setDraft({ id: b.id, name: b.name, tagline: b.tagline, en: b.en, desc: b.desc, logo: b.logo ? [b.logo] : [], inHouse: b.inHouse });

  async function save() {
    if (!draft) return;
    const body = { name: draft.name, tagline: draft.tagline, en: draft.en, desc: draft.desc, logo: draft.logo[0] || "", inHouse: draft.inHouse };
    const ok = draft.id
      ? await run(`/api/admin/brands/${encodeURIComponent(draft.id)}`, { method: "PATCH", body }, "ذخیره شد")
      : await run("/api/admin/brands", { method: "POST", body }, "ذخیره شد");
    if (ok) setDraft(null);
  }

  const move = (b: Brand, dir: "up" | "down") =>
    run(`/api/admin/brands/${encodeURIComponent(b.id)}/move`, { method: "POST", body: { dir } }, "ترتیب ذخیره شد");

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>برندها</h1>
          <p>برندهای اختصاصی نوراکو و برندهایی که قطعه‌شان را دارید.</p>
        </div>
        <Button variant="primary" onClick={() => setDraft({ ...EMPTY })}>
          <Plus aria-hidden /> افزودن برند
        </Button>
      </div>

      <DataList
        rows={brands}
        rowKey={(b) => b.id}
        onRowClick={edit}
        caption="برندها"
        empty="هنوز برندی ثبت نشده است."
        columns={[
          {
            key: "name",
            label: "برند",
            primary: true,
            render: (b) => (
              <span className="adm-brand-cell">
                {b.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.logo} alt={`لوگوی ${b.name}`} className="adm-thumb" />
                ) : (
                  <span className="adm-thumb adm-thumb-empty" aria-hidden>
                    {b.name.charAt(0)}
                  </span>
                )}
                <span>
                  {b.name}
                  {b.tagline ? <small className="adm-sub">{b.tagline}</small> : null}
                </span>
              </span>
            ),
          },
          { key: "kind", label: "نوع", render: (b) => (b.inHouse ? "اختصاصی نوراکو" : "برند دیگر") },
          { key: "count", label: "محصول", render: (b) => fa(state.counts.productsByBrand[b.id] || 0) },
        ]}
        actions={(b) => (
          <>
            <Button size="sm" variant="ghost" aria-label={`انتقال ${b.name} به بالا`} onClick={() => void move(b, "up")} disabled={busy}>
              <ArrowUp aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`انتقال ${b.name} به پایین`} onClick={() => void move(b, "down")} disabled={busy}>
              <ArrowDown aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`حذف ${b.name}`} onClick={() => setRemoving(b)}>
              <Trash2 aria-hidden />
            </Button>
          </>
        )}
      />

      <Sheet
        open={!!draft}
        title={draft?.id ? "ویرایش برند" : "افزودن برند"}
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
            <Field label="نام برند" htmlFor="brand-name">
              <input id="brand-name" dir="auto" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
            </Field>
            <Field label="شعار" htmlFor="brand-tagline" hint="مثلاً «قیچی و ابزار دستی»">
              <input id="brand-tagline" value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} />
            </Field>
            <Field label="نام انگلیسی" htmlFor="brand-en">
              <input id="brand-en" dir="ltr" value={draft.en} onChange={(e) => setDraft({ ...draft, en: e.target.value })} />
            </Field>
            <div className="adm-field adm-toggle-field">
              <Toggle checked={draft.inHouse} onChange={(inHouse) => setDraft({ ...draft, inHouse })} label="برند اختصاصی نوراکو" />
            </div>
            <Field label="توضیح" htmlFor="brand-desc" className="span-2">
              <textarea id="brand-desc" value={draft.desc} onChange={(e) => setDraft({ ...draft, desc: e.target.value })} />
            </Field>
            <div className="span-2">
              <ImageInput kind="brands" label="لوگو" max={1} value={draft.logo} onChange={(logo) => setDraft({ ...draft, logo })} />
            </div>
          </form>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={!!removing}
        title="حذف برند"
        message={removing ? `«${removing.name}» حذف شود؟ برندی که محصول یا مدل چرخ دارد حذف نمی‌شود.` : ""}
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const b = removing;
          setRemoving(null);
          if (b) await run(`/api/admin/brands/${encodeURIComponent(b.id)}`, { method: "DELETE" }, "حذف شد");
        }}
      />
    </div>
  );
}
