"use client";

import type { ReactNode } from "react";

/** برچسب + کنترل + راهنما/خطا. کنترل را خودت با id برابر htmlFor بساز. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`adm-field${error ? " has-error" : ""} ${className}`.trim()}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? (
        <p className="adm-field-error" role="alert" id={`${htmlFor}-error`}>
          {error}
        </p>
      ) : hint ? (
        <p className="adm-field-hint">{hint}</p>
      ) : null}
    </div>
  );
}
