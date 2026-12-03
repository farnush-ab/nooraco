import { getWalletSummary } from "@/lib/sales/wallet-server";
import { customerRoute } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

export function GET() {
  return customerRoute(async (c) => ({ wallet: await getWalletSummary(c.id) }));
}
