"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { ProductLink, ProductPage } from "@/lib/admin/products";

/**
 * انتخاب چند محصول با جستجو (قطعات جایگزین/مکمل). مقدار = idها؛ نام‌ها از links یا نتیجه‌ی جستجو.
 * انتخاب‌ها برچسب‌اند و با × برداشته می‌شوند؛ نتیجه‌ی جستجو با یک لمس اضافه می‌شود.
 */
export function ProductPicker({
  id,
  label,
  hint,
  value,
  onChange,
  known,
  exclude,
  disabled,
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string[];
  onChange: (ids: string[]) => void;
  /** نام محصولاتی که از قبل می‌شناسیم */
  known: ProductLink[];
  /** خود محصول (و فهرست دیگر) در نتیجه‌ها نیاید */
  exclude: string[];
  disabled?: boolean;
  error?: string;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ProductLink[]>([]);
  const [names, setNames] = useState<Record<string, ProductLink>>(() => Object.fromEntries(known.map((k) => [k.id, k])));
  const seq = useRef(0);

  useEffect(() => setNames((n) => ({ ...n, ...Object.fromEntries(known.map((k) => [k.id, k])) })), [known]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const mine = ++seq.current;
      try {
        const page = await adminFetch<ProductPage>(`/api/admin/products?${new URLSearchParams({ q: term, pageSize: "8" })}`);
        if (mine === seq.current) setResults(page.items.map((p) => ({ id: p.id, name: p.name, sku: p.sku })));
      } catch {
        if (mine === seq.current) setResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const add = (p: ProductLink) => {
    setNames((n) => ({ ...n, [p.id]: p }));
    onChange([...value, p.id]);
    setQ("");
    setResults([]);
  };
  const shown = results.filter((r) => !value.includes(r.id) && !exclude.includes(r.id));

  return (
    <div className={`adm-field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {value.length ? (
        <ul className="adm-picked" aria-label={label}>
          {value.map((pid) => (
            <li key={pid}>
              <span>
                {names[pid]?.name || pid}
                {names[pid]?.sku ? (
                  <small dir="ltr" className="adm-sub">
                    {names[pid].sku}
                  </small>
                ) : null}
              </span>
              {disabled ? null : (
                <button type="button" aria-label={`برداشتن ${names[pid]?.name || pid}`} onClick={() => onChange(value.filter((x) => x !== pid))}>
                  <X aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {disabled ? null : (
        <>
          <input id={id} type="search" placeholder="نام یا کد قطعه…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          {shown.length ? (
            <ul className="adm-pick-results" aria-label="نتیجه‌ها">
              {shown.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => add(r)}>
                    <Plus aria-hidden />
                    <span>{r.name}</span>
                    <small dir="ltr">{r.sku}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : q.trim().length >= 2 ? (
            <small className="adm-field-hint">نتیجه‌ای نیست.</small>
          ) : null}
        </>
      )}
      {error ? (
        <small className="adm-field-error" role="alert">
          {error}
        </small>
      ) : hint ? (
        <small className="adm-field-hint">{hint}</small>
      ) : null}
    </div>
  );
}
