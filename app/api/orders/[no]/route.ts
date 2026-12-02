import { findOrderForViewer } from "@/lib/sales/orders";
import { publicRoute } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

/** صاحب سفارش با نشست، یا هر کسی با لینک پیامک (?t=viewToken) */
export function GET(req: Request, { params }: { params: { no: string } }) {
  const token = new URL(req.url).searchParams.get("t");
  return publicRoute(async (c) => ({ order: await findOrderForViewer(params.no, { user: c, token }) }));
}
