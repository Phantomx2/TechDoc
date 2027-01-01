import fs from "node:fs/promises";
import path from "node:path";
import { getDb } from "@/lib/db";
import { dataDir } from "@/lib/media";

export type Theme = "dark" | "light";

export const THEME_COOKIE_NAME = "techdoc_theme";

export function parseTheme(value: string | null | undefined): Theme | null {
  return value === "dark" || value === "light" ? value : null;
}

export type SiteSettings = {
  theme: Theme;
  logoFile: string | null;
};

export const LOGO_FILENAME_PATTERN =
  /^logo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif|webp|avif)$/;

export function getSetting(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .run(key, value);
}

export function deleteSetting(key: string): void {
  getDb().prepare("DELETE FROM settings WHERE key = ?").run(key);
}

export function getTheme(): Theme {
  return getSetting("theme") === "light" ? "light" : "dark";
}

export function getLogoFile(): string | null {
  const value = getSetting("logo_file");
  return value && LOGO_FILENAME_PATTERN.test(value) ? value : null;
}

export function getSiteSettings(): SiteSettings {
  return { theme: getTheme(), logoFile: getLogoFile() };
}

export function setTheme(theme: Theme): void {
  setSetting("theme", theme === "light" ? "light" : "dark");
}

export function setLogoFile(filename: string | null): void {
  if (!filename) {
    deleteSetting("logo_file");
    return;
  }
  if (!LOGO_FILENAME_PATTERN.test(filename)) {
    throw new Error("Invalid logo filename.");
  }
  setSetting("logo_file", filename);
}

/** URL used by the header logo; the query string busts caches when the file changes. */
export function siteLogoUrl(settings: SiteSettings): string {
  return settings.logoFile
    ? `/brand/logo?v=${encodeURIComponent(settings.logoFile)}`
    : "/logo.png";
}

export function brandingDir(): string {
  return path.join(dataDir(), "branding");
}

export function logoFilePath(filename: string | null): string | null {
  if (!filename || !LOGO_FILENAME_PATTERN.test(filename)) return null;
  const dir = path.resolve(brandingDir());
  const filePath = path.resolve(dir, filename);
  if (path.dirname(filePath) !== dir) return null;
  return filePath;
}

export async function removeLogoFile(filename: string | null): Promise<void> {
  const filePath = logoFilePath(filename);
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Could not delete branding file:", err);
    }
  }
}
