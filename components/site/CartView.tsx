"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { Cart, useCart } from "@/lib/cart";
import ProductThumb from "./ProductThumb";
import { useQuote } from "./useQuote";
import { primary } from "./styles";
import { fa, toman } from "./format";

export default function CartView() {
  const lines = useCart();
  const { quote, error, loading } = useQuote(lines);

  if (!lines.length) {
    return (
      <div className="rounded-2xl border border-line bg-ink-50 p-10 text-center">
        <p className="text-sm text-ink-900">سبد خرید خالی است.</p>
        <a href="/shop" className={`${primary} mt-6`}>
          رفتن به فروشگاه
        </a>
      </div>
    );
  }

  const itemOf = (productId: string, variantId: string) => quote?.items.find((i) => i.productId === productId && (i.variantId || "") === (variantId || ""));
  const errorOf = (productId: string, variantId: string) => quote?.lineErrors.find((e) => e.productId === productId && (e.variantId || "") === (variantId || ""));
  const blocked = !quote || !quote.items.length || !!quote.error || !!quote.lineErrors.length;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <ul className="divide-y divide-line rounded-2xl border border-line bg-ink-50">
        {lines.map((l) => {
          const item = itemOf(l.productId, l.variantId);
          const err = errorOf(l.productId, l.variantId);
          return (
            <li key={l.key} className="flex gap-4 p-4">
              <a href={`/product/${l.productId}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-ink-100 p-2">
                <ProductThumb src={l.image} alt="" />
              </a>
              <div className="min-w-0 flex-1">
                <a href={`/product/${l.productId}`} className="text-sm leading-6 text-ink-900">
                  {l.name}
                </a>
                <p className="text-[11px] text-ink-900/50" dir="ltr" style={{ textAlign: "right" }}>
                  {l.sku}
                </p>
                {err ? (
                  <p className="mt-1 text-xs text-red-700" role="alert">
                    {err.message}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex h-11 items-center rounded-full border border-ink-900/20" role="group" aria-label={`تعداد ${l.name}`}>
                    <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => Cart.set(l.key, l.qty - 1)} aria-label="یکی کمتر">
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-sm">{fa(l.qty)}</span>
                    <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => Cart.set(l.key, l.qty + 1)} aria-label="یکی بیشتر">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="serif text-base text-ink-900">{item ? toman(item.lineTotal) : "—"}</span>
                  <button type="button" onClick={() => Cart.remove(l.key)} className="grid h-11 w-11 place-items-center rounded-full text-ink-900/60 hover:bg-ink-900/5" aria-label={`حذف ${l.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <aside className="h-fit rounded-2xl border border-line bg-ink-50 p-6 lg:sticky lg:top-28" aria-busy={loading}>
        <h2 className="text-base text-ink-900">خلاصه</h2>
        {error ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {quote ? (
          <dl className="mt-4 grid gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-900/60">جمع کالاها</dt>
              <dd>{toman(quote.subtotal)}</dd>
            </div>
            {quote.discount ? (
              <div className="flex justify-between text-ink-800">
                <dt>تخفیف عمده ({fa(quote.discount.percent)}٪)</dt>
                <dd>−{toman(quote.discount.amount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-2 text-base">
              <dt>مبلغ کالاها</dt>
              <dd className="serif">{toman(quote.subtotal - (quote.discount?.amount || 0))}</dd>
            </div>
            <p className="text-xs leading-6 text-ink-900/60">هزینه‌ی ارسال و کد تخفیف در مرحله‌ی بعد.</p>
          </dl>
        ) : (
          <p className="mt-4 text-sm text-ink-900/60">در حال محاسبه…</p>
        )}
        {quote?.error ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {quote.error}
          </p>
        ) : null}
        {quote?.lineErrors.length ? <p className="mt-3 text-xs text-red-700">کالاهای ناموجود را از سبد حذف کنید.</p> : null}
        <a href="/checkout" aria-disabled={blocked} className={`${primary} mt-6 w-full ${blocked ? "pointer-events-none opacity-50" : ""}`}>
          ادامه‌ی خرید
        </a>
      </aside>
    </div>
  );
}
