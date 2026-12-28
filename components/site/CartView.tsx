"use client";

import { useState } from "react";
import { FileText, ListPlus, Minus, Plus, Trash2 } from "lucide-react";
import { Cart, useCart } from "@/lib/cart";
import { postJson } from "@/lib/cart-fill";
import ProductThumb from "./ProductThumb";
import { useQuote } from "./useQuote";
import { field, primary } from "./styles";
import { fa, toman } from "./format";

export default function CartView() {
  const lines = useCart();
  const { quote, error, loading } = useQuote(lines);
  const [saving, setSaving] = useState(false);
  const [listName, setListName] = useState("");
  const [saveMsg, setSaveMsg] = useState<{ text: string; login?: boolean; bad?: boolean } | null>(null);

  async function saveList() {
    setSaveMsg(null);
    try {
      await postJson("/api/me/lists", { name: listName, lines: lines.map((l) => ({ productId: l.productId, variantId: l.variantId, qty: l.qty })) });
      setSaveMsg({ text: `فهرست «${listName.trim()}» ذخیره شد.` });
      setSaving(false);
    } catch (err) {
      const status = (err as { status?: number }).status;
      setSaveMsg(status === 401 ? { text: "برای ذخیره‌ی فهرست وارد حساب شوید.", login: true, bad: true } : { text: err instanceof Error ? err.message : "انجام نشد", bad: true });
    }
  }

  if (!lines.length) {
    return (
      <div className="rounded-2xl border border-line bg-ink-50 p-10 text-center">
        <p className="text-sm text-ink-900">سبد خرید خالی است.</p>
        <a href="/shop" className={`${primary} mt-6`}>
          رفتن به فروشگاه
        </a>
        <p className="mt-4 text-xs text-ink-900/60">
          کد قطعه‌ها را می‌دانید؟{" "}
          <a href="/quick-order" className="hover-line text-ink-900">
            سفارش سریع با کد
          </a>
          {" · "}
          <a href="/account/lists" className="hover-line text-ink-900">
            خرید دوباره
          </a>
        </p>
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
              <a href={`/product/${l.productId}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-white p-2">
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
                  <span className="text-end">
                    <span className="serif block text-base text-ink-900">{item ? toman(item.lineTotal) : "—"}</span>
                    {item && item.priceKind && item.priceKind !== "retail" ? (
                      <span className="block text-[11px] text-ink-800">
                        {item.priceKind === "tier" ? "قیمت پلکانی" : "قیمت عمده"} · هر عدد {fa(item.unitPrice)}
                        {item.retailPrice && item.retailPrice > item.unitPrice ? <span className="ms-1 text-ink-900/40 line-through">{fa(item.retailPrice)}</span> : null}
                      </span>
                    ) : null}
                  </span>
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
            {quote.tax ? (
              <div className="flex justify-between">
                <dt className="text-ink-900/60">
                  {quote.taxLabel} ({fa(quote.taxPercent)}٪)
                </dt>
                <dd>{toman(quote.tax)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-2 text-base">
              <dt>مبلغ کالاها</dt>
              <dd className="serif">{toman(quote.subtotal - (quote.discount?.amount || 0) + (quote.tax || 0))}</dd>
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
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a href="/cart/proforma" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-ink-900/20 text-xs text-ink-900 hover:bg-ink-900/5">
            <FileText className="h-4 w-4" aria-hidden /> پیش‌فاکتور
          </a>
          <button
            type="button"
            aria-expanded={saving}
            onClick={() => {
              setSaving((v) => !v);
              setSaveMsg(null);
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-ink-900/20 text-xs text-ink-900 hover:bg-ink-900/5"
          >
            <ListPlus className="h-4 w-4" aria-hidden /> ذخیره‌ی فهرست
          </button>
        </div>
        {saving ? (
          <form
            className="mt-3 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveList();
            }}
          >
            <label className="block flex-1">
              <span className="text-xs text-ink-900/60">نام فهرست</span>
              <input className={field} value={listName} onChange={(e) => setListName(e.target.value)} placeholder="مثلاً خرید ماهانه‌ی کارگاه" maxLength={60} />
            </label>
            <button type="submit" className="h-11 rounded-full bg-ink-900 px-4 text-xs text-ink-100 disabled:opacity-50" disabled={!listName.trim()}>
              ذخیره
            </button>
          </form>
        ) : null}
        {saveMsg ? (
          <p role="status" className={`mt-2 text-xs ${saveMsg.bad ? "text-red-700" : "text-ink-800"}`}>
            {saveMsg.text}{" "}
            {saveMsg.login ? (
              <a href="/login?callbackUrl=%2Fcart" className="underline">
                ورود
              </a>
            ) : (
              <a href="/account/lists" className="underline">
                دیدن فهرست‌ها
              </a>
            )}
          </p>
        ) : null}
        <p className="mt-3 text-center text-xs">
          <a href="/quick-order" className="hover-line text-ink-900/70">
            افزودن با کد قطعه
          </a>
        </p>
      </aside>
    </div>
  );
}
