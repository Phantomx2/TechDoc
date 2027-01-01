import { NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { resolveUploadType } from "@/lib/media";
import { canEdit, getSession } from "@/lib/session";
import {
  brandingDir,
  getLogoFile,
  logoFilePath,
  removeLogoFile,
  setLogoFile,
  siteLogoUrl,
} from "@/lib/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_LOGO_BYTES = 5 * 1024 * 1024;

async function authorizeEditor(): Promise<NextResponse | null> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!canEdit(session.role)) {
    return NextResponse.json({ error: "Your account only has view access." }, { status: 403 });
  }
  return null;
}

function hasImageSignature(ext: string, buffer: Buffer): boolean {
  if (ext === "png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (ext === "jpg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === "gif") {
    const head = buffer.subarray(0, 6).toString("ascii");
    return head === "GIF87a" || head === "GIF89a";
  }
  if (ext === "webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (ext === "avif") {
    if (buffer.length < 12 || buffer.subarray(4, 8).toString("ascii") !== "ftyp") return false;
    const head = buffer.subarray(8, 32).toString("ascii");
    return head.includes("avif") || head.includes("avis");
  }
  return false;
}

export async function POST(req: Request) {
  const denied = await authorizeEditor();
  if (denied) return denied;

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > MAX_LOGO_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Logo image is too large. Maximum size is 5 MB." }, { status: 413 });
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
  if (!type || type.kind !== "image") {
    return NextResponse.json(
      { error: "Unsupported logo type. Upload a PNG, JPEG, GIF, WebP or AVIF image." },
      { status: 415 }
    );
  }
  if (file.size <= 0) {
    return NextResponse.json({ error: "The file is empty." }, { status: 400 });
  }
  if (file.size > MAX_LOGO_BYTES) {
    return NextResponse.json({ error: "Logo image is too large. Maximum size is 5 MB." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasImageSignature(type.ext, buffer)) {
    return NextResponse.json({ error: "The file does not look like a valid image." }, { status: 415 });
  }

  const previous = getLogoFile();
  const filename = `logo-${crypto.randomUUID()}.${type.ext}`;
  const dir = brandingDir();
  const finalPath = path.join(dir, filename);
  const tempPath = `${finalPath}.tmp`;

  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(tempPath, buffer);
    await fs.rename(tempPath, finalPath);
    setLogoFile(filename);
    await removeLogoFile(previous);
    return NextResponse.json({
      ok: true,
      logoUrl: siteLogoUrl({ theme: "dark", logoFile: filename }),
      filename,
    });
  } catch (err) {
    console.error("Logo upload failed:", err);
    await fs.unlink(tempPath).catch(() => null);
    return NextResponse.json({ error: "Could not store the logo image." }, { status: 500 });
  }
}

export async function DELETE() {
  const denied = await authorizeEditor();
  if (denied) return denied;

  const previous = getLogoFile();
  const filePath = logoFilePath(previous);
  try {
    setLogoFile(null);
    if (filePath) await fs.unlink(filePath).catch(() => null);
    return NextResponse.json({ ok: true, logoUrl: "/logo.png" });
  } catch (err) {
    console.error("Logo reset failed:", err);
    await removeLogoFile(previous);
    return NextResponse.json({ error: "Could not reset the logo." }, { status: 500 });
  }
}
