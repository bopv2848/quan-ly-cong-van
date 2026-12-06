import { redirect } from "next/navigation";
import { AuthPageShell } from "@/features/auth/AuthPageShell";
import {
  UpdatePasswordForm,
  type PasswordUpdateMode,
} from "@/features/auth/UpdatePasswordForm";
import { isSupabaseConfigured } from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";

export const dynamic = "force-dynamic";

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/dang-nhap");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/dang-nhap");
  }

  let mustChangeFromDb = false;
  const { data: profile } = await supabase
    .from("users")
    .select("must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (profile && "must_change_password" in profile) {
    mustChangeFromDb = Boolean(profile.must_change_password);
  }

  const resolvedParams = await searchParams;
  const isFirstLogin =
    user.app_metadata?.must_change_password === true || mustChangeFromDb;

  let mode: PasswordUpdateMode = "voluntary";
  if (isFirstLogin) {
    mode = "first-login";
  } else if (resolvedParams.mode === "recovery") {
    mode = "recovery";
  }

  return (
    <AuthPageShell>
      <UpdatePasswordForm mode={mode} userEmail={user.email ?? ""} />
    </AuthPageShell>
  );
}
