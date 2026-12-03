"use client";

import { useCallback, useEffect, useState } from "react";
import { Coins, Users } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import { canMutate } from "@/lib/roles";
import { WALLET_TXN_LABEL, type PublicWalletTxn, type WalletSettings, type WalletTxnType } from "@/lib/sales/wallet";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Toggle } from "./ui/Toggle";
import { toast } from "./ui/toast";
import { priceHint } from "./product-draft";
import { fa, faDate, toman } from "./format";

type RecentTxn = PublicWalletTxn & { phone: string; name: string; by: string };
interface Overview {
  totalBalance: number;
  holders: number;
  last30: Partial<Record<WalletTxnType, { sum: number; n: number }>>;
  recent: RecentTxn[];
}

const str = (n: number) => (n ? String(n) : "");

export function WalletView({ state }: SectionViewProps) {
  const [data, setData] = useState<{ overview: Overview; settings: WalletSettings } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adj, setAdj] = useState({ phone: "", amount: "", direction: "credit", note: "", sms: true });
  const [st, setSt] = useState<Record<string, string | boolean> | null>(null);
  const [rec, setRec] = useState({ phone: "", result: "" });
  const canEdit = canMutate(state.me.role, "wallet");

  const load = useCallback(async () => {
    try {
      const d = await adminFetch<{ overview: Overview; settings: WalletSettings }>("/api/admin/wallet");
      setData(d);
      setSt({ enabled: d.settings.enabled, minTopup: str(d.settings.minTopup), maxBalance: str(d.settings.maxBalance), cashbackPercent: str(d.settings.cashbackPercent), cashbackMax: str(d.settings.cashbackMax) });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن کیف پول انجام نشد");
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function send(method: string, body: unknown, success: string) {
    setBusy(true);
    try {
      await adminFetch("/api/admin/wallet", { method, body: JSON.stringify(body) });
      toast(success);
      await load();
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "انجام نشد", "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function reconcile() {
    try {
      const { reconcile: r } = await adminFetch<{ reconcile: { balance: number; ledger: number; ok: boolean } }>(`/api/admin/wallet?reconcile=${encodeURIComponent(rec.phone)}`);
      setRec({ ...rec, result: r.ok ? `سالم است: موجودی و دفتر هر دو ${toman(r.balance)}` : `ناهمخوان! موجودی ${toman(r.balance)}، جمع دفتر ${toman(r.ledger)}` });
    } catch (err) {
      setRec({ ...rec, result: err instanceof Error ? err.message : "انجام نشد" });
    }
  }

  if (error) return <p className="adm-form-error" role="alert">{error}</p>;
  if (!data || !st) return <p className="adm-state">در حال بارگذاری…</p>;
  const o = data.overview;

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>کیف پول مشتریان</h1>
          <p>موجودی کیف پول‌ها بدهی فروشگاه به مشتری است. هر تغییر یک ردیف در دفتر دارد.</p>
        </div>
      </div>

      <div className="adm-stat-grid">
        <div className="adm-stat-card">
          <span className="adm-stat-label">
            <Coins aria-hidden /> جمع موجودی‌ها
          </span>
          <span className="adm-stat-value">{toman(o.totalBalance)}</span>
        </div>
        <div className="adm-stat-card">
          <span className="adm-stat-label">
            <Users aria-hidden /> کیف پول‌های دارای موجودی
          </span>
          <span className="adm-stat-value">{fa(o.holders)}</span>
        </div>
        {(["topup", "order", "refund", "cashback"] as WalletTxnType[]).map((t) => (
          <div key={t} className="adm-stat-card">
            <span className="adm-stat-label">{WALLET_TXN_LABEL[t]} — ۳۰ روز</span>
            <span className="adm-stat-value">{toman(Math.abs(o.last30[t]?.sum || 0))}</span>
          </div>
        ))}
      </div>

      {canEdit ? (
        <form
          className="adm-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send("POST", adj, "موجودی به‌روز شد")) setAdj({ ...adj, amount: "", note: "" });
          }}
        >
          <div className="adm-card-head">
            <h2>افزایش یا کسر دستی</h2>
          </div>
          <div className="adm-card-pad adm-form-grid">
            <Field label="موبایل مشتری" htmlFor="w-phone">
              <input id="w-phone" dir="ltr" inputMode="tel" value={adj.phone} onChange={(e) => setAdj({ ...adj, phone: e.target.value })} required />
            </Field>
            <Field label="مبلغ (تومان)" htmlFor="w-amount" hint={priceHint(adj.amount)}>
              <input id="w-amount" dir="ltr" inputMode="numeric" value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} required />
            </Field>
            <Field label="نوع" htmlFor="w-dir">
              <select id="w-dir" value={adj.direction} onChange={(e) => setAdj({ ...adj, direction: e.target.value })}>
                <option value="credit">افزایش (هدیه، جبران)</option>
                <option value="debit">کسر (اصلاح، تسویه)</option>
              </select>
            </Field>
            <Field label="دلیل" htmlFor="w-note" hint="در دفتر و پیامک مشتری می‌آید">
              <input id="w-note" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} required />
            </Field>
            <div className="span-2">
              <Toggle checked={adj.sms} onChange={(v) => setAdj({ ...adj, sms: v })} label="پیامک به مشتری" />
            </div>
            <div className="span-2 adm-form-actions">
              <Button type="submit" variant="primary" disabled={busy}>
                ثبت
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      <section className="adm-card">
        <div className="adm-card-head">
          <h2>تراکنش‌های اخیر</h2>
        </div>
        <div className="adm-card-pad">
          <DataList
            rows={o.recent}
            rowKey={(t) => t.id}
            caption="تراکنش‌های اخیر کیف پول"
            empty="هنوز تراکنشی نیست."
            columns={[
              {
                key: "who",
                label: "مشتری",
                primary: true,
                render: (t) => (
                  <span>
                    {t.name || t.phone} — {WALLET_TXN_LABEL[t.type]}
                    <small className="adm-sub">
                      {faDate(t.createdAt)}
                      {t.orderNo ? ` — سفارش ${t.orderNo}` : ""}
                    </small>
                  </span>
                ),
              },
              { key: "amount", label: "مبلغ", render: (t) => <span dir="ltr">{t.amount > 0 ? "+" : "−"}{fa(Math.abs(t.amount))}</span> },
              { key: "after", label: "موجودی بعد", render: (t) => fa(t.balanceAfter) },
              { key: "note", label: "توضیح", render: (t) => t.note || "—" },
            ]}
          />
        </div>
      </section>

      <section className="adm-card">
        <div className="adm-card-head">
          <h2>تطبیق دفتر یک مشتری</h2>
        </div>
        <div className="adm-card-pad adm-inline-form">
          <Field label="موبایل" htmlFor="w-rec">
            <input id="w-rec" dir="ltr" inputMode="tel" value={rec.phone} onChange={(e) => setRec({ phone: e.target.value, result: "" })} />
          </Field>
          <Button onClick={() => void reconcile()} disabled={!rec.phone.trim()}>
            بررسی
          </Button>
        </div>
        {rec.result ? <p className="adm-card-pad adm-field-hint" role="status">{rec.result}</p> : null}
      </section>

      {canEdit ? (
        <form
          className="adm-card"
          onSubmit={(e) => {
            e.preventDefault();
            void send("PATCH", st, "تنظیمات ذخیره شد");
          }}
        >
          <div className="adm-card-head">
            <h2>تنظیمات کیف پول</h2>
          </div>
          <div className="adm-card-pad adm-form-grid">
            <div className="span-2">
              <Toggle checked={!!st.enabled} onChange={(v) => setSt({ ...st, enabled: v })} label="کیف پول فعال باشد" />
            </div>
            {(
              [
                ["minTopup", "حداقل مبلغ شارژ (تومان)"],
                ["maxBalance", "سقف موجودی هر کیف پول (تومان)"],
                ["cashbackPercent", "اعتبار هدیه بعد از تحویل (٪، ۰ = خاموش)"],
                ["cashbackMax", "سقف اعتبار هدیه‌ی هر سفارش (تومان، خالی = بی‌سقف)"],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label} htmlFor={`ws-${k}`} hint={k === "cashbackPercent" ? "۰ تا ۳۰" : priceHint(String(st[k] || ""))}>
                <input id={`ws-${k}`} dir="ltr" inputMode="numeric" value={String(st[k] ?? "")} onChange={(e) => setSt({ ...st, [k]: e.target.value })} />
              </Field>
            ))}
            <div className="span-2 adm-form-actions">
              <Button type="submit" variant="primary" disabled={busy}>
                ذخیره‌ی تنظیمات
              </Button>
            </div>
          </div>
        </form>
      ) : null}
    </div>
  );
}
