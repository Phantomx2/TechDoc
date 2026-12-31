import { NextResponse } from "next/server";
import fs from "node:fs";
import { Readable } from "node:stream";
import { MEDIA_TYPES_BY_EXT } from "@/lib/media";
import { getLogoFile, logoFilePath } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const filename = getLogoFile();
  const filePath = logoFilePath(filename);
  if (!filename || !filePath) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ext = filename.split(".").pop()!.toLowerCase();
  const type = MEDIA_TYPES_BY_EXT[ext];
  if (!type || type.kind !== "image") {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    await fs.promises.access(filePath, fs.constants.R_OK);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  const headers = new Headers({
    "Content-Type": type.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  const stream = Readable.toWeb(fs.createReadStream(filePath)) as unknown as ReadableStream;
  return new NextResponse(stream, { status: 200, headers });
}
