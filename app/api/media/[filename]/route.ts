import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { MEDIA_FILENAME_PATTERN, MEDIA_TYPES_BY_EXT, uploadsDir } from "@/lib/media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function isAuthed(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

function notFound() {
  return new NextResponse("Not found", { status: 404 });
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { filename } = await params;
  if (!MEDIA_FILENAME_PATTERN.test(filename)) return notFound();
  const ext = filename.split(".").pop()!.toLowerCase();
  const type = MEDIA_TYPES_BY_EXT[ext];
  if (!type) return notFound();

  const dir = uploadsDir();
  const filePath = path.join(dir, filename);
  // Defensive check: the resolved path must stay inside the uploads directory.
  if (path.dirname(path.resolve(filePath)) !== path.resolve(dir)) return notFound();

  let size: number;
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return notFound();
    size = stat.size;
  } catch {
    return notFound();
  }

  const headers = new Headers({
    "Content-Type": type.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `inline; filename="${filename}"`,
  });

  if (size === 0) {
    headers.set("Content-Length", "0");
    return new NextResponse(null, { status: 200, headers });
  }

  const rangeHeader = req.headers.get("range");
  let start = 0;
  let end = size - 1;
  let status = 200;

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === "" && match[2] === "")) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
      });
    }

    if (match[1] === "") {
      // Suffix range: bytes=-500 (last 500 bytes).
      const suffix = Number(match[2]);
      if (!Number.isFinite(suffix) || suffix <= 0) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
        });
      }
      start = Math.max(0, size - suffix);
    } else {
      start = Number(match[1]);
      if (match[2] !== "") end = Math.min(Number(match[2]), size - 1);
    }

    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      start > end ||
      start >= size
    ) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
      });
    }
    status = 206;
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }

  headers.set("Content-Length", String(end - start + 1));

  const stream = Readable.toWeb(
    fs.createReadStream(filePath, { start, end })
  ) as unknown as ReadableStream;

  return new NextResponse(stream, { status, headers });
}
