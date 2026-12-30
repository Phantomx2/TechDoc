import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { getDb, slugify } from "@/lib/db";

export const dynamic = "force-dynamic";

async function isAuthed(): Promise<boolean> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(COOKIE_NAME)?.value);
}

export async function POST(req: Request) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const data = (raw ?? {}) as Record<string, unknown>;

  const title = String(data.title ?? "").trim();
  const excerpt = String(data.excerpt ?? "").trim();
  const body = String(data.body ?? "");
  const published = data.published ? 1 : 0;
  const slug = slugify(String(data.slug ?? "") || title);
  const id = Number(data.id);

  if (!title) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }
  if (!slug) {
    return NextResponse.json({ error: "Slug is required." }, { status: 400 });
  }

  const db = getDb();
  const now = new Date().toISOString();

  if (Number.isInteger(id) && id > 0) {
    const existing = db.prepare("SELECT id FROM posts WHERE id = ?").get(id) as
      | { id: number }
      | undefined;
    if (existing) {
      const clash = db
        .prepare("SELECT id FROM posts WHERE slug = ? AND id != ?")
        .get(slug, id) as { id: number } | undefined;
      if (clash) {
        return NextResponse.json({ error: "Another post already uses that slug." }, { status: 409 });
      }
      db.prepare(
        "UPDATE posts SET slug = ?, title = ?, excerpt = ?, body = ?, published = ?, updated_at = ? WHERE id = ?"
      ).run(slug, title, excerpt, body, published, now, id);
      return NextResponse.json({ ok: true, id });
    }
  }

  const clash = db.prepare("SELECT id FROM posts WHERE slug = ?").get(slug) as
    | { id: number }
    | undefined;
  if (clash) {
    return NextResponse.json({ error: "A post with that slug already exists." }, { status: 409 });
  }

  const result = db
    .prepare(
      "INSERT INTO posts (slug, title, excerpt, body, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .run(slug, title, excerpt, body, published, now, now);

  return NextResponse.json({ ok: true, id: Number(result.lastInsertRowid) });
}

export async function DELETE(req: Request) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id." }, { status: 400 });
  }

  getDb().prepare("DELETE FROM posts WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
