import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import SiteShell from "@/components/site/SiteShell";
import OrderView from "@/components/site/OrderView";
import { findOrderForViewer } from "@/lib/sales/orders";
import { currentCustomer } from "@/lib/site-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "سفارش | نوراکو" };

export default async function OrderPage({ params, searchParams }: { params: { no: string }; searchParams: Record<string, string | undefined> }) {
  const me = await currentCustomer();
  const token = searchParams.t || null;
  let order;
  try {
    order = await findOrderForViewer(params.no, { user: me, token });
  } catch {
    /* صاحب سفارش که وارد نشده: اول ورود */
    if (!me && !token) redirect(`/login?callbackUrl=${encodeURIComponent(`/account/orders/${params.no}`)}`);
    notFound();
  }
  return (
    <SiteShell>
      <OrderView order={order} owner={!!me && !!order.viewToken} token={token || ""} pay={searchParams.pay || ""} placed={searchParams.placed === "1"} />
    </SiteShell>
  );
}
