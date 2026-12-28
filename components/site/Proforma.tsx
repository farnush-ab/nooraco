"use client";

import { useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useQuote } from "./useQuote";
import { primary, secondary } from "./styles";
import { fa, toman } from "./format";

interface Store {
  name: string;
  slogan: string;
  address: string;
  phone: string;
  email: string;
}

const VALID_DAYS = 3;

/** پیش‌فاکتور چاپی از سبد فعلی؛ مبلغ‌ها همان quote سرور (با قیمت عمده، کد تخفیف و مالیات) */
export default function Proforma({ store, buyer: buyerDefault, phone }: { store: Store; buyer: string; phone: string }) {
  const lines = useCart();
  const { quote, error, loading } = useQuote(lines);
  const [buyer, setBuyer] = useState(buyerDefault);
  const now = useMemo(() => new Date(), []);
  const no = useMemo(() => `PF-${now.toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }).replace(/-/g, "").slice(2)}-${String(now.getTime()).slice(-4)}`, [now]);
  const date = now.toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "long", day: "numeric" });
  const until = new Date(now.getTime() + VALID_DAYS * 86_400_000).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran", month: "long", day: "numeric" });

  if (!lines.length) {
    return (
      <div className="pf-page text-center">
        <p className="text-sm text-ink-900">سبد خرید خالی است؛ پیش‌فاکتور از کالاهای سبد ساخته می‌شود.</p>
        <a href="/shop" className={`${primary} mt-6`}>
          رفتن به فروشگاه
        </a>
      </div>
    );
  }

  const net = quote ? quote.subtotal - (quote.discount?.amount || 0) + (quote.tax || 0) : 0;
  return (
    <div className="pf-page">
      <div className="pf-tools">
        <a href="/cart" className={secondary}>
          ← بازگشت به سبد
        </a>
        <label className="pf-buyer">
          <span>نام خریدار یا کارگاه</span>
          <input value={buyer} onChange={(e) => setBuyer(e.target.value)} placeholder="برای چاپ روی پیش‌فاکتور" />
        </label>
        <button type="button" className={primary} onClick={() => window.print()} disabled={!quote || loading}>
          <Printer className="h-4 w-4" aria-hidden /> چاپ یا ذخیره‌ی PDF
        </button>
      </div>

      <article className="pf-sheet" aria-label="پیش‌فاکتور">
        <header className="pf-head">
          <div>
            <p className="pf-brand">{store.name}</p>
            <p className="pf-muted">{store.slogan}</p>
          </div>
          <div className="pf-title">
            <h1>پیش‌فاکتور</h1>
            <p className="pf-muted">
              شماره <span dir="ltr">{no}</span> · {date}
            </p>
          </div>
        </header>

        <dl className="pf-parties">
          <div>
            <dt>فروشنده</dt>
            <dd>
              {store.name}
              {store.address ? <span>{store.address}</span> : null}
              {store.phone || store.email ? (
                <span dir="ltr" style={{ textAlign: "right" }}>
                  {[store.phone, store.email].filter(Boolean).join(" · ")}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>خریدار</dt>
            <dd>
              {buyer || "—"}
              {phone ? (
                <span dir="ltr" style={{ textAlign: "right" }}>
                  {phone}
                </span>
              ) : null}
            </dd>
          </div>
        </dl>

        {error ? <p className="pf-error">{error}</p> : null}
        {!quote ? (
          <p className="pf-muted">در حال محاسبه…</p>
        ) : (
          <>
            <table className="pf-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">شرح کالا</th>
                  <th scope="col">کد</th>
                  <th scope="col">تعداد</th>
                  <th scope="col">فی (تومان)</th>
                  <th scope="col">مبلغ (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {quote.items.map((it, i) => (
                  <tr key={`${it.productId}-${it.variantId}`}>
                    <td>{fa(i + 1)}</td>
                    <td>
                      {it.name}
                      {it.priceKind && it.priceKind !== "retail" ? <small>{it.priceKind === "tier" ? "قیمت پلکانی" : "قیمت عمده"}</small> : null}
                    </td>
                    <td dir="ltr">{it.sku}</td>
                    <td>
                      {fa(it.qty)} {it.unitLabel}
                    </td>
                    <td>{fa(it.unitPrice)}</td>
                    <td>{fa(it.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {quote.lineErrors.length ? <p className="pf-error">{fa(quote.lineErrors.length)} کالای سبد ناموجود است و در پیش‌فاکتور نیامده.</p> : null}
            <dl className="pf-totals">
              <div>
                <dt>جمع کالاها</dt>
                <dd>{toman(quote.subtotal)}</dd>
              </div>
              {quote.discount ? (
                <div>
                  <dt>{quote.discount.kind === "wholesale" ? `تخفیف عمده ${fa(quote.discount.percent)}٪` : `کد ${quote.discount.code}`}</dt>
                  <dd>−{toman(quote.discount.amount)}</dd>
                </div>
              ) : null}
              {quote.tax ? (
                <div>
                  <dt>
                    {quote.taxLabel} ({fa(quote.taxPercent)}٪)
                  </dt>
                  <dd>{toman(quote.tax)}</dd>
                </div>
              ) : null}
              <div className="pf-sum">
                <dt>جمع قابل پرداخت (بدون هزینه‌ی ارسال)</dt>
                <dd>{toman(net)}</dd>
              </div>
            </dl>
          </>
        )}
        <footer className="pf-foot">
          <p>اعتبار این پیش‌فاکتور تا {until} است؛ پس از آن قیمت و موجودی دوباره بررسی می‌شود.</p>
          <p>هزینه‌ی ارسال هنگام ثبت سفارش و بر پایه‌ی شهر مقصد حساب می‌شود.</p>
        </footer>
      </article>
    </div>
  );
}
