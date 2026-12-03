import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SiteShell from "@/components/site/SiteShell";
import AccountView from "@/components/site/AccountView";
import { AuthProvider } from "@/components/AuthProvider";
import { accountData } from "@/lib/site-account";
import { currentCustomer } from "@/lib/site-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "حساب من | نوراکو" };

export default async function AccountPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const me = await currentCustomer();
  if (!me) redirect("/login?callbackUrl=%2Faccount");
  const data = await accountData(me);
  return (
    <SiteShell>
      <AuthProvider>
        <AccountView data={data} walletResult={searchParams.wallet || ""} />
      </AuthProvider>
    </SiteShell>
  );
}
