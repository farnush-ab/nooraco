"use client";

/* ریختن ردیف‌های آماده (سفارش سریع، خرید دوباره، فهرست ذخیره‌شده) در سبد مرورگر */
import { Cart } from "@/lib/cart";
import type { CartReadyLine } from "@/lib/sales/b2b";

export interface FillResult {
  added: number;
  skipped: CartReadyLine[];
}

export function fillCart(lines: CartReadyLine[]): FillResult {
  const skipped: CartReadyLine[] = [];
  let added = 0;
  for (const l of lines) {
    if (l.problem) {
      skipped.push(l);
      continue;
    }
    const qty = l.sellable !== null ? Math.min(l.qty, l.sellable) : l.qty;
    Cart.add({ productId: l.productId, variantId: l.variantId, name: l.name, sku: l.sku, image: l.image, unitLabel: l.unitLabel, price: l.price }, qty);
    added++;
  }
  return { added, skipped };
}

export async function postJson<T>(url: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((data as { error?: string }).error || "انجام نشد"), { status: res.status });
  return data as T;
}

/** ردیف‌های شناخته‌شده → سبد؛ خطای شبکه به پیام فارسی */
export async function addLinesToCart(lines: { productId: string; variantId?: string; qty: number }[]): Promise<FillResult & { missing: number }> {
  const r = await postJson<{ lines: CartReadyLine[]; missing: number }>("/api/cart/lines", { lines });
  return { ...fillCart(r.lines), missing: r.missing };
}

/** پیام کوتاه برای نتیجه‌ی افزودن */
export function fillMessage(r: FillResult & { missing?: number }): string {
  const parts: string[] = [];
  if (r.added) parts.push(`${r.added.toLocaleString("fa-IR")} کالا به سبد اضافه شد`);
  const out = r.skipped.filter((s) => s.problem === "unavailable").length + (r.missing || 0);
  const size = r.skipped.filter((s) => s.problem === "needsVariant").length;
  if (out) parts.push(`${out.toLocaleString("fa-IR")} کالا ناموجود است`);
  if (size) parts.push(`${size.toLocaleString("fa-IR")} کالا اندازه می‌خواهد`);
  return parts.join("؛ ") || "چیزی اضافه نشد";
}
