import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import yauzl from "yauzl";
import yazl from "yazl";
import { getDb, slugify, type Post } from "@/lib/db";
import { MEDIA_FILENAME_PATTERN, dataDir, uploadsDir } from "@/lib/media";
import { sanitizeRichHtml } from "@/lib/markdown";
import {
  LOGO_FILENAME_PATTERN,
  brandingDir,
  getSiteSettings,
  logoFilePath,
  type Theme,
} from "@/lib/settings";

export const EXPORT_FORMAT = "techdoc-export";
export const EXPORT_VERSION = 1;

const MAX_IMPORT_ENTRIES = 5000;
const MAX_MANIFEST_BYTES = 50 * 1024 * 1024;
const MAX_IMPORT_FILE_BYTES = 1024 * 1024 * 1024;
const MAX_IMPORT_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;

export class ImportError extends Error {}

export type ExportStats = {
  posts: number;
  mediaFiles: number;
  hasCustomLogo: boolean;
};

export type ImportSummary = {
  posts: number;
  mediaFiles: number;
  theme: Theme;
  logoRestored: boolean;
};

type ExportManifest = {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  posts: Post[];
  settings: {
    theme: Theme;
    logoFile: string | null;
  };
};

type ParsedPost = {
  id: number;
  parent_id: number | null;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  body_format: "html" | "markdown";
  show_toc: number;
  published: number;
  created_at: string;
  updated_at: string;
};

export async function getExportStats(): Promise<ExportStats> {
  const row = getDb().prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number };
  let mediaFiles = 0;
  try {
    const entries = await fsp.readdir(uploadsDir(), { withFileTypes: true });
    mediaFiles = entries.filter(
      (entry) => entry.isFile() && MEDIA_FILENAME_PATTERN.test(entry.name)
    ).length;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  return {
    posts: row.n,
    mediaFiles,
    hasCustomLogo: Boolean(getSiteSettings().logoFile),
  };
}

/** Create a streaming zip archive containing all pages, settings, uploaded media and the custom logo. */
export async function buildExportZip(): Promise<{ stream: Readable; filename: string }> {
  const db = getDb();
  const posts = db.prepare("SELECT * FROM posts ORDER BY id ASC").all() as Post[];
  const settings = getSiteSettings();
  const manifest: ExportManifest = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    posts,
    settings,
  };

  const zip = new yazl.ZipFile();
  zip.addBuffer(Buffer.from(JSON.stringify(manifest, null, 2), "utf8"), "manifest.json");

  const mediaDir = path.resolve(uploadsDir());
  let mediaNames: string[] = [];
  try {
    mediaNames = await fsp.readdir(mediaDir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  mediaNames.sort();
  for (const name of mediaNames) {
    if (!MEDIA_FILENAME_PATTERN.test(name)) continue;
    const fullPath = path.join(mediaDir, name);
    const stat = await fsp.stat(fullPath).catch(() => null);
    if (stat && stat.isFile()) zip.addFile(fullPath, `uploads/${name}`);
  }

  const logoPath = logoFilePath(settings.logoFile);
  if (settings.logoFile && logoPath) {
    const stat = await fsp.stat(logoPath).catch(() => null);
    if (stat && stat.isFile()) zip.addFile(logoPath, `branding/${settings.logoFile}`);
  }

  zip.end();
  const date = new Date().toISOString().slice(0, 10);
  return {
    stream: zip.outputStream as unknown as Readable,
    filename: `techdoc-export-${date}.zip`,
  };
}

function validIsoDate(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.length <= 64) {
    const time = Date.parse(value);
    if (!Number.isNaN(time)) return new Date(time).toISOString();
  }
  return fallback;
}

function parseManifest(raw: Buffer): {
  posts: ParsedPost[];
  theme: Theme;
  logoFile: string | null;
} {
  let data: unknown;
  try {
    data = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new ImportError("The archive manifest is not valid JSON.");
  }
  if (!data || typeof data !== "object") {
    throw new ImportError("The archive manifest is invalid.");
  }
  const manifest = data as Record<string, unknown>;
  if (manifest.format !== EXPORT_FORMAT) {
    throw new ImportError("This archive was not exported from TechDoc.");
  }
  if (
    typeof manifest.version !== "number" ||
    !Number.isInteger(manifest.version) ||
    manifest.version < 1 ||
    manifest.version > EXPORT_VERSION
  ) {
    throw new ImportError("This export version is not supported.");
  }
  if (!Array.isArray(manifest.posts)) {
    throw new ImportError("The archive manifest does not contain a list of pages.");
  }
  if (manifest.posts.length > 50000) {
    throw new ImportError("The archive contains too many pages to import.");
  }

  const now = new Date().toISOString();
  const usedIds = new Set<number>();
  const usedSlugs = new Set<string>();
  const idByOriginalId = new Map<number, number>();
  let nextId = 1;
  const drafts: { post: ParsedPost; originalParent: number | null }[] = [];

  for (const item of manifest.posts) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;

    const rawId = Number(raw.id);
    const originalId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
    let id: number;
    if (originalId !== null && !usedIds.has(originalId)) {
      id = originalId;
    } else {
      while (usedIds.has(nextId)) nextId += 1;
      id = nextId;
    }
    usedIds.add(id);
    if (id >= nextId) nextId = id + 1;
    if (originalId !== null && !idByOriginalId.has(originalId)) {
      idByOriginalId.set(originalId, id);
    }

    const title = String(raw.title ?? "").trim() || "Untitled page";
    const rawSlug = String(raw.slug ?? "").trim();
    const baseSlug = slugify(rawSlug || title) || `page-${id}`;
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug);

    const format: "html" | "markdown" = raw.body_format === "markdown" ? "markdown" : "html";
    const rawBody = typeof raw.body === "string" ? raw.body : "";
    const body = format === "html" ? sanitizeRichHtml(rawBody) : rawBody;

    const rawParent = Number(raw.parent_id);
    const originalParent =
      raw.parent_id !== null &&
      raw.parent_id !== undefined &&
      raw.parent_id !== "" &&
      Number.isInteger(rawParent) &&
      rawParent > 0
        ? rawParent
        : null;

    const isDraft =
      raw.published === 0 || raw.published === "0" || raw.published === false;

    drafts.push({
      originalParent,
      post: {
        id,
        parent_id: null,
        slug,
        title,
        excerpt: String(raw.excerpt ?? "").trim(),
        body,
        body_format: format,
        show_toc: raw.show_toc ? 1 : 0,
        published: isDraft ? 0 : 1,
        created_at: validIsoDate(raw.created_at, now),
        updated_at: validIsoDate(raw.updated_at, now),
      },
    });
  }

  const byId = new Map<number, ParsedPost>(drafts.map((entry) => [entry.post.id, entry.post]));
  for (const entry of drafts) {
    if (entry.originalParent === null) continue;
    const parentId = idByOriginalId.get(entry.originalParent);
    if (parentId && parentId !== entry.post.id && byId.has(parentId)) {
      entry.post.parent_id = parentId;
    }
  }

  // Break any parent cycles so the imported tree is always valid.
  const reachesCycle = (post: ParsedPost): boolean => {
    const seen = new Set<number>([post.id]);
    let parentId = post.parent_id;
    while (parentId !== null) {
      if (seen.has(parentId)) return true;
      seen.add(parentId);
      parentId = byId.get(parentId)?.parent_id ?? null;
    }
    return false;
  };
  for (const entry of drafts) {
    if (entry.post.parent_id !== null && reachesCycle(entry.post)) {
      entry.post.parent_id = null;
    }
  }

  const rawSettings =
    manifest.settings && typeof manifest.settings === "object"
      ? (manifest.settings as Record<string, unknown>)
      : {};
  const theme: Theme = rawSettings.theme === "light" ? "light" : "dark";
  const logoFile =
    typeof rawSettings.logoFile === "string" &&
    LOGO_FILENAME_PATTERN.test(rawSettings.logoFile)
      ? rawSettings.logoFile
      : null;

  return {
    posts: drafts.map((entry) => entry.post).sort((a, b) => a.id - b.id),
    theme,
    logoFile,
  };
}

type AllowedEntry =
  | { kind: "manifest" }
  | { kind: "upload"; name: string }
  | { kind: "branding"; name: string };

function classifyEntry(fileName: string): AllowedEntry | null {
  if (fileName === "manifest.json") return { kind: "manifest" };
  if (fileName.startsWith("uploads/")) {
    const name = fileName.slice("uploads/".length);
    if (MEDIA_FILENAME_PATTERN.test(name)) return { kind: "upload", name };
  }
  if (fileName.startsWith("branding/")) {
    const name = fileName.slice("branding/".length);
    if (LOGO_FILENAME_PATTERN.test(name)) return { kind: "branding", name };
  }
  return null;
}

function readZipEntries(
  buffer: Buffer,
  onEntry: (
    entry: yauzl.Entry,
    openStream: () => Promise<Readable>
  ) => Promise<void>
): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      { lazyEntries: true, validateEntrySizes: true, decodeStrings: true },
      (openErr, zip) => {
        if (openErr || !zip) {
          reject(new ImportError("The file is not a valid .zip archive."));
          return;
        }
        let done = false;
        const finish = (err?: unknown) => {
          if (done) return;
          done = true;
          try {
            zip.close();
          } catch {
            // Ignore close errors.
          }
          if (err) reject(err);
          else resolve();
        };

        zip.on("error", (err) => {
          const message = String((err as Error)?.message || "");
          finish(
            new ImportError(
              /relative path|filename|path/i.test(message)
                ? "The archive contains an unsafe path."
                : "The archive could not be read."
            )
          );
        });
        zip.on("end", () => finish());
        zip.on("entry", (entry: yauzl.Entry) => {
          const openStream = () =>
            new Promise<Readable>((streamResolve, streamReject) => {
              zip.openReadStream(entry, (err, stream) => {
                if (err || !stream) {
                  streamReject(new ImportError("The archive could not be read."));
                } else {
                  streamResolve(stream as Readable);
                }
              });
            });
          (async () => {
            await onEntry(entry, openStream);
            if (!done) zip.readEntry();
          })().catch((err) => finish(err));
        });
        zip.readEntry();
      }
    );
  });
}

/** Validate and import a TechDoc export archive, replacing current pages, media, theme and logo. */
export async function importArchive(buffer: Buffer): Promise<ImportSummary> {
  const root = path.resolve(dataDir());
  await fsp.mkdir(root, { recursive: true });
  const stagingRoot = await fsp.mkdtemp(path.join(root, ".import-"));
  const stagedUploads = path.join(stagingRoot, "uploads");
  const stagedBranding = path.join(stagingRoot, "branding");
  await fsp.mkdir(stagedUploads, { recursive: true });
  await fsp.mkdir(stagedBranding, { recursive: true });

  try {
    let manifestBuffer: Buffer | null = null;
    const uploadNames = new Set<string>();
    const brandingNames = new Set<string>();
    let entryCount = 0;
    let totalBytes = 0;

    await readZipEntries(buffer, async (entry, openStream) => {
      entryCount += 1;
      if (entryCount > MAX_IMPORT_ENTRIES) {
        throw new ImportError("The archive contains too many files.");
      }
      const fileName = entry.fileName;
      if (
        fileName.includes("\\") ||
        fileName.startsWith("/") ||
        fileName.includes("\0") ||
        fileName.split("/").some((segment) => segment === "..")
      ) {
        throw new ImportError("The archive contains an unsafe path.");
      }
      if (fileName.endsWith("/")) return;

      const allowed = classifyEntry(fileName);
      if (!allowed) return;

      if (entry.uncompressedSize > MAX_IMPORT_FILE_BYTES) {
        throw new ImportError("A file in the archive is too large to import.");
      }
      totalBytes += entry.uncompressedSize;
      if (totalBytes > MAX_IMPORT_TOTAL_BYTES) {
        throw new ImportError("The archive is too large to import.");
      }

      if (allowed.kind === "manifest") {
        if (manifestBuffer) {
          throw new ImportError("The archive contains more than one manifest.");
        }
        const stream = await openStream();
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of stream as AsyncIterable<Buffer>) {
          const piece = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += piece.length;
          if (size > MAX_MANIFEST_BYTES) {
            stream.destroy();
            throw new ImportError("The archive manifest is too large.");
          }
          chunks.push(piece);
        }
        manifestBuffer = Buffer.concat(chunks);
        return;
      }

      if (allowed.kind === "upload") {
        if (uploadNames.has(allowed.name)) {
          throw new ImportError("The archive contains duplicate media files.");
        }
        uploadNames.add(allowed.name);
        const stream = await openStream();
        await pipeline(
          stream,
          fs.createWriteStream(path.join(stagedUploads, allowed.name), { flags: "wx" })
        );
        return;
      }

      if (brandingNames.has(allowed.name)) {
        throw new ImportError("The archive contains duplicate branding files.");
      }
      brandingNames.add(allowed.name);
      const stream = await openStream();
      await pipeline(
        stream,
        fs.createWriteStream(path.join(stagedBranding, allowed.name), { flags: "wx" })
      );
    });

    if (!manifestBuffer) {
      throw new ImportError("The archive is missing manifest.json. Is it a TechDoc export?");
    }

    const parsed = parseManifest(manifestBuffer);
    const logoFile =
      parsed.logoFile && brandingNames.has(parsed.logoFile) ? parsed.logoFile : null;

    const db = getDb();
    const liveUploads = path.resolve(uploadsDir());
    const liveBranding = path.resolve(brandingDir());
    const backupRoot = path.join(root, `.backup-${crypto.randomUUID()}`);
    await fsp.mkdir(backupRoot, { recursive: true });

    let movedUploads = false;
    let movedBranding = false;
    let installedUploads = false;
    let installedBranding = false;

    try {
      try {
        await fsp.rename(liveUploads, path.join(backupRoot, "uploads"));
        movedUploads = true;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
      try {
        await fsp.rename(liveBranding, path.join(backupRoot, "branding"));
        movedBranding = true;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }

      await fsp.rename(stagedUploads, liveUploads);
      installedUploads = true;
      await fsp.rename(stagedBranding, liveBranding);
      installedBranding = true;

      const replaceDatabase = db.transaction(() => {
        db.prepare("DELETE FROM posts").run();
        try {
          db.prepare("DELETE FROM sqlite_sequence WHERE name = 'posts'").run();
        } catch {
          // sqlite_sequence exists only after the first AUTOINCREMENT insert.
        }
        const insertPost = db.prepare(
          "INSERT INTO posts (id, slug, title, excerpt, body, body_format, show_toc, published, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        for (const post of parsed.posts) {
          insertPost.run(
            post.id,
            post.slug,
            post.title,
            post.excerpt,
            post.body,
            post.body_format,
            post.show_toc,
            post.published,
            post.parent_id,
            post.created_at,
            post.updated_at
          );
        }
        db.prepare(
          "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        ).run("theme", parsed.theme);
        if (logoFile) {
          db.prepare(
            "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
          ).run("logo_file", logoFile);
        } else {
          db.prepare("DELETE FROM settings WHERE key = 'logo_file'").run();
        }
      });
      replaceDatabase();
    } catch (err) {
      if (installedUploads) {
        await fsp.rm(liveUploads, { recursive: true, force: true }).catch(() => null);
      }
      if (installedBranding) {
        await fsp.rm(liveBranding, { recursive: true, force: true }).catch(() => null);
      }
      if (movedUploads) {
        await fsp
          .rename(path.join(backupRoot, "uploads"), liveUploads)
          .catch(() => null);
      }
      if (movedBranding) {
        await fsp
          .rename(path.join(backupRoot, "branding"), liveBranding)
          .catch(() => null);
      }
      await fsp.rm(backupRoot, { recursive: true, force: true }).catch(() => null);
      throw err;
    }

    await fsp.rm(backupRoot, { recursive: true, force: true }).catch(() => null);
    return {
      posts: parsed.posts.length,
      mediaFiles: uploadNames.size,
      theme: parsed.theme,
      logoRestored: Boolean(logoFile),
    };
  } finally {
    await fsp.rm(stagingRoot, { recursive: true, force: true }).catch(() => null);
  }
}
