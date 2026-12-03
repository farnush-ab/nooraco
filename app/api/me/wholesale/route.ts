import { requestWholesale } from "@/lib/sales/requests";
import { getProfile } from "@/lib/sales/profile";
import { customerRoute, readJson } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

/** درخواست حساب عمده: { shopName, city, note } */
export function POST(req: Request) {
  return customerRoute(async (c) => {
    await requestWholesale(c, await readJson(req));
    return { profile: await getProfile(c) };
  });
}
