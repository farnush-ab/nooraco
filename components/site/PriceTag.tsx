import { wholesalePrice } from "@/lib/site-session";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** قیمت با «قیمت قبل» خط‌خورده؛ برای مشتری عمده قیمت پس از تخفیف خودش */
export default function PriceTag({ price, oldPrice, wholesalePercent = 0, large = false }: { price: number | null; oldPrice?: number | null; wholesalePercent?: number; large?: boolean }) {
  if (price === null) return <span className={`${large ? "text-lg" : "text-sm"} text-ink-900/70`}>قیمت روی تماس</span>;
  const final = wholesalePrice(price, wholesalePercent);
  const struck = final < price ? price : oldPrice && oldPrice > price ? oldPrice : null;
  return (
    <span className="flex flex-col">
      {struck ? <span className="text-[11px] text-ink-900/40 line-through">{fa(struck)} تومان</span> : null}
      <span className={`serif ${large ? "text-3xl" : "text-lg"} text-ink-900`}>
        {fa(final)} <span className="text-[10px] text-ink-900/50">تومان</span>
      </span>
      {final < price ? <span className="text-[10px] text-ink-800">قیمت عمده‌ی شما ({fa(wholesalePercent)}٪)</span> : null}
    </span>
  );
}
