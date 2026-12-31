import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { setTheme, type Theme } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function isAuthed(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function POST(req: Request) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { theme?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const theme = body.theme;
  if (theme !== "light" && theme !== "dark") {
    return NextResponse.json({ error: "Theme must be light or dark." }, { status: 400 });
  }

  setTheme(theme as Theme);
  return NextResponse.json({ ok: true, theme });
}
