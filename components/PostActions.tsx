"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { Post } from "@/lib/db";

// Load the rich-text editor only when someone actually opens the editor.
const PageEditorModal = dynamic(() => import("@/components/PageEditorModal"), {
  ssr: false,
});

type Mode = "new" | "edit" | null;

export default function PostActions({ post, allPosts }: { post: Post; allPosts: Post[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    const childCount = allPosts.filter((p) => p.parent_id === post.id).length;
    const extra =
      childCount > 0
        ? ` ${childCount} child page${childCount === 1 ? "" : "s"} will be moved up one level.`
        : "";
    const mediaNote = " Images and videos used only by this page will also be deleted.";
    if (!window.confirm(`Delete "${post.title}"?${extra}${mediaNote} This cannot be undone.`))
      return;

    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/posts?id=${post.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not delete the page.");
        setBusy(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while deleting.");
      setBusy(false);
    }
  }

  return (
    <div className="post-actions">
      <button
        type="button"
        className="btn small primary"
        onClick={() => setMode("new")}
        disabled={busy}
        title="Add a new page (under this page by default)"
      >
        New page
      </button>
      <button
        type="button"
        className="btn small"
        onClick={() => setMode("edit")}
        disabled={busy}
      >
        Edit
      </button>
      <button
        type="button"
        className="btn small danger"
        onClick={remove}
        disabled={busy}
      >
        {busy ? "Deleting…" : "Delete"}
      </button>
      {error ? (
        <p className="post-action-error" role="alert">
          {error}
        </p>
      ) : null}

      {mode === "new" ? (
        <PageEditorModal
          key="new"
          allPosts={allPosts}
          defaultParentId={post.id}
          onClose={() => setMode(null)}
        />
      ) : null}
      {mode === "edit" ? (
        <PageEditorModal
          key="edit"
          post={post}
          allPosts={allPosts}
          onClose={() => setMode(null)}
        />
      ) : null}
    </div>
  );
}
