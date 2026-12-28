"use client";

/* سبد خرید — در localStorage، با useSyncExternalStore تا نشان سبد، کارت محصول و صفحه‌ی سبد همگام باشند.
   ۶۰۰۰ کالا در مرورگر نیست: هر ردیف یک کپی نمایشی (نام، عکس، قیمت آخرین بار) دارد و مبلغ واقعی همیشه
   از POST /api/cart/quote می‌آید. در حین رندر فقط از useCart() بخوان (سرور همیشه سبد خالی می‌بیند). */
import { useSyncExternalStore } from "react";

const KEY = "nooraco_cart";
const MAX_QTY = 999;

export interface CartEntry {
  /** productId~variantId */
  key: string;
  productId: string;
  variantId: string;
  qty: number;
  name: string;
  sku: string;
  image: string;
  unitLabel: string;
  /** قیمت لحظه‌ی افزودن (فقط نمایش؛ مبلغ واقعی از quote) */
  price: number | null;
}

const EMPTY: CartEntry[] = [];
let cache: CartEntry[] | null = null;
const listeners = new Set<() => void>();

function read(): CartEntry[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.productId === "string" && Number.isInteger(x.qty) && x.qty > 0) : [];
  } catch {
    return [];
  }
}

function snapshot(): CartEntry[] {
  if (cache === null) cache = read();
  return cache;
}

/* نسخه‌ای از سبد برای حساب مشتری (سبد رهاشده)؛ با تأخیر تا هر کلیک یک درخواست نباشد. مهمان: سرور نادیده می‌گیرد. */
let syncTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSync(lines: CartEntry[]) {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void fetch("/api/cart/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: quoteLines(lines) }),
      keepalive: true,
    }).catch(() => undefined);
  }, 1500);
}

function write(next: CartEntry[]) {
  cache = next;
  scheduleSync(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* حالت خصوصی/پر: سبد فقط در همین صفحه می‌ماند */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = read();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart(): CartEntry[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

export const cartKey = (productId: string, variantId = "") => `${productId}~${variantId}`;
export const cartCount = (lines: CartEntry[]) => lines.length;
export const quoteLines = (lines: CartEntry[]) => lines.map((l) => ({ productId: l.productId, variantId: l.variantId || undefined, qty: l.qty }));

const clampQty = (n: number) => Math.min(MAX_QTY, Math.max(0, Math.floor(n)));

export const Cart = {
  add(item: Omit<CartEntry, "key" | "qty">, qty = 1) {
    const key = cartKey(item.productId, item.variantId);
    const cur = snapshot();
    const found = cur.find((l) => l.key === key);
    write(
      found
        ? cur.map((l) => (l.key === key ? { ...l, ...item, key, qty: clampQty(l.qty + qty) || 1 } : l))
        : [...cur, { ...item, key, qty: clampQty(qty) || 1 }]
    );
  },
  set(key: string, qty: number) {
    const q = clampQty(qty);
    write(q ? snapshot().map((l) => (l.key === key ? { ...l, qty: q } : l)) : snapshot().filter((l) => l.key !== key));
  },
  remove(key: string) {
    write(snapshot().filter((l) => l.key !== key));
  },
  clear() {
    write([]);
  },
};
