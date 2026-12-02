"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import type { AdminState } from "@/lib/admin-state";
import type { AdminSection } from "@/lib/roles";
import { AdminShell } from "@/components/admin/AdminShell";
import { SECTIONS } from "@/components/admin/sections";

export default function AdminPage() {
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState<AdminSection>("dashboard");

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

  const def = SECTIONS.find((s) => s.id === active && s.View && state.sections.includes(s.id));
  const View = def?.View;
  return (
    <AdminShell state={state} active={active} onNavigate={setActive}>
      {View ? <View state={state} reload={reload} /> : null}
    </AdminShell>
  );
}
