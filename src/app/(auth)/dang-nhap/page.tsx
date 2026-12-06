import { Suspense } from "react";
import { AuthPageShell } from "@/features/auth/AuthPageShell";
import { LoginForm } from "@/features/auth/LoginForm";
import { isSupabaseConfigured } from "@/services/supabase/config";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <AuthPageShell>
      <Suspense
        fallback={
          <div className="h-[460px] w-full max-w-md animate-pulse rounded-2xl border border-slate-200/90 bg-white p-8 shadow-xl shadow-slate-900/5" />
        }
      >
        <LoginForm supabaseReady={supabaseReady} />
      </Suspense>
    </AuthPageShell>
  );
}
