"use client";

import { useState } from "react";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { Cart, cartKey, useCart } from "@/lib/cart";
import { buy, buyOutline, secondary } from "./styles";

export interface AddableProduct {
  id: string;
  sku: string;
  name: string;
  image: string;
  unitLabel: string;
  price: number | null;
  available: boolean;
  variants: { id: string; label: string; sku: string; price: number | null; available: boolean }[];
}

const fa = (n: number) => n.toLocaleString("fa-IR");

/** compact: دکمه‌ی کوچک کارت محصول (بدون انتخاب گونه و تعداد) */
export default function AddToCart({ product, compact = false }: { product: AddableProduct; compact?: boolean }) {
  const cart = useCart();
  const firstOk = product.variants.find((v) => v.available) || product.variants[0];
  const [variantId, setVariantId] = useState(firstOk?.id || "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const v = product.variants.find((x) => x.id === variantId);
  const price = v ? v.price ?? product.price : product.price;
  const available = product.available && (v ? v.available : true);
  const inCart = cart.find((l) => l.key === cartKey(product.id, v?.id || ""));

  if (!available) return <p className={`${compact ? "text-[11px]" : "text-sm"} text-ink-900/50`}>ناموجود</p>;
  if (price === null) {
    return (
      <a href="/#contact" className={compact ? `${secondary} w-full` : secondary}>
        قیمت روی تماس
      </a>
    );
  }

  const add = () => {
    Cart.add(
      { productId: product.id, variantId: v?.id || "", name: v ? `${product.name} — ${v.label}` : product.name, sku: v?.sku || product.sku, image: product.image, unitLabel: product.unitLabel, price },
      compact ? 1 : qty
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  };

  if (compact) {
    if (product.variants.length) {
      return (
        <a href={`/product/${product.id}`} className={`${secondary} w-full`}>
          انتخاب اندازه
        </a>
      );
    }
    return (
      <button type="button" onClick={add} className={`${buyOutline} w-full`} aria-label={`افزودن ${product.name} به سبد`}>
        {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
        {added ? "افزوده شد" : inCart ? `در سبد (${fa(inCart.qty)})` : "افزودن"}
      </button>
    );
  }

  return (
    <div className="space-y-4">
      {product.variants.length ? (
        <fieldset>
          <legend className="text-xs text-ink-900/60">انتخاب</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {product.variants.map((x) => (
              <button
                key={x.id}
                type="button"
                disabled={!x.available}
                aria-pressed={x.id === variantId}
                onClick={() => setVariantId(x.id)}
                className={`min-h-11 rounded-full border px-4 text-sm transition-colors disabled:opacity-35 ${x.id === variantId ? "border-ink-900 bg-ink-900 text-ink-100" : "border-ink-900/20 text-ink-900 hover:border-ink-900"}`}
              >
                {x.label}
                {!x.available ? " (ناموجود)" : ""}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 items-center rounded-full border border-ink-900/20" role="group" aria-label="تعداد">
          <button type="button" className="grid h-12 w-12 place-items-center" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="یکی کمتر">
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-10 text-center text-sm" aria-live="polite">
            {fa(qty)}
          </span>
          <button type="button" className="grid h-12 w-12 place-items-center" onClick={() => setQty((q) => Math.min(999, q + 1))} aria-label="یکی بیشتر">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <button type="button" onClick={add} className={`${buy} flex-1 sm:flex-none`}>
          {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
          {added ? "به سبد افزوده شد" : "افزودن به سبد"}
        </button>
      </div>
      {inCart ? (
        <p className="text-xs text-ink-900/60">
          {fa(inCart.qty)} عدد در سبد شماست —{" "}
          <a href="/cart" className="hover-line text-ink-900">
            دیدن سبد
          </a>
        </p>
      ) : null}
    </div>
  );
}
