"use client";

import { useEffect, useRef, useState } from "react";
import type { CartQuote } from "@/lib/sales/quote";
import { quoteLines, type CartEntry } from "@/lib/cart";

/** مبلغ زنده‌ی سبد از سرور؛ با هر تغییر سبد/گزینه دوباره (پاسخ کهنه نادیده گرفته می‌شود) */
export function useQuote(lines: CartEntry[], opts: { couponCode?: string; province?: string; shippingMethod?: string } = {}) {
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const body = JSON.stringify({ lines: quoteLines(lines), ...opts });

  useEffect(() => {
    if (!lines.length) {
      setQuote(null);
      return;
    }
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/cart/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        const data = await res.json();
        if (my !== seq.current) return;
        if (!res.ok) throw new Error(data.error || "محاسبه‌ی سبد انجام نشد");
        setQuote(data);
        setError("");
      } catch (err) {
        if (my === seq.current) setError(err instanceof Error ? err.message : "ارتباط با سرور برقرار نشد");
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body]);

  return { quote, error, loading };
}
