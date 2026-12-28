"use client";

import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { field, primary } from "./styles";

export default function PartRequestForm({ initialMachine = "", whatsapp = "" }: { initialMachine?: string; whatsapp?: string } = {}) {
  const [machine, setMachine] = useState(initialMachine.slice(0, 80));
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("kind", "requests");
      form.set("file", file);
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "بارگذاری عکس انجام نشد");
      setImages((x) => [...x, data.url]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "بارگذاری عکس انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/part-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ machine, description, images }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "ثبت درخواست انجام نشد");
      setDone(data.request.no);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت درخواست انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mt-8 rounded-2xl border border-line bg-ink-50 p-8 text-center" role="status">
        <p className="text-base text-ink-900">
          درخواست ثبت شد. کد پیگیری: <span dir="ltr">{done}</span>
        </p>
        <p className="mt-2 text-sm text-ink-900/70">نتیجه را پیامک می‌کنیم و در حساب شما هم دیده می‌شود.</p>
        <a href="/account" className={`${primary} mt-6`}>
          حساب من
        </a>
      </div>
    );
  }

  return (
    <form
      className="mt-8 grid gap-6 rounded-2xl border border-line bg-ink-50 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="block">
        <span className="text-xs text-ink-900/60">مدل چرخ (اختیاری)</span>
        <input className={`${field} mt-1`} value={machine} onChange={(e) => setMachine(e.target.value)} maxLength={80} placeholder="مثلاً JUKI DDL-8700" />
      </label>
      <label className="block">
        <span className="text-xs text-ink-900/60">چه قطعه‌ای لازم دارید؟</span>
        <textarea className="mt-1 block min-h-32 w-full rounded-xl border border-ink-900/15 bg-transparent p-3 text-base text-ink-900 outline-none focus:border-ink-800" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} required />
      </label>
      <div>
        <span className="text-xs text-ink-900/60">عکس قطعه (تا ۳ عکس)</span>
        <div className="mt-2 flex flex-wrap gap-3">
          {images.map((src) => (
            <div key={src} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line bg-ink-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="عکس قطعه" className="h-full w-full object-cover" />
              <button type="button" className="absolute left-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-ink-900/80 text-ink-100" aria-label="حذف عکس" onClick={() => setImages((x) => x.filter((y) => y !== src))}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {images.length < 3 ? (
            <label className="grid h-20 w-20 cursor-pointer place-items-center rounded-xl border border-dashed border-ink-900/30 text-ink-900/60">
              <ImagePlus className="h-5 w-5" aria-hidden />
              <span className="sr-only">افزودن عکس</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </label>
          ) : null}
        </div>
      </div>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className={primary} disabled={busy}>
        ثبت درخواست
      </button>
      {whatsapp ? (
        <p className="-mt-2 text-center text-xs text-ink-900/60">
          راحت‌ترید؟{" "}
          <a
            href={`${whatsapp}?text=${encodeURIComponent(["سلام، درخواست قطعه دارم.", machine ? `مدل چرخ: ${machine}` : "", description ? `قطعه: ${description}` : ""].filter(Boolean).join("\n"))}`}
            target="_blank"
            rel="noreferrer"
            className="hover-line text-ink-900"
          >
            همین را در واتساپ بفرستید
          </a>{" "}
          و عکس را همان‌جا بگذارید.
        </p>
      ) : null}
    </form>
  );
}
