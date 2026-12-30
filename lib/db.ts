import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type Post = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  published: number;
  created_at: string;
  updated_at: string;
};

const DB_PATH =
  process.env.DATABASE_PATH ||
  (process.env.NODE_ENV === "production" ? "/data/blog.db" : "./data/blog.db");

declare global {
  // eslint-disable-next-line no-var
  var __techdocDb: Database.Database | undefined;
}

function open(): Database.Database {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const count = db.prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number };
  if (count.n === 0) {
    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO posts (slug, title, excerpt, body, published, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)"
    ).run(
      "welcome",
      "Welcome to TechDoc",
      "The first post - edit or delete it from the admin panel.",
      [
        "## Welcome",
        "",
        "This site is up and running.",
        "",
        "- Sign in at **/admin** to create or edit posts.",
        "- Posts are written in Markdown and stored in SQLite at `/data/blog.db` (mapped to `/mnt/user/appdata/techdoc` on Unraid).",
        "- Set `ADMIN_PASSWORD` in the container settings to control who can sign in.",
        "",
      ].join("\n"),
      now,
      now
    );
  }

  return db;
}

export function getDb(): Database.Database {
  if (!globalThis.__techdocDb) {
    globalThis.__techdocDb = open();
  }
  return globalThis.__techdocDb;
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function listPublishedPosts(): Post[] {
  return getDb()
    .prepare("SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC")
    .all() as Post[];
}

export function listAllPosts(): Post[] {
  return getDb()
    .prepare("SELECT * FROM posts ORDER BY updated_at DESC, id DESC")
    .all() as Post[];
}

export function getPublishedPostBySlug(slug: string): Post | null {
  const row = getDb()
    .prepare("SELECT * FROM posts WHERE slug = ? AND published = 1")
    .get(slug) as Post | undefined;
  return row ?? null;
}
