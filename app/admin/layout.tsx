import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/session";
import { AdminError, staffFromSession } from "@/lib/admin-auth";
import { AuthProvider } from "@/components/AuthProvider";
import "./admin.css";

export const metadata: Metadata = {
  title: "پنل مدیریت | نوراکو",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAuthSession();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fadmin");
  try {
    await staffFromSession(session);
  } catch (err) {
    if (err instanceof AdminError && err.status === 401) redirect("/login?callbackUrl=%2Fadmin");
    if (err instanceof AdminError) redirect("/");
    throw err;
  }
  return <AuthProvider>{children}</AuthProvider>;
}
