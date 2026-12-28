import { customerRoute, readJson } from "@/lib/sales/http";
import { listSavedLists, saveList } from "@/lib/sales/b2b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return customerRoute(async (c) => ({ lists: await listSavedLists(c) }));
}

/** { name, lines } — نام تکراری همان فهرست را به‌روز می‌کند */
export function POST(req: Request) {
  return customerRoute(async (c) => ({ list: await saveList(c, await readJson(req)) }));
}
