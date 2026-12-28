"use client";

import { useEffect, useState } from "react";
import type { BrandInfo, StoreFeatures, TaxSettings, WholesaleRules } from "@/lib/store-settings";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { Field } from "./ui/Field";
import { Toggle } from "./ui/Toggle";
import { useAdminAction } from "./ui/useAdminAction";
import { fa } from "./format";

type BrandDraft = Omit<BrandInfo, "minOrder"> & { minOrder: string };
const toDraft = (b: BrandInfo): BrandDraft => ({ ...b, minOrder: b.minOrder ? String(b.minOrder) : "" });

const FEATURES: { key: keyof StoreFeatures; label: string; hint: string }[] = [
  { key: "maintenance", label: "حالت تعمیر (فروشگاه بسته)", hint: "سایت دیده می‌شود ولی کسی نمی‌تواند خرید کند." },
  { key: "onlinePay", label: "پرداخت آنلاین", hint: "دکمه‌ی پرداخت با درگاه در تسویه نشان داده شود." },
  { key: "vpnNotice", label: "اطلاعیه‌ی خاموش‌کردن VPN", hint: "قبل از رفتن به درگاه به مشتری یادآوری می‌شود." },
];

const taxDraft = (t: TaxSettings) => ({ enabled: t.enabled, percent: String(t.percent), label: t.label });
const ruleDraft = (w: WholesaleRules) => ({ minOrders: w.minOrders ? String(w.minOrders) : "", minSpend: w.minSpend ? String(w.minSpend) : "" });

export function SettingsView({ state, reload }: SectionViewProps) {
  const [tax, setTax] = useState(taxDraft(state.settings.tax));
  useEffect(() => setTax(taxDraft(state.settings.tax)), [state.settings.tax]);
  const [rules, setRules] = useState(ruleDraft(state.settings.wholesale));
  useEffect(() => setRules(ruleDraft(state.settings.wholesale)), [state.settings.wholesale]);
  const taxPreview = Number(tax.percent.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))) || 0;
  const [brand, setBrand] = useState<BrandDraft>(toDraft(state.settings.brand));
  useEffect(() => setBrand(toDraft(state.settings.brand)), [state.settings.brand]);
  const [confirmMaintenance, setConfirmMaintenance] = useState(false);
  const { run, busy, error } = useAdminAction(reload);
  const features = state.settings.features;

  const setFeature = (key: keyof StoreFeatures, value: boolean) =>
    run("/api/admin/settings", { method: "PATCH", body: { features: { [key]: value } } }, "ذخیره شد");

  const field = (key: keyof BrandDraft, label: string, opts: { dir?: "ltr"; hint?: string; span?: boolean; mode?: "numeric" | "email" | "tel" } = {}) => (
    <Field label={label} htmlFor={`st-${key}`} hint={opts.hint} className={opts.span ? "span-2" : ""}>
      <input
        id={`st-${key}`}
        dir={opts.dir}
        inputMode={opts.mode}
        value={brand[key]}
        onChange={(e) => setBrand({ ...brand, [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>تنظیمات فروشگاه</h1>
          <p>اطلاعات تماس که در سایت دیده می‌شود، و کلیدهای امکانات.</p>
        </div>
      </div>

      <form
        className="adm-card"
        onSubmit={(e) => {
          e.preventDefault();
          /* فقط فیلدهای عوض‌شده؛ تا ویرایش هم‌زمانِ مالک دیگری روی فیلدهای دیگر پاک نشود */
          const original = toDraft(state.settings.brand);
          const changed = Object.fromEntries(Object.entries(brand).filter(([k, v]) => original[k as keyof BrandDraft] !== v));
          void run("/api/admin/settings", { method: "PATCH", body: { brand: changed } }, "ذخیره شد");
        }}
      >
        <div className="adm-card-head">
          <h2>اطلاعات فروشگاه</h2>
        </div>
        <div className="adm-card-pad adm-form-grid">
          {error ? (
            <p className="adm-form-error span-2" role="alert">
              {error}
            </p>
          ) : null}
          {field("name", "نام فروشگاه")}
          {field("slogan", "شعار")}
          {field("phone", "شماره تماس", { dir: "ltr", mode: "tel" })}
          {field("email", "ایمیل", { dir: "ltr", mode: "email" })}
          {field("instagram", "اینستاگرام", { dir: "ltr", hint: "مثلاً ‎@nooraco.ir" })}
          {field("whatsapp", "واتساپ", { dir: "ltr", mode: "tel", hint: "شماره‌ی موبایل؛ دکمه‌ی «ارسال در واتساپ» درخواست قطعه به این شماره می‌رود" })}
          {field("minOrder", "حداقل مبلغ سفارش (تومان)", { dir: "ltr", mode: "numeric", hint: "خالی = بدون حداقل" })}
          {field("address", "آدرس", { span: true })}
          <div className="span-2 adm-form-actions">
            <Button type="submit" variant="primary" disabled={busy}>
              ذخیره‌ی اطلاعات
            </Button>
          </div>
        </div>
      </form>

      <form
        className="adm-card"
        onSubmit={(e) => {
          e.preventDefault();
          void run("/api/admin/settings", { method: "PATCH", body: { tax } }, "مالیات ذخیره شد");
        }}
      >
        <div className="adm-card-head">
          <h2>مالیات</h2>
        </div>
        <div className="adm-card-pad adm-form-grid">
          <div className="span-2">
            <Toggle id="st-tax-on" checked={tax.enabled} disabled={busy} label="مالیات به فاکتور اضافه شود" onChange={(v) => setTax({ ...tax, enabled: v })} />
            <p className="adm-field-hint">روی مبلغ کالا پس از تخفیف حساب می‌شود؛ هزینه‌ی ارسال مشمول نیست. در سبد، تسویه و فاکتور جدا نشان داده می‌شود.</p>
          </div>
          <Field label="درصد" htmlFor="st-tax-p" hint={tax.enabled ? `برای ۱٬۰۰۰٬۰۰۰ تومان کالا: ${fa(Math.round(10_000 * taxPreview))} تومان` : "خاموش است"}>
            <input id="st-tax-p" dir="ltr" inputMode="decimal" value={tax.percent} onChange={(e) => setTax({ ...tax, percent: e.target.value })} disabled={!tax.enabled} />
          </Field>
          <Field label="عنوان در فاکتور" htmlFor="st-tax-l">
            <input id="st-tax-l" value={tax.label} onChange={(e) => setTax({ ...tax, label: e.target.value })} maxLength={40} disabled={!tax.enabled} />
          </Field>
          <div className="span-2 adm-form-actions">
            <Button type="submit" variant="primary" disabled={busy}>
              ذخیره‌ی مالیات
            </Button>
          </div>
        </div>
      </form>

      <form
        className="adm-card"
        onSubmit={(e) => {
          e.preventDefault();
          void run("/api/admin/settings", { method: "PATCH", body: { wholesale: { minOrders: rules.minOrders || "0", minSpend: rules.minSpend || "0" } } }, "ذخیره شد");
        }}
      >
        <div className="adm-card-head">
          <h2>پیشنهاد حساب عمده</h2>
        </div>
        <div className="adm-card-pad adm-form-grid">
          <p className="adm-field-hint span-2">
            مشتری عادی که به این حد برسد در «مشتریان» با برچسب «پیشنهاد عمده» دیده می‌شود. عمده شدن همیشه با تأیید مدیر است؛ خالی = این شرط بررسی نمی‌شود.
          </p>
          <Field label="دست‌کم تعداد سفارش پرداخت‌شده" htmlFor="st-ws-o">
            <input id="st-ws-o" dir="ltr" inputMode="numeric" value={rules.minOrders} onChange={(e) => setRules({ ...rules, minOrders: e.target.value })} />
          </Field>
          <Field label="یا دست‌کم مجموع خرید (تومان)" htmlFor="st-ws-s">
            <input id="st-ws-s" dir="ltr" inputMode="numeric" value={rules.minSpend} onChange={(e) => setRules({ ...rules, minSpend: e.target.value })} />
          </Field>
          <div className="span-2 adm-form-actions">
            <Button type="submit" variant="primary" disabled={busy}>
              ذخیره‌ی قاعده
            </Button>
          </div>
        </div>
      </form>

      <section className="adm-card">
        <div className="adm-card-head">
          <h2>امکانات</h2>
        </div>
        <ul className="adm-card-pad adm-feature-list">
          {FEATURES.map((f) => (
            <li key={f.key}>
              <Toggle
                checked={features[f.key]}
                disabled={busy}
                label={f.label}
                onChange={(v) => (f.key === "maintenance" && v ? setConfirmMaintenance(true) : void setFeature(f.key, v))}
              />
              <p className="adm-field-hint">{f.hint}</p>
            </li>
          ))}
        </ul>
      </section>

      <ConfirmDialog
        open={confirmMaintenance}
        title="حالت تعمیر روشن شود؟"
        message="تا وقتی خاموشش نکنید، مشتری‌ها نمی‌توانند سفارش ثبت کنند."
        confirmLabel="روشن شود"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmMaintenance(false)}
        onConfirm={() => {
          setConfirmMaintenance(false);
          void setFeature("maintenance", true);
        }}
      />
    </div>
  );
}
