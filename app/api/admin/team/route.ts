import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { addMember, listTeam } from "@/lib/admin/team";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("team", async () => ({ team: await listTeam() }));
}

export async function POST(req: Request) {
  return adminWrite("team", async (user) => ({ member: await addMember(user, await readJson(req)) }), (r) => `افزودن «${(r as { member: { name: string; phone: string } }).member.name}» به تیم`);
}
