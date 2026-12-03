/* داده‌ی صفحه‌ی حساب مشتری (Server Component) */
import { listOrdersForUser } from "@/lib/sales/orders";
import { getProfile } from "@/lib/sales/profile";
import { listPartRequestsForUser } from "@/lib/sales/requests";
import { getWalletSummary } from "@/lib/sales/wallet-server";
import type { Customer } from "@/lib/sales/http";
import type { SiteCustomer } from "./site-session";

export async function accountData(me: SiteCustomer) {
  const c = { id: me.id, phone: me.phone, name: me.name } as unknown as Customer;
  const [profile, orders, wallet, requests] = await Promise.all([getProfile(c), listOrdersForUser(me.id), getWalletSummary(me.id), listPartRequestsForUser(c)]);
  return { profile, orders: orders.slice(0, 30), wallet: { ...wallet, txns: wallet.txns.slice(0, 15) }, requests };
}

export type AccountData = Awaited<ReturnType<typeof accountData>>;
