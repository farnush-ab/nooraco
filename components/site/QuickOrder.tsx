"use client";

import { useState } from "react";
import { AlertCircle, Check } from "lucide-react";
import { fillCart, postJson } from "@/lib/cart-fill";
import type { CartReadyLine } from "@/lib/sales/b2b";
import ProductThumb from "./ProductThumb";
import { primary, secondary } from "./styles";
import { fa, toman } from "./format";

type Row = CartReadyLine & { code: string };

const PROBLEM: Record<NonNullable<CartReadyLine["problem"]>, string> = {
  unavailable: "ناموجود",
  needsVariant: "اندازه را در صفحه‌ی کالا انتخاب کنید",
};

/** سفارش سریع: کد و تعداد → بررسی → افزودن یک‌جا به سبد */
export default function QuickOrder() {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notFound, setNotFound] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const r = await postJson<{ lines: Row[]; notFound: string[] }>("/api/quick-order", { text });
      setRows(r.lines);
      setNotFound(r.notFound);
    } catch (err) {
      setError(err instanceof Error ? err.message : "انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  const ok = (rows || []).filter((r) => !r.problem);
  const setQty = (i: number, v: string) => {
    const n = Math.floor(Number(v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))));
    setRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, qty: Number.isFinite(n) && n > 0 ? Math.min(999, n) : 1 } : r)));
  };

  function addAll() {
    if (!rows) return;
    const r = fillCart(rows);
    setDone(`${fa(r.added)} کالا به سبد اضافه شد.`);
    setRows(null);
    setNotFound([]);
    setText("");
  }

  return (
    <div className="grid gap-6">
      <div className="rounded-2xl border border-line bg-ink-50 p-5 sm:p-6">
        <label htmlFor="qo-text" className="text-sm text-ink-900">
          کد قطعه یا پارت‌نامبر، و تعداد — هر قطعه یک خط
        </label>
        <p className="mt-1 text-xs leading-6 text-ink-900/60">دو ستون «کد» و «تعداد» را می‌توانید مستقیم از اکسل کپی کنید. بی‌تعداد یعنی یک عدد.</p>
        <textarea
          id="qo-text"
          dir="ltr"
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"PIN-DBX1-100  20\nSH-BOB-25  5"}
          className="mt-3 block w-full rounded-xl border border-ink-900/15 bg-white p-3 font-mono text-sm text-ink-900 outline-none focus:border-ink-800"
          style={{ textAlign: "left" }}
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className={primary} disabled={busy || !text.trim()} onClick={() => void check()}>
            {busy ? "در حال بررسی…" : "بررسی کدها"}
          </button>
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      {done ? (
        <p role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-900">
          <Check className="h-4 w-4" aria-hidden /> {done}
          <a href="/cart" className="hover-line font-medium">
            رفتن به سبد
          </a>
        </p>
      ) : null}

      {notFound.length ? (
        <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden /> این کدها پیدا نشدند:
          </p>
          <p className="mt-1" dir="ltr" style={{ textAlign: "right" }}>
            {notFound.join("، ")}
          </p>
          <p className="mt-2 text-xs">
            کد را دوباره نگاه کنید یا{" "}
            <a href="/parts" className="underline">
              درخواست قطعه
            </a>{" "}
            بفرستید تا پیدایش کنیم.
          </p>
        </div>
      ) : null}

      {rows && rows.length ? (
        <section aria-label="کالاهای پیداشده">
          <ul className="divide-y divide-line rounded-2xl border border-line bg-ink-50">
            {rows.map((r, i) => (
              <li key={`${r.productId}-${r.variantId}-${r.code}`} className="flex gap-3 p-4">
                <a href={`/product/${r.productId}`} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-white p-1.5">
                  <ProductThumb src={r.image} alt="" />
                </a>
                <div className="min-w-0 flex-1">
                  <a href={`/product/${r.productId}`} className="text-sm leading-6 text-ink-900">
                    {r.name}
                  </a>
                  <p className="text-[11px] text-ink-900/50" dir="ltr" style={{ textAlign: "right" }}>
                    {r.sku}
                  </p>
                  {r.problem ? (
                    <p className="mt-1 text-xs text-red-700">{PROBLEM[r.problem]}</p>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs text-ink-900/60">
                        تعداد
                        <input
                          inputMode="numeric"
                          value={fa(r.qty)}
                          onChange={(e) => setQty(i, e.target.value)}
                          aria-label={`تعداد ${r.name}`}
                          className="h-10 w-20 rounded-lg border border-ink-900/20 bg-white text-center text-sm text-ink-900"
                        />
                      </label>
                      <span className="text-xs text-ink-900/60">هر عدد {r.price === null ? "روی تماس" : toman(r.price)}</span>
                      {r.sellable !== null && r.sellable < r.qty ? <span className="text-xs text-red-700">فقط {fa(r.sellable)} عدد موجود است</span> : null}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" className={primary} disabled={!ok.length} onClick={addAll}>
              افزودن {fa(ok.length)} کالا به سبد
            </button>
            <button
              type="button"
              className={secondary}
              onClick={() => {
                setRows(null);
                setNotFound([]);
              }}
            >
              ویرایش کدها
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-900/60">قیمت عمده و پلکانی در سبد حساب می‌شود.</p>
        </section>
      ) : null}
    </div>
  );
}
