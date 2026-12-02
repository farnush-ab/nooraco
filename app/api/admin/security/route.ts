import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { recentOtpLog, saveOtpLimits, setBlockedPhones } from "@/lib/admin/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("security", async () => ({ log: await recentOtpLog(80) }));
}

/** بدنه: { otp? , blockedPhones? } */
export async function PATCH(req: Request) {
  return adminWrite("security", async () => {
    const body = ((await readJson(req)) || {}) as { otp?: unknown; blockedPhones?: unknown };
    return {
      ...(body.otp !== undefined ? { otp: await saveOtpLimits(body.otp) } : {}),
      ...(body.blockedPhones !== undefined ? { blockedPhones: await setBlockedPhones(body.blockedPhones) } : {}),
    };
  });
}
