"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { OtpLimits } from "@/lib/otp-config";
import type { OtpLogEntry } from "@/lib/admin/settings";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { useAdminAction } from "./ui/useAdminAction";

const fa = (n: number) => n.toLocaleString("fa-IR");
const mask = (p: string) => (p.length === 11 ? `${p.slice(0, 4)}***${p.slice(7)}` : p);
const RESULT_LABEL: Record<OtpLogEntry["result"], string> = { ok: "موفق", fail: "ناموفق", expired: "منقضی", blocked: "مسدود", throttled: "درخواست زودهنگام" };

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "همین الان";
  if (s < 3600) return `${fa(Math.floor(s / 60))} دقیقه پیش`;
  if (s < 86400) return `${fa(Math.floor(s / 3600))} ساعت پیش`;
  return `${fa(Math.floor(s / 86400))} روز پیش`;
}

const LIMITS: { key: keyof OtpLimits; label: string; hint: string }[] = [
  { key: "ttlMinutes", label: "اعتبار کد (دقیقه)", hint: "۱ تا ۱۰" },
  { key: "resendSeconds", label: "فاصله‌ی ارسال دوباره (ثانیه)", hint: "۳۰ تا ۳۰۰" },
  { key: "windowHours", label: "بازه‌ی شمارش (ساعت)", hint: "۱ تا ۲۴" },
  { key: "maxSends", label: "حداکثر ارسال در بازه", hint: "۱ تا ۲۰" },
  { key: "maxAttempts", label: "حداکثر تلاش برای هر کد", hint: "۳ تا ۱۰" },
];

export function SecurityView({ state, reload }: SectionViewProps) {
  const blocked = state.settings.blockedPhones || [];
  const [limits, setLimits] = useState<Record<keyof OtpLimits, string>>(() => toStrings(state.settings.otp));
  useEffect(() => setLimits(toStrings(state.settings.otp)), [state.settings.otp]);
  const [newPhone, setNewPhone] = useState("");
  const [log, setLog] = useState<OtpLogEntry[] | null>(null);
  const loadLog = useCallback(async () => {
    try {
      setLog((await adminFetch<{ log: OtpLogEntry[] }>("/api/admin/security")).log);
    } catch {
      setLog([]);
    }
  }, []);
  useEffect(() => {
    void loadLog();
  }, [loadLog]);
  const { run, busy } = useAdminAction(async () => {
    await reload();
    await loadLog();
  });

  /* افزودن/حذف تکی روی سرور، تا ویرایش هم‌زمانِ مالک دیگری پاک نشود */
  const addBlocked = (phone: string) => run("/api/admin/security", { method: "PATCH", body: { addBlocked: phone } }, "ذخیره شد");
  const removeBlocked = (phone: string) => run("/api/admin/security", { method: "PATCH", body: { removeBlocked: phone } }, "ذخیره شد");

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>ورود و OTP</h1>
          <p>محدودیت‌های کد ورود پیامکی، شماره‌های مسدود و آخرین تلاش‌های ورود.</p>
        </div>
      </div>

      <form
        className="adm-card"
        onSubmit={(e) => {
          e.preventDefault();
          void run("/api/admin/security", { method: "PATCH", body: { otp: limits } }, "ذخیره شد");
        }}
      >
        <div className="adm-card-head">
          <h2>محدودیت‌های کد ورود</h2>
        </div>
        <div className="adm-card-pad adm-form-grid">
          {LIMITS.map((l) => (
            <Field key={l.key} label={l.label} htmlFor={`otp-${l.key}`} hint={l.hint}>
              <input
                id={`otp-${l.key}`}
                inputMode="numeric"
                dir="ltr"
                value={limits[l.key]}
                onChange={(e) => setLimits({ ...limits, [l.key]: e.target.value })}
              />
            </Field>
          ))}
          <div className="span-2 adm-form-actions">
            <Button type="submit" variant="primary" disabled={busy}>
              ذخیره‌ی محدودیت‌ها
            </Button>
          </div>
        </div>
      </form>

      <section className="adm-card">
        <div className="adm-card-head">
          <h2>شماره‌های مسدود</h2>
        </div>
        <div className="adm-card-pad">
          <form
            className="adm-inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPhone.trim()) return;
              void addBlocked(newPhone).then((ok) => ok && setNewPhone(""));
            }}
          >
            <Field label="افزودن شماره" htmlFor="blk-new">
              <input id="blk-new" type="tel" inputMode="tel" dir="ltr" placeholder="09xx xxx xxxx" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </Field>
            <Button type="submit" variant="primary" disabled={busy}>
              افزودن
            </Button>
          </form>
          {blocked.length ? (
            <ul className="adm-plain-list">
              {blocked.map((p) => (
                <li key={p}>
                  <span dir="ltr">{p}</span>
                  <Button size="sm" variant="ghost" aria-label={`حذف ${p}`} onClick={() => void removeBlocked(p)} disabled={busy}>
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="adm-field-hint">شماره‌ی مسدودی نیست.</p>
          )}
        </div>
      </section>

      <section>
        <h2 className="adm-section-title">آخرین ورودها</h2>
        {log ? (
          <DataList
            rows={log}
            rowKey={(r) => `${r.at}-${r.phone}-${r.result}`}
            caption="آخرین ورودها"
            empty="هنوز تلاشی برای ورود ثبت نشده است."
            columns={[
              { key: "phone", label: "شماره", primary: true, render: (r) => <span dir="ltr">{mask(r.phone)}</span> },
              { key: "result", label: "نتیجه", render: (r) => RESULT_LABEL[r.result] },
              { key: "attempts", label: "تلاش", render: (r) => fa(r.attempts) },
              { key: "at", label: "زمان", render: (r) => ago(r.at) },
            ]}
          />
        ) : (
          <p className="adm-state">در حال بارگذاری…</p>
        )}
      </section>
    </div>
  );
}

function toStrings(otp?: OtpLimits): Record<keyof OtpLimits, string> {
  return {
    ttlMinutes: String(otp?.ttlMinutes ?? ""),
    resendSeconds: String(otp?.resendSeconds ?? ""),
    windowHours: String(otp?.windowHours ?? ""),
    maxSends: String(otp?.maxSends ?? ""),
    maxAttempts: String(otp?.maxAttempts ?? ""),
  };
}
