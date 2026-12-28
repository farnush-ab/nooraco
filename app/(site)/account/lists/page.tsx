import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SiteShell from "@/components/site/SiteShell";
import BuyAgain from "@/components/site/BuyAgain";
import { pageTitle } from "@/components/site/styles";
import { hydrateLines, listSavedLists, purchasedItems } from "@/lib/sales/b2b";
import { currentCustomer } from "@/lib/site-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "خرید دوباره | نوراکو", robots: { index: false } };

export default async function BuyAgainPage() {
  const me = await currentCustomer();
  if (!me) redirect("/login?callbackUrl=%2Faccount%2Flists");
  const [lists, items] = await Promise.all([listSavedLists(me), purchasedItems(me.id)]);
  const hydrated = await Promise.all(lists.map(async (l) => ({ ...l, ready: (await hydrateLines(l.lines)).lines })));
  const current = await hydrateLines(items.map((i) => ({ productId: i.productId, variantId: i.variantId, qty: i.lastQty })));
  /* وضعیت امروز هر کالا (موجود/ناموجود، قیمت) کنار سابقه */
  const now = new Map(current.lines.map((l) => [`${l.productId}~${l.variantId}`, l]));
  return (
    <SiteShell>
      <div className="mx-auto max-w-[1000px] container-x">
        <a href="/account" className="text-xs text-ink-900/60 hover-line">
          ← حساب من
        </a>
        <h1 className={`${pageTitle} mt-3`}>خرید دوباره</h1>
        <p className="mb-6 mt-2 text-sm leading-7 text-ink-900/70">فهرست‌های ذخیره‌شده و کالاهایی که قبلاً خریده‌اید، با یک لمس دوباره در سبد.</p>
        <BuyAgain lists={hydrated} items={items.map((i) => ({ ...i, now: now.get(`${i.productId}~${i.variantId}`) || null }))} />
      </div>
    </SiteShell>
  );
}
