"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { canMutate } from "@/lib/roles";
import { IRAN_PROVINCES } from "@/lib/sales/provinces";
import type { ShippingSettings } from "@/lib/sales/shipping";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { Toggle } from "./ui/Toggle";
import { toast } from "./ui/toast";
import { priceHint } from "./product-draft";
import { fa } from "./format";

interface MethodDraft {
  key: string;
  id: string;
  label: string;
  enabled: boolean;
  all: boolean;
  provinces: string[];
  fee: string;
  eta: string;
  codAllowed: boolean;
  needsAddress: boolean;
}

let seq = 0;
const toDraft = (s: ShippingSettings) => ({
  freeShippingOver: s.freeShippingOver ? String(s.freeShippingOver) : "",
  methods: s.methods.map<MethodDraft>((m) => ({
    key: `m${++seq}`,
    id: m.id,
    label: m.label,
    enabled: m.enabled,
    all: m.provinces === "all",
    provinces: m.provinces === "all" ? [] : m.provinces,
    fee: String(m.fee),
    eta: m.eta,
    codAllowed: m.codAllowed,
    needsAddress: m.needsAddress,
  })),
});

export function ShippingView({ state }: SectionViewProps) {
  const [draft, setDraft] = useState<ReturnType<typeof toDraft> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canEdit = canMutate(state.me.role, "shipping");

  const load = useCallback(async () => {
    try {
      setDraft(toDraft((await adminFetch<{ shipping: ShippingSettings }>("/api/admin/shipping")).shipping));
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن تنظیمات ارسال انجام نشد");
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (!draft) return error ? <p className="adm-form-error" role="alert">{error}</p> : <p className="adm-state">در حال بارگذاری…</p>;

  const setMethod = (key: string, patch: Partial<MethodDraft>) => setDraft({ ...draft, methods: draft.methods.map((m) => (m.key === key ? { ...m, ...patch } : m)) });

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const body = {
        freeShippingOver: draft.freeShippingOver,
        methods: draft.methods.map((m) => ({ id: m.id, label: m.label, enabled: m.enabled, provinces: m.all ? "all" : m.provinces, fee: m.fee, eta: m.eta, codAllowed: m.codAllowed, needsAddress: m.needsAddress })),
      };
      setDraft(toDraft((await adminFetch<{ shipping: ShippingSettings }>("/api/admin/shipping", { method: "PUT", body: JSON.stringify(body) })).shipping));
      toast("ذخیره شد");
    } catch (err) {
      const message = err instanceof Error ? err.message : "ذخیره انجام نشد";
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="adm-page-head">
        <div>
          <h1>ارسال</h1>
          <p>هزینه‌ی هر روش موقع خرید جزو مبلغ سفارش است. روشی که برای استان مشتری مجاز نیست در تسویه دیده نمی‌شود.</p>
        </div>
      </div>
      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}

      {draft.methods.map((m, i) => (
        <fieldset key={m.key} className="adm-card" disabled={!canEdit}>
          <div className="adm-card-head">
            <h2>{m.label || `روش ${fa(i + 1)}`}</h2>
            {canEdit ? (
              <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, methods: draft.methods.filter((x) => x.key !== m.key) })} aria-label={`حذف ${m.label || "روش"}`}>
                <Trash2 aria-hidden />
              </Button>
            ) : null}
          </div>
          <div className="adm-card-pad adm-form-grid">
            <Field label="عنوان" htmlFor={`s-label-${m.key}`}>
              <input id={`s-label-${m.key}`} value={m.label} onChange={(e) => setMethod(m.key, { label: e.target.value })} />
            </Field>
            <Field label="هزینه (تومان)" htmlFor={`s-fee-${m.key}`} hint={priceHint(m.fee) || "۰ = رایگان"}>
              <input id={`s-fee-${m.key}`} dir="ltr" inputMode="numeric" value={m.fee} onChange={(e) => setMethod(m.key, { fee: e.target.value })} />
            </Field>
            <Field label="زمان تحویل" htmlFor={`s-eta-${m.key}`} hint="مثلاً «۲ تا ۴ روز کاری»">
              <input id={`s-eta-${m.key}`} value={m.eta} onChange={(e) => setMethod(m.key, { eta: e.target.value })} />
            </Field>
            <div className="adm-toggle-stack">
              <Toggle checked={m.enabled} onChange={(v) => setMethod(m.key, { enabled: v })} label="فعال" />
              <Toggle checked={m.codAllowed} onChange={(v) => setMethod(m.key, { codAllowed: v })} label="پرداخت در محل" />
              <Toggle checked={m.needsAddress} onChange={(v) => setMethod(m.key, { needsAddress: v })} label="آدرس لازم دارد" />
            </div>
            <div className="span-2">
              <Toggle checked={m.all} onChange={(v) => setMethod(m.key, { all: v })} label="همه‌ی استان‌ها" />
              {!m.all ? (
                <div className="adm-checklist" role="group" aria-label={`استان‌های ${m.label}`}>
                  {IRAN_PROVINCES.map((p) => (
                    <label key={p} className="adm-check">
                      <input
                        type="checkbox"
                        checked={m.provinces.includes(p)}
                        onChange={(e) => setMethod(m.key, { provinces: e.target.checked ? [...m.provinces, p] : m.provinces.filter((x) => x !== p) })}
                      />
                      {p}
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </fieldset>
      ))}

      {canEdit ? (
        <Button
          onClick={() =>
            setDraft({
              ...draft,
              methods: [...draft.methods, { key: `m${++seq}`, id: "", label: "", enabled: true, all: true, provinces: [], fee: "", eta: "", codAllowed: false, needsAddress: true }],
            })
          }
        >
          <Plus aria-hidden /> روش ارسال تازه
        </Button>
      ) : null}

      <section className="adm-card">
        <div className="adm-card-pad adm-form-grid">
          <Field label="ارسال رایگان از مبلغ (تومان)" htmlFor="s-free" hint={priceHint(draft.freeShippingOver) || "خالی = ندارد؛ مبلغ کالاها بعد از تخفیف"}>
            <input id="s-free" dir="ltr" inputMode="numeric" value={draft.freeShippingOver} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, freeShippingOver: e.target.value })} />
          </Field>
        </div>
        {canEdit ? (
          <div className="adm-card-pad adm-form-actions">
            <Button type="submit" variant="primary" disabled={busy}>
              ذخیره‌ی روش‌های ارسال
            </Button>
          </div>
        ) : null}
      </section>
    </form>
  );
}
