"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL, type MachineType, type Product, type ProductSpec, type ProductVariant } from "@/lib/catalog-types";
import type { CatalogMeta } from "@/lib/catalog-server";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { ImageInput } from "./ui/ImageInput";
import { Toggle } from "./ui/Toggle";

/** مقدار فرم: قیمت‌ها رشته‌اند تا کاربر بتواند ارقام فارسی و جداکننده بنویسد */
export interface ProductDraft {
  id?: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price: string;
  oldPrice: string;
  unitLabel: string;
  available: boolean;
  machineTypes: MachineType[];
  compatibleMachines: string[];
  images: string[];
  specs: ProductSpec[];
  variants: (Omit<ProductVariant, "price"> & { price: string })[];
  featured: boolean;
  badge: string;
  genuine: boolean;
  warranty: string;
  desc: string;
  sort: string;
}

export const emptyDraft = (category = ""): ProductDraft => ({
  sku: "",
  name: "",
  category,
  brand: "",
  price: "",
  oldPrice: "",
  unitLabel: "عدد",
  available: true,
  machineTypes: [],
  compatibleMachines: [],
  images: [],
  specs: [],
  variants: [],
  featured: false,
  badge: "",
  genuine: true,
  warranty: "",
  desc: "",
  sort: "",
});

export const draftFromProduct = (p: Product): ProductDraft => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  category: p.category,
  brand: p.brand,
  price: p.price === null ? "" : String(p.price),
  oldPrice: p.oldPrice === null ? "" : String(p.oldPrice),
  unitLabel: p.unitLabel,
  available: p.available,
  machineTypes: p.machineTypes,
  compatibleMachines: p.compatibleMachines,
  images: p.images,
  specs: p.specs,
  variants: p.variants.map((v) => ({ ...v, price: v.price === null ? "" : String(v.price) })),
  featured: p.featured,
  badge: p.badge,
  genuine: p.genuine,
  warranty: p.warranty,
  desc: p.desc,
  sort: String(p.sort),
});

/** «ذخیره و افزودن مشابه»: آنچه برای محصول بعدیِ هم‌خانواده می‌ماند */
export const similarDraft = (d: ProductDraft): ProductDraft => ({
  ...emptyDraft(d.category),
  brand: d.brand,
  unitLabel: d.unitLabel,
  machineTypes: d.machineTypes,
  compatibleMachines: d.compatibleMachines,
  genuine: d.genuine,
  warranty: d.warranty,
});

export const draftToBody = (d: ProductDraft) => ({ ...d, id: undefined });

const toEn = (v: string) => v.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));
function priceHint(v: string): string | undefined {
  const n = Number(toEn(v).replace(/[٬,،\s]/g, ""));
  if (!v.trim()) return "خالی = «قیمت روی تماس»";
  return Number.isFinite(n) ? `${n.toLocaleString("fa-IR")} تومان` : undefined;
}

/** خطای سرور را به فیلد مربوط نسبت می‌دهد */
export function fieldOfError(message: string): keyof ProductDraft | "" {
  if (message.includes("کد قطعه")) return "sku";
  if (message.includes("نام محصول")) return "name";
  if (message.includes("دسته")) return "category";
  if (message.includes("برند")) return "brand";
  if (message.includes("قبل از تخفیف")) return "oldPrice";
  if (message.includes("قیمت")) return "price";
  return "";
}

export function ProductForm({
  draft,
  setDraft,
  catalog,
  error,
  onSubmit,
}: {
  draft: ProductDraft;
  setDraft: (d: ProductDraft) => void;
  catalog: CatalogMeta;
  error: string;
  onSubmit: () => void;
}) {
  const set = <K extends keyof ProductDraft>(k: K, v: ProductDraft[K]) => setDraft({ ...draft, [k]: v });
  const errField = error ? fieldOfError(error) : "";
  const err = (k: keyof ProductDraft) => (errField === k ? error : undefined);
  const [machineQuery, setMachineQuery] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  const brandName = (id: string) => catalog.brands.find((b) => b.id === id)?.name || id;
  const mains = catalog.categories.filter((c) => !c.parent);
  const machines = useMemo(() => {
    const q = machineQuery.trim().toLowerCase();
    return catalog.machines.filter((m) => !q || `${brandName(m.brand)} ${m.model}`.toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.machines, machineQuery]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {error && !errField ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}

      <details className="adm-section" open>
        <summary>اطلاعات اصلی</summary>
        <div className="adm-form-grid">
          <Field label="نام محصول" htmlFor="p-name" error={err("name")} className="span-2">
            <input ref={nameRef} id="p-name" value={draft.name} onChange={(e) => set("name", e.target.value)} required />
          </Field>
          <Field label="کد قطعه" htmlFor="p-sku" error={err("sku")} hint="حروف انگلیسی، عدد و - . / _">
            <input id="p-sku" dir="ltr" value={draft.sku} onChange={(e) => set("sku", e.target.value)} required autoCapitalize="characters" />
          </Field>
          <Field label="واحد فروش" htmlFor="p-unit" hint="مثلاً «عدد» یا «بسته‌ی ۱۰۰ عددی»">
            <input id="p-unit" value={draft.unitLabel} onChange={(e) => set("unitLabel", e.target.value)} />
          </Field>
          <Field label="دسته" htmlFor="p-cat" error={err("category")}>
            <select id="p-cat" value={draft.category} onChange={(e) => set("category", e.target.value)} required>
              <option value="">انتخاب کنید</option>
              {mains.map((m) => [
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>,
                ...catalog.categories
                  .filter((c) => c.parent === m.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {`— ${c.name}`}
                    </option>
                  )),
              ])}
            </select>
          </Field>
          <Field label="برند" htmlFor="p-brand" error={err("brand")}>
            <select id="p-brand" value={draft.brand} onChange={(e) => set("brand", e.target.value)}>
              <option value="">بدون برند</option>
              {catalog.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="قیمت" htmlFor="p-price" error={err("price")} hint={priceHint(draft.price)}>
            <input id="p-price" inputMode="numeric" dir="ltr" value={draft.price} onChange={(e) => set("price", e.target.value)} />
          </Field>
          <Field label="قیمت قبل از تخفیف" htmlFor="p-old" error={err("oldPrice")} hint={draft.oldPrice ? priceHint(draft.oldPrice) : "اختیاری"}>
            <input id="p-old" inputMode="numeric" dir="ltr" value={draft.oldPrice} onChange={(e) => set("oldPrice", e.target.value)} />
          </Field>
          <div className="span-2">
            <Toggle checked={draft.available} onChange={(v) => set("available", v)} label="موجود است" />
          </div>
        </div>
      </details>

      <details className="adm-section" open>
        <summary>عکس‌ها</summary>
        <ImageInput kind="products" label="عکس‌های محصول" value={draft.images} onChange={(images) => set("images", images)} />
      </details>

      <details className="adm-section">
        <summary>سازگاری</summary>
        <fieldset className="adm-field">
          <legend>نوع چرخ</legend>
          <div className="adm-chips">
            {MACHINE_TYPES.map((t) => {
              const on = draft.machineTypes.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  className={`adm-chip${on ? " on" : ""}`}
                  onClick={() => set("machineTypes", on ? draft.machineTypes.filter((x) => x !== t) : [...draft.machineTypes, t])}
                >
                  {MACHINE_TYPE_LABEL[t]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <Field label="مدل‌های سازگار" htmlFor="p-mq" hint={`${draft.compatibleMachines.length.toLocaleString("fa-IR")} مدل انتخاب شده`}>
          <input id="p-mq" type="search" placeholder="جستجوی مدل، مثلاً DDL" value={machineQuery} onChange={(e) => setMachineQuery(e.target.value)} />
        </Field>
        <div className="adm-checklist" role="group" aria-label="مدل‌های سازگار">
          {machines.length ? (
            machines.map((m) => {
              const on = draft.compatibleMachines.includes(m.id);
              return (
                <label key={m.id} className="adm-check">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      set("compatibleMachines", on ? draft.compatibleMachines.filter((x) => x !== m.id) : [...draft.compatibleMachines, m.id])
                    }
                  />
                  <span dir="ltr">{`${brandName(m.brand)} ${m.model}`}</span>
                </label>
              );
            })
          ) : (
            <p className="adm-field-hint">{catalog.machines.length ? "مدلی پیدا نشد." : "هنوز مدل چرخی ثبت نشده است (بخش «مدل‌های چرخ»)."}</p>
          )}
        </div>
      </details>

      <details className="adm-section">
        <summary>مشخصات فنی</summary>
        {draft.specs.map((s, i) => (
          <div key={i} className="adm-row-inputs">
            <Field label="عنوان" htmlFor={`p-sk-${i}`}>
              <input id={`p-sk-${i}`} value={s.key} onChange={(e) => set("specs", draft.specs.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
            </Field>
            <Field label="مقدار" htmlFor={`p-sv-${i}`}>
              <input id={`p-sv-${i}`} value={s.value} onChange={(e) => set("specs", draft.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            </Field>
            <Button size="sm" variant="ghost" aria-label={`حذف ردیف ${i + 1}`} onClick={() => set("specs", draft.specs.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button size="sm" onClick={() => set("specs", [...draft.specs, { key: "", value: "" }])}>
          <Plus aria-hidden /> افزودن ردیف
        </Button>
      </details>

      <details className="adm-section">
        <summary>گونه‌ها (سایز/بسته‌بندی)</summary>
        <p className="adm-field-hint">برای فروش یک محصول در چند سایز؛ هر گونه کد، قیمت و موجودی خودش را دارد.</p>
        {draft.variants.map((v, i) => (
          <div key={v.id || i} className="adm-row-inputs variant">
            <Field label="عنوان" htmlFor={`p-vl-${i}`}>
              <input id={`p-vl-${i}`} value={v.label} onChange={(e) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            </Field>
            <Field label="کد" htmlFor={`p-vs-${i}`}>
              <input id={`p-vs-${i}`} dir="ltr" value={v.sku} onChange={(e) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, sku: e.target.value } : x)))} />
            </Field>
            <Field label="قیمت" htmlFor={`p-vp-${i}`}>
              <input id={`p-vp-${i}`} inputMode="numeric" dir="ltr" value={v.price} onChange={(e) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
            </Field>
            <Toggle
              checked={v.available}
              onChange={(available) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, available } : x)))}
              label="موجود"
            />
            <Button size="sm" variant="ghost" aria-label={`حذف گونه ${i + 1}`} onClick={() => set("variants", draft.variants.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button size="sm" onClick={() => set("variants", [...draft.variants, { id: "", label: "", sku: "", price: "", available: true }])}>
          <Plus aria-hidden /> افزودن گونه
        </Button>
      </details>

      <details className="adm-section">
        <summary>نمایش</summary>
        <div className="adm-form-grid">
          <div className="span-2 adm-toggle-row">
            <Toggle checked={draft.featured} onChange={(v) => set("featured", v)} label="در «منتخب امسال» صفحه‌ی اصلی" />
            <Toggle checked={draft.genuine} onChange={(v) => set("genuine", v)} label="اصل" />
          </div>
          <Field label="برچسب" htmlFor="p-badge" hint="مثلاً «جدید» یا «تخفیف»">
            <input id="p-badge" value={draft.badge} onChange={(e) => set("badge", e.target.value)} />
          </Field>
          <Field label="گارانتی" htmlFor="p-warranty">
            <input id="p-warranty" value={draft.warranty} onChange={(e) => set("warranty", e.target.value)} />
          </Field>
          <Field label="ترتیب" htmlFor="p-sort" hint="عدد کوچک‌تر = جلوتر">
            <input id="p-sort" inputMode="numeric" dir="ltr" value={draft.sort} onChange={(e) => set("sort", e.target.value)} />
          </Field>
          <Field label="توضیح" htmlFor="p-desc" className="span-2">
            <textarea id="p-desc" value={draft.desc} onChange={(e) => set("desc", e.target.value)} />
          </Field>
        </div>
      </details>
      <button type="submit" hidden aria-hidden tabIndex={-1} />
    </form>
  );
}
