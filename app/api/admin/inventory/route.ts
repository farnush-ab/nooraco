import { adminRead } from "@/lib/admin/http";
import { listInventory } from "@/lib/admin/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  return adminRead("inventory", () =>
    listInventory({ view: sp.get("view") || "", q: sp.get("q") || "", days: Number(sp.get("days")) || undefined, page: Number(sp.get("page")) || 1 })
  );
}
