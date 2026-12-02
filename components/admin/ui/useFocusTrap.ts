"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * تا وقتی active است: Tab/Shift+Tab داخل ref می‌چرخد، Esc → onEscape، صفحه‌ی پشت اسکرول نمی‌خورد.
 * با غیرفعال‌شدن، فوکوس به عنصری برمی‌گردد که قبل از باز شدن فوکوس داشت.
 */
export function useFocusTrap(active: boolean, ref: RefObject<HTMLElement>, onEscape: () => void): void {
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const items = () => Array.from(root?.querySelectorAll<HTMLElement>(FOCUSABLE) || []).filter((el) => el.offsetParent !== null);
    if (root && !root.contains(document.activeElement)) (items()[0] || root).focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onEscape();
        return;
      }
      if (e.key !== "Tab" || !root) return;
      const list = items();
      if (!list.length) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const current = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (current === first || !root.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !root.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
    // onEscape عمداً در وابستگی‌ها نیست تا با هر رندر دوباره نصب نشود
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ref]);
}
