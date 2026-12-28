import { adminRead } from "@/lib/admin/http";
import { abandonedCarts } from "@/lib/admin/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** سبدهای رهاشده با شماره‌ی مشتری — برای کسی که مشتری‌ها را می‌بیند */
export async function GET() {
  return adminRead("customers", async () => ({ carts: await abandonedCarts() }));
}
