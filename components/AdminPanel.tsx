"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Post } from "@/lib/db";

type Draft = {
  id: number | null;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  published: boolean;
};

const EMPTY_DRAFT: Draft = {
  id: null,
  slug: "",
  title: "",
  excerpt: "",
  body: "",
  published: true,
};

export default function AdminPanel({ initialPosts }: { initialPosts: Post[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const posts = initialPosts;

  function startNew() {
    setError("");
    setNotice("");
    setDraft({ ...EMPTY_DRAFT });
  }

  function startEdit(post: Post) {
    setError("");
    setNotice("");
    setDraft({
      id: post.id,
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      body: post.body,
      published: Boolean(post.published),
    });
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save the post.");
        return;
      }
      setDraft(null);
      setNotice("Saved.");
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(post: Post) {
    if (!window.confirm(`Delete "${post.title}"? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/posts?id=${post.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not delete the post.");
        return;
      }
      setNotice("Deleted.");
      router.refresh();
    } catch {
      setError("Network error while deleting.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.refresh();
  }

  return (
    <section className="admin">
      <div className="admin-bar">
        <div>
          <h1>Admin</h1>
          <p className="muted">
            {posts.length} post{posts.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="admin-actions">
          <button type="button" className="btn primary" onClick={startNew} disabled={busy}>
            New post
          </button>
          <button type="button" className="btn" onClick={logout} disabled={busy}>
            Sign out
          </button>
        </div>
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

      {draft ? (
        <form className="editor" onSubmit={save}>
          <h2>{draft.id ? "Edit post" : "New post"}</h2>
          <label>
            Title
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              required
            />
          </label>
          <label>
            Slug
            <input
              value={draft.slug}
              placeholder="auto-generated from title if empty"
              onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
            />
          </label>
          <label>
            Excerpt
            <textarea
              rows={2}
              value={draft.excerpt}
              onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })}
            />
          </label>
          <label>
            Body (Markdown)
            <textarea
              className="mono"
              rows={16}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.published}
              onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
            />{" "}
            Published
          </label>
          <div className="editor-actions">
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Saving…" : "Save post"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setDraft(null)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <ul className="admin-list">
          {posts.length === 0 ? (
            <li className="empty">No posts yet. Create your first one.</li>
          ) : null}
          {posts.map((post) => (
            <li key={post.id} className="admin-row">
              <div>
                <strong>{post.title}</strong>
                <span className="muted">
                  {" "}
                  /{post.slug} &middot; {post.published ? "published" : "draft"} &middot; updated{" "}
                  {new Date(post.updated_at).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
              <div className="row-actions">
                {post.published ? (
                  <a
                    className="btn small"
                    href={`/posts/${post.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View
                  </a>
                ) : null}
                <button
                  type="button"
                  className="btn small"
                  onClick={() => startEdit(post)}
                  disabled={busy}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => remove(post)}
                  disabled={busy}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
