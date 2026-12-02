"use client";

import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Logo from "./Logo";

const toFa = (v: string | number) => String(v).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const toEn = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

function fmtWait(s: number) {
  return `${toFa(Math.floor(s / 60))}:${toFa(String(s % 60).padStart(2, "0"))}`;
}

export default function LoginPanel({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  async function requestCode() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: toEn(phone) }),
      });
      const data = (await res.json().catch(() => ({}))) as { resendIn?: number; error?: string; wait?: number };
      if (!res.ok) {
        setError(data.error || "ارسال کد انجام نشد");
        if (data.wait) setWait(data.wait);
        return;
      }
      setCode("");
      setStep("code");
      setWait(data.resendIn ?? 60);
    } catch {
      setError("ارتباط با سرور برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    setBusy(true);
    setError("");
    try {
      const res = await signIn("phone-otp", { phone: toEn(phone), code: toEn(value), redirect: false });
      if (!res || res.error) {
        setError("کد واردشده درست نیست یا منقضی شده است");
        return;
      }
      router.replace(callbackUrl);
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "block h-12 w-full border-b border-ink-900/20 bg-transparent text-base text-ink-900 outline-none transition-colors placeholder:text-ink-900/35 focus:border-ink-800";
  const primary =
    "flex h-12 w-full items-center justify-center rounded-full bg-ink-900 text-sm text-ink-100 transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50";
  const link = "hover-line text-[11px] uppercase tracking-widest2 text-ink-900/70 disabled:opacity-40";

  return (
    <div className="w-full max-w-md rounded-3xl border border-line bg-ink-50 p-6 sm:p-10">
      <Logo large />
      <div className="mt-8 flex items-center gap-3">
        <span className="kicker">login · ورود</span>
        <span className="h-px flex-1 bg-line" />
      </div>
      <h1 className="display mt-4 text-2xl text-ink-900 sm:text-3xl">
        ورود به <span className="italic-serif italic text-ink-800">نوراکو</span>
      </h1>

      {step === "phone" ? (
        <form
          className="mt-8"
          onSubmit={(e) => {
            e.preventDefault();
            void requestCode();
          }}
        >
          <label htmlFor="login-phone" className="text-xs text-ink-900/60">
            شماره موبایل
          </label>
          <input
            id="login-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            placeholder="09xx xxx xxxx"
            className={`${field} mt-1 text-left`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? "login-error" : undefined}
            required
          />
          {error ? (
            <p id="login-error" role="alert" className="mt-3 text-sm text-ink-800">
              {error}
            </p>
          ) : null}
          <button type="submit" className={`${primary} mt-8`} disabled={busy || wait > 0}>
            {busy ? "در حال ارسال…" : wait > 0 ? `دریافت کد (${fmtWait(wait)})` : "دریافت کد"}
          </button>
        </form>
      ) : (
        <form
          className="mt-8"
          onSubmit={(e) => {
            e.preventDefault();
            void verify(code);
          }}
        >
          <p className="text-sm leading-7 text-ink-900/70">
            کد ۶ رقمی به شماره‌ی <span dir="ltr">{toFa(toEn(phone))}</span> پیامک شد.
          </p>
          <label htmlFor="login-code" className="mt-6 block text-xs text-ink-900/60">
            کد تأیید
          </label>
          <input
            ref={codeRef}
            id="login-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            maxLength={6}
            className={`${field} mt-1 text-center tracking-[0.5em]`}
            value={code}
            onChange={(e) => {
              const v = toEn(e.target.value).replace(/\D/g, "").slice(0, 6);
              setCode(v);
              if (v.length === 6 && !busy) void verify(v);
            }}
            aria-invalid={!!error}
            aria-describedby={error ? "login-error" : undefined}
            required
          />
          {error ? (
            <p id="login-error" role="alert" className="mt-3 text-sm text-ink-800">
              {error}
            </p>
          ) : null}
          <button type="submit" className={`${primary} mt-8`} disabled={busy || code.length !== 6}>
            {busy ? "در حال بررسی…" : "ورود"}
          </button>
          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              className={`${link} min-h-11`}
              onClick={() => {
                setStep("phone");
                setError("");
              }}
            >
              ویرایش شماره
            </button>
            <button type="button" className={`${link} min-h-11`} disabled={busy || wait > 0} onClick={() => void requestCode()}>
              {wait > 0 ? `ارسال دوباره (${fmtWait(wait)})` : "ارسال دوباره"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
