import { cancelOrderByCustomer } from "@/lib/sales/orders";
import { customerRoute } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

export function POST(_req: Request, { params }: { params: { no: string } }) {
  return customerRoute(async (c) => ({ order: await cancelOrderByCustomer(params.no, c) }));
}
