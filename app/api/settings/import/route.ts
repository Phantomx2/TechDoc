import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { ImportError, importArchive } from "@/lib/transfer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function maxImportMb(): number {
  const value = Number(process.env.MAX_IMPORT_MB || 1024);
  return Number.isFinite(value) && value > 0 ? value : 1024;
}

async function isAuthed(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function POST(req: Request) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const maxMb = maxImportMb();
  const maxBytes = Math.round(maxMb * 1024 * 1024);
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > maxBytes + 1024 * 1024) {
    return NextResponse.json(
      { error: `Import archive is too large. Maximum size is ${maxMb} MB.` },
      { status: 413 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Select a .zip export archive to import." },
      { status: 400 }
    );
  }
  if (file.size <= 0) {
    return NextResponse.json({ error: "The archive is empty." }, { status: 400 });
  }
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: `Import archive is too large. Maximum size is ${maxMb} MB.` },
      { status: 413 }
    );
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(await file.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "Could not read the uploaded archive." }, { status: 400 });
  }

  try {
    const summary = await importArchive(buffer);
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    if (err instanceof ImportError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Import failed:", err);
    return NextResponse.json({ error: "Could not import the archive." }, { status: 500 });
  }
}
