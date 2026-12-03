import { adminRead } from "@/lib/admin/http";
import { insightsOverview } from "@/lib/admin/insights";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("insights", async () => insightsOverview());
}
