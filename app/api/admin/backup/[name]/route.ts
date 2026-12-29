import { NextResponse } from "next/server";
import { adminErrorResponse, requireCan, requireStaff } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import { adminWrite, readJson } from "@/lib/admin/http";
import { readBackup, restoreBackup, testBackup } from "@/lib/admin/backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Ctx = { params: { name: string } };

/** دانلود فایل پشتیبان (فقط مدیر) */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const user = await requireStaff();
    requireCan(user, "backup");
    const buf = await readBackup(params.name);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${params.name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return adminErrorResponse(err);
  }
}

/** {action: "test"} آزمون بازیابی؛ {action: "restore", confirm: "بازیابی"} بازیابی واقعی */
export async function POST(req: Request, { params }: Ctx) {
  const body = (await readJson(req)) as { action?: string; confirm?: string };
  if (body.action === "test") {
    return adminWrite("backup", async (u) => ({ test: await testBackup(u, params.name) }), (r) => `آزمون بازیابی ${params.name}: ${(r as { test: { ok: boolean } }).test.ok ? "موفق" : "ناموفق"}`, params.name);
  }
  if (body.action === "restore") {
    return adminWrite("backup", async (u) => restoreBackup(u, params.name, String(body.confirm || "")), `بازیابی از پشتیبان ${params.name}`, params.name);
  }
  return adminErrorResponse(new AdminError("کار نامعتبر", 400));
}
