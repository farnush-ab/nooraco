"use client";

import { useId, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import type { CsvImportResult } from "@/lib/admin/products-csv";
import { Sheet } from "./ui/Sheet";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** دانلود قالب، خروجی همه‌ی محصولات، و ورود از فایل اکسل یا CSV (همه یا هیچ) */
export function CsvDialog({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported: () => Promise<void> }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [error, setError] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/admin/products/import", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as Partial<CsvImportResult> & { error?: string };
      if (data.errors) {
        setResult({ created: data.created || 0, updated: data.updated || 0, pendingPrices: data.pendingPrices || 0, errors: data.errors });
        if (!data.errors.length) await onImported();
      } else setError(data.error || "ورود فایل انجام نشد");
    } catch {
      setError("ارتباط با سرور برقرار نشد");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <Sheet open={open} title="ورود و خروج اکسل" onClose={onClose}>
      <div className="adm-csv-actions">
        <a className="adm-btn adm-btn-secondary" href="/api/admin/products/export" download>
          <Download aria-hidden /> خروجی اکسل همه‌ی محصولات
        </a>
        <button type="button" className="adm-btn adm-btn-primary" onClick={() => input.current?.click()} disabled={busy}>
          <Upload aria-hidden /> {busy ? "در حال بررسی فایل…" : "ورود از فایل اکسل"}
        </button>
        <label htmlFor={id} className="adm-sr-only">
          فایل اکسل یا CSV
        </label>
        <input
          ref={input}
          id={id}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="adm-sr-only"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </div>
      <ol className="adm-csv-steps">
        <li>خروجی اکسل را بگیرید (یا برای کالای تازه، <a href="/api/admin/products/template" download>قالب خالی</a> را).</li>
        <li>در اکسل ویرایش کنید: قیمت، موجودی، قفسه، توضیح و… . کد قطعه کلید هر سطر است؛ کد تازه یعنی کالای تازه.</li>
        <li>همان فایل را با «ورود از فایل اکسل» برگردانید. اگر حتی یک سطر خطا داشته باشد هیچ‌چیز ذخیره نمی‌شود و سطرهای خطادار را می‌بینید.</li>
      </ol>
      <p className="adm-field-hint adm-csv-help">
        برگه‌ی «راهنما» داخل فایل، معنی هر ستون را می‌گوید. خانه‌ی خالیِ موجودی، قیمت عمده، بها، قفسه و سئو یعنی «دست نزن». تغییر قیمت توسط غیرمدیر به صف تأیید می‌رود. عکس‌ها و گونه‌ها از فرم محصول وارد
        می‌شوند. فایل CSV هم پذیرفته است (<a href="/api/admin/products/export?format=csv" download>خروجی CSV</a>).
      </p>

      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {result && !result.errors.length ? (
        <p className="adm-csv-ok" role="status">
          {fa(result.created)} محصول جدید، {fa(result.updated)} به‌روز شد.
          {result.pendingPrices ? ` ${fa(result.pendingPrices)} تغییر قیمت برای تأیید مدیر فرستاده شد.` : ""}
        </p>
      ) : null}
      {result?.errors.length ? (
        <div role="alert">
          <p className="adm-form-error">چیزی ذخیره نشد؛ این سطرها را درست کنید و دوباره فایل را بفرستید:</p>
          <ul className="adm-csv-errors">
            {result.errors.map((e, i) => (
              <li key={i}>
                <b>سطر {fa(e.row)}</b>: {e.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Sheet>
  );
}
