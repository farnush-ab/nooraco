import { adminWrite, readJson } from "@/lib/admin/http";
import { partRequestAction } from "@/lib/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { no: string } }) {
  return adminWrite("part-requests", async (u) => ({ request: await partRequestAction(params.no, await readJson(req), { phone: u.phone, name: u.name }) }), (r) => `درخواست قطعه ← ${(r as { request: { statusLabel?: string; status: string } }).request.statusLabel || (r as { request: { status: string } }).request.status}`, params.no);
}
