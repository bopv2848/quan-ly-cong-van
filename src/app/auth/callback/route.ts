import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";

type OtpVerifyType = "recovery" | "email" | "magiclink" | "invite";

const ALLOWED_OTP_TYPES = new Set<OtpVerifyType>([
  "recovery",
  "email",
  "magiclink",
  "invite",
]);

function getSafeNextPath(raw: string | null, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return fallback;
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/dang-nhap", requestUrl.origin));
  }

  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const rawType = requestUrl.searchParams.get("type");
  const fallbackNext =
    rawType === "recovery" ? "/doi-mat-khau?mode=recovery" : "/tong-quan";
  const safeNext = getSafeNextPath(
    requestUrl.searchParams.get("next"),
    fallbackNext
  );

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(safeNext, requestUrl.origin));
    }
  } else if (
    tokenHash &&
    rawType &&
    ALLOWED_OTP_TYPES.has(rawType as OtpVerifyType)
  ) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType as OtpVerifyType,
    });
    if (!error) {
      return NextResponse.redirect(new URL(safeNext, requestUrl.origin));
    }
  }

  return NextResponse.redirect(
    new URL("/quen-mat-khau?error=expired", requestUrl.origin)
  );
}
