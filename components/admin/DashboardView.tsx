"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle, Phone, ShoppingCart } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import {
  RANGE_LABEL,
  SALES_DEFINITIONS,
  type AbandonedCart,
  type DashboardAlertsV3,
  type DashboardMetrics,
  type MoneyCount,
  type RangeId,
  type SellerRow,
} from "@/lib/admin/metrics-shared";
import { whatsappLink } from "@/lib/part-request-types";
import type { AdminSection } from "@/lib/roles";
import type { SectionViewProps } from "./sections";
import { ColumnChart } from "./BarChart";
import { Sheet } from "./ui/Sheet";
import { fa, faDate, toman } from "./format";

interface TodaySummary {
  net: number;
  orders: number;
  change: number | null;
  prevLabel: string;
  label: string;
  payments: DashboardMetrics["payments"];
}
interface Payload {
  metrics: DashboardMetrics;
  alerts: DashboardAlertsV3;
  today: TodaySummary;
}

const RANGES: RangeId[] = ["today", "7d", "month", "lastMonth", "30d", "90d", "custom"];

/** «۱٫۲ میلیون» برای اعداد بزرگ، با تومان در عنوان */
export const shortMoney = (n: number) =>
  Math.abs(n) >= 1_000_000_000
    ? `${(n / 1_000_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} میلیارد`
    : Math.abs(n) >= 1_000_000
      ? `${(n / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} میلیون`
      : fa(Math.round(n));

function Delta({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="adm-delta">— بدون داده‌ی {label}</span>;
  const cls = value > 0 ? "pos" : value < 0 ? "neg" : "";
  return (
    <span className={`adm-delta ${cls}`}>
      {value > 0 ? "▲" : value < 0 ? "▼" : "="} {fa(Math.abs(value))}٪ <span className="adm-sub-inline">نسبت به {label}</span>
    </span>
  );
}

function Kpi({ label, value, unit, delta, deltaLabel, note }: { label: string; value: string; unit?: string; delta?: number | null; deltaLabel: string; note?: string }) {
  return (
    <div className="adm-kpi">
      <span className="adm-stat-label">{label}</span>
      <span className="adm-kpi-value">
        {value}
        {unit ? <small> {unit}</small> : null}
      </span>
      {delta !== undefined ? <Delta value={delta} label={deltaLabel} /> : null}
      {note ? <small className="adm-sub">{note}</small> : null}
    </div>
  );
}

export function DashboardView({ state }: SectionViewProps) {
  const b = state.settings.brand;
  const [range, setRange] = useState<RangeId>("month");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sellerTab, setSellerTab] = useState<"best" | "worst">("best");
  const [carts, setCarts] = useState<AbandonedCart[] | null>(null);
  const [cartsOpen, setCartsOpen] = useState(false);
  const has = (s: AdminSection) => state.sections.includes(s);

  const load = useCallback(async () => {
    if (range === "custom" && (!custom.from || !custom.to)) return;
    const p = new URLSearchParams({ range });
    if (range === "custom") {
      p.set("from", custom.from);
      p.set("to", custom.to);
    }
    setLoading(true);
    setError("");
    try {
      setData(await adminFetch<Payload>(`/api/admin/dashboard?${p}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن داشبورد انجام نشد");
    } finally {
      setLoading(false);
    }
  }, [range, custom.from, custom.to]);
  useEffect(() => void load(), [load]);

  async function openCarts() {
    setCartsOpen(true);
    if (carts) return;
    try {
      setCarts((await adminFetch<{ carts: AbandonedCart[] }>("/api/admin/dashboard/abandoned")).carts);
    } catch {
      setCarts([]);
    }
  }

  const m = data?.metrics;
  const a = data?.alerts;
  const t = data?.today;
  const prev = m?.range.prevLabel || "دوره‌ی قبل";

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>داشبورد</h1>
          <p>{t ? t.label : `نمای کلی ${b.name}`}</p>
        </div>
      </div>

      {t ? (
        <section className="adm-today" aria-label="امروز">
          <div>
            <span className="adm-stat-label">فروش خالص امروز</span>
            <strong className="adm-kpi-value">
              {shortMoney(t.net)} <small>تومان</small>
            </strong>
            <Delta value={t.change} label={t.prevLabel} />
          </div>
          <div>
            <span className="adm-stat-label">سفارش امروز</span>
            <strong className="adm-kpi-value">{fa(t.orders)}</strong>
          </div>
          <div>
            <span className="adm-stat-label">پرداخت آنلاین امروز</span>
            <strong className="adm-kpi-value">
              {fa(t.payments.success.count)} <small>موفق</small>
            </strong>
            <span className={`adm-sub-inline${t.payments.failed.count ? " warn" : ""}`}>{fa(t.payments.failed.count)} ناموفق</span>
          </div>
        </section>
      ) : null}

      {a ? <Alerts alerts={a} has={has} onCarts={() => void openCarts()} /> : null}

      <section className="adm-card adm-dash-card" aria-labelledby="fin-h">
        <div className="adm-card-head">
          <h2 id="fin-h">عملکرد مالی</h2>
          {loading ? <span className="adm-sub-inline">در حال به‌روزرسانی…</span> : null}
        </div>
        <div className="adm-card-pad">
          <div className="adm-tabs adm-tabs-sm" role="tablist" aria-label="بازه‌ی زمانی">
            {RANGES.map((r) => (
              <button key={r} type="button" role="tab" aria-selected={range === r} className={range === r ? "on" : ""} onClick={() => setRange(r)}>
                {RANGE_LABEL[r]}
              </button>
            ))}
          </div>
          {range === "custom" ? (
            <div className="adm-range-custom">
              <label>
                از
                <input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
              </label>
              <label>
                تا
                <input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
              </label>
              {custom.from && custom.to ? (
                <span className="adm-sub-inline">
                  {faDate(`${custom.from}T12:00:00Z`, false)} تا {faDate(`${custom.to}T12:00:00Z`, false)}
                </span>
              ) : (
                <span className="adm-sub-inline">دو تاریخ را انتخاب کنید</span>
              )}
            </div>
          ) : null}
          {error ? (
            <p className="adm-form-error" role="alert">
              {error}
            </p>
          ) : null}
          {m ? (
            <>
              <p className="adm-range-label">{m.range.label}</p>
              <div className="adm-kpi-grid">
                <Kpi label="فروش خالص" value={shortMoney(m.current.net)} unit="تومان" delta={m.change.net} deltaLabel={prev} />
                <Kpi label="تعداد سفارش" value={fa(m.current.orders)} delta={m.change.orders} deltaLabel={prev} />
                <Kpi label="میانگین هر سفارش" value={shortMoney(m.current.aov)} unit="تومان" delta={m.change.aov} deltaLabel={prev} />
                {m.current.profit !== null && !m.current.costCoverage && m.current.net ? (
                  <Kpi label="سود ناخالص" value="—" deltaLabel={prev} note="بهای تمام‌شده‌ی کالاهای فروخته‌شده ثبت نشده؛ آن را در فرم کالا وارد کنید تا سود حساب شود." />
                ) : m.current.profit !== null ? (
                  <Kpi
                    label="سود ناخالص"
                    value={shortMoney(m.current.profit)}
                    unit="تومان"
                    delta={m.change.profit}
                    deltaLabel={prev}
                    note={
                      m.current.net
                        ? `حاشیه ${fa(Math.round((m.current.profit / Math.max(1, m.current.net * (m.current.costCoverage || 1))) * 100))}٪ — بها برای ${fa(Math.round((m.current.costCoverage || 0) * 100))}٪ فروش ثبت شده`
                        : undefined
                    }
                  />
                ) : (
                  <Kpi label="فروش ناخالص" value={shortMoney(m.current.gross)} unit="تومان" delta={m.change.gross} deltaLabel={prev} />
                )}
              </div>
              <dl className="adm-money-line">
                <div>
                  <dt>ناخالص</dt>
                  <dd>{toman(m.current.gross)}</dd>
                </div>
                <div>
                  <dt>تخفیف</dt>
                  <dd>{toman(m.current.discount)}</dd>
                </div>
                <div>
                  <dt>ارسال</dt>
                  <dd>{toman(m.current.shipping)}</dd>
                </div>
                {m.current.tax ? (
                  <div>
                    <dt>مالیات</dt>
                    <dd>{toman(m.current.tax)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>دریافتی از مشتری</dt>
                  <dd>{toman(m.current.collected)}</dd>
                </div>
              </dl>

              <h3 className="adm-section-title">روند فروش خالص {m.seriesUnit === "hour" ? "(ساعتی)" : m.seriesUnit === "day" ? "(روزانه)" : "(ماهانه)"}</h3>
              {m.series.some((x) => x.net) ? <p className="adm-sub-inline">بلندترین ستون: {toman(Math.max(...m.series.map((x) => x.net)))}</p> : null}
              <ColumnChart label="روند فروش خالص" rows={m.series.map((s) => ({ name: s.label, value: s.net, note: `${fa(s.orders)} سفارش` }))} format={(n) => toman(n)} />

              <h3 className="adm-section-title">عمده و خرده</h3>
              <ChannelSplit m={m} />
            </>
          ) : !error ? (
            <p className="adm-state">در حال بارگذاری…</p>
          ) : null}
        </div>
      </section>

      {m ? (
        <div className="adm-dash-pair">
          <section className="adm-card" aria-labelledby="pay-h">
            <div className="adm-card-head">
              <h2 id="pay-h">پرداخت‌های آنلاین</h2>
            </div>
            <div className="adm-card-pad">
              <PaymentsBlock p={m.payments} />
              {has("payments") ? (
                <Link href="/admin?s=payments" className="adm-link-more">
                  همه‌ی پرداخت‌ها
                </Link>
              ) : null}
            </div>
          </section>
          <section className="adm-card" aria-labelledby="sell-h">
            <div className="adm-card-head">
              <h2 id="sell-h">کالاها در این بازه</h2>
            </div>
            <div className="adm-card-pad">
              <div className="adm-segmented" role="radiogroup" aria-label="پرفروش یا کم‌فروش">
                <button type="button" role="radio" aria-checked={sellerTab === "best"} className={sellerTab === "best" ? "on" : ""} onClick={() => setSellerTab("best")}>
                  پرفروش‌ترین
                </button>
                <button type="button" role="radio" aria-checked={sellerTab === "worst"} className={sellerTab === "worst" ? "on" : ""} onClick={() => setSellerTab("worst")}>
                  کم‌فروش‌ترین
                </button>
              </div>
              <SellerList rows={sellerTab === "best" ? m.sellers.best : m.sellers.worst} empty={sellerTab === "best" ? "در این بازه فروشی نبوده." : "کالای کم‌فروش دیگری نیست."} />
              {m.sellers.unsoldInStock ? (
                <p className="adm-note">
                  {fa(m.sellers.unsoldInStock)} کالای موجود در انبار در این بازه هیچ فروشی نداشتند.{" "}
                  {has("inventory") ? <Link href="/admin?s=inventory&view=stale">دیدن کالاهای راکد</Link> : null}
                </p>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}

      <details className="adm-card adm-details">
        <summary>تعریف‌های فروش در همه‌ی پنل</summary>
        <dl className="adm-card-pad adm-defs">
          {SALES_DEFINITIONS.map((d) => (
            <div key={d.term}>
              <dt>{d.term}</dt>
              <dd>{d.text}</dd>
            </div>
          ))}
        </dl>
      </details>

      <details className="adm-card adm-details">
        <summary>اطلاعات فروشگاه</summary>
        <dl className="adm-card-pad adm-info-list">
          <div>
            <dt>نام</dt>
            <dd>{b.name}</dd>
          </div>
          <div>
            <dt>شعار</dt>
            <dd>{b.slogan || "—"}</dd>
          </div>
          <div>
            <dt>تلفن</dt>
            <dd dir="ltr" style={{ textAlign: "right" }}>
              {b.phone || "—"}
            </dd>
          </div>
          <div>
            <dt>ایمیل</dt>
            <dd dir="ltr" style={{ textAlign: "right" }}>
              {b.email || "—"}
            </dd>
          </div>
          <div>
            <dt>آدرس</dt>
            <dd>{b.address || "—"}</dd>
          </div>
          <div>
            <dt>اینستاگرام</dt>
            <dd dir="ltr" style={{ textAlign: "right" }}>
              {b.instagram || "—"}
            </dd>
          </div>
        </dl>
        {has("settings") ? (
          <p className="adm-card-pad" style={{ paddingTop: 0 }}>
            <Link href="/admin?s=settings" className="adm-link-more">
              ویرایش در تنظیمات
            </Link>
          </p>
        ) : null}
      </details>

      <Sheet open={cartsOpen} title="سبدهای رهاشده" onClose={() => setCartsOpen(false)}>
        <p className="adm-field-hint" style={{ marginBottom: 12 }}>
          مشتریان واردشده‌ای که بیش از یک ساعت سبدشان را رها کرده‌اند (تا ۱۴ روز). مبلغ با قیمت فعلی کالاهاست.
        </p>
        {carts === null ? (
          <p className="adm-state">در حال بارگذاری…</p>
        ) : carts.length ? (
          <ul className="adm-cart-list">
            {carts.map((c) => (
              <li key={c.phone}>
                <div className="adm-cart-head">
                  <strong>{c.name || c.phone}</strong>
                  <span>{toman(c.value)}</span>
                </div>
                <small className="adm-sub">
                  {fa(c.lines)} قلم، {fa(c.qty)} عدد — {faDate(c.updatedAt)}
                </small>
                <small className="adm-sub">{c.items.map((i) => `${i.name} × ${fa(i.qty)}`).join("، ")}</small>
                <div className="adm-form-actions" style={{ justifyContent: "flex-start" }}>
                  <a className="adm-btn adm-btn-secondary adm-btn-sm" href={`tel:${c.phone}`}>
                    <Phone aria-hidden /> تماس
                  </a>
                  <a
                    className="adm-btn adm-btn-secondary adm-btn-sm"
                    href={whatsappLink(c.phone, `سلام${c.name ? ` ${c.name}` : ""}، سبد خریدتان در ${b.name} هنوز منتظر شماست. اگر سؤالی درباره‌ی قطعه‌ها دارید، همین‌جا بپرسید.`)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle aria-hidden /> واتساپ
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="adm-empty">سبد رهاشده‌ای نیست.</p>
        )}
      </Sheet>
    </div>
  );
}

function Alerts({ alerts: a, has, onCarts }: { alerts: DashboardAlertsV3; has: (s: AdminSection) => boolean; onCarts: () => void }) {
  const links: { section: AdminSection; href: string; label: string; n: number; sub?: string }[] = [
    { section: "orders", href: "/admin?s=orders", label: "سفارش منتظر تأیید", n: a.pendingOrders },
    { section: "payments", href: "/admin?s=payments", label: "پرداخت در انتظار بررسی", n: a.payPending },
    { section: "part-requests", href: "/admin?s=part-requests", label: "درخواست قطعه‌ی بی‌پاسخ", n: a.unansweredRequests },
    { section: "customers", href: "/admin?s=customers", label: "درخواست عمده‌ی منتظر", n: a.pendingWholesale },
    { section: "inventory", href: "/admin?s=inventory", label: "موجودی کم", n: a.lowStock },
    { section: "inventory", href: "/admin?s=inventory", label: "ناموجود", n: a.outOfStock },
    { section: "orders", href: "/admin?s=orders", label: "پرداخت نیمه‌کاره", n: a.unpaidCheckouts.count, sub: a.unpaidCheckouts.count ? toman(a.unpaidCheckouts.amount) : undefined },
  ];
  /* کارهایی که عدد دارند اول؛ صفرها کوچک و کم‌رنگ تا روی گوشی جا نگیرند */
  const shown = links.filter((l) => has(l.section)).sort((x, y) => Number(!!y.n) - Number(!!x.n));
  if (!shown.length && !has("customers")) return null;
  return (
    <nav className="adm-alerts" aria-label="کارهای منتظر">
      {shown.map((l) => (
        <Link key={l.label} href={l.href} className={`adm-alert${l.n ? " hot" : " quiet"}`}>
          <span>
            {l.label}
            {l.sub ? <small className="adm-sub">{l.sub}</small> : null}
          </span>
          <strong>{fa(l.n)}</strong>
        </Link>
      ))}
      {has("customers") ? (
        <button type="button" className={`adm-alert${a.abandoned.count ? " hot" : " quiet"}`} onClick={onCarts}>
          <span>
            <ShoppingCart aria-hidden className="adm-alert-icon" /> سبد رهاشده
            {a.abandoned.count ? <small className="adm-sub">{toman(a.abandoned.value)}</small> : null}
          </span>
          <strong>{fa(a.abandoned.count)}</strong>
        </button>
      ) : null}
    </nav>
  );
}

function ChannelSplit({ m }: { m: DashboardMetrics }) {
  const { wholesale: w, retail: r } = m.current;
  const total = w.net + r.net;
  const wp = total ? Math.round((w.net / total) * 100) : 0;
  return (
    <div className="adm-split">
      <div className="adm-split-bar" role="img" aria-label={`عمده ${fa(wp)}٪، خرده ${fa(100 - wp)}٪ از فروش خالص`}>
        <span className="w" style={{ width: `${total ? wp : 0}%` }} />
        <span className="r" style={{ width: `${total ? 100 - wp : 0}%` }} />
      </div>
      <dl className="adm-split-legend">
        <div>
          <dt>
            <i className="w" aria-hidden /> عمده
          </dt>
          <dd>
            {toman(w.net)} <small className="adm-sub-inline">— {fa(w.orders)} سفارش، {total ? `${fa(wp)}٪` : "—"}</small>
          </dd>
        </div>
        <div>
          <dt>
            <i className="r" aria-hidden /> خرده
          </dt>
          <dd>
            {toman(r.net)} <small className="adm-sub-inline">— {fa(r.orders)} سفارش، {total ? `${fa(100 - wp)}٪` : "—"}</small>
          </dd>
        </div>
      </dl>
    </div>
  );
}

function PaymentsBlock({ p }: { p: DashboardMetrics["payments"] }) {
  const tries = p.success.count + p.failed.count;
  const rate = tries ? Math.round((p.success.count / tries) * 100) : null;
  const row = (label: string, v: MoneyCount, cls = "") => (
    <div className={cls}>
      <dt>{label}</dt>
      <dd>
        <strong>{fa(v.count)}</strong> <small className="adm-sub-inline">{toman(v.amount)}</small>
      </dd>
    </div>
  );
  return (
    <>
      <dl className="adm-pay-grid">
        {row("موفق", p.success, "ok")}
        {row("ناموفق", p.failed, p.failed.count ? "warn" : "")}
        {row("نیمه‌کاره", p.pending)}
      </dl>
      <p className="adm-sub-inline">{rate === null ? "در این بازه تلاشی برای پرداخت آنلاین نبوده." : `نرخ موفقیت: ${fa(rate)}٪ از ${fa(tries)} تلاش`}</p>
    </>
  );
}

function SellerList({ rows, empty }: { rows: SellerRow[]; empty: string }) {
  if (!rows.length) return <p className="adm-empty">{empty}</p>;
  return (
    <ol className="adm-seller-list">
      {rows.map((r) => (
        <li key={r.productId}>
          <span>
            {r.name}
            <small className="adm-sub" dir="ltr" style={{ textAlign: "right" }}>
              {r.sku}
            </small>
          </span>
          <span className="adm-seller-num">
            {fa(r.qty)} عدد
            <small className="adm-sub">{toman(r.net)}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

