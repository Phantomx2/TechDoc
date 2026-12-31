import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { Readable } from "node:stream";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { buildExportZip } from "@/lib/transfer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function isAuthed(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function GET() {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const { stream, filename } = await buildExportZip();
    const headers = new Headers({
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return new NextResponse(Readable.toWeb(stream) as unknown as ReadableStream, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("Export failed:", err);
    return NextResponse.json({ error: "Could not create the export archive." }, { status: 500 });
  }
}
