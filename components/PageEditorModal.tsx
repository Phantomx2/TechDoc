"use client";

import { useEffect, useState, type FormEvent } from "react";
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

function initialDraft(post: Post | undefined, defaultParentId: number | null | undefined): Draft {
  if (post) {
    return {
      id: post.id,
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      body: post.body,
      published: Boolean(post.published),
      parent_id: post.parent_id ?? null,
    };
  }
  return {
    id: null,
    slug: "",
    title: "",
    excerpt: "",
    body: "",
    published: true,
    parent_id: defaultParentId ?? null,
  };
}

type Props = {
  post?: Post;
  allPosts: Post[];
  defaultParentId?: number | null;
  onClose: () => void;
};

export default function PageEditorModal({ post, allPosts, defaultParentId, onClose }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => initialDraft(post, defaultParentId));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [busy, onClose]);

  const tree = buildTree(allPosts);
  const flat = flattenTree(tree);
  const editingNode = post ? findNode(tree, post.id) : null;
  const excludedParents = editingNode ? new Set(collectIds(editingNode)) : new Set<number>();

  function close() {
    if (!busy) onClose();
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        slug?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not save the page.");
        setBusy(false);
        return;
      }

      const savedSlug = data.slug || draft.slug;
      onClose();

      if (!post) {
        // A brand-new page: open it when published, otherwise go to the home page.
        router.push(draft.published ? `/posts/${savedSlug}` : "/");
        router.refresh();
        return;
      }

      if (!draft.published) {
        router.push("/");
      } else if (savedSlug !== post.slug) {
        router.push(`/posts/${savedSlug}`);
      }
      router.refresh();
    } catch {
      setError("Network error while saving.");
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="page-editor-title">
        <div className="modal-head">
          <h2 id="page-editor-title">{post ? "Edit page" : "New page"}</h2>
          <button
            type="button"
            className="modal-close"
            onClick={close}
            aria-label="Close editor"
            disabled={busy}
          >
            &times;
          </button>
        </div>

        <form className="editor modal-form" onSubmit={save}>
          <label>
            Title
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              autoFocus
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
                  {node.published ? "" : " (draft)"}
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
              rows={14}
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
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="editor-actions">
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Saving…" : "Save page"}
            </button>
            <button type="button" className="btn" onClick={close} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
