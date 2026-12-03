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
