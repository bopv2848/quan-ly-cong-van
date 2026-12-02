import { Suspense } from "react";
import { LoginForm } from "@/features/auth/LoginForm";
import { isSupabaseConfigured } from "@/services/supabase/config";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Suspense
        fallback={
          <div className="h-96 w-full max-w-md animate-pulse rounded-2xl bg-white p-8 shadow-lg" />
        }
      >
        <LoginForm supabaseReady={supabaseReady} />
      </Suspense>
    </main>
  );
}
