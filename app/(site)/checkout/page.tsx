import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SiteShell from "@/components/site/SiteShell";
import CheckoutForm from "@/components/site/CheckoutForm";
import { pageTitle } from "@/components/site/styles";
import { getStoreSettings } from "@/lib/catalog-server";
import { activeGateway } from "@/lib/gateway";
import { currentCustomer } from "@/lib/site-session";
import { User } from "@/models/User";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تسویه | نوراکو" };

export default async function CheckoutPage() {
  const me = await currentCustomer();
  if (!me) redirect("/login?callbackUrl=%2Fcheckout");
  const [settings, user] = await Promise.all([getStoreSettings(), User.findById(me.id).select("addresses walletBalance name").lean()]);
  return (
    <SiteShell>
      <div className="mx-auto max-w-[1180px] container-x">
        <h1 className={`${pageTitle} mb-6`}>تسویه</h1>
        <CheckoutForm
          name={user?.name || ""}
          phone={me.phone}
          addresses={(user?.addresses || []).map((a) => ({ id: a.id, label: a.label || "", province: a.province, city: a.city, address: a.address, postalCode: a.postalCode, recipientName: a.recipientName, recipientPhone: a.recipientPhone }))}
          walletBalance={settings.wallet.enabled ? user?.walletBalance || 0 : 0}
          onlinePay={settings.features.onlinePay && activeGateway() !== null}
          maintenance={settings.features.maintenance}
          vpnNotice={settings.features.vpnNotice}
          methods={settings.shipping.methods.filter((m) => m.enabled)}
        />
      </div>
    </SiteShell>
  );
}
