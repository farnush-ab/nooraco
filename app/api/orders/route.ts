import { createOrder, listOrdersForUser, type CreateOrderInput } from "@/lib/sales/orders";
import { customerRoute, readJson } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

/** ثبت سفارش. مبلغ‌ها را سرور حساب می‌کند؛ هر مبلغی در بدنه نادیده گرفته می‌شود. */
export function POST(req: Request) {
  return customerRoute(async (c) => ({ order: await createOrder((await readJson(req)) as CreateOrderInput, c) }));
}

/** سفارش‌های من */
export function GET() {
  return customerRoute(async (c) => ({ orders: await listOrdersForUser(c.id) }));
}
