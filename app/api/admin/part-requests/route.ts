import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { createStaffPartRequest, listPartRequests, type AdminPartRequest } from "@/lib/admin/part-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?status=open|all|<status>&q=&mine=1&page= */
export async function GET(req: Request) {
  return adminRead("part-requests", async (u) => {
    const p = new URL(req.url).searchParams;
    return listPartRequests({ status: p.get("status") || "open", q: p.get("q") || "", mine: p.get("mine") === "1" ? u.phone : "", page: Number(p.get("page")) || 1 });
  });
}

/** درخواستی که از واتساپ، تلفن یا حضوری رسیده */
export async function POST(req: Request) {
  return adminWrite(
    "part-requests",
    async (u) => ({ request: await createStaffPartRequest({ phone: u.phone, name: u.name, role: u.role }, await readJson(req)) }),
    (r) => `ثبت درخواست قطعه ${(r as { request: AdminPartRequest }).request.no}`
  );
}
