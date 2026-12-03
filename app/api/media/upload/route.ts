import { AdminError } from "@/lib/admin-error";
import { uploadCustomerMedia } from "@/lib/sales/requests";
import { customerRoute } from "@/lib/sales/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** آپلود عکس مشتری (فقط «درخواست قطعه»): فرم با kind و file */
export function POST(req: Request) {
  return customerRoute(async (c) => {
    const form = await req.formData().catch(() => null);
    if (!form) throw new AdminError("درخواست نامعتبر است", 400);
    return { url: await uploadCustomerMedia(c, form.get("kind"), form.get("file")) };
  });
}
