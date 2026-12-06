import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/services/supabase/config";

const PROTECTED_PREFIXES = [
  "/tong-quan",
  "/cong-van-den",
  "/cong-van-di",
  "/ho-so-cho-duyet",
  "/viec-duoc-giao",
  "/so-van-ban",
  "/quan-tri",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const mustChangePassword = user?.app_metadata?.must_change_password === true;
  const isPasswordChangePath = pathname === "/doi-mat-khau";

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isPasswordChangePath && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/dang-nhap";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  if (user && mustChangePassword && (isProtected || pathname === "/dang-nhap")) {
    const changeUrl = request.nextUrl.clone();
    changeUrl.pathname = "/doi-mat-khau";
    changeUrl.search = "?mode=first-login";
    return NextResponse.redirect(changeUrl);
  }

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/dang-nhap";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/dang-nhap" && user) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/tong-quan";
    homeUrl.search = "";
    return NextResponse.redirect(homeUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|images/).*)",
  ],
};
