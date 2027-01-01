import { NextResponse } from "next/server";
import { THEME_COOKIE_NAME, parseTheme, setTheme } from "@/lib/settings";
import { getSession, isAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { theme?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const theme = parseTheme(typeof body.theme === "string" ? body.theme : null);
  if (!theme) {
    return NextResponse.json({ error: "Theme must be light or dark." }, { status: 400 });
  }

  const res = NextResponse.json({ ok: true, theme });
  if (isAdmin(session.role)) {
    // Admins change the site-wide default theme.
    setTheme(theme);
  } else {
    // Everyone else gets a personal preference that overrides the site default.
    res.cookies.set(THEME_COOKIE_NAME, theme, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
