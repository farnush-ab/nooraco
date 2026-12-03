import { adminRead } from "@/lib/admin/http";
import { listCustomers } from "@/lib/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return adminRead("customers", async () => {
    const p = new URL(req.url).searchParams;
    return listCustomers({ q: p.get("q") || "", filter: p.get("filter") || "all", page: Number(p.get("page")) || 1 });
  });
}
