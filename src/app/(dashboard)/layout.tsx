import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getCurrentUserContext } from "@/services/security/policyGuard";
import { isSupabaseConfigured } from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";

export const dynamic = "force-dynamic";

let cachedSchoolName: { value: string; expiresAt: number } | null = null;
const SCHOOL_NAME_CACHE_TTL_MS = 30_000;

async function getSchoolNameCached(): Promise<string> {
  if (cachedSchoolName && cachedSchoolName.expiresAt > Date.now()) {
    return cachedSchoolName.value;
  }
  const supabase = await createSupabaseServerClient();
  const { data: settings } = await supabase
    .from("school_settings")
    .select("school_name")
    .limit(1)
    .maybeSingle();

  const value = settings?.school_name ?? "Trường THCS Tân Hải";
  cachedSchoolName = {
    value,
    expiresAt: Date.now() + SCHOOL_NAME_CACHE_TTL_MS,
  };
  return value;
}

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/dang-nhap");
  }

  const [userContext, schoolName] = await Promise.all([
    getCurrentUserContext(),
    getSchoolNameCached(),
  ]);

  if (!userContext) {
    redirect("/dang-nhap");
  }

  if (userContext.mustChangePassword) {
    redirect("/doi-mat-khau?mode=first-login");
  }

  return (
    <DashboardShell userContext={userContext} schoolName={schoolName}>
      {children}
    </DashboardShell>
  );
}
