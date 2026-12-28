import { adminWrite, readJson } from "@/lib/admin/http";
import { removeMember, updateMember } from "@/lib/admin/team";

export const runtime = "nodejs";
type Ctx = { params: { phone: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("team", async (user) => ({ member: await updateMember(user, decodeURIComponent(params.phone), await readJson(req)) }), "ویرایش نقش یا وضعیت عضو تیم", decodeURIComponent(params.phone));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("team", async (user) => {
    await removeMember(user, decodeURIComponent(params.phone));
    return { ok: true };
  }, "حذف عضو از تیم", decodeURIComponent(params.phone));
}
