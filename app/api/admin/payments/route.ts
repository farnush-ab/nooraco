import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { listPayments, recheckPayment } from "@/lib/admin/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("payments", async () => ({ payments: await listPayments() }));
}

/** { kind: "order" | "topup", ref } → بررسی دوباره از درگاه */
export async function POST(req: Request) {
  return adminWrite("payments", async () => recheckPayment(await readJson(req)), "بررسی دوباره‌ی پرداخت از درگاه");
}
