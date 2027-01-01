import { NextResponse } from "next/server";
import { getDb, slugify } from "@/lib/db";
import { extractMediaFilenames, removeMediaFiles } from "@/lib/media";
import { sanitizeRichHtml } from "@/lib/markdown";
import { canEdit, getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

async function authorizeEditor(): Promise<NextResponse | null> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!canEdit(session.role)) {
    return NextResponse.json(
      { error: "Your account only has view access to pages." },
      { status: 403 }
    );
  }
  return null;
}

export async function POST(req: Request) {
  const denied = await authorizeEditor();
  if (denied) return denied;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const data = (raw ?? {}) as Record<string, unknown>;

  const title = String(data.title ?? "").trim();
  const excerpt = String(data.excerpt ?? "").trim();
  const format: "html" | "markdown" = data.format === "markdown" ? "markdown" : "html";
  const rawBody = String(data.body ?? "");
  // Rich-text HTML is sanitized before it is stored, and again when it is rendered.
  const body = format === "html" ? sanitizeRichHtml(rawBody) : rawBody;
  const showToc = data.show_toc ? 1 : 0;
  const published = data.published ? 1 : 0;
  const slug = slugify(String(data.slug ?? "") || title);
  const id = Number(data.id);
  const isUpdate = Number.isInteger(id) && id > 0;

  let parentId: number | null = null;
  const rawParent = data.parent_id;
  if (rawParent !== null && rawParent !== undefined && rawParent !== "") {
    parentId = Number(rawParent);
    if (!Number.isInteger(parentId) || parentId <= 0) {
      return NextResponse.json({ error: "Invalid parent page." }, { status: 400 });
    }
  }

  if (!title) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }
  if (!slug) {
    return NextResponse.json({ error: "Slug is required." }, { status: 400 });
  }

  const db = getDb();
  const now = new Date().toISOString();

  if (parentId !== null) {
    const parent = db.prepare("SELECT id FROM posts WHERE id = ?").get(parentId) as
      | { id: number }
      | undefined;
    if (!parent) {
      return NextResponse.json({ error: "Parent page does not exist." }, { status: 400 });
    }
    if (isUpdate) {
      if (parentId === id) {
        return NextResponse.json({ error: "A page cannot be its own parent." }, { status: 400 });
      }
      const descendants = db
        .prepare(
          `WITH RECURSIVE d(id) AS (
             SELECT id FROM posts WHERE parent_id = ?
             UNION ALL
             SELECT p.id FROM posts p JOIN d ON p.parent_id = d.id
           )
           SELECT id FROM d`
        )
        .all(id) as { id: number }[];
      if (descendants.some((row) => row.id === parentId)) {
        return NextResponse.json(
          { error: "A page cannot be moved under one of its own sub-pages." },
          { status: 400 }
        );
      }
    }
  }

  if (isUpdate) {
    const existing = db.prepare("SELECT id FROM posts WHERE id = ?").get(id) as
      | { id: number }
      | undefined;
    if (existing) {
      const clash = db
        .prepare("SELECT id FROM posts WHERE slug = ? AND id != ?")
        .get(slug, id) as { id: number } | undefined;
      if (clash) {
        return NextResponse.json({ error: "Another page already uses that slug." }, { status: 409 });
      }
      db.prepare(
        "UPDATE posts SET slug = ?, title = ?, excerpt = ?, body = ?, body_format = ?, show_toc = ?, published = ?, parent_id = ?, updated_at = ? WHERE id = ?"
      ).run(slug, title, excerpt, body, format, showToc, published, parentId, now, id);
      return NextResponse.json({ ok: true, id, slug, format });
    }
  }

  const clash = db.prepare("SELECT id FROM posts WHERE slug = ?").get(slug) as
    | { id: number }
    | undefined;
  if (clash) {
    return NextResponse.json({ error: "A page with that slug already exists." }, { status: 409 });
  }

  const result = db
    .prepare(
      "INSERT INTO posts (slug, title, excerpt, body, body_format, show_toc, published, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .run(slug, title, excerpt, body, format, showToc, published, parentId, now, now);

  return NextResponse.json({ ok: true, id: Number(result.lastInsertRowid), slug, format });
}

export async function DELETE(req: Request) {
  const denied = await authorizeEditor();
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id." }, { status: 400 });
  }

  const db = getDb();
  const removeWithPromotion = db.transaction((targetId: number): string | null => {
    const target = db
      .prepare("SELECT id, parent_id, body FROM posts WHERE id = ?")
      .get(targetId) as { id: number; parent_id: number | null; body: string } | undefined;
    if (!target) return null;
    // Move direct children up one level before removing the page.
    db.prepare("UPDATE posts SET parent_id = ? WHERE parent_id = ?").run(
      target.parent_id,
      targetId
    );
    db.prepare("DELETE FROM posts WHERE id = ?").run(targetId);
    return target.body;
  });

  const removedBody = removeWithPromotion(id);
  if (removedBody === null) {
    return NextResponse.json({ error: "Page not found." }, { status: 404 });
  }

  // Remove media files that belonged to this page and are not used by any
  // other page. Files still referenced elsewhere are kept.
  const candidates = extractMediaFilenames(removedBody);
  if (candidates.length > 0) {
    const rows = db.prepare("SELECT body FROM posts").all() as { body: string }[];
    const stillReferenced = new Set(extractMediaFilenames(...rows.map((row) => row.body)));
    const unused = candidates.filter((filename) => !stillReferenced.has(filename));
    if (unused.length > 0) {
      try {
        await removeMediaFiles(unused);
      } catch (err) {
        // The page is already deleted; a cleanup failure must not fail the request.
        console.error("Failed to clean up media for deleted page:", err);
      }
    }
  }

  return NextResponse.json({ ok: true });
}
