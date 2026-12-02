"use client";

import { useState } from "react";
import { adminFetch } from "@/lib/admin-client";
import { toast } from "./toast";

/**
 * اجرای یک درخواست پنل: busy، toast موفقیت/خطا، و reload بعد از موفقیت.
 * run مقدار پاسخ را برمی‌گرداند یا در خطا undefined (پیام خطا در error هم می‌ماند تا کنار فرم نشان داده شود).
 */
export function useAdminAction(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run<T>(path: string, init: { method: string; body?: unknown }, success: string): Promise<T | undefined> {
    setBusy(true);
    setError("");
    try {
      const data = await adminFetch<T>(path, {
        method: init.method,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
      toast(success);
      await reload();
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : "خطا در ارتباط با سرور";
      setError(message);
      toast(message, "error");
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return { run, busy, error, setError };
}
