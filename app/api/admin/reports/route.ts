import { adminRead } from "@/lib/admin/http";
import { salesReport } from "@/lib/admin/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("reports", async () => salesReport());
}
