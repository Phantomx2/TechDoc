"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import type { Post } from "@/lib/db";
import { buildTree, collectIds, findNode, flattenTree } from "@/lib/tree";
import { CODE_LANGUAGES } from "@/lib/code-languages";
import { htmlToMarkdown, markdownToHtml } from "@/lib/editor-content";

type EditorMode = "rich" | "markdown";

type Draft = {
  id: number | null;
  slug: string;
  title: string;
  excerpt: string;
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
      published: Boolean(post.published),
      parent_id: post.parent_id ?? null,
    };
  }
  return {
    id: null,
    slug: "",
    title: "",
    excerpt: "",
    published: true,
    parent_id: defaultParentId ?? null,
  };
}

function initialEditorHtml(post: Post | undefined): string {
  if (!post) return "";
  return post.body_format === "markdown" ? markdownToHtml(post.body) : post.body;
}

function normalizeUrl(input: string): string {
  const url = input.trim();
  if (/^(https?:\/\/|mailto:|tel:|\/)/i.test(url)) return url;
  return `https://${url}`;
}

type ToolButtonProps = {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: ReactNode;
};

function ToolButton({ onClick, active, disabled, title, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`tool${active ? " active" : ""}`}
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={active}
    >
      {children}
    </button>
  );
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
  const [initialHtml] = useState(() => initialEditorHtml(post));
  const [mode, setMode] = useState<EditorMode>("rich");
  const [markdown, setMarkdown] = useState(() =>
    post && post.body_format === "markdown" ? post.body : ""
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: {
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class: "rte-content",
        "aria-label": "Page body",
      },
    },
  });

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

  function switchMode(next: EditorMode) {
    if (next === mode) return;
    setError("");
    if (next === "markdown") {
      const html = editor ? editor.getHTML() : initialHtml;
      setMarkdown(htmlToMarkdown(html));
      setMode("markdown");
    } else {
      const html = markdownToHtml(markdown);
      editor?.commands.setContent(html, false);
      setMode("rich");
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");

    const body = mode === "rich" ? (editor ? editor.getHTML() : initialHtml) : markdown;
    const format: "html" | "markdown" = mode === "rich" ? "html" : "markdown";
    const payload = { ...draft, body, format };

    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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

  // --- Rich-text toolbar state -------------------------------------------------
  let blockValue = "paragraph";
  if (editor) {
    if (editor.isActive("codeBlock")) blockValue = "codeBlock";
    else if (editor.isActive("heading", { level: 1 })) blockValue = "h1";
    else if (editor.isActive("heading", { level: 2 })) blockValue = "h2";
    else if (editor.isActive("heading", { level: 3 })) blockValue = "h3";
    else if (editor.isActive("heading", { level: 4 })) blockValue = "h4";
  }
  const isCodeBlock = Boolean(editor?.isActive("codeBlock"));
  const codeLanguage = (editor?.getAttributes("codeBlock").language as string | undefined) || "plaintext";

  function setBlock(value: string) {
    if (!editor) return;
    if (value === "codeBlock") {
      if (!editor.isActive("codeBlock")) {
        editor.chain().focus().setCodeBlock({ language: "plaintext" }).run();
      }
      return;
    }
    if (value === "paragraph") {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const level = Number(value.slice(1)) as 1 | 2 | 3 | 4;
    editor.chain().focus().toggleHeading({ level }).run();
  }

  function editLink() {
    if (!editor) return;
    const previous = (editor.getAttributes("link").href as string | undefined) || "";
    const input = window.prompt("Link URL (leave empty to remove the link)", previous || "https://");
    if (input === null) return;
    const raw = input.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const href = normalizeUrl(raw);
    const { from, to } = editor.state.selection;
    if (from === to && !editor.isActive("link")) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: raw,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
  }

  function addImage() {
    if (!editor) return;
    const input = window.prompt("Image URL");
    if (!input || !input.trim()) return;
    editor.chain().focus().setImage({ src: normalizeUrl(input) }).run();
  }

  function addTable() {
    if (!editor) return;
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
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

          <div className="body-field">
            <div className="body-field-head">
              <span className="field-label">Body</span>
              <div className="editor-modes" role="tablist" aria-label="Body editor mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "rich"}
                  className={`mode-tab${mode === "rich" ? " active" : ""}`}
                  onClick={() => switchMode("rich")}
                  disabled={busy}
                >
                  Rich text
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "markdown"}
                  className={`mode-tab${mode === "markdown" ? " active" : ""}`}
                  onClick={() => switchMode("markdown")}
                  disabled={busy}
                >
                  Markdown
                </button>
              </div>
            </div>

            {mode === "rich" ? (
              <>
                <div className="rte">
                  <div className="rte-toolbar" role="toolbar" aria-label="Text formatting">
                    <div className="tool-group">
                      <ToolButton
                        onClick={() => editor?.chain().focus().undo().run()}
                        disabled={!editor || !editor.can().undo()}
                        title="Undo"
                      >
                        &#8630;
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().redo().run()}
                        disabled={!editor || !editor.can().redo()}
                        title="Redo"
                      >
                        &#8631;
                      </ToolButton>
                    </div>

                    <div className="tool-group">
                      <select
                        className="tool-select"
                        aria-label="Text style"
                        value={blockValue}
                        onChange={(e) => setBlock(e.target.value)}
                        disabled={!editor}
                      >
                        <option value="paragraph">Paragraph</option>
                        <option value="h1">Heading 1</option>
                        <option value="h2">Heading 2</option>
                        <option value="h3">Heading 3</option>
                        <option value="h4">Heading 4</option>
                        <option value="codeBlock">Code block</option>
                      </select>
                    </div>

                    <div className="tool-group">
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleBold().run()}
                        active={Boolean(editor?.isActive("bold"))}
                        disabled={!editor}
                        title="Bold"
                      >
                        <strong>B</strong>
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleItalic().run()}
                        active={Boolean(editor?.isActive("italic"))}
                        disabled={!editor}
                        title="Italic"
                      >
                        <em>I</em>
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleUnderline().run()}
                        active={Boolean(editor?.isActive("underline"))}
                        disabled={!editor}
                        title="Underline"
                      >
                        <u>U</u>
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleStrike().run()}
                        active={Boolean(editor?.isActive("strike"))}
                        disabled={!editor}
                        title="Strikethrough"
                      >
                        <s>S</s>
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleCode().run()}
                        active={Boolean(editor?.isActive("code"))}
                        disabled={!editor}
                        title="Inline code"
                      >
                        {"</>"}
                      </ToolButton>
                    </div>

                    <div className="tool-group">
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleBulletList().run()}
                        active={Boolean(editor?.isActive("bulletList"))}
                        disabled={!editor}
                        title="Bullet list"
                      >
                        &bull; List
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                        active={Boolean(editor?.isActive("orderedList"))}
                        disabled={!editor}
                        title="Numbered list"
                      >
                        1. List
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                        active={Boolean(editor?.isActive("blockquote"))}
                        disabled={!editor}
                        title="Quote"
                      >
                        Quote
                      </ToolButton>
                      <ToolButton
                        onClick={() => {
                          if (!editor) return;
                          if (editor.isActive("codeBlock")) {
                            editor.chain().focus().toggleCodeBlock().run();
                          } else {
                            editor.chain().focus().setCodeBlock({ language: "plaintext" }).run();
                          }
                        }}
                        active={isCodeBlock}
                        disabled={!editor}
                        title="Code block"
                      >
                        Code block
                      </ToolButton>
                    </div>

                    <div className="tool-group">
                      <ToolButton
                        onClick={editLink}
                        active={Boolean(editor?.isActive("link"))}
                        disabled={!editor}
                        title="Link"
                      >
                        Link
                      </ToolButton>
                      <ToolButton onClick={addImage} disabled={!editor} title="Image">
                        Image
                      </ToolButton>
                      <ToolButton
                        onClick={addTable}
                        active={Boolean(editor?.isActive("table"))}
                        disabled={!editor}
                        title="Insert table"
                      >
                        Table
                      </ToolButton>
                      <ToolButton
                        onClick={() => editor?.chain().focus().setHorizontalRule().run()}
                        disabled={!editor}
                        title="Horizontal divider"
                      >
                        &mdash;
                      </ToolButton>
                    </div>
                  </div>

                  {isCodeBlock ? (
                    <div className="rte-codebar">
                      <label htmlFor="rte-code-language">Code language</label>
                      <select
                        id="rte-code-language"
                        value={codeLanguage}
                        onChange={(e) =>
                          editor
                            ?.chain()
                            .focus()
                            .updateAttributes("codeBlock", { language: e.target.value })
                            .run()
                        }
                      >
                        {CODE_LANGUAGES.map((language) => (
                          <option key={language.value} value={language.value}>
                            {language.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <EditorContent editor={editor} />
                </div>
                <p className="rte-hint">
                  Choose <strong>Code block</strong> and select its language (C++, C#, HLSL, Python,
                  VEX, …) in the toolbar; it will be syntax-highlighted when the page is viewed.
                </p>
              </>
            ) : (
              <>
                <textarea
                  className="mono body-markdown"
                  rows={16}
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  placeholder="Write Markdown here. Fenced code blocks such as ```cpp are syntax-highlighted on the page."
                  aria-label="Page body (Markdown)"
                />
                <p className="rte-hint">
                  Markdown source mode. Switch to <strong>Rich text</strong> to convert it into
                  formatted content; code fences like ```python, ```csharp or ```hlsl are highlighted
                  when viewed.
                </p>
              </>
            )}
          </div>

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
