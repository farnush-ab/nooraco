import { stockState, type Product } from "@/lib/catalog-types";
import AddToCart from "./AddToCart";
import PriceTag from "./PriceTag";
import ProductThumb from "./ProductThumb";

/** کارت محصول فروشگاه — همان ظاهر کارت‌های «منتخب امسال» لندینگ */
export default function ProductCard({ p, brandName, icon, wholesalePercent }: { p: Product; brandName: string; icon: string; wholesalePercent: number }) {
  const shownPrice = p.price ?? p.variants.find((v) => v.price !== null)?.price ?? null;
  /* موجودی شمرده‌شده‌ی صفر هم ناموجود است، نه فقط تیک «قابل فروش» */
  const available = stockState(p) !== "out";
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-line">
      <a href={`/product/${p.id}`} className="flex flex-1 flex-col" aria-label={p.name}>
        <div className="flex items-start justify-between p-4">
          <span className="kicker">{brandName || "—"}</span>
          {p.badge ? <span className="text-xs text-wine">{p.badge}</span> : null}
        </div>
        <div className="relative aspect-square px-6">
          <ProductThumb src={p.images[0]} alt="" icon={icon} className={available ? "" : "opacity-40 grayscale"} />
        </div>
        <div className="flex flex-1 flex-col border-t border-line p-4">
          <h3 className="min-h-[3rem] text-sm leading-6 text-ink-900">{p.name}</h3>
          <p className="mt-1 text-[11px] text-ink-900/50" dir="ltr" style={{ textAlign: "right" }}>
            {p.sku}
          </p>
          <div className="mt-3">
            {available ? <PriceTag price={shownPrice} oldPrice={p.oldPrice} wholesalePercent={wholesalePercent} /> : <span className="text-sm text-ink-900/50">ناموجود</span>}
          </div>
        </div>
      </a>
      <div className="p-4 pt-0">
        <AddToCart compact product={{ id: p.id, sku: p.sku, name: p.name, image: p.images[0] || "", unitLabel: p.unitLabel, price: p.price, available, variants: p.variants }} />
      </div>
    </article>
  );
}
