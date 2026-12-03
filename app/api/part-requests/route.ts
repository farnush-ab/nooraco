import { createPartRequest, listPartRequestsForUser } from "@/lib/sales/requests";
import { customerRoute, readJson } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

export function GET() {
  return customerRoute(async (c) => ({ requests: await listPartRequestsForUser(c) }));
}

/** { machine, description, images } */
export function POST(req: Request) {
  return customerRoute(async (c) => ({ request: await createPartRequest(c, await readJson(req)) }));
}
