import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { getPartRequest, partRequestAction, type AdminPartRequest } from "@/lib/admin/part-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { no: string } }) {
  return adminRead("part-requests", async () => ({ request: await getPartRequest(params.no) }));
}

export async function PATCH(req: Request, { params }: { params: { no: string } }) {
  const body = await readJson(req);
  const action = String((body as { action?: unknown })?.action ?? "");
  return adminWrite(
    "part-requests",
    async (u) => ({ request: await partRequestAction(params.no, body, { phone: u.phone, name: u.name, role: u.role }) }),
    (r) => {
      const req = (r as { request: AdminPartRequest }).request;
      if (action === "assign") return `درخواست ${req.no}: مسئول ${req.assignee.name || "ندارد"}`;
      if (action === "note") return `درخواست ${req.no}: یادداشت`;
      return `درخواست ${req.no} ← ${req.staffLabel}`;
    },
    params.no
  );
}
