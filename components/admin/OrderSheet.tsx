"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import type { AdminOrder } from "@/lib/admin/orders";
import { NEXT_STATUS, ORDER_STATUS_LABEL, PAY_METHOD_LABEL, PAY_STATUS_LABEL } from "@/lib/sales/order-types";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { toast } from "./ui/toast";
import { fa, faDate, toman } from "./format";

export type OrderAction = { action: "advance" | "tracking" | "cancel" | "markPaid" | "recheck"; [k: string]: unknown };

/** جزئیات و عملیات یک سفارش. هر دکمه فقط وقتی دیده می‌شود که کار ممکن است. */
export function OrderSheet({
  order,
  busy,
  error,
  canCancel,
  onClose,
  onAction,
}: {
  order: AdminOrder | null;
  busy: boolean;
  error: string;
  canCancel: boolean;
  onClose: () => void;
  onAction: (a: OrderAction, success: string) => Promise<void>;
}) {
  const [tracking, setTracking] = useState("");
  const [carrier, setCarrier] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [refundPaid, setRefundPaid] = useState(true);
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [paidNote, setPaidNote] = useState("");

  if (!order) return <Sheet open={false} title="" onClose={onClose}>{null}</Sheet>;
  const o = order;
  const next = (NEXT_STATUS[o.status] || []).find((s) => s !== "cancelled");
  const needsPayment = o.paymentMethod !== "cod" && o.paymentStatus !== "paid";
  const shipping = next === "shipped";
  const finished = o.status === "delivered" || o.status === "cancelled";
  const paidOutside = o.paymentStatus === "paid" && o.paymentMethod !== "wallet";
  /* سود ناخالص = فروش خالص کالاهای دارای بهای تمام‌شده − بهای آن‌ها (همان تعریف lib/admin/metrics) */
  const costed = o.items.map((it, i) => ({ it, cost: o.itemCosts?.[i] ?? null })).filter((x) => x.cost !== null);
  const profit = costed.length
    ? Math.round(
        costed.reduce((s, { it, cost }) => {
          const share = o.subtotal ? it.lineTotal / o.subtotal : 0;
          return s + it.lineTotal - share * (o.discount?.amount || 0) - (cost as number) * it.qty;
        }, 0)
      )
    : null;
  const nextLabel = next === "confirmed" ? "تأیید سفارش" : next === "shipped" ? "ثبت ارسال" : next === "delivered" ? "ثبت تحویل" : "";

  const copyAddress = async () => {
    if (!o.address) return;
    const a = o.address;
    const text = `${a.recipientName} — ${a.recipientPhone}\n${a.province}، ${a.city}، ${a.address}\nکد پستی: ${a.postalCode}`;
    try {
      await navigator.clipboard.writeText(text);
      toast("آدرس کپی شد");
    } catch {
      toast("کپی انجام نشد", "error");
    }
  };

  return (
    <>
      <Sheet
        open
        wide
        title={`سفارش ${o.orderNo}`}
        onClose={onClose}
        footer={
          finished ? null : (
            <>
              {canCancel ? (
                <Button variant="danger" onClick={() => setConfirmCancel(true)} disabled={busy}>
                  لغو سفارش
                </Button>
              ) : null}
              {needsPayment ? (
                <Button onClick={() => setConfirmPaid(true)} disabled={busy}>
                  ثبت «پرداخت شد»
                </Button>
              ) : null}
              {next && !needsPayment ? (
                <Button
                  variant={next === "delivered" ? "secondary" : "primary"}
                  disabled={busy}
                  onClick={() =>
                    void onAction({ action: "advance", trackingCode: tracking, carrier }, `سفارش «${ORDER_STATUS_LABEL[next]}» شد`)
                  }
                >
                  {nextLabel}
                </Button>
              ) : null}
            </>
          )
        }
      >
        {error ? (
          <p className="adm-form-error" role="alert">
            {error}
          </p>
        ) : null}
        <dl className="adm-info-list">
          <div>
            <dt>وضعیت</dt>
            <dd>
              {o.statusLabel}
              {o.trackingCode ? ` — ${o.carrier}: ${o.trackingCode}` : ""}
            </dd>
          </div>
          <div>
            <dt>پرداخت</dt>
            <dd>
              {PAY_METHOD_LABEL[o.paymentMethod]} — {PAY_STATUS_LABEL[o.paymentStatus]}
              {o.payRef ? <small className="adm-sub">کد رهگیری بانک: {o.payRef}</small> : null}
              {o.paySandbox ? <small className="adm-sub">آزمایشی — پول واقعی نیست</small> : null}
            </dd>
          </div>
          <div>
            <dt>مشتری</dt>
            <dd>
              {o.customer.name || "—"}{" "}
              <a href={`tel:${o.customer.phone}`} dir="ltr">
                {o.customer.phone}
              </a>
            </dd>
          </div>
          <div>
            <dt>ارسال</dt>
            <dd>
              {o.shippingMethod.label} ({o.shippingMethod.eta})
            </dd>
          </div>
          <div>
            <dt>ثبت</dt>
            <dd>{faDate(o.createdAt)}</dd>
          </div>
          {o.notes ? (
            <div>
              <dt>توضیح مشتری</dt>
              <dd>{o.notes}</dd>
            </div>
          ) : null}
        </dl>

        {o.address ? (
          <section className="adm-order-block">
            <h3 className="adm-section-title">آدرس</h3>
            <p>
              {o.address.recipientName} —{" "}
              <a href={`tel:${o.address.recipientPhone}`} dir="ltr">
                {o.address.recipientPhone}
              </a>
            </p>
            <p>
              {o.address.province}، {o.address.city}، {o.address.address}
            </p>
            <p>
              کد پستی: <span dir="ltr">{o.address.postalCode}</span>
            </p>
            <Button size="sm" onClick={() => void copyAddress()}>
              <Copy aria-hidden /> کپی آدرس
            </Button>
          </section>
        ) : null}

        <section className="adm-order-block">
          <h3 className="adm-section-title">اقلام</h3>
          <ul className="adm-lines">
            {o.items.map((it) => (
              <li key={`${it.productId}-${it.variantId}`}>
                <span>
                  {it.name}
                  <small className="adm-sub" dir="ltr">
                    {it.sku}
                  </small>
                </span>
                <span className="adm-lines-qty">
                  {fa(it.qty)} {it.unitLabel} × {fa(it.unitPrice)}
                  {it.priceKind === "wholesale" ? " (عمده)" : it.priceKind === "tier" ? " (پلکانی)" : ""}
                </span>
                <strong>{fa(it.lineTotal)}</strong>
              </li>
            ))}
          </ul>
          <dl className="adm-sum">
            <div>
              <dt>جمع کالاها</dt>
              <dd>{toman(o.subtotal)}</dd>
            </div>
            {o.discount ? (
              <div>
                <dt>{o.discount.kind === "wholesale" ? `تخفیف عمده ${fa(o.discount.percent)}٪` : `کد ${o.discount.code} (${fa(o.discount.percent)}٪)`}</dt>
                <dd>−{toman(o.discount.amount)}</dd>
              </div>
            ) : null}
            {o.tax ? (
              <div>
                <dt>مالیات ({fa(o.taxPercent)}٪)</dt>
                <dd>{toman(o.tax)}</dd>
              </div>
            ) : null}
            <div>
              <dt>هزینه‌ی ارسال</dt>
              <dd>{o.shippingFee ? toman(o.shippingFee) : "رایگان"}</dd>
            </div>
            <div className="total">
              <dt>مبلغ سفارش</dt>
              <dd>{toman(o.total)}</dd>
            </div>
            {o.walletUsed ? (
              <div>
                <dt>از کیف پول</dt>
                <dd>−{toman(o.walletUsed)}</dd>
              </div>
            ) : null}
            {o.walletUsed ? (
              <div className="total">
                <dt>باقی‌مانده</dt>
                <dd>{toman(o.due)}</dd>
              </div>
            ) : null}
            {profit !== null ? (
              <div>
                <dt>سود ناخالص (کالاهای دارای بهای تمام‌شده)</dt>
                <dd>{toman(profit)}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        {shipping && !needsPayment ? (
          <section className="adm-order-block adm-form-grid">
            <Field label="کد رهگیری مرسوله" htmlFor="o-track" hint={o.address ? "برای ارسال لازم است" : "برای تحویل حضوری لازم نیست"}>
              <input id="o-track" dir="ltr" value={tracking} onChange={(e) => setTracking(e.target.value)} />
            </Field>
            <Field label="شرکت حمل" htmlFor="o-carrier" hint={`خالی = ${o.shippingMethod.label}`}>
              <input id="o-carrier" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
            </Field>
          </section>
        ) : null}
        {o.status === "shipped" ? (
          <section className="adm-order-block adm-inline-form">
            <Field label="اصلاح کد رهگیری" htmlFor="o-retrack">
              <input id="o-retrack" dir="ltr" value={tracking} onChange={(e) => setTracking(e.target.value)} />
            </Field>
            <Button disabled={busy || !tracking.trim()} onClick={() => void onAction({ action: "tracking", trackingCode: tracking, carrier }, "کد رهگیری ذخیره شد")}>
              ذخیره
            </Button>
          </section>
        ) : null}

        {o.attempts.length ? (
          <section className="adm-order-block">
            <h3 className="adm-section-title">تلاش‌های پرداخت آنلاین</h3>
            <ul className="adm-plain-list">
              {o.attempts.map((a) => (
                <li key={a.transid}>
                  {faDate(a.createdAt)} — {toman(a.amount)} — {a.status === "paid" ? "پرداخت شد" : a.status === "failed" ? "ناموفق" : "در انتظار"}
                  {a.sandbox ? " (آزمایشی)" : ""}
                  {a.error ? <small className="adm-sub">{a.error}</small> : null}
                </li>
              ))}
            </ul>
            {o.payPending ? (
              <Button size="sm" disabled={busy} onClick={() => void onAction({ action: "recheck" }, "وضعیت پرداخت از درگاه پرسیده شد")}>
                بررسی دوباره‌ی پرداخت
              </Button>
            ) : null}
          </section>
        ) : null}

        <section className="adm-order-block">
          <h3 className="adm-section-title">تاریخچه</h3>
          <ol className="adm-plain-list">
            {o.history.map((h, i) => (
              <li key={i}>
                {ORDER_STATUS_LABEL[h.status]} — {faDate(h.at)} — {h.by === "customer" ? "مشتری" : h.by}
              </li>
            ))}
          </ol>
          {o.refundedToWallet ? <p className="adm-field-hint">{toman(o.refundedToWallet)} به کیف پول مشتری برگشت.</p> : null}
          {o.cashback ? <p className="adm-field-hint">{toman(o.cashback)} اعتبار هدیه به کیف پول مشتری رفت.</p> : null}
        </section>
      </Sheet>

      <ConfirmDialog
        open={confirmCancel}
        title={`لغو سفارش ${o.orderNo}`}
        message={`${o.walletUsed ? `سهم کیف پول (${toman(o.walletUsed)}) به کیف پول مشتری برمی‌گردد. ` : ""}کد تخفیف آزاد می‌شود.`}
        confirmLabel="لغو سفارش"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          void onAction({ action: "cancel", refundPaid: paidOutside && refundPaid }, "سفارش لغو شد");
        }}
      >
        {paidOutside ? <Toggle checked={refundPaid} onChange={setRefundPaid} label={`مبلغ پرداخت‌شده (${toman(o.due)}) به کیف پول مشتری برگردد`} /> : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmPaid}
        title="ثبت «پرداخت شد»"
        message="مبلغ این سفارش بیرون از درگاه دریافت شده است."
        confirmLabel="پرداخت شد"
        busy={busy}
        onCancel={() => setConfirmPaid(false)}
        onConfirm={() => {
          setConfirmPaid(false);
          void onAction({ action: "markPaid", note: paidNote }, "پرداخت ثبت شد");
        }}
      >
        <Field label="روش یا توضیح" htmlFor="o-paid-note" hint="مثلاً «کارت به کارت» یا «پرداخت حضوری»">
          <input id="o-paid-note" value={paidNote} onChange={(e) => setPaidNote(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </>
  );
}
