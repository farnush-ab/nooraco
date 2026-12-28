/* نمودار میله‌ای افقی با CSS — در هر عرضی خوانا، بدون کتابخانه */
export function BarChart({ rows, format, label }: { rows: { name: string; value: number; note?: string }[]; format: (n: number) => string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="adm-empty">هنوز داده‌ای نیست.</p>;
  return (
    <ul className="adm-bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.name}>
          <span className="adm-bars-name">{r.name}</span>
          <span className="adm-bars-track" aria-hidden>
            <span className="adm-bars-fill" style={{ width: `${Math.max(r.value ? 2 : 0, (r.value / max) * 100)}%` }} />
          </span>
          <span className="adm-bars-value">
            {format(r.value)}
            {r.note ? <small className="adm-sub">{r.note}</small> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* نمودار ستونی برای روند زمانی؛ هر ستون عنوان و مقدارش را برای صفحه‌خوان دارد. روی گوشی افقی اسکرول می‌شود. */
export function ColumnChart({ rows, format, label }: { rows: { name: string; value: number; note?: string }[]; format: (n: number) => string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.some((r) => r.value)) return <p className="adm-empty">در این بازه فروشی نبوده.</p>;
  const every = rows.length > 16 ? Math.ceil(rows.length / 8) : 1;
  return (
    <div className="adm-cols-wrap">
      <ol className="adm-cols" aria-label={label} style={{ minWidth: rows.length > 16 ? rows.length * 18 : undefined }}>
        {rows.map((r, i) => (
          <li key={`${r.name}-${i}`} title={`${r.name}: ${format(r.value)}${r.note ? ` — ${r.note}` : ""}`}>
            <span className="adm-cols-bar" style={{ height: `${Math.max(r.value ? 3 : 0, (r.value / max) * 100)}%` }} aria-hidden />
            <span className="adm-cols-label" aria-hidden>
              {i % every === 0 ? r.name : ""}
            </span>
            <span className="adm-sr-only">
              {r.name}: {format(r.value)}
              {r.note ? `، ${r.note}` : ""}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
