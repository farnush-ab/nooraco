import { adminWrite, readJson } from "@/lib/admin/http";
import { renameMachineBrand } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";

/** تغییر نام برند چرخ؛ برند تازه از فرم مدل ساخته می‌شود و با آخرین مدلش حذف می‌شود */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return adminWrite(
    "machines",
    async () => ({ machineBrand: await renameMachineBrand(params.id, ((await readJson(req)) as { name?: unknown })?.name) }),
    "تغییر نام برند چرخ",
    params.id
  );
}
