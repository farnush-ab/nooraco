import { AuthProvider } from "@/components/AuthProvider";
import LoginPanel from "@/components/LoginPanel";
import { safeCallback } from "@/lib/safe-callback";

export default function LoginPage({ searchParams }: { searchParams: { callbackUrl?: string | string[] } }) {
  return (
    <main className="flex min-h-[100svh] items-center justify-center bg-ink-100 px-4 py-10">
      <AuthProvider>
        <LoginPanel callbackUrl={safeCallback(searchParams.callbackUrl)} />
      </AuthProvider>
    </main>
  );
}
