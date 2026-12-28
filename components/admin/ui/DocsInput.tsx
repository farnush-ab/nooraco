"use client";

import { useId, useRef, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import { DOC_ACCEPT, DOC_MAX_BYTES } from "@/lib/media";
import { PRODUCT_DOC_KINDS, PRODUCT_DOC_LABEL, type ProductDoc } from "@/lib/catalog-types";

/** فایل‌های PDF محصول (کاتالوگ، پارت‌بوک…): آپلود، نوع، عنوان و حذف */
export function DocsInput({ value, onChange, max = 10, disabled }: { value: ProductDoc[]; onChange: (docs: ProductDoc[]) => void; max?: number; disabled?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    setBusy(true);
    const next = [...value];
    try {
      for (const file of Array.from(files).slice(0, max - next.length)) {
        if (file.size > DOC_MAX_BYTES) {
          setError("حجم هر فایل حداکثر ۴ مگابایت است");
          continue;
        }
        const form = new FormData();
        form.set("kind", "docs");
        form.set("file", file);
        const res = await fetch("/api/admin/media", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          setError(data.error || "آپلود انجام نشد");
          continue;
        }
        const label = file.name.replace(/\.pdf$/i, "").slice(0, 60);
        next.push({ kind: /part/i.test(file.name) ? "partbook" : "catalog", label, url: data.url });
      }
      onChange(next);
    } catch {
      setError("ارتباط با سرور برقرار نشد");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const update = (i: number, patch: Partial<ProductDoc>) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  return (
    <div className="adm-field">
      <span className="adm-label">کاتالوگ و پارت‌بوک (PDF)</span>
      {value.length ? (
        <ul className="adm-docs">
          {value.map((d, i) => (
            <li key={d.url}>
              <FileText aria-hidden />
              <select aria-label={`نوع فایل ${i + 1}`} value={d.kind} onChange={(e) => update(i, { kind: e.target.value as ProductDoc["kind"] })} disabled={disabled}>
                {PRODUCT_DOC_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {PRODUCT_DOC_LABEL[k]}
                  </option>
                ))}
              </select>
              <input aria-label={`عنوان فایل ${i + 1}`} value={d.label} onChange={(e) => update(i, { label: e.target.value })} disabled={disabled} />
              <a href={d.url} target="_blank" rel="noopener noreferrer" className="adm-link">
                مشاهده
              </a>
              <button type="button" className="adm-icon-btn" aria-label={`حذف ${d.label || "فایل"}`} onClick={() => onChange(value.filter((_, j) => j !== i))} disabled={disabled}>
                <Trash2 aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length < max && !disabled ? (
        <label htmlFor={id} className={`adm-upload-btn${busy ? " busy" : ""}`}>
          <Upload aria-hidden /> {busy ? "در حال آپلود…" : "افزودن فایل PDF"}
          <input ref={input} id={id} type="file" accept={DOC_ACCEPT} multiple hidden onChange={(e) => void upload(e.target.files)} disabled={busy} />
        </label>
      ) : null}
      <small className="adm-field-hint">حداکثر ۴ مگابایت برای هر فایل؛ مشتری در صفحه‌ی محصول دانلودش می‌کند.</small>
      {error ? (
        <small className="adm-field-error" role="alert">
          {error}
        </small>
      ) : null}
    </div>
  );
}
