"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ImportSummary = {
  posts?: number;
  mediaFiles?: number;
  error?: string;
};

export default function ContentTransferPanel({
  postCount,
  mediaCount,
}: {
  postCount: number;
  mediaCount: number;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function importArchive(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      setError("Choose a .zip export archive first.");
      return;
    }
    if (!confirmed) {
      setError("Confirm that the import may replace existing content.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/settings/import", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as ImportSummary;
      if (!res.ok) {
        setError(data.error || "Import failed.");
        return;
      }
      const posts = data.posts ?? 0;
      const media = data.mediaFiles ?? 0;
      setNotice(
        `Imported ${posts} page${posts === 1 ? "" : "s"} and ${media} media file${
          media === 1 ? "" : "s"
        }.`
      );
      setFile(null);
      setConfirmed(false);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="content" className="settings-section">
      <div className="settings-section-head">
        <div>
          <h2>Content &amp; media</h2>
          <p className="muted">
            Back up or restore all pages together with their uploaded images and videos.
          </p>
        </div>
      </div>

      <div className="settings-group">
        <h3>Export</h3>
        <p className="muted">
          Download a .zip archive with {postCount} page{postCount === 1 ? "" : "s"} and{" "}
          {mediaCount} media file{mediaCount === 1 ? "" : "s"}, plus your site theme and custom
          logo.
        </p>
        <div className="settings-actions">
          <a className="btn primary" href="/api/settings/export" download>
            Export archive (.zip)
          </a>
        </div>
      </div>

      <div className="settings-divider" />

      <form className="settings-group" onSubmit={importArchive}>
        <h3>Import</h3>
        <p className="muted">
          Restore pages, uploaded media, theme and logo from a TechDoc export archive. Drafts and
          page hierarchy are preserved.
        </p>
        <label className="settings-field">
          <span>Export archive (.zip)</span>
          <input
            ref={inputRef}
            type="file"
            accept=".zip,application/zip"
            className="settings-file-input"
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setError("");
              setNotice("");
            }}
          />
        </label>
        <label className="settings-check">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={busy}
            onChange={(e) => {
              setConfirmed(e.target.checked);
              setError("");
            }}
          />
          <span>
            I understand that importing replaces all current pages, uploaded media, theme and
            logo.
          </span>
        </label>
        <div className="settings-actions">
          <button
            type="submit"
            className="btn danger"
            disabled={busy || !file || !confirmed}
          >
            {busy ? "Importing…" : "Import archive"}
          </button>
          {busy ? <span className="muted">Importing pages and media…</span> : null}
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="notice" role="status">
            {notice}
          </p>
        ) : null}
      </form>
    </section>
  );
}
