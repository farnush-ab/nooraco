import { customerRoute } from "@/lib/sales/http";
import { deleteList } from "@/lib/sales/b2b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function DELETE(_req: Request, { params }: { params: { id: string } }) {
  return customerRoute(async (c) => {
    await deleteList(c, params.id);
    return { ok: true };
  });
}
