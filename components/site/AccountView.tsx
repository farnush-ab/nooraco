"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { LogOut, Trash2 } from "lucide-react";
import type { AccountData } from "@/lib/site-account";
import { field, pageTitle, primary, secondary } from "./styles";
import { fa, faDate, toman } from "./format";

const card = "rounded-2xl border border-line bg-ink-50 p-5 sm:p-6";

async function post(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "انجام نشد");
  return data;
}

export default function AccountView({ data, walletResult }: { data: AccountData; walletResult: string }) {
  const router = useRouter();
  const { profile, orders, wallet, requests } = data;
  const [name, setName] = useState(profile.name);
  const [amount, setAmount] = useState(String(wallet.presets[0] || wallet.minTopup));
  const [ws, setWs] = useState({ shopName: "", city: "", note: "" });
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(
    walletResult === "ok" ? { text: "کیف پول شارژ شد." } : walletResult === "pending" ? { text: "پرداخت در حال بررسی است؛ چند دقیقه بعد دوباره نگاه کنید." } : walletResult === "failed" ? { text: "شارژ کیف پول انجام نشد.", bad: true } : null
  );
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      setMsg({ text: ok });
      router.refresh();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "انجام نشد", bad: true });
    } finally {
      setBusy(false);
    }
  }

  async function topup() {
    setBusy(true);
    try {
      const r = (await post("/api/wallet/topup", "POST", { amount: Number(amount.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٬\s]/g, "")) })) as { paymentUrl: string };
      window.location.href = r.paymentUrl;
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "انجام نشد", bad: true });
      setBusy(false);
    }
  }

  const wr = profile.wholesaleRequest;
  return (
    <div className="mx-auto max-w-[1000px] container-x">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={pageTitle}>حساب من</h1>
          <p className="mt-1 text-sm text-ink-900/60" dir="ltr" style={{ textAlign: "right" }}>
            {profile.phone}
          </p>
        </div>
        <button type="button" className={secondary} onClick={() => void signOut({ callbackUrl: "/" })}>
          <LogOut className="h-4 w-4" aria-hidden /> خروج
        </button>
      </div>
      {msg ? (
        <p role="status" className={`mt-4 rounded-xl px-4 py-3 text-sm ${msg.bad ? "bg-red-50 text-red-800" : "bg-ink-50 text-ink-900"}`}>
          {msg.text}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={`${card} lg:col-span-2`} aria-labelledby="acc-orders">
          <h2 id="acc-orders" className="text-base text-ink-900">
            سفارش‌های من
          </h2>
          {orders.length ? (
            <ul className="mt-3 divide-y divide-line">
              {orders.map((o) => (
                <li key={o.orderNo}>
                  <a href={`/account/orders/${o.orderNo}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>
                      <span dir="ltr">{o.orderNo}</span>
                      <span className="block text-xs text-ink-900/60">{faDate(o.createdAt)}</span>
                    </span>
                    <span className="text-ink-900/80">{o.statusLabel}</span>
                    <span className="serif">{toman(o.total)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-900/60">
              هنوز سفارشی ندارید.{" "}
              <a href="/shop" className="hover-line text-ink-900">
                فروشگاه
              </a>
            </p>
          )}
        </section>

        <section className={`${card} lg:col-span-2`} aria-labelledby="acc-quick">
          <h2 id="acc-quick" className="text-base text-ink-900">
            خرید سریع
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <a href="/account/lists" className="flex min-h-14 flex-col justify-center rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink-900 hover:border-ink-900/30">
              خرید دوباره
              <span className="text-xs text-ink-900/60">فهرست‌ها و کالاهای خریده‌شده</span>
            </a>
            <a href="/quick-order" className="flex min-h-14 flex-col justify-center rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink-900 hover:border-ink-900/30">
              سفارش با کد قطعه
              <span className="text-xs text-ink-900/60">چسباندن فهرست از اکسل</span>
            </a>
            <a href="/cart/proforma" className="flex min-h-14 flex-col justify-center rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink-900 hover:border-ink-900/30">
              پیش‌فاکتور
              <span className="text-xs text-ink-900/60">از سبد فعلی، برای چاپ</span>
            </a>
          </div>
        </section>

        <section className={card} aria-labelledby="acc-wallet">
          <h2 id="acc-wallet" className="text-base text-ink-900">
            کیف پول
          </h2>
          <p className="serif mt-2 text-3xl text-ink-900">{toman(wallet.balance)}</p>
          {wallet.canTopup ? (
            <form
              className="mt-4 flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void topup();
              }}
            >
              <label className="block flex-1">
                <span className="text-xs text-ink-900/60">مبلغ شارژ (تومان)</span>
                <input className={`${field} mt-1`} dir="ltr" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <button type="submit" className={secondary} disabled={busy}>
                شارژ
              </button>
            </form>
          ) : null}
          {wallet.cashbackPercent ? <p className="mt-3 text-xs text-ink-900/60">{fa(wallet.cashbackPercent)}٪ هر خرید بعد از تحویل به کیف پولتان برمی‌گردد.</p> : null}
          {wallet.txns.length ? (
            <ul className="mt-4 grid gap-1 text-xs text-ink-900/70">
              {wallet.txns.map((t) => (
                <li key={t.id} className="flex justify-between gap-3">
                  <span className="truncate">{t.note || t.type}</span>
                  <span dir="ltr">
                    {t.amount > 0 ? "+" : "−"}
                    {fa(Math.abs(t.amount))}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className={card} aria-labelledby="acc-profile">
          <h2 id="acc-profile" className="text-base text-ink-900">
            مشخصات
          </h2>
          <form
            className="mt-4 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => post("/api/me", "PATCH", { name }), "ذخیره شد");
            }}
          >
            <label className="block flex-1">
              <span className="text-xs text-ink-900/60">نام و نام خانوادگی</span>
              <input className={`${field} mt-1`} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            </label>
            <button type="submit" className={secondary} disabled={busy}>
              ذخیره
            </button>
          </form>
          <h3 className="mt-6 text-sm text-ink-900">آدرس‌ها</h3>
          {profile.addresses.length ? (
            <ul className="mt-2 grid gap-2 text-sm">
              {profile.addresses.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2">
                  <span className="text-ink-900/80">
                    {a.province}، {a.city}، {a.address}
                  </span>
                  <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-ink-900/5" aria-label="حذف آدرس" onClick={() => void act(() => post(`/api/me/addresses?id=${a.id}`, "DELETE"), "آدرس حذف شد")}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-ink-900/60">آدرس‌ها هنگام خرید ذخیره می‌شوند.</p>
          )}
        </section>

        <section className={card} aria-labelledby="acc-wholesale">
          <h2 id="acc-wholesale" className="text-base text-ink-900">
            حساب عمده
          </h2>
          {profile.customerType === "wholesale" ? (
            <p className="mt-2 text-sm text-ink-800">حساب شما عمده است: {fa(profile.wholesalePercent)}٪ تخفیف روی همه‌ی خریدها.</p>
          ) : wr.status === "pending" ? (
            <p className="mt-2 text-sm text-ink-900/70">درخواست شما برای «{wr.shopName}» در حال بررسی است.</p>
          ) : (
            <form
              className="mt-3 grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void act(() => post("/api/me/wholesale", "POST", ws), "درخواست ثبت شد؛ نتیجه پیامک می‌شود.");
              }}
            >
              <p className="text-xs leading-6 text-ink-900/60">
                {wr.status === "rejected" ? "درخواست قبلی تأیید نشد؛ می‌توانید دوباره درخواست بدهید. " : ""}کارگاه یا فروشگاه دارید؟ با حساب عمده روی همه‌ی خریدها تخفیف ثابت می‌گیرید.
              </p>
              <label className="block">
                <span className="text-xs text-ink-900/60">نام کارگاه یا فروشگاه</span>
                <input className={`${field} mt-1`} value={ws.shopName} onChange={(e) => setWs({ ...ws, shopName: e.target.value })} required />
              </label>
              <label className="block">
                <span className="text-xs text-ink-900/60">شهر</span>
                <input className={`${field} mt-1`} value={ws.city} onChange={(e) => setWs({ ...ws, city: e.target.value })} required />
              </label>
              <label className="block">
                <span className="text-xs text-ink-900/60">توضیح (تعداد چرخ، نوع کار…)</span>
                <input className={`${field} mt-1`} value={ws.note} onChange={(e) => setWs({ ...ws, note: e.target.value })} />
              </label>
              <button type="submit" className={primary} disabled={busy}>
                ارسال درخواست
              </button>
            </form>
          )}
        </section>

        <section className={card} aria-labelledby="acc-parts">
          <h2 id="acc-parts" className="text-base text-ink-900">
            درخواست‌های قطعه
          </h2>
          {requests.length ? (
            <ul className="mt-3 grid gap-3 text-sm">
              {requests.map((r) => (
                <li key={r.no} className="rounded-xl border border-line bg-white p-3">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-ink-900">{r.description.slice(0, 60)}</span>
                    <span className="rounded-full bg-ink-900/5 px-2.5 py-0.5 text-[11px] text-ink-900">{r.statusLabel}</span>
                  </span>
                  <span className="mt-1 block text-xs text-ink-900/60">
                    کد پیگیری <span dir="ltr">{r.no}</span> · {faDate(r.createdAt)}
                    {r.machine ? ` · ${r.machine}` : ""}
                  </span>
                  {r.answer ? (
                    <span className="mt-2 block text-xs leading-6 text-ink-900">
                      {r.answer}
                      {r.quotedPrice !== null ? ` — ${toman(r.quotedPrice)}` : ""}
                    </span>
                  ) : null}
                  {r.productId || r.orderNo ? (
                    <span className="mt-1 flex flex-wrap gap-3 text-xs">
                      {r.productId ? (
                        <a href={`/product/${r.productId}`} className="hover-line text-ink-900">
                          دیدن قطعه
                        </a>
                      ) : null}
                      {r.orderNo ? (
                        <a href={`/account/orders/${r.orderNo}`} className="hover-line text-ink-900">
                          سفارش <span dir="ltr">{r.orderNo}</span>
                        </a>
                      ) : null}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <a href="/parts" className={`${secondary} mt-4`}>
            درخواست قطعه‌ی تازه
          </a>
        </section>
      </div>
    </div>
  );
}
