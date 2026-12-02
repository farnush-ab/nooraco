"use client";

import { useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { MEDIA_ACCEPT, MEDIA_MAX_BYTES, type MediaKind } from "@/lib/media";

/** آپلود چند عکس با پیش‌نمایش، حذف و جابه‌جایی. مقدار = آرایه‌ی URLها؛ اولی عکس اصلی است. */
export function ImageInput({
  kind,
  value,
  onChange,
  max = 8,
  label = "عکس‌ها",
}: {
  kind: MediaKind;
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  label?: string;
}) {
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
        if (file.size > MEDIA_MAX_BYTES) {
          setError("حجم عکس حداکثر ۲ مگابایت است");
          continue;
        }
        const form = new FormData();
        form.set("kind", kind);
        form.set("file", file);
        const res = await fetch("/api/admin/media", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          setError(data.error || "آپلود انجام نشد");
          continue;
        }
        next.push(data.url);
      }
      onChange(next);
    } catch {
      setError("ارتباط با سرور برقرار نشد");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="adm-field">
      <label htmlFor={id}>{label}</label>
      <div className="adm-images">
        {value.map((url, i) => (
          <figure key={url} className="adm-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`عکس ${i + 1}`} />
            {i === 0 && value.length > 1 ? <span className="adm-image-badge">اصلی</span> : null}
            <div className="adm-image-actions">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="جابه‌جایی به قبل">
                <ArrowRight aria-hidden />
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="جابه‌جایی به بعد">
                <ArrowLeft aria-hidden />
              </button>
              <button type="button" onClick={() => onChange(value.filter((u) => u !== url))} aria-label="حذف عکس">
                <Trash2 aria-hidden />
              </button>
            </div>
          </figure>
        ))}
        {value.length < max ? (
          <button type="button" className="adm-image-add" onClick={() => input.current?.click()} disabled={busy}>
            <ImagePlus aria-hidden />
            <span>{busy ? "در حال آپلود…" : "افزودن عکس"}</span>
          </button>
        ) : null}
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        accept={MEDIA_ACCEPT}
        multiple={max > 1}
        className="adm-sr-only"
        onChange={(e) => void upload(e.target.files)}
      />
      {error ? (
        <p className="adm-field-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="adm-field-hint">JPEG، PNG یا WebP، هر کدام حداکثر ۲ مگابایت{max > 1 ? `؛ تا ${(max).toLocaleString("fa-IR")} عکس` : ""}</p>
      )}
    </div>
  );
}
