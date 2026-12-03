"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { canMutate } from "@/lib/roles";
import { COUPON_KINDS, COUPON_KIND_LABEL, type CouponKind, type CouponRecord } from "@/lib/sales/coupon";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { toast } from "./ui/toast";
import { fa, faDate } from "./format";

interface Draft {
  isNew: boolean;
  code: string;
  percent: string;
  kind: CouponKind;
  expiresAt: string;
  minOrders: string;
  maxUses: string;
  phone: string;
  note: string;
  active: boolean;
}
const EMPTY: Draft = { isNew: true, code: "", percent: "10", kind: "public", expiresAt: "", minOrders: "3", maxUses: "", phone: "", note: "", active: true };
const toDraft = (c: CouponRecord): Draft => ({
  isNew: false,
  code: c.code,
  percent: String(c.percent),
  kind: c.kind,
  expiresAt: c.expiresAt ? new Date(c.expiresAt).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }) : "",
  minOrders: String(c.minOrders || 3),
  maxUses: c.maxUses ? String(c.maxUses) : "",
  phone: c.phone,
  note: c.note,
  active: c.active,
});

export function CouponsView({ state }: SectionViewProps) {
  const [coupons, setCoupons] = useState<CouponRecord[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canEdit = canMutate(state.me.role, "coupons");

  const load = useCallback(async () => {
    try {
      setCoupons((await adminFetch<{ coupons: CouponRecord[] }>("/api/admin/coupons")).coupons);
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن تخفیف‌ها انجام نشد", "error");
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    const { isNew, ...body } = draft;
    try {
      await adminFetch(isNew ? "/api/admin/coupons" : `/api/admin/coupons/${encodeURIComponent(draft.code)}`, {
        method: isNew ? "POST" : "PATCH",
        body: JSON.stringify(body),
      });
      toast("ذخیره شد");
      setDraft(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!draft) return;
    setConfirmDelete(false);
    setBusy(true);
    try {
      await adminFetch(`/api/admin/coupons/${encodeURIComponent(draft.code)}`, { method: "DELETE" });
      toast("حذف شد");
      setDraft(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "حذف انجام نشد", "error");
    } finally {
      setBusy(false);
    }
  }

  const set = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch });
  const expired = (c: CouponRecord) => !!c.expiresAt && new Date(c.expiresAt).getTime() < Date.now();

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>تخفیف‌ها</h1>
          <p>کد تخفیف روی مبلغ کالاها؛ با تخفیف عمده جمع نمی‌شود (هرکدام بیشتر باشد) و روی هزینه‌ی ارسال نیست.</p>
        </div>
        {canEdit ? (
          <div className="adm-head-actions">
            <Button
              variant="primary"
              onClick={() => {
                setError("");
                setDraft({ ...EMPTY });
              }}
            >
              <Plus aria-hidden /> کد تازه
            </Button>
          </div>
        ) : null}
      </div>

      {coupons ? (
        <DataList
          rows={coupons}
          rowKey={(c) => c.code}
          onRowClick={
            canEdit
              ? (c) => {
                  setError("");
                  setDraft(toDraft(c));
                }
              : undefined
          }
          caption="کدهای تخفیف"
          empty="هنوز کد تخفیفی ساخته نشده است."
          columns={[
            {
              key: "code",
              label: "کد",
              primary: true,
              render: (c) => (
                <span>
                  <span dir="ltr">{c.code}</span> — {fa(c.percent)}٪
                  <small className="adm-sub">
                    {COUPON_KIND_LABEL[c.kind]}
                    {c.kind === "personal" ? ` — ${c.phone}` : ""}
                    {c.note ? ` — ${c.note}` : ""}
                  </small>
                </span>
              ),
            },
            { key: "use", label: "استفاده", render: (c) => (c.maxUses ? `${fa(c.usageCount)} از ${fa(c.maxUses)}` : fa(c.usageCount)) },
            { key: "exp", label: "انقضا", render: (c) => (c.expiresAt ? faDate(c.expiresAt, false) : "ندارد") },
            { key: "state", label: "وضعیت", render: (c) => (!c.active ? "غیرفعال" : expired(c) ? "منقضی" : "فعال") },
          ]}
        />
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}

      <Sheet
        open={!!draft}
        title={draft?.isNew ? "کد تخفیف تازه" : `ویرایش ${draft?.code || ""}`}
        onClose={() => setDraft(null)}
        footer={
          draft ? (
            <>
              {!draft.isNew ? (
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                  حذف
                </Button>
              ) : null}
              <Button variant="primary" onClick={() => void save()} disabled={busy}>
                ذخیره
              </Button>
            </>
          ) : null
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
            {error ? (
              <p className="adm-form-error span-2" role="alert">
                {error}
              </p>
            ) : null}
            <Field label="کد" htmlFor="c-code" hint="حروف انگلیسی و عدد، دست‌کم ۴ نویسه">
              <input id="c-code" dir="ltr" value={draft.code} disabled={!draft.isNew} onChange={(e) => set({ code: e.target.value.toUpperCase() })} autoCapitalize="characters" />
            </Field>
            <Field label="درصد تخفیف" htmlFor="c-percent" hint="۱ تا ۹۰">
              <input id="c-percent" dir="ltr" inputMode="numeric" value={draft.percent} onChange={(e) => set({ percent: e.target.value })} />
            </Field>
            <Field label="نوع" htmlFor="c-kind">
              <select id="c-kind" value={draft.kind} disabled={!draft.isNew} onChange={(e) => set({ kind: e.target.value as CouponKind })}>
                {COUPON_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {COUPON_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
            {draft.kind === "loyalty" ? (
              <Field label="حداقل سفارش تحویل‌شده" htmlFor="c-min">
                <input id="c-min" dir="ltr" inputMode="numeric" value={draft.minOrders} onChange={(e) => set({ minOrders: e.target.value })} />
              </Field>
            ) : null}
            {draft.kind === "personal" ? (
              <Field label="موبایل مشتری" htmlFor="c-phone">
                <input id="c-phone" dir="ltr" inputMode="tel" value={draft.phone} disabled={!draft.isNew} onChange={(e) => set({ phone: e.target.value })} />
              </Field>
            ) : null}
            <Field label="تاریخ انقضا" htmlFor="c-exp" hint="خالی = بدون انقضا">
              <input id="c-exp" type="date" dir="ltr" value={draft.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
            </Field>
            <Field label="سقف استفاده‌ی کل" htmlFor="c-max" hint="خالی = بی‌سقف؛ هر شماره فقط یک‌بار">
              <input id="c-max" dir="ltr" inputMode="numeric" value={draft.maxUses} onChange={(e) => set({ maxUses: e.target.value })} />
            </Field>
            <Field label="یادداشت" htmlFor="c-note" className="span-2">
              <input id="c-note" value={draft.note} onChange={(e) => set({ note: e.target.value })} />
            </Field>
            <div className="span-2">
              <Toggle checked={draft.active} onChange={(v) => set({ active: v })} label="فعال" />
            </div>
          </form>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={confirmDelete}
        title="حذف کد تخفیف"
        message={draft ? `کد ${draft.code} حذف شود؟ سفارش‌های قبلی دست نمی‌خورند.` : ""}
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
