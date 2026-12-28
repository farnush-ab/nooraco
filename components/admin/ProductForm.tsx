"use client";

import { useMemo, useRef, useState } from "react";
import { BadgeCheck, Clock, Plus, Trash2 } from "lucide-react";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL, type Product } from "@/lib/catalog-types";
import type { ProductLink } from "@/lib/admin/products";
import { canMutate, canSeeCost, needsApproval, type StaffRole } from "@/lib/roles";
import { fieldOfError, priceHint, type ProductDraft } from "./product-draft";
import type { CatalogMeta } from "@/lib/catalog-server";
import { ProductPicker } from "./ProductPicker";
import { faDate, toman } from "./format";
import { Button } from "./ui/Button";
import { DocsInput } from "./ui/DocsInput";
import { Field } from "./ui/Field";
import { ImageInput } from "./ui/ImageInput";
import { Toggle } from "./ui/Toggle";

export { emptyDraft, draftFromProduct, similarDraft, draftToBody, isUnchanged, type ProductDraft } from "./product-draft";

const fa = (n: number) => n.toLocaleString("fa-IR");
const intHint = (v: string, unit = "عدد") => {
  const n = Number(v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
  return v.trim() && Number.isFinite(n) ? `${fa(n)} ${unit}` : undefined;
};

export interface ProductFormAccess {
  role: StaffRole;
  techExpert: boolean;
}

export function ProductForm({
  draft,
  setDraft,
  catalog,
  error,
  onSubmit,
  access,
  product,
  links,
}: {
  draft: ProductDraft;
  setDraft: (d: ProductDraft) => void;
  catalog: CatalogMeta;
  error: string;
  onSubmit: () => void;
  access: ProductFormAccess;
  /** محصول ذخیره‌شده (برای رزرو، تاریخچه‌ی قیمت و وضعیت سازگاری)؛ برای محصول تازه null */
  product: Product | null;
  links: ProductLink[];
}) {
  const set = <K extends keyof ProductDraft>(k: K, v: ProductDraft[K]) => setDraft({ ...draft, [k]: v });
  const errField = error ? fieldOfError(error, draft.variants) : { field: "" as const };
  const err = (k: keyof ProductDraft) => (errField.field === k ? error : undefined);
  const variantPriceErr = (i: number) => (errField.field === "variantPrice" && "index" in errField && errField.index === i ? error : undefined);
  const [machineQuery, setMachineQuery] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  /* همان قواعد سرور؛ سرور دوباره می‌سنجد */
  const canEdit = canMutate(access.role, "products");
  const canPrice = canMutate(access.role, "products.price");
  const canStock = canMutate(access.role, "inventory");
  const seeCost = canSeeCost(access.role);
  const priceNeedsApproval = !!product && canPrice && needsApproval(access.role);
  const canVerify = access.role === "owner" || access.techExpert;

  const machineBrandName = (id: string) => catalog.machineBrands.find((b) => b.id === id)?.name || id;
  const mains = catalog.categories.filter((c) => !c.parent);
  /* مدل‌ها گروه‌بندی‌شده با برند چرخ، با جستجو */
  const machineGroups = useMemo(() => {
    const q = machineQuery.trim().toLowerCase();
    const list = catalog.machines.filter((m) => !q || `${machineBrandName(m.brand)} ${m.model}`.toLowerCase().includes(q));
    const groups = new Map<string, typeof list>();
    for (const m of list) groups.set(m.brand, [...(groups.get(m.brand) || []), m]);
    return [...groups.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.machines, catalog.machineBrands, machineQuery]);

  const tracked = draft.stock.trim() !== "";
  const reserved = product?.reserved || 0;
  const compatChanged =
    !!product &&
    (JSON.stringify(draft.compatibleMachines) !== JSON.stringify(product.compatibleMachines) ||
      JSON.stringify(draft.alternatives) !== JSON.stringify(product.alternatives) ||
      JSON.stringify(draft.complements) !== JSON.stringify(product.complements) ||
      JSON.stringify(draft.machineTypes) !== JSON.stringify(product.machineTypes));
  const verified = product?.compatStatus === "verified" && !compatChanged;
  const hasCompat = draft.compatibleMachines.length + draft.alternatives.length + draft.complements.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {error && !errField.field ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {!canEdit && !canPrice && !canStock ? <p className="adm-note">فقط مشاهده — نقش شما اجازه‌ی ویرایش محصول ندارد.</p> : null}

      <details className="adm-section" open>
        <summary>اطلاعات اصلی</summary>
        <fieldset className="adm-fieldset adm-form-grid" disabled={!canEdit}>
          <Field label="نام محصول" htmlFor="p-name" error={err("name")} className="span-2">
            <input ref={nameRef} id="p-name" value={draft.name} onChange={(e) => set("name", e.target.value)} required />
          </Field>
          <Field label="کد قطعه (SKU)" htmlFor="p-sku" error={err("sku")} hint="کد داخلی فروشگاه؛ حروف انگلیسی، عدد و - . / _">
            <input id="p-sku" dir="ltr" value={draft.sku} onChange={(e) => set("sku", e.target.value)} required autoCapitalize="characters" />
          </Field>
          <Field label="پارت‌نامبر" htmlFor="p-pn" error={err("partNumber")} hint="شماره‌ی فنی سازنده؛ مشتری با این هم جستجو می‌کند">
            <input id="p-pn" dir="ltr" value={draft.partNumber} onChange={(e) => set("partNumber", e.target.value)} />
          </Field>
          <Field label="برند قطعه" htmlFor="p-brand" error={err("brand")} hint="سازنده‌ی خود قطعه، نه برند چرخ">
            <select id="p-brand" value={draft.brand} onChange={(e) => set("brand", e.target.value)}>
              <option value="">بدون برند</option>
              {catalog.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="کشور سازنده" htmlFor="p-country" hint="مثلاً ژاپن، آلمان، چین">
            <input id="p-country" value={draft.country} onChange={(e) => set("country", e.target.value)} list="p-country-list" />
            <datalist id="p-country-list">
              {["ژاپن", "آلمان", "چین", "تایوان", "کره جنوبی", "ایتالیا", "ایران"].map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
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
          <Field label="واحد فروش" htmlFor="p-unit" hint="مثلاً «عدد» یا «بسته‌ی ۱۰۰ عددی»">
            <input id="p-unit" value={draft.unitLabel} onChange={(e) => set("unitLabel", e.target.value)} />
          </Field>
        </fieldset>
      </details>

      <details className="adm-section" open>
        <summary>قیمت</summary>
        {priceNeedsApproval ? (
          <p className="adm-note">
            <Clock aria-hidden /> تغییر قیمت بعد از تأیید مدیر روی سایت می‌نشیند؛ بقیه‌ی تغییرها همان لحظه ذخیره می‌شوند.
          </p>
        ) : null}
        <fieldset className="adm-fieldset adm-form-grid" disabled={!canPrice}>
          <Field label="قیمت خرده‌فروشی" htmlFor="p-price" error={err("price")} hint={priceHint(draft.price)}>
            <input id="p-price" inputMode="numeric" dir="ltr" value={draft.price} onChange={(e) => set("price", e.target.value)} />
          </Field>
          <Field label="قیمت قبل از تخفیف" htmlFor="p-old" error={err("oldPrice")} hint={draft.oldPrice ? priceHint(draft.oldPrice) : "اختیاری؛ خط‌خورده نشان داده می‌شود"}>
            <input id="p-old" inputMode="numeric" dir="ltr" value={draft.oldPrice} onChange={(e) => set("oldPrice", e.target.value)} />
          </Field>
          <Field label="قیمت عمده" htmlFor="p-wp" error={err("wholesalePrice")} hint={draft.wholesalePrice ? priceHint(draft.wholesalePrice) : "فقط مشتری عمده‌ی تأییدشده می‌بیند"}>
            <input id="p-wp" inputMode="numeric" dir="ltr" value={draft.wholesalePrice} onChange={(e) => set("wholesalePrice", e.target.value)} />
          </Field>
          <Field label="حداقل تعداد عمده" htmlFor="p-moq" error={err("wholesaleMinQty")} hint={intHint(draft.wholesaleMinQty) || "قیمت عمده از این تعداد به بالا"}>
            <input id="p-moq" inputMode="numeric" dir="ltr" value={draft.wholesaleMinQty} onChange={(e) => set("wholesaleMinQty", e.target.value)} />
          </Field>
          <div className="span-2 adm-field">
            <span className="adm-label">تخفیف پلکانی (عمده)</span>
            {draft.tiers.map((t, i) => (
              <div key={i} className="adm-row-inputs">
                <Field label="از تعداد" htmlFor={`p-tq-${i}`}>
                  <input id={`p-tq-${i}`} inputMode="numeric" dir="ltr" value={t.minQty} onChange={(e) => set("tiers", draft.tiers.map((x, j) => (j === i ? { ...x, minQty: e.target.value } : x)))} />
                </Field>
                <Field label="قیمت هر عدد" htmlFor={`p-tp-${i}`} hint={t.price ? priceHint(t.price) : undefined}>
                  <input id={`p-tp-${i}`} inputMode="numeric" dir="ltr" value={t.price} onChange={(e) => set("tiers", draft.tiers.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
                </Field>
                <Button size="sm" variant="ghost" aria-label={`حذف پله‌ی ${fa(i + 1)}`} onClick={() => set("tiers", draft.tiers.filter((_, j) => j !== i))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            {err("tiers") ? (
              <p className="adm-field-error" role="alert">
                {err("tiers")}
              </p>
            ) : (
              <p className="adm-field-hint">مثلاً از ۵۰ عدد ۷٬۰۰۰ و از ۱۰۰ عدد ۶٬۰۰۰ تومان؛ مشتری عمده ارزان‌ترین گزینه را می‌گیرد.</p>
            )}
            {draft.tiers.length < 5 ? (
              <Button size="sm" onClick={() => set("tiers", [...draft.tiers, { minQty: "", price: "" }])}>
                <Plus aria-hidden /> افزودن پله
              </Button>
            ) : null}
          </div>
          {seeCost ? (
            <Field label="بهای تمام‌شده" htmlFor="p-cost" error={err("costPrice")} hint={draft.costPrice ? `${priceHint(draft.costPrice)} — فقط مدیر و حسابدار می‌بینند` : "برای محاسبه‌ی سود ناخالص؛ مشتری نمی‌بیند"}>
              <input id="p-cost" inputMode="numeric" dir="ltr" value={draft.costPrice} onChange={(e) => set("costPrice", e.target.value)} />
            </Field>
          ) : null}
        </fieldset>
        {product?.priceHistory.length ? (
          <details className="adm-history">
            <summary>تاریخچه‌ی قیمت ({fa(product.priceHistory.length)})</summary>
            <ol>
              {product.priceHistory.slice(0, 15).map((h, i) => (
                <li key={i}>
                  <strong>{h.price === null ? "قیمت روی تماس" : toman(h.price)}</strong>
                  {h.wholesalePrice !== null ? <span> · عمده {toman(h.wholesalePrice)}</span> : null}
                  {seeCost && h.costPrice !== null ? <span> · تمام‌شده {toman(h.costPrice)}</span> : null}
                  <small className="adm-sub">
                    {faDate(h.at)} — {h.by || "—"}
                    {h.approvedBy ? ` · تأیید: ${h.approvedBy}` : ""}
                  </small>
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </details>

      <details className="adm-section" open={!!product}>
        <summary>موجودی و انبار</summary>
        <fieldset className="adm-fieldset adm-form-grid" disabled={!canStock}>
          <div className="span-2 adm-toggle-row">
            <Toggle checked={draft.available} onChange={(v) => set("available", v)} label="قابل فروش" disabled={!canEdit && !canStock} />
            <Toggle
              checked={tracked}
              onChange={(on) => set("stock", on ? String(product?.stock ?? 0) || "0" : "")}
              label="شمارش موجودی"
            />
          </div>
          {tracked ? (
            <>
              <Field
                label="موجودی انبار"
                htmlFor="p-stock"
                error={err("stock")}
                hint={reserved ? `${fa(reserved)} عدد برای سفارش‌های ارسال‌نشده رزرو است` : "هر تغییر در «انبار» با نام شما ثبت می‌شود"}
              >
                <input id="p-stock" inputMode="numeric" dir="ltr" value={draft.stock} onChange={(e) => set("stock", e.target.value)} />
              </Field>
              <Field label="حداقل موجودی" htmlFor="p-min" error={err("minStock")} hint="کمتر از این شد، هشدار «رو به اتمام» می‌آید">
                <input id="p-min" inputMode="numeric" dir="ltr" value={draft.minStock} onChange={(e) => set("minStock", e.target.value)} />
              </Field>
              <Field label="در راه (سفارش‌شده)" htmlFor="p-inc" error={err("incoming")} hint={intHint(draft.incoming)}>
                <input id="p-inc" inputMode="numeric" dir="ltr" value={draft.incoming} onChange={(e) => set("incoming", e.target.value)} />
              </Field>
              <Field label="تاریخ رسیدن" htmlFor="p-eta" hint="تقریبی">
                <input id="p-eta" type="date" dir="ltr" value={draft.incomingEta} onChange={(e) => set("incomingEta", e.target.value)} />
              </Field>
            </>
          ) : (
            <p className="span-2 adm-field-hint">موجودی شمرده نمی‌شود؛ فقط «قابل فروش» تعیین می‌کند که مشتری بتواند بخرد.</p>
          )}
          <div className="span-2 adm-loc">
            <Field label="قفسه" htmlFor="p-shelf">
              <input id="p-shelf" dir="ltr" value={draft.location.shelf} onChange={(e) => set("location", { ...draft.location, shelf: e.target.value })} />
            </Field>
            <Field label="طبقه" htmlFor="p-level">
              <input id="p-level" dir="ltr" value={draft.location.level} onChange={(e) => set("location", { ...draft.location, level: e.target.value })} />
            </Field>
            <Field label="کشو" htmlFor="p-drawer">
              <input id="p-drawer" dir="ltr" value={draft.location.drawer} onChange={(e) => set("location", { ...draft.location, drawer: e.target.value })} />
            </Field>
          </div>
        </fieldset>
      </details>

      <details className="adm-section" open={!product}>
        <summary>عکس، ویدیو و فایل‌ها</summary>
        <fieldset className="adm-fieldset" disabled={!canEdit}>
          <ImageInput kind="products" label="عکس‌های محصول" value={draft.images} onChange={(images) => set("images", images)} />
          <Field label="ویدیوی محصول" htmlFor="p-video" error={err("videoUrl")} hint="لینک آپارات، یوتیوب یا فایل mp4">
            <input id="p-video" dir="ltr" inputMode="url" placeholder="https://www.aparat.com/v/…" value={draft.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} />
          </Field>
          <DocsInput value={draft.docs} onChange={(docs) => set("docs", docs)} disabled={!canEdit} />
        </fieldset>
      </details>

      <details className="adm-section" open={!!product && !verified && hasCompat}>
        <summary>
          سازگاری و قطعات مرتبط
          <span className={`adm-badge${verified ? " ok" : " warn"}`}>{verified ? "تأییدشده" : "پیش‌نویس"}</span>
        </summary>
        <div className={`adm-compat-status${verified ? " ok" : ""}`}>
          {verified ? (
            <p>
              <BadgeCheck aria-hidden /> تأیید کارشناس فنی{product?.compatVerifiedBy ? `: ${product.compatVerifiedBy}` : ""}
              {product?.compatVerifiedAt ? ` — ${faDate(product.compatVerifiedAt)}` : ""}. روی سایت و در قطعه‌یاب نشان داده می‌شود.
            </p>
          ) : (
            <p>تا کارشناس فنی تأیید نکند، مدل‌های سازگار و قطعات جایگزین/مکمل روی سایت نشان داده نمی‌شوند.{compatChanged && !canVerify ? " با این تغییر به پیش‌نویس برمی‌گردد." : ""}</p>
          )}
          {canVerify && hasCompat && !verified ? (
            <Toggle checked={draft.verifyCompat === true} onChange={(v) => set("verifyCompat", v)} label="سازگاری را بررسی کردم؛ با ذخیره تأیید شود" />
          ) : null}
        </div>
        <fieldset className="adm-fieldset" disabled={!canEdit}>
          <fieldset className="adm-field">
            <legend className="adm-label">نوع چرخ</legend>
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
          <Field label="مدل‌های چرخ سازگار" htmlFor="p-mq" hint={`${fa(draft.compatibleMachines.length)} مدل انتخاب شده`}>
            <input id="p-mq" type="search" placeholder="جستجوی برند یا مدل، مثلاً JACK یا A5" value={machineQuery} onChange={(e) => setMachineQuery(e.target.value)} />
          </Field>
          <div className="adm-checklist" role="group" aria-label="مدل‌های سازگار">
            {machineGroups.length ? (
              machineGroups.map(([brand, list]) => (
                <div key={brand} className="adm-check-group">
                  <span className="adm-check-group-title" dir="ltr">
                    {machineBrandName(brand)}
                  </span>
                  {list.map((m) => {
                    const on = draft.compatibleMachines.includes(m.id);
                    return (
                      <label key={m.id} className="adm-check">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => set("compatibleMachines", on ? draft.compatibleMachines.filter((x) => x !== m.id) : [...draft.compatibleMachines, m.id])}
                        />
                        <span dir="ltr">{m.model}</span>
                      </label>
                    );
                  })}
                </div>
              ))
            ) : (
              <p className="adm-field-hint">{catalog.machines.length ? "مدلی پیدا نشد." : "هنوز مدل چرخی ثبت نشده است (بخش «مدل‌های چرخ»)."}</p>
            )}
          </div>
          <ProductPicker
            id="p-alt"
            label="قطعات جایگزین"
            hint="به‌جای این قطعه می‌شود از این‌ها استفاده کرد"
            value={draft.alternatives}
            onChange={(ids) => set("alternatives", ids)}
            known={links}
            exclude={[draft.id || "", ...draft.complements]}
            disabled={!canEdit}
            error={err("alternatives")}
          />
          <ProductPicker
            id="p-comp"
            label="قطعات مکمل"
            hint="معمولاً همراه این قطعه خریده می‌شوند"
            value={draft.complements}
            onChange={(ids) => set("complements", ids)}
            known={links}
            exclude={[draft.id || "", ...draft.alternatives]}
            disabled={!canEdit}
          />
        </fieldset>
      </details>

      <details className="adm-section">
        <summary>توضیحات و مشخصات فنی</summary>
        <fieldset className="adm-fieldset" disabled={!canEdit}>
          <Field label="توضیح کامل" htmlFor="p-desc" hint={`${fa(draft.desc.length)} از ۴٬۰۰۰ نویسه`}>
            <textarea id="p-desc" rows={5} value={draft.desc} onChange={(e) => set("desc", e.target.value)} />
          </Field>
          <Field label="کاربرد" htmlFor="p-usage" hint="کجا و برای چه کاری استفاده می‌شود">
            <textarea id="p-usage" rows={3} value={draft.usage} onChange={(e) => set("usage", e.target.value)} />
          </Field>
          <span className="adm-label">مشخصات فنی</span>
          {draft.specs.map((s, i) => (
            <div key={i} className="adm-row-inputs">
              <Field label="عنوان" htmlFor={`p-sk-${i}`}>
                <input id={`p-sk-${i}`} value={s.key} onChange={(e) => set("specs", draft.specs.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
              </Field>
              <Field label="مقدار" htmlFor={`p-sv-${i}`}>
                <input id={`p-sv-${i}`} value={s.value} onChange={(e) => set("specs", draft.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              </Field>
              <Button size="sm" variant="ghost" aria-label={`حذف ردیف ${fa(i + 1)}`} onClick={() => set("specs", draft.specs.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <Button size="sm" onClick={() => set("specs", [...draft.specs, { key: "", value: "" }])}>
            <Plus aria-hidden /> افزودن ردیف
          </Button>
        </fieldset>
      </details>

      <details className="adm-section">
        <summary>گونه‌ها (سایز/بسته‌بندی)</summary>
        <fieldset className="adm-fieldset" disabled={!canEdit}>
          <p className="adm-field-hint">برای فروش یک محصول در چند سایز؛ هر گونه کد و قیمت خودش را دارد.</p>
          {draft.variants.map((v, i) => (
            <div key={v.id || i} className="adm-row-inputs variant">
              <Field label="عنوان" htmlFor={`p-vl-${i}`}>
                <input id={`p-vl-${i}`} value={v.label} onChange={(e) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              </Field>
              <Field label="کد" htmlFor={`p-vs-${i}`}>
                <input id={`p-vs-${i}`} dir="ltr" value={v.sku} onChange={(e) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, sku: e.target.value } : x)))} />
              </Field>
              <Field label="قیمت" htmlFor={`p-vp-${i}`} error={variantPriceErr(i)} hint={v.price ? priceHint(v.price) : undefined}>
                <input id={`p-vp-${i}`} inputMode="numeric" dir="ltr" value={v.price} onChange={(e) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
              </Field>
              <Toggle checked={v.available} onChange={(available) => set("variants", draft.variants.map((x, j) => (j === i ? { ...x, available } : x)))} label="موجود" />
              <Button size="sm" variant="ghost" aria-label={`حذف گونه ${fa(i + 1)}`} onClick={() => set("variants", draft.variants.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <Button size="sm" onClick={() => set("variants", [...draft.variants, { id: "", label: "", sku: "", price: "", available: true }])}>
            <Plus aria-hidden /> افزودن گونه
          </Button>
        </fieldset>
      </details>

      <details className="adm-section">
        <summary>نمایش و سئو</summary>
        <fieldset className="adm-fieldset adm-form-grid" disabled={!canEdit}>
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
          <Field label="عنوان سئو" htmlFor="p-seo-t" error={err("seoTitle")} hint={`${fa(draft.seoTitle.length)} از ۷۰ — خالی = نام محصول`} className="span-2">
            <input id="p-seo-t" value={draft.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} maxLength={70} />
          </Field>
          <Field
            label="توضیح سئو"
            htmlFor="p-seo-d"
            error={err("seoDescription")}
            hint={`${fa(draft.seoDescription.length)} از ۱۷۰ — همان متنی که زیر لینک در گوگل دیده می‌شود`}
            className="span-2"
          >
            <textarea id="p-seo-d" rows={2} value={draft.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} maxLength={170} />
          </Field>
        </fieldset>
      </details>
      <button type="submit" hidden aria-hidden tabIndex={-1} />
    </form>
  );
}
