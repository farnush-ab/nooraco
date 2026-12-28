"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw } from "lucide-react";
import { addLinesToCart, fillMessage } from "@/lib/cart-fill";
import { ORDER_STATUS_LABEL, PAY_METHOD_LABEL, PAY_STATUS_LABEL, canPayOnline, type OrderStatus, type PublicOrder } from "@/lib/sales/order-types";
import { pageTitle, primary, secondary } from "./styles";
import { fa, faDate, toman } from "./format";

/* سند ۳.۰: بسته‌بندی مرحله‌ی جدا نیست؛ سفارش قدیمیِ «بسته‌بندی» روی «تأیید» نشان داده می‌شود */
const STEPS: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered"];

export default function OrderView({ order: o, owner, token, pay, placed }: { order: PublicOrder; owner: boolean; token: string; pay: string; placed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean; cart?: boolean } | null>(
    placed
      ? { text: "سفارش ثبت شد. وضعیت را با پیامک هم خبر می‌دهیم." }
      : pay === "ok" || o.paymentStatus === "paid"
        ? pay
          ? { text: "پرداخت انجام شد. سپاس از خریدتان!" }
          : null
        : pay === "pending"
          ? { text: "پرداخت در حال بررسی است. اگر پول از حسابتان کم شده، «بررسی دوباره» را بزنید." }
          : pay === "failed"
            ? { text: "پرداخت انجام نشد. می‌توانید دوباره پرداخت کنید.", bad: true }
            : null
  );

  async function call(url: string, body?: unknown) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error || "انجام نشد");
    return data as Record<string, unknown>;
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "انجام نشد", bad: true });
    } finally {
      setBusy(false);
    }
  }

  const step = STEPS.indexOf(o.status === "packing" ? "confirmed" : o.status);
  const cancelled = o.status === "cancelled";
  const canCancel = owner && o.status === "pending" && (o.paymentStatus !== "paid" || o.paymentMethod === "wallet");

  return (
    <div className="mx-auto max-w-[860px] container-x">
      <a href={owner ? "/account" : "/"} className="text-xs text-ink-900/60 hover-line">
        {owner ? "← حساب من" : "← نوراکو"}
      </a>
      <h1 className={`${pageTitle} mt-3`}>
        سفارش <span dir="ltr">{o.orderNo}</span>
      </h1>
      <p className="mt-1 text-sm text-ink-900/60">{faDate(o.createdAt)}</p>
      {msg ? (
        <p role="status" className={`mt-4 rounded-xl px-4 py-3 text-sm ${msg.bad ? "bg-red-50 text-red-800" : "bg-ink-50 text-ink-900"}`}>
          {msg.text}
          {msg.cart ? (
            <a href="/cart" className="hover-line ms-2 font-medium">
              رفتن به سبد
            </a>
          ) : null}
        </p>
      ) : null}

      {cancelled ? (
        <p className="mt-6 rounded-2xl border border-line bg-ink-50 p-5 text-sm text-ink-900">
          این سفارش لغو شد.{o.refundedToWallet || o.walletUsed ? " مبلغ پرداخت‌شده به کیف پولتان برگشت." : ""}
        </p>
      ) : (
        <ol className="mt-6 grid grid-cols-5 gap-1 text-center text-[10px] sm:text-xs" aria-label="مراحل سفارش">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className="flex flex-col items-center gap-2">
              <span className={`grid h-8 w-8 place-items-center rounded-full border ${i <= step ? "border-ink-900 bg-ink-900 text-ink-100" : "border-ink-900/20 text-ink-900/40"}`}>
                {i < step ? <Check className="h-4 w-4" /> : fa(i + 1)}
              </span>
              <span className={i <= step ? "text-ink-900" : "text-ink-900/40"}>{ORDER_STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}

      {o.trackingCode ? (
        <p className="mt-6 rounded-2xl border border-line bg-ink-50 p-5 text-sm">
          کد رهگیری {o.carrier}: <strong dir="ltr">{o.trackingCode}</strong>
        </p>
      ) : null}

      <section className="mt-6 rounded-2xl border border-line bg-ink-50 p-5 sm:p-6">
        <ul className="divide-y divide-line text-sm">
          {o.items.map((it) => (
            <li key={`${it.productId}-${it.variantId}`} className="flex justify-between gap-3 py-3">
              <span>
                <a href={`/product/${it.productId}`} className="text-ink-900">
                  {it.name}
                </a>
                <span className="block text-xs text-ink-900/60">
                  {fa(it.qty)} {it.unitLabel} × {fa(it.unitPrice)}
                </span>
              </span>
              <span className="serif shrink-0">{fa(it.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-900/60">جمع کالاها</dt>
            <dd>{toman(o.subtotal)}</dd>
          </div>
          {o.discount ? (
            <div className="flex justify-between text-ink-800">
              <dt>{o.discount.kind === "wholesale" ? `تخفیف عمده ${fa(o.discount.percent)}٪` : `کد ${o.discount.code}`}</dt>
              <dd>−{toman(o.discount.amount)}</dd>
            </div>
          ) : null}
          {o.tax ? (
            <div className="flex justify-between">
              <dt className="text-ink-900/60">مالیات ({fa(o.taxPercent)}٪)</dt>
              <dd>{toman(o.tax)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt className="text-ink-900/60">{o.shippingMethod.label}</dt>
            <dd>{o.shippingFee ? toman(o.shippingFee) : "رایگان"}</dd>
          </div>
          {o.walletUsed ? (
            <div className="flex justify-between">
              <dt className="text-ink-900/60">از کیف پول</dt>
              <dd>−{toman(o.walletUsed)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base">
            <dt>مبلغ</dt>
            <dd className="serif">{toman(o.walletUsed ? o.due : o.total)}</dd>
          </div>
          <div className="flex justify-between text-xs text-ink-900/60">
            <dt>{PAY_METHOD_LABEL[o.paymentMethod]}</dt>
            <dd>{o.paymentMethod === "cod" && o.paymentStatus !== "paid" ? "هنگام تحویل" : PAY_STATUS_LABEL[o.paymentStatus]}</dd>
          </div>
        </dl>
      </section>

      {o.address ? (
        <section className="mt-6 rounded-2xl border border-line bg-ink-50 p-5 text-sm leading-7 sm:p-6">
          <h2 className="text-base text-ink-900">تحویل به</h2>
          <p className="mt-2 text-ink-900/80">
            {o.address.recipientName} — <span dir="ltr">{o.address.recipientPhone}</span>
            <br />
            {o.address.province}، {o.address.city}، {o.address.address} — کد پستی <span dir="ltr">{o.address.postalCode}</span>
          </p>
        </section>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        {owner && canPayOnline(o) ? (
          <button
            type="button"
            className={primary}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const r = await call("/api/payments/start", { orderNo: o.orderNo });
                if (r.paymentUrl) window.location.href = String(r.paymentUrl);
                else router.refresh();
              })
            }
          >
            پرداخت {toman(o.due)}
          </button>
        ) : null}
        {o.payPending ? (
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const r = await call(`/api/orders/${o.orderNo}/recheck${token ? `?t=${token}` : ""}`);
                setMsg(r.paid ? { text: "پرداخت تأیید شد." } : { text: r.pending ? "هنوز پاسخی از بانک نیامده؛ کمی بعد دوباره بررسی کنید." : "پرداختی برای این سفارش پیدا نشد." });
                router.refresh();
              })
            }
          >
            بررسی دوباره‌ی پرداخت
          </button>
        ) : null}
        {owner ? (
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const r = await addLinesToCart(o.items.map((it) => ({ productId: it.productId, variantId: it.variantId, qty: it.qty })));
                setMsg({ text: `${fillMessage(r)}.`, bad: !r.added, cart: r.added > 0 });
              })
            }
          >
            <RotateCcw className="h-4 w-4" aria-hidden /> خرید دوباره
          </button>
        ) : null}
        {canCancel ? (
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                if (!window.confirm("سفارش لغو شود؟")) return;
                await call(`/api/orders/${o.orderNo}/cancel`);
                setMsg({ text: "سفارش لغو شد." });
                router.refresh();
              })
            }
          >
            لغو سفارش
          </button>
        ) : null}
      </div>
    </div>
  );
}
