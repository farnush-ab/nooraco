"use client";

import { useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "./useFocusTrap";

/** فرم/جزئیات: زیر ۷۶۸px تمام‌صفحه با هدر و فوتر چسبان؛ بالای آن پنل وسط. */
export function Sheet({
  open,
  title,
  onClose,
  footer,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(open, ref, onClose);
  if (!open) return null;
  return (
    <div className="adm-sheet-layer">
      <div className="adm-sheet-backdrop" onClick={onClose} aria-hidden />
      <div ref={ref} className={`adm-sheet${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="adm-sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="adm-sheet-close" onClick={onClose} aria-label="بستن">
            <X aria-hidden />
          </button>
        </header>
        <div className="adm-sheet-body">{children}</div>
        {footer ? <footer className="adm-sheet-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}
