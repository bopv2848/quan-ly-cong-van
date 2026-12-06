import { Suspense } from "react";
import { AuthPageShell } from "@/features/auth/AuthPageShell";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";
import { isSupabaseConfigured } from "@/services/supabase/config";

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <AuthPageShell>
      <Suspense
        fallback={
          <div className="h-80 w-full max-w-md animate-pulse rounded-2xl border border-slate-200/90 bg-white p-8 shadow-xl shadow-slate-900/5" />
        }
      >
        <ForgotPasswordForm supabaseReady={supabaseReady} />
      </Suspense>
    </AuthPageShell>
  );
}
