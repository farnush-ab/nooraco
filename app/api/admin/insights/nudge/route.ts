import { adminWrite, readJson } from "@/lib/admin/http";
import { sendWinback } from "@/lib/admin/insights";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { phone, percent, days } → کد شخصی + پیامک بازگشت */
export async function POST(req: Request) {
  return adminWrite("insights", async () => ({ coupon: await sendWinback((await readJson(req)) as Record<string, unknown>) }), "ارسال کد بازگشت به مشتری");
}
