import { NextResponse } from "next/server";
import { adminErrorResponse, requireStaff } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import { logActivity } from "@/lib/admin/audit";
import { actorOf } from "@/lib/admin/http";
import { CSV_MAX_BYTES, importProductsFile } from "@/lib/admin/products-csv";
import { canMutate } from "@/lib/roles";

export const runtime = "nodejs";

/** ورود اکسل/CSV؛ اجازه‌ی هر ستون جداگانه در خودِ ورود سنجیده می‌شود (مشخصات، انبار، قیمت) */
export async function POST(req: Request) {
  try {
    const user = await requireStaff();
    if (!(["products", "inventory", "products.price"] as const).some((a) => canMutate(user.role, a))) throw new AdminError("اجازه‌ی این کار را ندارید", 403);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new AdminError("فایلی انتخاب نشده است", 400);
    if (file.size > CSV_MAX_BYTES) throw new AdminError("حجم فایل حداکثر ۱۵ مگابایت است", 400);
    const result = await importProductsFile(Buffer.from(await file.arrayBuffer()), file.name, actorOf(user));
    if (!result.errors.length) {
      const fa = (n: number) => n.toLocaleString("fa-IR");
      const pending = result.pendingPrices ? `، ${fa(result.pendingPrices)} تغییر قیمت در صف تأیید` : "";
      await logActivity({ phone: user.phone, name: user.name, role: user.role }, "products", `ورود اکسل محصولات: ${fa(result.created)} تازه، ${fa(result.updated)} به‌روز${pending}`, file.name);
    }
    return NextResponse.json(result, { status: result.errors.length ? 400 : 200 });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
