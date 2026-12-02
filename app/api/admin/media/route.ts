import { NextResponse } from "next/server";
import { adminErrorResponse, requireCan, requireStaff } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import { MEDIA_KIND_ACTION, isMediaKind } from "@/lib/media";
import { saveMedia } from "@/lib/media-server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireStaff();
    const form = await req.formData().catch(() => null);
    const kind = form?.get("kind");
    const file = form?.get("file");
    if (!isMediaKind(kind)) throw new AdminError("نوع عکس نامعتبر است", 400);
    requireCan(user, MEDIA_KIND_ACTION[kind]);
    if (!(file instanceof File)) throw new AdminError("فایلی انتخاب نشده است", 400);
    return NextResponse.json({ url: await saveMedia(kind, file) });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
