import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { maxUploadBytes, maxUploadMb, resolveUploadType, uploadsDir } from "@/lib/media";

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

  const contentLength = Number(req.headers.get("content-length") || 0);
  const maxBytes = maxUploadBytes();
  // Reject obviously oversized requests before buffering the multipart body.
  // Allow a little headroom for the multipart boundaries and form fields.
  if (contentLength > maxBytes + 1024 * 1024) {
    return NextResponse.json(
      { error: `File is too large. Maximum size is ${maxUploadMb()} MB.` },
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
    return NextResponse.json({ error: "No file was uploaded." }, { status: 400 });
  }

  const type = resolveUploadType(file.type, file.name);
  if (!type) {
    return NextResponse.json(
      {
        error:
          "Unsupported file type. Upload PNG, JPEG, GIF, WebP or AVIF images, or MP4, WebM, OGG or MOV videos.",
      },
      { status: 415 }
    );
  }

  if (file.size <= 0) {
    return NextResponse.json({ error: "The file is empty." }, { status: 400 });
  }
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: `File is too large. Maximum size is ${maxUploadMb()} MB.` },
      { status: 413 }
    );
  }

  try {
    const dir = uploadsDir();
    await fs.mkdir(dir, { recursive: true });
    const filename = `${crypto.randomUUID()}.${type.ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    // Write to a temporary name first so a partially written file is never served.
    const finalPath = path.join(dir, filename);
    const tempPath = `${finalPath}.tmp`;
    await fs.writeFile(tempPath, buffer);
    await fs.rename(tempPath, finalPath);
    return NextResponse.json({
      ok: true,
      url: `/api/media/${filename}`,
      filename,
      kind: type.kind,
      mime: type.mime,
      size: file.size,
      name: file.name || filename,
    });
  } catch (err) {
    console.error("Media upload failed:", err);
    return NextResponse.json({ error: "Could not store the uploaded file." }, { status: 500 });
  }
}
