import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { canEdit, getSession } from "@/lib/session";
import { buildExportZip } from "@/lib/transfer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!canEdit(session.role)) {
    return NextResponse.json({ error: "Your account only has view access." }, { status: 403 });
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
