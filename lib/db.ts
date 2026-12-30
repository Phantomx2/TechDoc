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
  parent_id: number | null;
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
      parent_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Migration for databases created before the page hierarchy existed.
  const columns = db.prepare("PRAGMA table_info(posts)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "parent_id")) {
    db.exec(
      "ALTER TABLE posts ADD COLUMN parent_id INTEGER REFERENCES posts(id) ON DELETE SET NULL"
    );
  }

  const count = db.prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number };
  if (count.n === 0) {
    const now = new Date().toISOString();
    const welcome = db
      .prepare(
        "INSERT INTO posts (slug, title, excerpt, body, published, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, 1, NULL, ?, ?)"
      )
      .run(
        "welcome",
        "Welcome to TechDoc",
        "Start here - an overview of your new documentation space.",
        [
          "## Welcome",
          "",
          "This site is up and running. Pages are organised as a tree: every page can have child pages, and the navigation on the left mirrors that hierarchy.",
          "",
          "- Use the tree on the left to move between pages.",
          "- Sign in at **/admin** to create pages, choose their parent page, or move an existing page somewhere else in the tree.",
          "- Posts are written in Markdown and stored in SQLite at `/data/blog.db` (mapped to `/mnt/user/appdata/techdoc` on Unraid).",
          "- Set `ADMIN_PASSWORD` in the container settings to control who can sign in.",
          "",
        ].join("\n"),
        now,
        now
      );

    db.prepare(
      "INSERT INTO posts (slug, title, excerpt, body, published, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)"
    ).run(
      "getting-started",
      "Getting started",
      "Create your first page and organise it in the navigation tree.",
      [
        "## Getting started",
        "",
        "This page is a child of *Welcome to TechDoc*. You can see the relationship in the navigation on the left, in the breadcrumb above, and on the parent page.",
        "",
        "### Create a page",
        "",
        "1. Open **/admin** and sign in.",
        "2. Click **New page** (or **+ Child** on an existing row to add a sub-page directly under it).",
        "3. Pick a **Parent page** - or *None (top level)* for a root page.",
        "4. Write the body in Markdown and click **Save page**.",
        "",
        "### Reorganise",
        "",
        "- Edit a page and change its **Parent page** to move it (and its sub-pages) somewhere else in the tree.",
        "- Deleting a page moves its child pages up one level - nothing underneath is lost.",
        "",
      ].join("\n"),
      Number(welcome.lastInsertRowid),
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
    .prepare("SELECT * FROM posts WHERE published = 1 ORDER BY title COLLATE NOCASE ASC, id ASC")
    .all() as Post[];
}

export function listAllPosts(): Post[] {
  return getDb()
    .prepare("SELECT * FROM posts ORDER BY title COLLATE NOCASE ASC, id ASC")
    .all() as Post[];
}
