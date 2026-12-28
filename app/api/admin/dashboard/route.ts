import { adminRead } from "@/lib/admin/http";
import { dashboardAlertsV3, dashboardMetrics } from "@/lib/admin/metrics";
import { canSeeCost } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?range=today|yesterday|7d|month|lastMonth|30d|90d|custom&from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: Request) {
  return adminRead("dashboard", async (u) => {
    const p = new URL(req.url).searchParams;
    const viewer = { seeCost: canSeeCost(u.role) };
    const range = p.get("range") || "month";
    const [metrics, alerts, todayAll] = await Promise.all([
      dashboardMetrics({ range, from: p.get("from") || "", to: p.get("to") || "" }, viewer),
      dashboardAlertsV3(),
      range === "today" ? null : dashboardMetrics({ range: "today" }, viewer),
    ]);
    const t = todayAll || metrics;
    /* نوار «امروز» همیشه هست، هر بازه‌ای که انتخاب شده باشد */
    const today = { net: t.current.net, orders: t.current.orders, change: t.change.net, prevLabel: t.range.prevLabel, payments: t.payments, label: t.range.label };
    return { metrics, alerts, today };
  });
}
