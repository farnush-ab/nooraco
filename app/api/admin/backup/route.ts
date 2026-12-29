import { adminRead, adminWrite } from "@/lib/admin/http";
import { listBackups, runBackup } from "@/lib/admin/backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  return adminRead("backup", async () => listBackups());
}

/** پشتیبان‌گیری همین حالا (همراه با آزمون بازیابی) */
export async function POST() {
  return adminWrite(
    "backup",
    async (u) => runBackup(u, "manual"),
    (r) => {
      const res = r as Awaited<ReturnType<typeof runBackup>>;
      return `پشتیبان‌گیری دستی ${res.file.name} — آزمون بازیابی ${res.test.ok ? "موفق" : "ناموفق"}`;
    }
  );
}
