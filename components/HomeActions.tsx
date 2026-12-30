"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Post } from "@/lib/db";

// Load the rich-text editor only when someone actually opens the editor.
const PageEditorModal = dynamic(() => import("@/components/PageEditorModal"), {
  ssr: false,
});

export default function HomeActions({ allPosts }: { allPosts: Post[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn primary" onClick={() => setOpen(true)}>
        New page
      </button>
      {open ? (
        <PageEditorModal
          allPosts={allPosts}
          defaultParentId={null}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
