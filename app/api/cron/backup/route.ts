import { NextResponse } from "next/server";
import { runBackup } from "@/lib/admin/backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** پشتیبان روزانه (Vercel Schedules، هدف path). فقط با CRON_SECRET اجرا می‌شود. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  try {
    const { file, test } = await runBackup(null, "daily");
    return NextResponse.json({ ok: test.ok, file: file.name, problems: test.problems });
  } catch (err) {
    console.error("[cron/backup]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
