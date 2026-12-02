"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { Category, CategoryIcon } from "@/lib/catalog-types";
import { Illus } from "@/components/Bento";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { ImageInput } from "./ui/ImageInput";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { useAdminAction } from "./ui/useAdminAction";

const ICONS: { id: CategoryIcon; label: string }[] = [
  { id: "scissor", label: "قیچی" },
  { id: "needle", label: "سوزن" },
  { id: "foot", label: "پایه" },
  { id: "machine", label: "چرخ" },
  { id: "blade", label: "تیغه" },
  { id: "bobbin", label: "ماسوره" },
  { id: "gear", label: "چرخ‌دنده" },
];
const fa = (n: number) => n.toLocaleString("fa-IR");

interface Draft {
  id?: string;
  name: string;
  en: string;
  parent: string;
  icon: CategoryIcon;
  image: string[];
  soon: boolean;
}
const EMPTY: Draft = { name: "", en: "", parent: "", icon: "gear", image: [], soon: false };

export function CategoriesView({ state, reload }: SectionViewProps) {
  const categories = state.catalog?.categories || [];
  const mains = categories.filter((c) => !c.parent);
  /* درخت: هر دسته‌ی اصلی و بعد زیردسته‌هایش */
  const rows = mains.flatMap((m) => [m, ...categories.filter((c) => c.parent === m.id)]);
  const count = (id: string) => state.counts.productsByCategory[id] || 0;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Category | null>(null);
  const { run, busy } = useAdminAction(reload);

  const edit = (c: Category) =>
    setDraft({ id: c.id, name: c.name, en: c.en, parent: c.parent || "", icon: c.icon, image: c.image ? [c.image] : [], soon: c.soon });

  async function save() {
    if (!draft) return;
    const body = { name: draft.name, en: draft.en, parent: draft.parent || null, icon: draft.icon, image: draft.image[0] || "", soon: draft.soon };
    const ok = draft.id
      ? await run(`/api/admin/categories/${encodeURIComponent(draft.id)}`, { method: "PATCH", body }, "ذخیره شد")
      : await run("/api/admin/categories", { method: "POST", body }, "ذخیره شد");
    if (ok) setDraft(null);
  }

  const move = (c: Category, dir: "up" | "down") =>
    run(`/api/admin/categories/${encodeURIComponent(c.id)}/move`, { method: "POST", body: { dir } }, "ترتیب ذخیره شد");

  const hasChildren = (id?: string) => !!id && categories.some((c) => c.parent === id);

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>دسته‌بندی‌ها</h1>
          <p>دسته‌های اصلی و زیردسته‌ها؛ ترتیبشان همان ترتیب نمایش در سایت است.</p>
        </div>
        <Button variant="primary" onClick={() => setDraft({ ...EMPTY })}>
          <Plus aria-hidden /> افزودن دسته
        </Button>
      </div>

      <DataList
        rows={rows}
        rowKey={(c) => c.id}
        onRowClick={edit}
        caption="دسته‌بندی‌ها"
        empty="هنوز دسته‌ای ثبت نشده است."
        columns={[
          {
            key: "name",
            label: "نام",
            primary: true,
            render: (c) => (
              <span className={`adm-cat-name${c.parent ? " child" : ""}`}>
                <span className="adm-cat-icon" aria-hidden>
                  <Illus kind={c.icon} color="#17476b" />
                </span>
                {c.name}
              </span>
            ),
          },
          { key: "count", label: "محصول", render: (c) => fa(count(c.id)) },
          { key: "status", label: "وضعیت", render: (c) => (c.soon ? "به‌زودی" : "فعال") },
        ]}
        actions={(c) => (
          <>
            <Button size="sm" variant="ghost" aria-label={`انتقال ${c.name} به بالا`} onClick={() => void move(c, "up")} disabled={busy}>
              <ArrowUp aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`انتقال ${c.name} به پایین`} onClick={() => void move(c, "down")} disabled={busy}>
              <ArrowDown aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`حذف ${c.name}`} onClick={() => setRemoving(c)}>
              <Trash2 aria-hidden />
            </Button>
          </>
        )}
      />

      <Sheet
        open={!!draft}
        title={draft?.id ? "ویرایش دسته" : "افزودن دسته"}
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
            <Field label="نام دسته" htmlFor="cat-name">
              <input id="cat-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
            </Field>
            <Field label="نام انگلیسی" htmlFor="cat-en" hint={draft.id ? undefined : "شناسه‌ی دسته از روی همین ساخته می‌شود"}>
              <input id="cat-en" dir="ltr" value={draft.en} onChange={(e) => setDraft({ ...draft, en: e.target.value })} />
            </Field>
            <Field
              label="دسته‌ی والد"
              htmlFor="cat-parent"
              className="span-2"
              hint={hasChildren(draft.id) ? "این دسته زیردسته دارد و نمی‌تواند زیرمجموعه شود" : undefined}
            >
              <select
                id="cat-parent"
                value={draft.parent}
                disabled={hasChildren(draft.id)}
                onChange={(e) => setDraft({ ...draft, parent: e.target.value })}
              >
                <option value="">— دسته‌ی اصلی —</option>
                {mains
                  .filter((m) => m.id !== draft.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </Field>
            <fieldset className="adm-field span-2">
              <legend>آیکون</legend>
              <div className="adm-icon-pick" role="radiogroup" aria-label="آیکون">
                {ICONS.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    role="radio"
                    aria-checked={draft.icon === i.id}
                    aria-label={i.label}
                    className={draft.icon === i.id ? "on" : ""}
                    onClick={() => setDraft({ ...draft, icon: i.id })}
                  >
                    <Illus kind={i.id} color="currentColor" />
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="span-2">
              <ImageInput kind="categories" label="عکس دسته" max={1} value={draft.image} onChange={(image) => setDraft({ ...draft, image })} />
            </div>
            <div className="span-2">
              <Toggle checked={draft.soon} onChange={(soon) => setDraft({ ...draft, soon })} label="به‌زودی (در سایت غیرفعال نشان داده شود)" />
            </div>
          </form>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={!!removing}
        title="حذف دسته"
        message={removing ? `«${removing.name}» حذف شود؟ دسته‌ای که محصول یا زیردسته دارد حذف نمی‌شود.` : ""}
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const c = removing;
          setRemoving(null);
          if (c) await run(`/api/admin/categories/${encodeURIComponent(c.id)}`, { method: "DELETE" }, "حذف شد");
        }}
      />
    </div>
  );
}
