import { adminRead } from "@/lib/admin/http";
import { labelItems } from "@/lib/admin/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** برچسب چاپی: هر کسی که محصولات را می‌بیند */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",");
  return adminRead("products", async () => ({ items: await labelItems(ids) }));
}
