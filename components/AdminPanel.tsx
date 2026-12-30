"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Post } from "@/lib/db";
import { buildTree, collectIds, findNode, flattenTree } from "@/lib/tree";

type Draft = {
  id: number | null;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  published: boolean;
  parent_id: number | null;
};

const EMPTY_DRAFT: Draft = {
  id: null,
  slug: "",
  title: "",
  excerpt: "",
  body: "",
  published: true,
  parent_id: null,
};

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function AdminPanel({ initialPosts }: { initialPosts: Post[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const posts = initialPosts;
  const tree = buildTree(posts);
  const flat = flattenTree(tree);
  const editingNode = draft?.id != null ? findNode(tree, draft.id) : null;
  const excludedParents = editingNode ? new Set(collectIds(editingNode)) : new Set<number>();

  function startNew(parentId: number | null = null) {
    setError("");
    setNotice("");
    setDraft({ ...EMPTY_DRAFT, parent_id: parentId });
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
      parent_id: post.parent_id ?? null,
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
        setError(data.error || "Could not save the page.");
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
    const childCount = posts.filter((p) => p.parent_id === post.id).length;
    const extra =
      childCount > 0
        ? ` ${childCount} child page${childCount === 1 ? "" : "s"} will be moved up one level.`
        : "";
    if (!window.confirm(`Delete "${post.title}"?${extra} This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/posts?id=${post.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not delete the page.");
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
            {posts.length} page{posts.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="admin-actions">
          <button type="button" className="btn primary" onClick={() => startNew()} disabled={busy}>
            New page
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
          <h2>{draft.id ? "Edit page" : "New page"}</h2>
          <label>
            Title
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              required
            />
          </label>
          <label>
            Parent page
            <select
              value={draft.parent_id ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  parent_id: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            >
              <option value="">None (top level)</option>
              {flat.map(({ node, depth }) => (
                <option key={node.id} value={node.id} disabled={excludedParents.has(node.id)}>
                  {"— ".repeat(depth)}
                  {node.title}
                </option>
              ))}
            </select>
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
              {busy ? "Saving…" : "Save page"}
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
          {flat.length === 0 ? (
            <li className="empty">No pages yet. Create your first one.</li>
          ) : null}
          {flat.map(({ node, depth }) => (
            <li
              key={node.id}
              className="admin-row"
              style={{ marginLeft: depth > 0 ? `${depth * 20}px` : undefined }}
            >
              <div className="admin-row-main">
                <strong>{node.title}</strong>
                <span className="muted">
                  {" "}
                  /{node.slug} &middot; {node.published ? "published" : "draft"} &middot; updated{" "}
                  {formatDate(node.updated_at)}
                </span>
              </div>
              <div className="row-actions">
                {node.published ? (
                  <a
                    className="btn small"
                    href={`/posts/${node.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View
                  </a>
                ) : null}
                <button
                  type="button"
                  className="btn small"
                  onClick={() => startNew(node.id)}
                  disabled={busy}
                >
                  + Child
                </button>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => startEdit(node)}
                  disabled={busy}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => remove(node)}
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
