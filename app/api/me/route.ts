import { getProfile, updateProfile } from "@/lib/sales/profile";
import { customerRoute, readJson } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

export function GET() {
  return customerRoute(async (c) => ({ profile: await getProfile(c) }));
}

/** { name } */
export function PATCH(req: Request) {
  return customerRoute(async (c) => ({ profile: await updateProfile(c, await readJson(req)) }));
}
