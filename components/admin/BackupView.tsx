"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { CheckCircle2, Download, AlertTriangle } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { BackupFile, BackupOverview, TestResult } from "@/lib/admin/backup";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { Field } from "./ui/Field";
import { useAdminAction } from "./ui/useAdminAction";
import { faDate, fa } from "./format";

const RESTORE_WORD = "بازیابی";
const KIND_LABEL: Record<BackupFile["kind"], string> = { daily: "روزانه", manual: "دستی", safety: "ایمنی (پیش از بازیابی)" };
const size = (b: number) => (b >= 1024 * 1024 ? `${fa(Math.round((b / 1024 / 1024) * 10) / 10)} مگابایت` : `${fa(Math.max(1, Math.round(b / 1024)))} کیلوبایت`);

export function BackupView(_props: SectionViewProps) {
  const [data, setData] = useState<BackupOverview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [restoring, setRestoring] = useState<BackupFile | null>(null);
  const [confirm, setConfirm] = useState("");
  const [tested, setTested] = useState<Record<string, TestResult>>({});
  const confirmId = useId();

  const load = useCallback(async () => {
    try {
      setData(await adminFetch<BackupOverview>("/api/admin/backup"));
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "خواندن پشتیبان‌ها انجام نشد");
    }
  }, []);
  useEffect(() => void load(), [load]);
  const { run, busy, error, setError } = useAdminAction(load);

  async function test(f: BackupFile) {
    const r = await run<{ test: TestResult }>(`/api/admin/backup/${f.name}`, { method: "POST", body: { action: "test" } }, "آزمون بازیابی انجام شد");
    if (r) setTested((t) => ({ ...t, [f.name]: r.test }));
  }

  async function restore() {
    if (!restoring) return;
    const r = await run(`/api/admin/backup/${restoring.name}`, { method: "POST", body: { action: "restore", confirm } }, "داده‌ها از پشتیبان بازیابی شد");
    if (r) {
      setRestoring(null);
      setConfirm("");
    }
  }

  const lastTest = data?.lastTest;
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>پشتیبان‌گیری</h1>
          <p>هر شب یک پشتیبان کامل گرفته و همان لحظه آزمون بازیابی می‌شود؛ {fa(data?.keepDaily || 14)} پشتیبان روزانه‌ی آخر نگه داشته می‌شود.</p>
        </div>
        <Button variant="primary" disabled={busy} onClick={() => void run("/api/admin/backup", { method: "POST" }, "پشتیبان گرفته و آزمون شد")}>
          {busy ? "در حال کار…" : "پشتیبان‌گیری همین حالا"}
        </Button>
      </div>

      {loadError ? (
        <p className="adm-form-error" role="alert">
          {loadError}
        </p>
      ) : null}

      <section className="adm-card adm-card-pad adm-backup-status" aria-label="وضعیت پشتیبان">
        <div>
          <span className="adm-note">آخرین پشتیبان</span>
          <b>{data?.lastBackup ? faDate(data.lastBackup.at) : data ? "هنوز گرفته نشده" : "…"}</b>
        </div>
        <div>
          <span className="adm-note">آخرین آزمون بازیابی</span>
          {lastTest ? (
            <b className={lastTest.ok ? "adm-ok" : "adm-bad"}>
              {lastTest.ok ? <CheckCircle2 aria-hidden /> : <AlertTriangle aria-hidden />} {lastTest.ok ? "موفق" : "ناموفق"} — {faDate(lastTest.at)}
            </b>
          ) : (
            <b>{data ? "هنوز انجام نشده" : "…"}</b>
          )}
          {lastTest && !lastTest.ok && lastTest.problems[0] ? <span className="adm-note">{lastTest.problems[0]}</span> : null}
        </div>
        <div>
          <span className="adm-note">محل نگه‌داری</span>
          <b>{data ? (data.storage === "blob" ? "فضای ابری خصوصی" : "دیسک سرور") : "…"}</b>
        </div>
      </section>

      <section className="adm-card">
        <div className="adm-card-head">
          <h2>فایل‌های پشتیبان</h2>
        </div>
        {data && !data.files.length ? <p className="adm-empty">هنوز پشتیبانی نیست. «پشتیبان‌گیری همین حالا» را بزنید.</p> : null}
        <ul className="adm-backup-list">
          {data?.files.map((f) => {
            const t = tested[f.name];
            return (
              <li key={f.name} data-file={f.name}>
                <div>
                  <b>{faDate(f.at)}</b>
                  <span className="adm-note">
                    {KIND_LABEL[f.kind]} · {size(f.bytes)}
                  </span>
                  {t ? (
                    <span className={t.ok ? "adm-ok" : "adm-bad"} role="status">
                      {t.ok ? `آزمون موفق — ${fa(Object.values(t.counts).reduce((a, b) => a + b, 0))} سند سالم` : `آزمون ناموفق: ${t.problems[0]}`}
                    </span>
                  ) : null}
                </div>
                <div className="adm-backup-actions">
                  <Button size="sm" disabled={busy} onClick={() => void test(f)}>
                    آزمون بازیابی
                  </Button>
                  <a className="adm-btn adm-btn-ghost adm-btn-sm" href={`/api/admin/backup/${f.name}`} download aria-label={`دانلود پشتیبان ${faDate(f.at)}`}>
                    <Download aria-hidden /> دانلود
                  </a>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setConfirm("");
                      setRestoring(f);
                    }}
                  >
                    بازیابی…
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {data?.log.length ? (
        <details className="adm-card adm-details">
          <summary>کارنامه‌ی پشتیبان‌گیری</summary>
          <ul className="adm-info-list">
            {data.log.map((l, i) => (
              <li key={i}>
                <span>
                  {l.kind === "backup" ? "پشتیبان" : l.kind === "test" ? "آزمون بازیابی" : "بازیابی"} {l.ok ? "موفق" : "ناموفق"} — {l.by}
                </span>
                <span className="adm-note">{faDate(l.at)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <ConfirmDialog
        open={!!restoring}
        title="بازیابی از پشتیبان"
        message={`همه‌ی داده‌های فعلی (محصولات، سفارش‌ها، مشتریان، تنظیمات…) با نسخه‌ی ${restoring ? faDate(restoring.at) : ""} جایگزین می‌شود. پیش از آن یک پشتیبان ایمنی از وضع فعلی گرفته می‌شود تا بشود برگشت.`}
        confirmLabel="بازیابی کن"
        tone="danger"
        busy={busy || confirm.trim() !== RESTORE_WORD}
        onConfirm={() => void restore()}
        onCancel={() => setRestoring(null)}
      >
        <Field label={`برای تأیید بنویسید «${RESTORE_WORD}»`} htmlFor={confirmId} error={error}>
          <input id={confirmId} className="adm-input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </Field>
      </ConfirmDialog>
    </div>
  );
}
