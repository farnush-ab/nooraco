import type { Metadata } from "next";
import SiteShell from "@/components/site/SiteShell";
import CartView from "@/components/site/CartView";
import { pageTitle } from "@/components/site/styles";

export const metadata: Metadata = { title: "سبد خرید | نوراکو" };

export default function CartPage() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[1180px] container-x">
        <h1 className={`${pageTitle} mb-6`}>سبد خرید</h1>
        <CartView />
      </div>
    </SiteShell>
  );
}
