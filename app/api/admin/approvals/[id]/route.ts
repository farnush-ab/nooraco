import { actorOf, adminWrite, readJson } from "@/lib/admin/http";
import { decideChange } from "@/lib/admin/approvals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { decision: "approve" | "reject", note? } — خود decideChange در تاریخچه می‌نویسد */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return adminWrite("approvals", async (u) => ({ request: await decideChange(actorOf(u), params.id, await readJson(req)) }), null);
}
