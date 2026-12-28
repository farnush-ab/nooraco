"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { AdminOrder, OrderPage } from "@/lib/admin/orders";
import { canMutate } from "@/lib/roles";
import { ORDER_STATUS_LABEL, PAY_STATUS_LABEL } from "@/lib/sales/order-types";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { toast } from "./ui/toast";
import { OrderSheet, type OrderAction } from "./OrderSheet";
import { fa, faDate, toman } from "./format";

/* سند ۳.۰: نمای اصلی فقط سفارش‌های جاری؛ تحویل‌شده و لغوشده در «بایگانی» (چیزی پاک نمی‌شود) */
const FILTERS: { id: string; label: string }[] = [
  { id: "", label: "جاری" },
  { id: "pending", label: ORDER_STATUS_LABEL.pending },
  { id: "confirmed", label: ORDER_STATUS_LABEL.confirmed },
  { id: "shipped", label: ORDER_STATUS_LABEL.shipped },
  { id: "unpaid", label: "پرداخت‌نشده" },
  { id: "archive", label: "بایگانی" },
];

export function OrdersView({ state, reload }: SectionViewProps) {
  const [filter, setFilterRaw] = useState("");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrderPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<AdminOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const latest = useRef(0);
  const canCancel = canMutate(state.me.role, "orders.cancel");

  const setFilter = (f: string) => {
    setFilterRaw(f);
    setPage(1);
  };

  /* لینک از پروفایل مشتری: /admin?s=orders&q=N100001 → همه‌ی وضعیت‌ها با همین جستجو */
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("q");
    if (fromUrl) {
      setFilterRaw("");
      setQ(fromUrl);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = q.trim();
      if (next !== debounced) {
        setDebounced(next);
        setPage(1);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, debounced]);

  const fetchList = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20", filter });
    if (debounced) params.set("q", debounced);
    const seq = ++latest.current;
    try {
      const result = await adminFetch<OrderPage>(`/api/admin/orders?${params}`);
      if (seq !== latest.current) return;
      setData(result);
      setLoadError("");
    } catch (err) {
      if (seq === latest.current) setLoadError(err instanceof Error ? err.message : "خواندن سفارش‌ها انجام نشد");
    }
  }, [page, filter, debounced]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  async function act(a: OrderAction, success: string) {
    if (!open) return;
    setBusy(true);
    setActionError("");
    try {
      const { order } = await adminFetch<{ order: AdminOrder }>(`/api/admin/orders/${encodeURIComponent(open.orderNo)}`, {
        method: "PATCH",
        body: JSON.stringify(a),
      });
      setOpen(order);
      toast(success);
      await Promise.all([fetchList(), reload()]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "انجام نشد";
      setActionError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const countOf = (id: string) => (data ? (id === "" ? data.counts.active : data.counts[id as keyof OrderPage["counts"]]) : null);

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>سفارش‌ها</h1>
          <p>سفارش‌های تازه را تأیید کنید، بسته‌بندی و با کد رهگیری ارسال کنید.</p>
        </div>
      </div>

      <div className="adm-tabs" role="tablist" aria-label="وضعیت سفارش">
        {FILTERS.map((f) => {
          const n = countOf(f.id);
          return (
            <button key={f.id || "all"} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)}>
              {f.label}
              {n ? ` (${fa(n)})` : ""}
            </button>
          );
        })}
      </div>

      <div className="adm-toolbar">
        <div className="adm-search-box grow">
          <Search aria-hidden />
          <label htmlFor="o-search" className="adm-sr-only">
            جستجوی سفارش
          </label>
          <input id="o-search" type="search" placeholder="شماره‌ی سفارش، موبایل یا نام" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {loadError ? (
        <p className="adm-form-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {data ? (
        <>
          <p className="adm-result-count" aria-live="polite">
            {fa(data.total)} سفارش
          </p>
          <DataList
            rows={data.items}
            rowKey={(o) => o.orderNo}
            onRowClick={(o) => {
              setActionError("");
              setOpen(o);
            }}
            caption="سفارش‌ها"
            empty={debounced ? "سفارشی پیدا نشد." : "سفارشی در این وضعیت نیست."}
            columns={[
              {
                key: "no",
                label: "سفارش",
                primary: true,
                render: (o) => (
                  <span>
                    <span dir="ltr">{o.orderNo}</span> — {o.customer.name || o.customer.phone}
                    <small className="adm-sub">{faDate(o.createdAt)}</small>
                  </span>
                ),
              },
              { key: "total", label: "مبلغ", render: (o) => toman(o.total) },
              { key: "status", label: "وضعیت", render: (o) => o.statusLabel },
              {
                key: "pay",
                label: "پرداخت",
                render: (o) => (o.paymentMethod === "cod" && o.paymentStatus !== "paid" ? "در محل" : PAY_STATUS_LABEL[o.paymentStatus]),
              },
              { key: "ship", label: "ارسال", desktopOnly: true, render: (o) => `${o.shippingMethod.label}${o.address ? ` — ${o.address.province}` : ""}` },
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

      <OrderSheet order={open} busy={busy} error={actionError} canCancel={canCancel} onClose={() => setOpen(null)} onAction={act} />
    </div>
  );
}
