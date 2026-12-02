"use client";

import type { ReactNode } from "react";

export interface DataColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  /** عنوان کارت در موبایل */
  primary?: boolean;
  /** فقط در جدول دسکتاپ */
  desktopOnly?: boolean;
}

/** ≥۷۶۸px جدول؛ زیر آن کارت. هر دو از همین ستون‌ها. */
export function DataList<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  empty,
  actions,
  caption,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty: ReactNode;
  actions?: (row: T) => ReactNode;
  caption?: string;
}) {
  if (!rows.length) return <div className="adm-empty">{empty}</div>;
  const primary = columns.find((c) => c.primary) || columns[0];
  const rest = columns.filter((c) => c !== primary && !c.desktopOnly);
  return (
    <div className="adm-datalist">
      <table className="adm-table">
        {caption ? <caption className="adm-sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
            {actions ? (
              <th scope="col">
                <span className="adm-sr-only">عملیات</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={rowKey(r)}
              className={onRowClick ? "clickable" : undefined}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              /* با کیبورد هم باز شود: Tab تا ردیف، بعد Enter یا Space */
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onRowClick(r);
                      }
                    }
                  : undefined
              }
            >
              {columns.map((c) => (
                <td key={c.key}>{c.render(r)}</td>
              ))}
              {actions ? (
                <td className="adm-row-actions" onClick={(e) => e.stopPropagation()}>
                  {actions(r)}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="adm-cards">
        {rows.map((r) => (
          <li key={rowKey(r)} className="adm-card-row">
            {onRowClick ? (
              <button type="button" className="adm-card-main" onClick={() => onRowClick(r)}>
                <span className="adm-card-title">{primary.render(r)}</span>
                {rest.map((c) => (
                  <span key={c.key} className="adm-card-meta">
                    <span className="k">{c.label}</span>
                    <span className="v">{c.render(r)}</span>
                  </span>
                ))}
              </button>
            ) : (
              <div className="adm-card-main">
                <span className="adm-card-title">{primary.render(r)}</span>
                {rest.map((c) => (
                  <span key={c.key} className="adm-card-meta">
                    <span className="k">{c.label}</span>
                    <span className="v">{c.render(r)}</span>
                  </span>
                ))}
              </div>
            )}
            {actions ? <div className="adm-card-actions">{actions(r)}</div> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
