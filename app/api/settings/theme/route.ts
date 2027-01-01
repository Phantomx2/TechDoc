import { NextResponse } from "next/server";
import { setTheme, type Theme } from "@/lib/settings";
import { canEdit, getSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!canEdit(session.role)) {
    return NextResponse.json({ error: "Your account only has view access." }, { status: 403 });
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
