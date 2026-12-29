"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import type { ActivityEntry, PriceChangeEntry, StaffPerformance } from "@/lib/admin/audit";
import { ACTION_LABEL, TEAM_ROLE_LABEL, type StaffRole } from "@/lib/roles";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { faDate, fa, toman } from "./format";

type Tab = "log" | "prices" | "performance";
const roleName = (r: string) => TEAM_ROLE_LABEL[r as StaffRole]?.split("—")[0].trim() || r;

export function ActivityView({ state }: SectionViewProps) {
  const [tab, setTab] = useState<Tab>("log");
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>فعالیت کارکنان</h1>
          <p>هر تغییری در پنل با نام انجام‌دهنده و زمانش ثبت می‌شود؛ تغییر قیمت هم جداگانه در تاریخچه‌ی هر محصول.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="نما">
        <button type="button" role="tab" aria-selected={tab === "log"} className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>
          تاریخچه
        </button>
        <button type="button" role="tab" aria-selected={tab === "prices"} className={tab === "prices" ? "on" : ""} onClick={() => setTab("prices")}>
          تغییرات قیمت
        </button>
        <button type="button" role="tab" aria-selected={tab === "performance"} className={tab === "performance" ? "on" : ""} onClick={() => setTab("performance")}>
          عملکرد کارکنان
        </button>
      </div>
      {tab === "log" ? <ActivityLog team={state.team || []} /> : tab === "prices" ? <PriceLog /> : <Performance />}
    </div>
  );
}

function ActivityLog({ team }: { team: { phone: string; name: string }[] }) {
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [items, setItems] = useState<ActivityEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  const load = useCallback(
    async (p: number) => {
      try {
        const q = new URLSearchParams({ page: String(p), ...(actor ? { actor } : {}), ...(action ? { action } : {}) });
        const r = await adminFetch<{ items: ActivityEntry[]; total: number }>(`/api/admin/activity?${q}`);
        setItems((prev) => (p === 1 ? r.items : [...(prev || []), ...r.items]));
        setTotal(r.total);
        setPage(p);
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "خواندن تاریخچه انجام نشد");
      }
    },
    [actor, action]
  );
  useEffect(() => void load(1), [load]);

  return (
    <>
      <div className="adm-filters">
        <Field label="کارمند" htmlFor="ac-actor">
          <select id="ac-actor" value={actor} onChange={(e) => setActor(e.target.value)}>
            <option value="">همه</option>
            {team.map((m) => (
              <option key={m.phone} value={m.phone}>
                {m.name || m.phone}
              </option>
            ))}
          </select>
        </Field>
        <Field label="نوع کار" htmlFor="ac-action">
          <select id="ac-action" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">همه</option>
            {Object.entries(ACTION_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {items ? (
        <>
          <DataList
            rows={items}
            rowKey={(r) => `${r.at}-${r.actorPhone}-${r.summary}`}
            caption="تاریخچه‌ی فعالیت"
            empty="هنوز فعالیتی ثبت نشده است."
            columns={[
              { key: "summary", label: "کار", primary: true, render: (r) => r.summary },
              { key: "who", label: "انجام‌دهنده", render: (r) => `${r.actorName || r.actorPhone} (${roleName(r.actorRole)})` },
              { key: "type", label: "بخش", render: (r) => ACTION_LABEL[r.action] || r.action, desktopOnly: true },
              { key: "at", label: "زمان", render: (r) => faDate(r.at) },
            ]}
          />
          {items.length < total ? (
            <div className="adm-more">
              <Button onClick={() => void load(page + 1)}>نمایش بیشتر ({fa(total - items.length)} مورد دیگر)</Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="adm-muted">در حال خواندن…</p>
      )}
    </>
  );
}

function Performance() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<StaffPerformance[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setRows(null);
    adminFetch<{ performance: StaffPerformance[] }>(`/api/admin/activity?performance=${days}`)
      .then((r) => {
        setRows(r.performance);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "خواندن گزارش انجام نشد"));
  }, [days]);

  const top = (r: StaffPerformance) =>
    Object.entries(r.byAction)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, n]) => `${ACTION_LABEL[k] || k} ${fa(n)}`)
      .join("، ") || "—";

  return (
    <>
      <div className="adm-tabs adm-tabs-sm" role="tablist" aria-label="بازه">
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" role="tab" aria-selected={days === d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>
            {fa(d)} روز اخیر
          </button>
        ))}
      </div>
      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {rows ? (
        <DataList
          rows={rows}
          rowKey={(r) => r.phone}
          caption="عملکرد کارکنان"
          empty="عضوی در تیم نیست."
          columns={[
            { key: "name", label: "کارمند", primary: true, render: (r) => `${r.name || r.phone} — ${r.roleLabel}` },
            { key: "actions", label: "کارهای ثبت‌شده", render: (r) => fa(r.actions) },
            { key: "orders", label: "پیشبرد سفارش", render: (r) => fa(r.orderSteps) },
            { key: "top", label: "بیشترین کارها", render: top, desktopOnly: true },
            { key: "last", label: "آخرین فعالیت", render: (r) => (r.lastActiveAt ? faDate(r.lastActiveAt) : "—") },
          ]}
        />
      ) : (
        <p className="adm-muted">در حال خواندن…</p>
      )}
    </>
  );
}

const priceText = (n: number | null) => (n === null ? "تماس بگیرید" : toman(n));
function change(now: number | null, prev: number | null, first: boolean): string {
  if (first) return priceText(now);
  if (now === prev) return priceText(now);
  return `${priceText(prev)} ← ${priceText(now)}`;
}

function PriceLog() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<PriceChangeEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(
    async (p: number) => {
      try {
        const qs = new URLSearchParams({ prices: "1", page: String(p), ...(term ? { q: term } : {}) });
        const r = await adminFetch<{ items: PriceChangeEntry[]; total: number }>(`/api/admin/activity?${qs}`);
        setItems((prev) => (p === 1 ? r.items : [...(prev || []), ...r.items]));
        setTotal(r.total);
        setPage(p);
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "خواندن تغییرات قیمت انجام نشد");
      }
    },
    [term]
  );
  useEffect(() => void load(1), [load]);

  return (
    <>
      <div className="adm-filters">
        <Field label="جست‌وجوی کالا" htmlFor="pl-q">
          <input id="pl-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام یا کد قطعه" />
        </Field>
      </div>
      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {items ? (
        <>
          <DataList
            rows={items}
            rowKey={(r) => `${r.productId}-${r.at}`}
            caption="تغییرات قیمت"
            empty="هنوز تغییر قیمتی ثبت نشده است."
            columns={[
              { key: "name", label: "کالا", primary: true, render: (r) => `${r.name} — ${r.sku}` },
              { key: "price", label: "قیمت خرده", render: (r) => change(r.price, r.prevPrice, r.prevPrice === null && r.prevWholesalePrice === null && r.prevCostPrice === null) },
              { key: "wholesale", label: "قیمت عمده", render: (r) => (r.wholesalePrice === null && r.prevWholesalePrice === null ? "—" : change(r.wholesalePrice, r.prevWholesalePrice, false)), desktopOnly: true },
              { key: "who", label: "ثبت", render: (r) => (r.approvedBy ? `${r.by}، تأیید ${r.approvedBy}` : r.by || "—") },
              { key: "at", label: "زمان", render: (r) => faDate(r.at) },
            ]}
          />
          {items.length < total ? (
            <div className="adm-more">
              <Button onClick={() => void load(page + 1)}>نمایش بیشتر ({fa(total - items.length)} مورد دیگر)</Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="adm-muted">در حال خواندن…</p>
      )}
    </>
  );
}
