"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, Trash2 } from "lucide-react";
import { fillCart, fillMessage, postJson } from "@/lib/cart-fill";
import type { CartReadyLine, PurchasedItem, SavedListT } from "@/lib/sales/b2b";
import { primary, secondary } from "./styles";
import { fa, faDate, toman } from "./format";

const card = "rounded-2xl border border-line bg-ink-50 p-5 sm:p-6";
const toEn = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

type List = SavedListT & { ready: CartReadyLine[] };
type Item = PurchasedItem & { now: CartReadyLine | null };

export default function BuyAgain({ lists, items }: { lists: List[]; items: Item[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  const say = (text: string, bad = false) => setMsg({ text, bad });

  function addList(l: List) {
    say(`${fillMessage(fillCart(l.ready))}.`);
  }

  async function removeList(l: List) {
    if (!window.confirm(`فهرست «${l.name}» پاک شود؟`)) return;
    setBusy(l.id);
    try {
      await postJson(`/api/me/lists/${encodeURIComponent(l.id)}`, undefined, "DELETE");
      say(`فهرست «${l.name}» پاک شد.`);
      router.refresh();
    } catch (err) {
      say(err instanceof Error ? err.message : "انجام نشد", true);
    } finally {
      setBusy("");
    }
  }

  function addItem(i: Item) {
    if (!i.now) return;
    const key = `${i.productId}~${i.variantId}`;
    const n = Math.floor(Number(toEn(qty[key] ?? String(i.lastQty))));
    const r = fillCart([{ ...i.now, qty: Number.isFinite(n) && n > 0 ? Math.min(999, n) : 1 }]);
    say(r.added ? `«${i.now.name}» به سبد اضافه شد.` : `${fillMessage(r)}.`, !r.added);
  }

  return (
    <div className="grid gap-6">
      {msg ? (
        <p role="status" className={`flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm ${msg.bad ? "bg-red-50 text-red-800" : "bg-ink-50 text-ink-900"}`}>
          {msg.text}
          {!msg.bad ? (
            <a href="/cart" className="hover-line font-medium">
              رفتن به سبد
            </a>
          ) : null}
        </p>
      ) : null}

      <section className={card} aria-labelledby="ba-lists">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="ba-lists" className="text-base text-ink-900">
            فهرست‌های ذخیره‌شده
          </h2>
          <a href="/quick-order" className="hover-line text-xs text-ink-900/70">
            سفارش سریع با کد
          </a>
        </div>
        {lists.length ? (
          <ul className="mt-3 divide-y divide-line">
            {lists.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="text-sm text-ink-900">{l.name}</p>
                  <p className="mt-0.5 text-xs leading-6 text-ink-900/60">
                    {fa(l.ready.length)} کالا · {faDate(l.updatedAt)}
                    <span className="block truncate">{l.ready.slice(0, 3).map((r) => r.name).join("، ")}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className={secondary} onClick={() => addList(l)} disabled={!l.ready.length}>
                    <ShoppingCart className="h-4 w-4" aria-hidden /> همه به سبد
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeList(l)}
                    disabled={busy === l.id}
                    className="grid h-11 w-11 place-items-center rounded-full text-ink-900/60 hover:bg-ink-900/5"
                    aria-label={`حذف فهرست ${l.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm leading-7 text-ink-900/60">هنوز فهرستی ندارید. سبد خرید تکراری‌تان را در صفحه‌ی سبد با «ذخیره‌ی فهرست» نگه دارید.</p>
        )}
      </section>

      <section className={card} aria-labelledby="ba-items">
        <h2 id="ba-items" className="text-base text-ink-900">
          کالاهایی که خریده‌اید
        </h2>
        {items.length ? (
          <ul className="mt-3 divide-y divide-line">
            {items.map((i) => {
              const key = `${i.productId}~${i.variantId}`;
              const problem = !i.now ? "دیگر فروخته نمی‌شود" : i.now.problem === "unavailable" ? "فعلاً ناموجود" : i.now.problem === "needsVariant" ? "اندازه را دوباره انتخاب کنید" : "";
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    <a href={`/product/${i.productId}`} className="text-sm leading-6 text-ink-900">
                      {i.name}
                    </a>
                    <p className="text-xs leading-6 text-ink-900/60">
                      آخرین بار {fa(i.lastQty)} {i.unitLabel} · {faDate(i.lastAt)} · هر عدد {toman(i.lastUnitPrice)}
                      <span className="block">
                        جمعاً {fa(i.qty)} {i.unitLabel} در {fa(i.orders)} سفارش
                        {i.now && i.now.price !== null && i.now.price !== i.lastUnitPrice && !i.now.problem ? ` · قیمت امروز ${toman(i.now.price)}` : ""}
                      </span>
                    </p>
                  </div>
                  {problem ? (
                    <span className="text-xs text-red-700">{problem}</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        inputMode="numeric"
                        aria-label={`تعداد ${i.name}`}
                        value={qty[key] ?? fa(i.lastQty)}
                        onChange={(e) => setQty((q) => ({ ...q, [key]: e.target.value }))}
                        className="h-11 w-16 rounded-lg border border-ink-900/20 bg-white text-center text-sm text-ink-900"
                      />
                      <button type="button" className={secondary} onClick={() => addItem(i)}>
                        افزودن
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-3">
            <p className="text-sm text-ink-900/60">بعد از اولین خرید پرداخت‌شده، کالاها این‌جا می‌آیند.</p>
            <a href="/shop" className={`${primary} mt-4`}>
              رفتن به فروشگاه
            </a>
          </div>
        )}
      </section>
    </div>
  );
}
