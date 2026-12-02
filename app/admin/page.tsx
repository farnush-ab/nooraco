"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { adminFetch } from "@/lib/admin-client";
import type { AdminState } from "@/lib/admin-state";
import type { AdminSection } from "@/lib/roles";
import { AdminShell } from "@/components/admin/AdminShell";
import { SECTIONS } from "@/components/admin/sections";

function AdminApp() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setState(await adminFetch<AdminState>("/api/admin/state"));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خواندن اطلاعات پنل انجام نشد");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!state) {
    return (
      <div className="adm-shell">
        <div className="adm-state" role={error ? "alert" : "status"}>
          {error || "در حال بارگذاری پنل…"}
        </div>
      </div>
    );
  }

  /* بخش فعال از ?s=؛ نامعتبر یا بی‌دسترسی → داشبورد */
  const wanted = params.get("s");
  const def = SECTIONS.find((s) => s.id === wanted && s.View && state.sections.includes(s.id)) || SECTIONS[0];
  const View = def.View;
  const navigate = (id: AdminSection) => {
    if (id !== def.id) router.push(`${pathname}?s=${id}`);
  };
  return (
    <AdminShell state={state} active={def.id} onNavigate={navigate}>
      {View ? <View state={state} reload={reload} /> : null}
    </AdminShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminApp />
    </Suspense>
  );
}
