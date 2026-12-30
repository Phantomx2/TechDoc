"use client";

import { useState } from "react";
import type { Post } from "@/lib/db";
import PageEditorModal from "@/components/PageEditorModal";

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
