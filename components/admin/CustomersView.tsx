"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { CustomerActionResult, CustomerDetail, CustomerRow } from "@/lib/admin/customers";
import { canMutate, needsApproval } from "@/lib/roles";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { toast } from "./ui/toast";
import { fa, faDate, toman } from "./format";

interface Page {
  items: CustomerRow[];
  total: number;
  page: number;
  pageSize: number;
  pendingWholesale: number;
  suggestedWholesale: number;
}

const TABS = [
  { id: "all", label: "همه" },
  { id: "retail", label: "عادی" },
  { id: "wholesale", label: "عمده" },
  { id: "pending", label: "درخواست عمده" },
  { id: "suggested", label: "پیشنهاد عمده" },
  { id: "blocked", label: "مسدود" },
];

export function CustomersView({ state }: SectionViewProps) {
  const [filter, setFilterRaw] = useState("all");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [open, setOpen] = useState<CustomerDetail | null>(null);
  const [percent, setPercent] = useState("");
  const [group, setGroup] = useState<"retail" | "wholesale">("retail");
  const approval = needsApproval(state.me.role);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const canWholesale = canMutate(state.me.role, "customers.wholesale");
  const canEdit = canMutate(state.me.role, "customers");

  const setFilter = (f: string) => {
    setFilterRaw(f);
    setPage(1);
  };
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim() !== debounced) {
        setDebounced(q.trim());
        setPage(1);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, debounced]);

  const load = useCallback(async () => {
    const seq = ++latest.current;
    const params = new URLSearchParams({ filter, page: String(page) });
    if (debounced) params.set("q", debounced);
    try {
      const r = await adminFetch<Page>(`/api/admin/customers?${params}`);
      if (seq === latest.current) setData(r);
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن مشتریان انجام نشد", "error");
    }
  }, [filter, page, debounced]);
  useEffect(() => void load(), [load]);

  async function openCustomer(phone: string) {
    setError("");
    setReason("");
    try {
      const { customer } = await adminFetch<{ customer: CustomerDetail }>(`/api/admin/customers/${encodeURIComponent(phone)}`);
      setOpen(customer);
      setGroup(customer.customerType);
      setPercent(customer.wholesalePercent ? String(customer.wholesalePercent) : customer.customerType === "wholesale" ? "0" : "10");
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن مشتری انجام نشد", "error");
    }
  }

  async function act(body: Record<string, unknown>, success: string) {
    if (!open) return;
    setBusy(true);
    setError("");
    try {
      const { customer, pending } = await adminFetch<CustomerActionResult>(`/api/admin/customers/${encodeURIComponent(open.phone)}`, { method: "PATCH", body: JSON.stringify(body) });
      setOpen(customer);
      toast(pending ? "برای تأیید مدیر فرستاده شد" : success);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const c = open;
  const wr = c?.wholesaleRequest;

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>مشتریان</h1>
          <p>خریدها، کیف پول و حساب عمده‌ی هر مشتری.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="نوع مشتری">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={filter === t.id} className={filter === t.id ? "on" : ""} onClick={() => setFilter(t.id)}>
            {t.label}
            {t.id === "pending" && data?.pendingWholesale ? ` (${fa(data.pendingWholesale)})` : ""}
            {t.id === "suggested" && data?.suggestedWholesale ? ` (${fa(data.suggestedWholesale)})` : ""}
          </button>
        ))}
      </div>
      <div className="adm-toolbar">
        <div className="adm-search-box grow">
          <Search aria-hidden />
          <label htmlFor="cu-search" className="adm-sr-only">
            جستجوی مشتری
          </label>
          <input id="cu-search" type="search" placeholder="موبایل، نام یا نام کارگاه" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {data ? (
        <>
          <p className="adm-result-count" aria-live="polite">
            {fa(data.total)} مشتری
          </p>
          <DataList
            rows={data.items}
            rowKey={(r) => r.phone}
            onRowClick={(r) => void openCustomer(r.phone)}
            caption="مشتریان"
            empty={debounced ? "مشتری‌ای پیدا نشد." : "مشتری‌ای در این فهرست نیست."}
            columns={[
              {
                key: "who",
                label: "مشتری",
                primary: true,
                render: (r) => (
                  <span>
                    {r.name || "بی‌نام"} <span dir="ltr">{r.phone}</span>
                    {r.customerType === "wholesale" ? <span className="adm-badge">عمده {fa(r.wholesalePercent)}٪</span> : null}
                    {r.wholesaleRequest.status === "pending" ? <span className="adm-badge">درخواست عمده</span> : null}
                    {r.suggestWholesale ? <span className="adm-badge warn">پیشنهاد عمده</span> : null}
                    {r.blocked ? <span className="adm-badge">مسدود</span> : null}
                  </span>
                ),
              },
              { key: "orders", label: "سفارش", render: (r) => fa(r.orders) },
              { key: "spent", label: "خرید", render: (r) => toman(r.spent) },
              { key: "wallet", label: "کیف پول", desktopOnly: true, render: (r) => toman(r.walletBalance) },
              { key: "last", label: "آخرین سفارش", desktopOnly: true, render: (r) => (r.lastOrderAt ? faDate(r.lastOrderAt, false) : "—") },
            ]}
          />
          {pages > 1 ? (
            <nav className="adm-pager" aria-label="صفحه‌بندی">
              <Button size="sm" onClick={() => setPage((n) => Math.max(1, n - 1))} disabled={page <= 1}>
                <ChevronRight aria-hidden /> قبلی
              </Button>
              <span>
                صفحه‌ی {fa(page)} از {fa(pages)}
              </span>
              <Button size="sm" onClick={() => setPage((n) => Math.min(pages, n + 1))} disabled={page >= pages}>
                بعدی <ChevronLeft aria-hidden />
              </Button>
            </nav>
          ) : null}
        </>
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}

      <Sheet open={!!c} wide title={c ? c.name || c.phone : ""} onClose={() => setOpen(null)}>
        {c && wr ? (
          <>
            {error ? (
              <p className="adm-form-error" role="alert">
                {error}
              </p>
            ) : null}
            <dl className="adm-info-list">
              <div>
                <dt>موبایل</dt>
                <dd>
                  <a href={`tel:${c.phone}`} dir="ltr">
                    {c.phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt>گروه</dt>
                <dd>{c.customerType === "wholesale" ? `عمده${c.wholesalePercent ? ` — ${fa(c.wholesalePercent)}٪ تخفیف` : ""}` : "عادی"}</dd>
              </div>
              <div>
                <dt>سفارش‌ها</dt>
                <dd>
                  {fa(c.orders)} سفارش ({fa(c.paidOrders)} پرداخت‌شده) — {toman(c.spent)}
                </dd>
              </div>
              <div>
                <dt>کیف پول</dt>
                <dd>{toman(c.walletBalance)}</dd>
              </div>
              <div>
                <dt>عضویت</dt>
                <dd>{faDate(c.createdAt, false)}</dd>
              </div>
            </dl>

            <section className="adm-order-block">
              <h3 className="adm-section-title">گروه مشتری</h3>
              {c.suggestWholesale ? (
                <p className="adm-note">به قاعده‌ی «پیشنهاد عمده» رسیده است: {fa(c.paidOrders)} سفارش پرداخت‌شده و {toman(c.spent)} خرید.</p>
              ) : null}
              {wr.status !== "none" ? (
                <p>
                  درخواست عمده {wr.status === "pending" ? "— منتظر تأیید" : wr.status === "approved" ? "— تأییدشده" : "— ردشده"}: {wr.shopName}، {wr.city}
                  {wr.note ? ` — ${wr.note}` : ""}
                  {wr.requestedAt ? <small className="adm-sub">{faDate(wr.requestedAt)}</small> : null}
                </p>
              ) : null}
              {canWholesale ? (
                <>
                  <div className="adm-segmented" role="radiogroup" aria-label="گروه مشتری">
                    {(["retail", "wholesale"] as const).map((g) => (
                      <button key={g} type="button" role="radio" aria-checked={group === g} className={group === g ? "on" : ""} onClick={() => setGroup(g)}>
                        {g === "retail" ? "عادی" : "عمده"}
                      </button>
                    ))}
                  </div>
                  <div className="adm-inline-form">
                    {group === "wholesale" ? (
                      <Field label="درصد تخفیف عمده" htmlFor="cu-percent" hint="۰ = فقط قیمت عمده‌ی خود کالاها؛ ۱ تا ۵۰ = تخفیف روی کالاهای بدون قیمت عمده">
                        <input id="cu-percent" dir="ltr" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} />
                      </Field>
                    ) : null}
                    <Button
                      variant="primary"
                      disabled={busy || (group === c.customerType && (group === "retail" || String(c.wholesalePercent) === percent.trim()))}
                      onClick={() => void act({ action: "group", type: group, percent }, "گروه مشتری ذخیره شد")}
                    >
                      {approval ? "ارسال برای تأیید مدیر" : "ذخیره‌ی گروه"}
                    </Button>
                  </div>
                  {approval ? <p className="adm-field-hint">تغییر گروه و درصد عمده روی قیمت اثر دارد و با تأیید مدیر اعمال می‌شود.</p> : null}
                </>
              ) : null}
              {canWholesale && wr.status === "pending" ? (
                <div className="adm-inline-form">
                  <Field label="دلیل رد (اختیاری)" htmlFor="cu-reason">
                    <input id="cu-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                  </Field>
                  <Button variant="danger" disabled={busy} onClick={() => void act({ action: "wholesale", approve: false, reason }, "درخواست رد شد")}>
                    رد درخواست
                  </Button>
                </div>
              ) : null}
            </section>

            {c.addresses.length ? (
              <section className="adm-order-block">
                <h3 className="adm-section-title">آدرس‌ها</h3>
                <ul className="adm-plain-list">
                  {c.addresses.map((a) => (
                    <li key={a.id}>
                      {a.label ? `${a.label}: ` : ""}
                      {a.province}، {a.city}، {a.address} — {a.recipientName}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="adm-order-block">
              <h3 className="adm-section-title">سفارش‌های اخیر</h3>
              {c.recentOrders.length ? (
                <ul className="adm-plain-list">
                  {c.recentOrders.map((o) => (
                    <li key={o.orderNo}>
                      <a href={`/admin?s=orders&q=${o.orderNo}`} dir="ltr">
                        {o.orderNo}
                      </a>{" "}
                      — {faDate(o.createdAt, false)} — {toman(o.total)} — {o.statusLabel}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="adm-field-hint">هنوز سفارشی ندارد.</p>
              )}
            </section>

            {canEdit ? (
              <section className="adm-order-block">
                <Toggle checked={c.blocked} disabled={busy} onChange={(v) => void act({ action: "block", blocked: v }, v ? "مشتری مسدود شد" : "مشتری آزاد شد")} label="مسدود (نمی‌تواند وارد شود و سفارش دهد)" />
              </section>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
