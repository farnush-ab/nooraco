"use client";

import { useEffect, useMemo, useState } from "react";
import { Cart, quoteLines, useCart } from "@/lib/cart";
import { IRAN_PROVINCES } from "@/lib/sales/provinces";
import type { ShippingMethod } from "@/lib/sales/shipping";
import type { PayMethod, PublicOrder } from "@/lib/sales/order-types";
import { useQuote } from "./useQuote";
import { field, primary, select } from "./styles";
import { fa, toman } from "./format";

interface SavedAddress {
  id: string;
  label: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  recipientName: string;
  recipientPhone: string;
}

const EMPTY_ADDRESS = { province: "", city: "", address: "", postalCode: "", recipientName: "", recipientPhone: "" };

export default function CheckoutForm(props: {
  name: string;
  phone: string;
  addresses: SavedAddress[];
  walletBalance: number;
  onlinePay: boolean;
  maintenance: boolean;
  vpnNotice: boolean;
  methods: ShippingMethod[];
}) {
  const lines = useCart();
  const [savedId, setSavedId] = useState(props.addresses[0]?.id || "");
  const [addr, setAddr] = useState({ ...EMPTY_ADDRESS, recipientName: props.name, recipientPhone: props.phone });
  const [saveAddress, setSaveAddress] = useState(true);
  const [methodId, setMethodId] = useState(props.methods.find((m) => m.needsAddress)?.id || props.methods[0]?.id || "");
  const [pay, setPay] = useState<PayMethod>(props.onlinePay ? "online" : "cod");
  const [useWallet, setUseWallet] = useState(props.walletBalance > 0);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const method = props.methods.find((m) => m.id === methodId);
  const needsAddress = method?.needsAddress !== false;
  const saved = props.addresses.find((a) => a.id === savedId);
  const province = needsAddress ? (saved ? saved.province : addr.province) : "";
  const { quote, error: quoteError, loading } = useQuote(lines, { couponCode: coupon, province, shippingMethod: methodId });

  /* روشی که به این استان نمی‌رسد کنار می‌رود */
  const allowed = useMemo(() => props.methods.filter((m) => !m.needsAddress || !province || m.provinces === "all" || m.provinces.includes(province)), [props.methods, province]);
  useEffect(() => {
    if (method && !allowed.includes(method)) setMethodId(allowed.find((m) => m.needsAddress)?.id || allowed[0]?.id || "");
  }, [allowed, method]);
  const codAllowed = !!method?.codAllowed;
  useEffect(() => {
    if (pay === "cod" && !codAllowed && props.onlinePay) setPay("online");
  }, [pay, codAllowed, props.onlinePay]);

  const total = quote?.shipping ? quote.total : null;
  const walletPart = useWallet && total !== null ? Math.min(props.walletBalance, total) : 0;
  const coveredByWallet = total !== null && walletPart >= total && total > 0;
  const payOptions: { id: PayMethod; label: string; hint: string; ok: boolean }[] = [
    { id: "online", label: "پرداخت آنلاین", hint: "با درگاه امن بانکی", ok: props.onlinePay },
    { id: "cod", label: "پرداخت در محل", hint: "هنگام تحویل؛ فقط پیک تهران و تحویل حضوری", ok: codAllowed },
  ];
  const noPay = !coveredByWallet && !payOptions.some((p) => p.ok);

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

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const body = {
        lines: quoteLines(lines),
        address: needsAddress ? (saved ? { savedAddressId: saved.id } : addr) : undefined,
        saveAddress: needsAddress && !saved && saveAddress,
        shippingMethod: methodId,
        pay: coveredByWallet ? "wallet" : pay,
        useWallet,
        couponCode: coupon,
        notes,
      };
      const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as { order?: PublicOrder; error?: string };
      if (!res.ok || !data.order) throw new Error(data.error || "ثبت سفارش انجام نشد");
      const order = data.order;
      Cart.clear();
      if (order.paymentMethod === "online" && order.due > 0) {
        const p = await fetch("/api/payments/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderNo: order.orderNo }) });
        const pd = (await p.json().catch(() => ({}))) as { paymentUrl?: string; error?: string };
        if (p.ok && pd.paymentUrl) {
          window.location.href = pd.paymentUrl;
          return;
        }
        /* سفارش ثبت شده؛ پرداخت از صفحه‌ی سفارش دوباره قابل شروع است */
        window.location.href = `/account/orders/${order.orderNo}?pay=${p.ok ? "ok" : "failed"}`;
        return;
      }
      window.location.href = `/account/orders/${order.orderNo}?placed=1`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "ارتباط با سرور برقرار نشد");
      setBusy(false);
    }
  }

  const section = "rounded-2xl border border-line bg-ink-50 p-5 sm:p-6";
  const radio = (on: boolean) => `flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${on ? "border-ink-900 bg-ink-100" : "border-line"}`;

  return (
    <form
      className="grid gap-6 lg:grid-cols-[1fr_360px]"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-6">
        <section className={section}>
          <h2 className="text-base text-ink-900">روش دریافت</h2>
          <div className="mt-4 grid gap-2" role="radiogroup" aria-label="روش دریافت">
            {allowed.map((m) => (
              <label key={m.id} className={radio(m.id === methodId)}>
                <input type="radio" name="method" className="mt-1 h-4 w-4 accent-ink-900" checked={m.id === methodId} onChange={() => setMethodId(m.id)} />
                <span className="flex-1">
                  {m.label}
                  <span className="block text-xs text-ink-900/60">
                    {m.eta}
                    {m.provinces !== "all" && m.needsAddress ? ` — فقط ${m.provinces.join("، ")}` : ""}
                  </span>
                </span>
                <span className="text-xs text-ink-900/70">{m.fee ? toman(m.fee) : "رایگان"}</span>
              </label>
            ))}
          </div>
        </section>

        {needsAddress ? (
          <section className={section}>
            <h2 className="text-base text-ink-900">آدرس تحویل</h2>
            {props.addresses.length ? (
              <div className="mt-4 grid gap-2" role="radiogroup" aria-label="آدرس‌های ذخیره‌شده">
                {props.addresses.map((a) => (
                  <label key={a.id} className={radio(a.id === savedId)}>
                    <input type="radio" name="addr" className="mt-1 h-4 w-4 accent-ink-900" checked={a.id === savedId} onChange={() => setSavedId(a.id)} />
                    <span>
                      {a.label ? `${a.label}: ` : ""}
                      {a.province}، {a.city}، {a.address}
                      <span className="block text-xs text-ink-900/60">
                        {a.recipientName} — {a.recipientPhone}
                      </span>
                    </span>
                  </label>
                ))}
                <label className={radio(!savedId)}>
                  <input type="radio" name="addr" className="mt-1 h-4 w-4 accent-ink-900" checked={!savedId} onChange={() => setSavedId("")} />
                  <span>آدرس تازه</span>
                </label>
              </div>
            ) : null}
            {!saved ? (
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-ink-900/60">استان</span>
                  <select className={`${select} mt-1`} value={addr.province} onChange={(e) => setAddr({ ...addr, province: e.target.value })} required>
                    <option value="">انتخاب کنید</option>
                    {IRAN_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs text-ink-900/60">شهر</span>
                  <input className={`${field} mt-1`} value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} required />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-xs text-ink-900/60">آدرس کامل</span>
                  <input className={`${field} mt-1`} value={addr.address} onChange={(e) => setAddr({ ...addr, address: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="text-xs text-ink-900/60">کد پستی (۱۰ رقم)</span>
                  <input className={`${field} mt-1`} dir="ltr" inputMode="numeric" value={addr.postalCode} onChange={(e) => setAddr({ ...addr, postalCode: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="text-xs text-ink-900/60">نام گیرنده</span>
                  <input className={`${field} mt-1`} value={addr.recipientName} onChange={(e) => setAddr({ ...addr, recipientName: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="text-xs text-ink-900/60">موبایل گیرنده</span>
                  <input className={`${field} mt-1`} dir="ltr" inputMode="tel" value={addr.recipientPhone} onChange={(e) => setAddr({ ...addr, recipientPhone: e.target.value })} required />
                </label>
                <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2">
                  <input type="checkbox" className="h-5 w-5 accent-ink-900" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                  این آدرس برای خریدهای بعد ذخیره شود
                </label>
              </div>
            ) : null}
          </section>
        ) : (
          <section className={section}>
            <h2 className="text-base text-ink-900">تحویل حضوری</h2>
            <p className="mt-2 text-sm leading-7 text-ink-900/70">بعد از پیامک «آماده‌ی تحویل»، سفارش را از فروشگاه بگیرید.</p>
          </section>
        )}

        <section className={section}>
          <h2 className="text-base text-ink-900">پرداخت</h2>
          {props.walletBalance > 0 ? (
            <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-ink-900" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} />
              استفاده از کیف پول (موجودی {toman(props.walletBalance)})
            </label>
          ) : null}
          {coveredByWallet ? (
            <p className="mt-3 text-sm text-ink-800">کل مبلغ از کیف پول پرداخت می‌شود.</p>
          ) : (
            <div className="mt-4 grid gap-2" role="radiogroup" aria-label="روش پرداخت">
              {payOptions
                .filter((p) => p.ok)
                .map((p) => (
                  <label key={p.id} className={radio(pay === p.id)}>
                    <input type="radio" name="pay" className="mt-1 h-4 w-4 accent-ink-900" checked={pay === p.id} onChange={() => setPay(p.id)} />
                    <span>
                      {p.label}
                      <span className="block text-xs text-ink-900/60">{p.hint}</span>
                    </span>
                  </label>
                ))}
              {noPay ? <p className="text-sm text-red-700">برای این روش دریافت، پرداخت آنلاین فعلاً فعال نیست. تحویل حضوری یا پیک تهران را انتخاب کنید.</p> : null}
              {pay === "online" && props.vpnNotice ? <p className="text-xs text-ink-900/60">پیش از رفتن به درگاه بانکی، VPN را خاموش کنید.</p> : null}
            </div>
          )}
        </section>

        <section className={section}>
          <label className="block">
            <span className="text-xs text-ink-900/60">توضیح سفارش (اختیاری)</span>
            <input className={`${field} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </label>
        </section>
      </div>

      <aside className="h-fit rounded-2xl border border-line bg-ink-50 p-6 lg:sticky lg:top-28" aria-busy={loading}>
        <h2 className="text-base text-ink-900">خلاصه‌ی سفارش</h2>
        <ul className="mt-3 grid gap-1 text-xs text-ink-900/70">
          {lines.map((l) => (
            <li key={l.key} className="flex justify-between gap-3">
              <span className="truncate">{l.name}</span>
              <span>×{fa(l.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-end gap-2">
          <label className="block flex-1">
            <span className="text-xs text-ink-900/60">کد تخفیف</span>
            <input className={`${field} mt-1`} dir="ltr" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} />
          </label>
          <button type="button" className="h-11 rounded-full border border-ink-900/20 px-4 text-xs" onClick={() => setCoupon(couponInput.trim())}>
            اعمال
          </button>
        </div>
        {quote?.couponError && coupon ? <p className="mt-2 text-xs text-red-700">{quote.couponError}</p> : null}
        {quoteError ? <p className="mt-3 text-sm text-red-700">{quoteError}</p> : null}
        {quote ? (
          <dl className="mt-4 grid gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-900/60">جمع کالاها</dt>
              <dd>{toman(quote.subtotal)}</dd>
            </div>
            {quote.discount ? (
              <div className="flex justify-between text-ink-800">
                <dt>{quote.discount.kind === "wholesale" ? `تخفیف عمده ${fa(quote.discount.percent)}٪` : `کد ${quote.discount.code}`}</dt>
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
            <div className="flex justify-between">
              <dt className="text-ink-900/60">ارسال</dt>
              <dd>{quote.shipping ? (quote.shippingFee ? toman(quote.shippingFee) : "رایگان") : "—"}</dd>
            </div>
            {walletPart && !coveredByWallet ? (
              <div className="flex justify-between">
                <dt className="text-ink-900/60">از کیف پول</dt>
                <dd>−{toman(walletPart)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-2 text-base">
              <dt>قابل پرداخت</dt>
              <dd className="serif">{total !== null ? toman(Math.max(0, total - walletPart)) : "—"}</dd>
            </div>
          </dl>
        ) : null}
        {quote?.error ? <p className="mt-3 text-sm text-red-700">{quote.error}</p> : null}
        {quote?.lineErrors.length ? (
          <p className="mt-3 text-sm text-red-700">
            بعضی کالاها دیگر قابل سفارش نیستند؛{" "}
            <a href="/cart" className="underline">
              سبد را اصلاح کنید
            </a>
            .
          </p>
        ) : null}
        {error ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {props.maintenance ? <p className="mt-3 text-sm text-red-700">فروشگاه موقتاً سفارش نمی‌پذیرد.</p> : null}
        <button type="submit" className={`${primary} mt-6 w-full`} disabled={busy || props.maintenance || noPay || !quote?.items.length || !!quote?.lineErrors.length || !!quote?.error}>
          {busy ? "در حال ثبت…" : coveredByWallet || pay === "cod" ? "ثبت سفارش" : "ثبت و پرداخت"}
        </button>
      </aside>
    </form>
  );
}
