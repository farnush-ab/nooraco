import { NextResponse } from "next/server";
import { readMedia } from "@/lib/media-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { kind: string; file: string } }) {
  const media = await readMedia(params.kind, params.file);
  if (!media) return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
  return new NextResponse(new Uint8Array(media.body), {
    headers: {
      "Content-Type": media.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
      /* PDFِ آپلودی هیچ اسکریپتی روی دامنه‌ی سایت اجرا نکند */
      ...(media.type === "application/pdf" ? { "Content-Security-Policy": "sandbox" } : {}),
    },
  });
}
