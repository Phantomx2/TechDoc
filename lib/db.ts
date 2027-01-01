import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type Post = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  body_format: "html" | "markdown";
  show_toc: number;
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
      body_format TEXT NOT NULL DEFAULT 'markdown',
      show_toc INTEGER NOT NULL DEFAULT 0,
      published INTEGER NOT NULL DEFAULT 1,
      parent_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'editor')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Migrations for databases created before the page hierarchy / rich-text editor existed.
  const columns = db.prepare("PRAGMA table_info(posts)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "parent_id")) {
    db.exec(
      "ALTER TABLE posts ADD COLUMN parent_id INTEGER REFERENCES posts(id) ON DELETE SET NULL"
    );
  }
  if (!columns.some((column) => column.name === "body_format")) {
    // Existing pages were written in Markdown.
    db.exec("ALTER TABLE posts ADD COLUMN body_format TEXT NOT NULL DEFAULT 'markdown'");
  }
  if (!columns.some((column) => column.name === "show_toc")) {
    db.exec("ALTER TABLE posts ADD COLUMN show_toc INTEGER NOT NULL DEFAULT 0");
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
          "- Click **New page** on the home page or on any page to create a page, choose its parent, or move an existing page somewhere else in the tree.",
          "- Pages are written in the rich-text editor (or its Markdown source mode) and stored in SQLite at `/data/blog.db` (mapped to `/mnt/user/appdata/techdoc` on Unraid).",
          "- Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in the container settings for the administrator account. Additional viewer and editor accounts can be managed under **Settings → Users**.",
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
        "1. Sign in when you open the site.",
        "2. Click **New page** on the home page, or **New page** on an existing page to add a sub-page.",
        "3. Pick a **Parent page** - or *None (top level)* for a root page.",
        "4. Write the body in the rich-text editor and click **Save page**. Switch to **Markdown** any time if you prefer plain Markdown.",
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
