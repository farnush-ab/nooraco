import { adminRead } from "@/lib/admin/http";
import { listChangeRequests } from "@/lib/admin/approvals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?status=pending|approved|rejected|all */
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("status");
  const status = s === "approved" || s === "rejected" || s === "all" ? s : "pending";
  return adminRead("approvals", async () => ({ requests: await listChangeRequests(status) }));
}
