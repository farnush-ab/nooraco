"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Printer, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { InventoryItem, InventoryPage, StockMoveRow } from "@/lib/admin/inventory";
import { canMutate } from "@/lib/roles";
import { STOCK_MOVE_LABEL } from "@/lib/stock-types";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { toast } from "./ui/toast";
import { fa, faDate } from "./format";

type Tab = "alerts" | "all" | "incoming" | "stale" | "history";
const TABS: { id: Tab; label: string }[] = [
  { id: "alerts", label: "هشدارها" },
  { id: "all", label: "همه‌ی کالاها" },
  { id: "incoming", label: "در راه" },
  { id: "stale", label: "راکد" },
  { id: "history", label: "ورود و خروج" },
];
const STATE_LABEL = { out: "تمام شده", low: "رو به اتمام", in: "کافی", untracked: "" } as const;
const ACTIONS = [
  { id: "in", label: "ورود کالا", qty: "تعداد ورودی" },
  { id: "out", label: "خروج", qty: "تعداد خروجی" },
  { id: "adjust", label: "اصلاح شمارش", qty: "شمارش تازه" },
] as const;
type ActionId = (typeof ACTIONS)[number]["id"];

const loc = (l: InventoryItem["location"]) => [l.shelf && `قفسه ${l.shelf}`, l.level && `طبقه ${l.level}`, l.drawer && `کشو ${l.drawer}`].filter(Boolean).join(" · ");
const labelsHref = (ids: string[]) => `/admin/labels?ids=${encodeURIComponent(ids.join(","))}`;

export function InventoryView({ state, reload }: SectionViewProps) {
  const canEdit = canMutate(state.me.role, "inventory");
  /* ?view=stale از لینک داشبورد مستقیم همان زبانه را باز می‌کند */
  const [tab, setTabRaw] = useState<Tab>(() => {
    const v = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("view") || "";
    return TABS.some((t) => t.id === v) ? (v as Tab) : "alerts";
  });
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [days, setDays] = useState(60);
  const [moveType, setMoveType] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<InventoryPage | null>(null);
  const [moves, setMoves] = useState<{ items: StockMoveRow[]; total: number; pageSize: number } | null>(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<InventoryItem | null>(null);
  const latest = useRef(0);

  const setTab = (t: Tab) => {
    setTabRaw(t);
    setPage(1);
  };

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
    const seq = ++latest.current;
    try {
      if (tab === "history") {
        const params = new URLSearchParams({ page: String(page) });
        if (moveType) params.set("type", moveType);
        const r = await adminFetch<{ items: StockMoveRow[]; total: number; pageSize: number }>(`/api/admin/inventory/moves?${params}`);
        if (seq === latest.current) setMoves(r);
      } else {
        const params = new URLSearchParams({ view: tab, page: String(page), days: String(days) });
        if (debounced) params.set("q", debounced);
        const r = await adminFetch<InventoryPage>(`/api/admin/inventory?${params}`);
        if (seq === latest.current) setData(r);
      }
      if (seq === latest.current) setLoadError("");
    } catch (err) {
      if (seq === latest.current) setLoadError(err instanceof Error ? err.message : "خواندن انبار انجام نشد");
    }
  }, [tab, page, days, debounced, moveType]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const total = tab === "history" ? moves?.total || 0 : data?.total || 0;
  const pageSize = tab === "history" ? moves?.pageSize || 30 : data?.pageSize || 30;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const c = data?.counts;
  const countOf = (t: Tab) => (!c ? 0 : t === "alerts" ? c.low + c.out : t === "incoming" ? c.incoming : 0);

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>انبار</h1>
          <p>کالای تمام‌شده و رو به اتمام، ورود و خروج، جای قفسه و برچسب بارکد.</p>
        </div>
      </div>

      {c ? (
        <div className="adm-inv-stats" aria-label="خلاصه‌ی انبار">
          <button type="button" className={`adm-inv-stat out${c.out ? " hot" : ""}`} onClick={() => setTab("alerts")}>
            <strong>{fa(c.out)}</strong> تمام شده
          </button>
          <button type="button" className={`adm-inv-stat low${c.low ? " hot" : ""}`} onClick={() => setTab("alerts")}>
            <strong>{fa(c.low)}</strong> رو به اتمام
          </button>
          <button type="button" className="adm-inv-stat" onClick={() => setTab("incoming")}>
            <strong>{fa(c.incoming)}</strong> در راه
          </button>
          <button type="button" className="adm-inv-stat" onClick={() => setTab("all")}>
            <strong>{fa(c.tracked)}</strong> کالای شمارشی
          </button>
        </div>
      ) : null}

      <div className="adm-tabs" role="tablist" aria-label="نمای انبار">
        {TABS.map((t) => {
          const n = countOf(t.id);
          return (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
              {t.label}
              {n ? ` (${fa(n)})` : ""}
            </button>
          );
        })}
      </div>

      <div className="adm-toolbar">
        {tab === "history" ? (
          <Field label="نوع" htmlFor="inv-type">
            <select id="inv-type" value={moveType} onChange={(e) => (setMoveType(e.target.value), setPage(1))}>
              <option value="">همه</option>
              {Object.entries(STOCK_MOVE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <>
            <div className="adm-search-box grow">
              <Search aria-hidden />
              <label htmlFor="inv-search" className="adm-sr-only">
                جستجو در انبار
              </label>
              <input id="inv-search" type="search" placeholder="نام، کد، پارت‌نامبر یا قفسه" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {tab === "stale" ? (
              <Field label="بدون فروش در" htmlFor="inv-days">
                <select id="inv-days" value={days} onChange={(e) => (setDays(Number(e.target.value)), setPage(1))}>
                  {[30, 60, 90, 180].map((d) => (
                    <option key={d} value={d}>
                      {fa(d)} روز اخیر
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {data?.items.length ? (
              <a className="adm-btn adm-btn-secondary" href={labelsHref(data.items.map((i) => i.id))} target="_blank" rel="noopener">
                <Printer aria-hidden /> برچسب این فهرست
              </a>
            ) : null}
          </>
        )}
      </div>

      {loadError ? (
        <p className="adm-form-error" role="alert">
          {loadError}
        </p>
      ) : null}

      {tab === "history" ? (
        moves ? (
          <>
            <p className="adm-result-count" aria-live="polite">
              {fa(moves.total)} حرکت
            </p>
            <MovesList rows={moves.items} withProduct />
          </>
        ) : (
          <p className="adm-state">در حال بارگذاری…</p>
        )
      ) : data ? (
        <>
          <p className="adm-result-count" aria-live="polite">
            {fa(data.total)} کالا
          </p>
          <DataList
            rows={data.items}
            rowKey={(i) => i.id}
            onRowClick={setOpen}
            caption="کالاهای انبار"
            empty={
              debounced
                ? "کالایی پیدا نشد."
                : tab === "alerts"
                  ? "همه‌ی کالاها موجودی کافی دارند."
                  : tab === "incoming"
                    ? "کالای در راهی ثبت نشده است."
                    : tab === "stale"
                      ? "کالای راکدی نیست."
                      : "هنوز موجودی هیچ کالایی شمرده نمی‌شود؛ در فرم محصول «شمارش موجودی» را روشن کنید."
            }
            columns={[
              {
                key: "name",
                label: "کالا",
                primary: true,
                render: (i) => (
                  <span>
                    {i.name}
                    <small className="adm-sub">
                      <span dir="ltr">{i.sku}</span>
                      {loc(i.location) ? ` — ${loc(i.location)}` : ""}
                    </small>
                  </span>
                ),
              },
              {
                key: "sellable",
                label: "قابل فروش",
                render: (i) => (
                  <span className={`adm-stock ${i.state}`}>
                    {fa(i.sellable)}
                    {i.state === "out" || i.state === "low" ? ` — ${STATE_LABEL[i.state]}` : ""}
                    {i.reserved ? <small className="adm-sub">{fa(i.reserved)} رزرو سفارش</small> : null}
                  </span>
                ),
              },
              { key: "min", label: "حداقل", render: (i) => fa(i.minStock) },
              tab === "stale"
                ? { key: "last", label: "آخرین فروش", render: (i: InventoryItem) => (i.lastSaleAt ? faDate(i.lastSaleAt, false) : "هرگز") }
                : {
                    key: "incoming",
                    label: "در راه",
                    desktopOnly: tab !== "incoming",
                    render: (i: InventoryItem) => (i.incoming ? `${fa(i.incoming)}${i.incomingEta ? ` — ${faDate(i.incomingEta, false)}` : ""}` : "—"),
                  },
            ]}
          />
        </>
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}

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

      <StockSheet
        item={open}
        canEdit={canEdit}
        onClose={() => setOpen(null)}
        onChanged={async (it) => {
          setOpen(it);
          await Promise.all([fetchList(), reload()]);
        }}
      />
    </div>
  );
}

function MovesList({ rows, withProduct = false }: { rows: StockMoveRow[]; withProduct?: boolean }) {
  return (
    <DataList
      rows={rows}
      rowKey={(m) => m.id}
      caption="تاریخچه‌ی ورود و خروج"
      empty="هنوز ورود و خروجی ثبت نشده است."
      columns={[
        {
          key: "what",
          label: withProduct ? "کالا" : "نوع",
          primary: true,
          render: (m) => (
            <span>
              {withProduct ? m.name : STOCK_MOVE_LABEL[m.type]}
              <small className="adm-sub">
                {withProduct ? `${STOCK_MOVE_LABEL[m.type]} · ` : ""}
                {faDate(m.at)}
                {m.by ? ` · ${m.by}` : ""}
              </small>
            </span>
          ),
        },
        {
          key: "delta",
          label: "تغییر",
          render: (m) => (
            <span className={m.delta < 0 ? "adm-delta neg" : "adm-delta pos"} dir="ltr">
              {m.delta > 0 ? "+" : "−"}
              {fa(Math.abs(m.delta))}
            </span>
          ),
        },
        { key: "after", label: "موجودی بعد", render: (m) => fa(m.after) },
        { key: "note", label: "توضیح", render: (m) => m.note || (m.ref ? <span dir="ltr">{m.ref}</span> : "—") },
      ]}
    />
  );
}

function StockSheet({ item, canEdit, onClose, onChanged }: { item: InventoryItem | null; canEdit: boolean; onClose: () => void; onChanged: (it: InventoryItem) => Promise<void> }) {
  const [action, setAction] = useState<ActionId>("in");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [moves, setMoves] = useState<StockMoveRow[] | null>(null);
  const [place, setPlace] = useState({ shelf: "", level: "", drawer: "", minStock: "", incoming: "", incomingEta: "" });
  const id = item?.id || "";

  useEffect(() => {
    if (!item) return;
    setAction("in");
    setQty("");
    setNote("");
    setError("");
    setPlace({
      shelf: item.location.shelf,
      level: item.location.level,
      drawer: item.location.drawer,
      minStock: String(item.minStock),
      incoming: item.incoming ? String(item.incoming) : "",
      incomingEta: item.incomingEta ? item.incomingEta.slice(0, 10) : "",
    });
    // فقط با باز شدن کالای دیگر از نو پر شود
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadMoves = useCallback(async () => {
    if (!id) return setMoves(null);
    try {
      const r = await adminFetch<{ items: StockMoveRow[] }>(`/api/admin/inventory/moves?productId=${encodeURIComponent(id)}`);
      setMoves(r.items.slice(0, 10));
    } catch {
      setMoves([]);
    }
  }, [id]);
  useEffect(() => {
    void loadMoves();
  }, [loadMoves]);

  if (!item) return <Sheet open={false} title="" onClose={onClose}>{null}</Sheet>;
  const a = ACTIONS.find((x) => x.id === action)!;
  const n = Number(qty.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, "")) || 0;
  const after = action === "in" ? item.stock + n : action === "out" ? item.stock - n : n;

  async function submit() {
    if (!item) return;
    setBusy(true);
    setError("");
    try {
      const it = await adminFetch<InventoryItem>(`/api/admin/inventory/${encodeURIComponent(item.id)}`, { method: "POST", body: JSON.stringify({ type: action, qty, note }) });
      toast(`${a.label} ثبت شد — موجودی ${fa(it.stock)}`);
      setQty("");
      setNote("");
      await onChanged(it);
      await loadMoves();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت نشد");
    } finally {
      setBusy(false);
    }
  }

  async function savePlace() {
    if (!item) return;
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/api/admin/products/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          location: { shelf: place.shelf, level: place.level, drawer: place.drawer },
          minStock: place.minStock || "0",
          incoming: place.incoming || "0",
          incomingEta: place.incomingEta || null,
        }),
      });
      toast("جای انبار و حداقل موجودی ذخیره شد");
      const fresh = await adminFetch<InventoryPage>(`/api/admin/inventory?view=all&q=${encodeURIComponent(item.sku)}`);
      const it = fresh.items.find((x) => x.id === item.id);
      if (it) await onChanged(it);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره نشد");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      title={item.name}
      onClose={onClose}
      footer={
        <>
          <a className="adm-btn adm-btn-secondary" href={labelsHref([item.id])} target="_blank" rel="noopener">
            <Printer aria-hidden /> چاپ برچسب
          </a>
          <Button onClick={onClose}>بستن</Button>
        </>
      }
    >
      <dl className="adm-inv-summary">
        <div>
          <dt>موجودی</dt>
          <dd>{fa(item.stock)}</dd>
        </div>
        <div>
          <dt>رزرو سفارش</dt>
          <dd>{fa(item.reserved)}</dd>
        </div>
        <div className={`adm-stock ${item.state}`}>
          <dt>قابل فروش</dt>
          <dd>{fa(item.sellable)}</dd>
        </div>
        <div>
          <dt>حداقل</dt>
          <dd>{fa(item.minStock)}</dd>
        </div>
      </dl>
      <p className="adm-sub" dir="ltr" style={{ textAlign: "right" }}>
        {item.sku}
        {loc(item.location) ? <span dir="rtl"> — {loc(item.location)}</span> : null}
      </p>

      {canEdit ? (
        <details className="adm-section" open>
          <summary>ثبت ورود یا خروج</summary>
          <div className="adm-segmented" role="radiogroup" aria-label="نوع عملیات">
            {ACTIONS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={action === x.id} className={action === x.id ? "on" : ""} onClick={() => (setAction(x.id), setError(""))}>
                {x.label}
              </button>
            ))}
          </div>
          <div className="adm-form-grid">
            <Field label={a.qty} htmlFor="inv-qty" hint={n || action === "adjust" ? `موجودی بعد از ثبت: ${fa(Math.max(0, after))}` : undefined}>
              <input id="inv-qty" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} autoComplete="off" />
            </Field>
            <Field label={action === "in" ? "توضیح (اختیاری)" : "دلیل"} htmlFor="inv-note" hint={action === "in" ? "مثلاً شماره‌ی فاکتور خرید" : action === "out" ? "مثلاً آسیب‌دیده، نمونه، مصرف داخلی" : "مثلاً شمارش پایان ماه"}>
              <input id="inv-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
            </Field>
          </div>
          {error ? (
            <p className="adm-form-error" role="alert">
              {error}
            </p>
          ) : null}
          <Button variant="primary" onClick={() => void submit()} disabled={busy || (!n && action !== "adjust") || !qty.trim()}>
            ثبت {a.label}
          </Button>
        </details>
      ) : null}

      <details className="adm-section">
        <summary>جای قفسه، حداقل موجودی و کالای در راه</summary>
        <fieldset className="adm-fieldset" disabled={!canEdit || busy}>
          <div className="adm-loc">
            <Field label="قفسه" htmlFor="inv-shelf">
              <input id="inv-shelf" value={place.shelf} onChange={(e) => setPlace({ ...place, shelf: e.target.value })} maxLength={20} />
            </Field>
            <Field label="طبقه" htmlFor="inv-level">
              <input id="inv-level" value={place.level} onChange={(e) => setPlace({ ...place, level: e.target.value })} maxLength={20} />
            </Field>
            <Field label="کشو" htmlFor="inv-drawer">
              <input id="inv-drawer" value={place.drawer} onChange={(e) => setPlace({ ...place, drawer: e.target.value })} maxLength={20} />
            </Field>
          </div>
          <div className="adm-form-grid">
            <Field label="حداقل موجودی" htmlFor="inv-min" hint="کمتر از این، هشدار «رو به اتمام» می‌آید">
              <input id="inv-min" inputMode="numeric" value={place.minStock} onChange={(e) => setPlace({ ...place, minStock: e.target.value })} />
            </Field>
            <Field label="کالای در راه" htmlFor="inv-incoming">
              <input id="inv-incoming" inputMode="numeric" value={place.incoming} onChange={(e) => setPlace({ ...place, incoming: e.target.value })} />
            </Field>
            <Field label="تاریخ رسیدن" htmlFor="inv-eta">
              <input id="inv-eta" type="date" value={place.incomingEta} onChange={(e) => setPlace({ ...place, incomingEta: e.target.value })} />
            </Field>
          </div>
          {canEdit ? (
            <Button onClick={() => void savePlace()} disabled={busy}>
              ذخیره
            </Button>
          ) : null}
        </fieldset>
      </details>

      <details className="adm-section" open>
        <summary>آخرین ورود و خروج‌ها</summary>
        {moves ? <MovesList rows={moves} /> : <p className="adm-state">در حال بارگذاری…</p>}
      </details>
    </Sheet>
  );
}
