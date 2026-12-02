import { NextResponse } from "next/server";
import { adminErrorResponse, requireCan, requireStaff } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import { CSV_MAX_BYTES, importProductsCsv } from "@/lib/admin/products-csv";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireStaff();
    requireCan(user, "products");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new AdminError("فایلی انتخاب نشده است", 400);
    if (file.size > CSV_MAX_BYTES) throw new AdminError("حجم فایل حداکثر ۵ مگابایت است", 400);
    const result = await importProductsCsv(await file.text());
    return NextResponse.json(result, { status: result.errors.length ? 400 : 200 });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
