import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getCurrentUserContext } from "@/services/security/policyGuard";
import { isSupabaseConfigured } from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/dang-nhap");
  }

  const userContext = await getCurrentUserContext();
  if (!userContext) {
    redirect("/dang-nhap");
  }

  if (userContext.mustChangePassword) {
    redirect("/doi-mat-khau?mode=first-login");
  }

  const supabase = await createSupabaseServerClient();
  const { data: settings } = await supabase
    .from("school_settings")
    .select("school_name")
    .limit(1)
    .maybeSingle();

  const schoolName = settings?.school_name ?? "Trường THCS Tân Hải";

  return (
    <DashboardShell userContext={userContext} schoolName={schoolName}>
      {children}
    </DashboardShell>
  );
}
