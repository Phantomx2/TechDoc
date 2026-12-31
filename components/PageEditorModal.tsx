"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import TextAlign from "@tiptap/extension-text-align";
import type { Post } from "@/lib/db";
import { buildTree, collectIds, findNode, flattenTree } from "@/lib/tree";
import { CODE_LANGUAGES } from "@/lib/code-languages";
import { htmlToMarkdown, markdownToHtml } from "@/lib/editor-content";
import { AlignedImage, type TextAlignment } from "@/lib/alignment";
import { Video } from "@/lib/video-extension";

type EditorMode = "rich" | "markdown";

const MEDIA_ACCEPT =
  "image/png,image/jpeg,image/gif,image/webp,image/avif,video/mp4,video/webm,video/ogg,video/quicktime";

const MEDIA_MIME_TYPES = new Set(MEDIA_ACCEPT.split(","));

const MEDIA_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "mp4",
  "webm",
  "ogg",
  "ogv",
  "mov",
]);

type UploadedMedia = { url: string; kind: "image" | "video"; name: string };

function isSupportedMediaFile(file: File): boolean {
  const type = (file.type || "").toLowerCase().split(";")[0].trim();
  if (type) return MEDIA_MIME_TYPES.has(type);
  // Some browsers report an empty MIME type for dropped/uploaded files.
  const ext = (file.name || "").split(".").pop()?.toLowerCase() || "";
  return MEDIA_EXTENSIONS.has(ext);
}

function hasFilePayload(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false;
  if ((dataTransfer.files?.length ?? 0) > 0) return true;
  return Array.from(dataTransfer.types || []).includes("Files");
}

type Draft = {
  id: number | null;
  slug: string;
  title: string;
  excerpt: string;
  show_toc: boolean;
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
      show_toc: Boolean(post.show_toc),
      published: Boolean(post.published),
      parent_id: post.parent_id ?? null,
    };
  }
  return {
    id: null,
    slug: "",
    title: "",
    excerpt: "",
    show_toc: false,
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
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const insertRichFilesRef = useRef<(files: File[], position?: number) => void>(() => {});

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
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
      AlignedImage.configure({ inline: false, allowBase64: false }),
      Video,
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
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter(isSupportedMediaFile);
        if (files.length === 0) return false;
        event.preventDefault();
        insertRichFilesRef.current(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter(isSupportedMediaFile);
        if (files.length === 0) return false;
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        insertRichFilesRef.current(files, coords?.pos);
        return true;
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
    setUploadError("");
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

  async function uploadFiles(files: File[]): Promise<UploadedMedia[]> {
    const uploaded: UploadedMedia[] = [];
    for (const file of files) {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/media", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        kind?: "image" | "video";
        name?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || `Could not upload ${file.name || "file"}.`);
      }
      uploaded.push({
        url: data.url,
        kind: data.kind === "video" ? "video" : "image",
        name: data.name || file.name || "media",
      });
    }
    return uploaded;
  }

  async function uploadFilesForRich(files: File[], position?: number) {
    if (!editor || files.length === 0) return;
    const insertAt = position ?? editor.state.selection.from;
    setUploadError("");
    setUploading((count) => count + files.length);
    try {
      const uploaded = await uploadFiles(files);
      if (editor.isDestroyed) return;
      const nodes = uploaded.map((item) =>
        item.kind === "video"
          ? { type: "video", attrs: { src: item.url } }
          : { type: "image", attrs: { src: item.url, alt: item.name } }
      );
      const safePos = Math.max(0, Math.min(insertAt, editor.state.doc.content.size));
      editor.chain().focus().setTextSelection(safePos).insertContent(nodes).run();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading((count) => Math.max(0, count - files.length));
    }
  }

  function markdownForMedia(item: UploadedMedia): string {
    if (item.kind === "video") {
      return `<video src="${item.url}" controls></video>`;
    }
    const alt = item.name.replace(/[\r\n]+/g, " ").replace(/\]/g, "\\]");
    return `![${alt}](${item.url})`;
  }

  async function uploadFilesForMarkdown(files: File[], start: number, end: number) {
    if (files.length === 0) return;
    setUploadError("");
    setUploading((count) => count + files.length);
    try {
      const uploaded = await uploadFiles(files);
      const snippet = uploaded.map(markdownForMedia).join("\n\n");
      setMarkdown((current) => {
        const from = Math.max(0, Math.min(start, current.length));
        const to = Math.max(from, Math.min(end, current.length));
        const before = current.slice(0, from);
        const after = current.slice(to);
        const prefix = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
        const suffix = after && !after.startsWith("\n\n") ? (after.startsWith("\n") ? "\n" : "\n\n") : "";
        return `${before}${prefix}${snippet}${suffix}${after}`;
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading((count) => Math.max(0, count - files.length));
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploading > 0) return;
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

  const mediaSelected = Boolean(editor && (editor.isActive("image") || editor.isActive("video")));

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

  function applyAlignment(alignment: TextAlignment) {
    if (!editor) return;
    if (editor.isActive("image") || editor.isActive("video")) {
      if (alignment === "justify") return;
      const type = editor.isActive("image") ? "image" : "video";
      editor.chain().focus().updateAttributes(type, { textAlign: alignment }).run();
      return;
    }
    editor.chain().focus().setTextAlign(alignment).run();
  }

  function alignmentActive(alignment: TextAlignment) {
    if (!editor) return false;
    if (editor.isActive({ textAlign: alignment })) return true;
    if (alignment !== "left") return false;
    if (editor.isActive("image") || editor.isActive("video")) {
      return !editor.getAttributes("image").textAlign && !editor.getAttributes("video").textAlign;
    }
    if (editor.isActive("paragraph")) return !editor.getAttributes("paragraph").textAlign;
    if (editor.isActive("heading")) return !editor.getAttributes("heading").textAlign;
    return false;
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

  function addTable() {
    if (!editor) return;
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }

  insertRichFilesRef.current = uploadFilesForRich;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="page-editor-title"
        onDragOver={(e) => {
          const target = e.target as HTMLElement;
          if (!target.closest?.(".rte-content, .body-markdown")) e.preventDefault();
        }}
        onDrop={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest?.(".rte-content, .body-markdown")) return;
          const files = Array.from(e.dataTransfer?.files ?? []).filter(isSupportedMediaFile);
          if (files.length === 0) return;
          e.preventDefault();
          if (mode === "rich") {
            void uploadFilesForRich(files, editor?.state.doc.content.size);
          } else {
            void uploadFilesForMarkdown(files, markdown.length, markdown.length);
          }
        }}
      >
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
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={MEDIA_ACCEPT}
                    multiple
                    className="rte-file-input"
                    aria-label="Upload image or video"
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      e.target.value = "";
                      if (files.length > 0) void uploadFilesForRich(files);
                    }}
                  />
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
                        onClick={() => applyAlignment("left")}
                        active={alignmentActive("left")}
                        disabled={!editor}
                        title="Align left"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <line x1="3" y1="6" x2="21" y2="6" />
                          <line x1="3" y1="12" x2="15" y2="12" />
                          <line x1="3" y1="18" x2="18" y2="18" />
                        </svg>
                      </ToolButton>
                      <ToolButton
                        onClick={() => applyAlignment("center")}
                        active={alignmentActive("center")}
                        disabled={!editor}
                        title="Align center"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <line x1="3" y1="6" x2="21" y2="6" />
                          <line x1="6" y1="12" x2="18" y2="12" />
                          <line x1="4" y1="18" x2="20" y2="18" />
                        </svg>
                      </ToolButton>
                      <ToolButton
                        onClick={() => applyAlignment("right")}
                        active={alignmentActive("right")}
                        disabled={!editor}
                        title="Align right"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <line x1="3" y1="6" x2="21" y2="6" />
                          <line x1="9" y1="12" x2="21" y2="12" />
                          <line x1="6" y1="18" x2="21" y2="18" />
                        </svg>
                      </ToolButton>
                      <ToolButton
                        onClick={() => applyAlignment("justify")}
                        active={alignmentActive("justify")}
                        disabled={!editor || mediaSelected}
                        title="Justify"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <line x1="3" y1="6" x2="21" y2="6" />
                          <line x1="3" y1="12" x2="21" y2="12" />
                          <line x1="3" y1="18" x2="21" y2="18" />
                        </svg>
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
                      <ToolButton
                        onClick={() => fileInputRef.current?.click()}
                        disabled={!editor}
                        title="Insert image or video"
                      >
                        Image / Video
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
                  Drag and drop or paste pictures and videos straight into the page, or use{" "}
                  <strong>Image / Video</strong>. Choose <strong>Code block</strong> and pick a
                  language (C++, C#, HLSL, Python, VEX, …) for syntax highlighting.
                </p>
              </>
            ) : (
              <>
                <textarea
                  className="mono body-markdown"
                  rows={16}
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  onPaste={(e: ReactClipboardEvent<HTMLTextAreaElement>) => {
                    const files = Array.from(e.clipboardData.files ?? []).filter(isSupportedMediaFile);
                    if (files.length === 0) return;
                    e.preventDefault();
                    const el = e.currentTarget;
                    void uploadFilesForMarkdown(files, el.selectionStart, el.selectionEnd);
                  }}
                  onDragOver={(e: ReactDragEvent<HTMLTextAreaElement>) => {
                    if (hasFilePayload(e.dataTransfer)) e.preventDefault();
                  }}
                  onDrop={(e: ReactDragEvent<HTMLTextAreaElement>) => {
                    const files = Array.from(e.dataTransfer.files ?? []).filter(isSupportedMediaFile);
                    if (files.length === 0) return;
                    e.preventDefault();
                    const el = e.currentTarget;
                    void uploadFilesForMarkdown(files, el.selectionStart, el.selectionEnd);
                  }}
                  placeholder="Write Markdown here. Fenced code blocks such as ```cpp are syntax-highlighted on the page."
                  aria-label="Page body (Markdown)"
                />
                <p className="rte-hint">
                  Markdown source mode. Switch to <strong>Rich text</strong> to convert it into
                  formatted content; code fences like ```python, ```csharp or ```hlsl are highlighted
                  when viewed. Dropped or pasted images and videos are added as Markdown/HTML.
                </p>
              </>
            )}

            {uploading > 0 || uploadError ? (
              <div className="rte-upload-bar">
                {uploading > 0 ? (
                  <span className="rte-upload-status" role="status">
                    Uploading {uploading} file{uploading === 1 ? "" : "s"}…
                  </span>
                ) : null}
                {uploadError ? (
                  <span className="rte-upload-error" role="alert">
                    {uploadError}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={draft.show_toc}
              onChange={(e) => setDraft({ ...draft, show_toc: e.target.checked })}
            />{" "}
            Show table of contents (built from headings)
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
            <button type="submit" className="btn primary" disabled={busy || uploading > 0}>
              {busy ? "Saving…" : uploading > 0 ? "Uploading…" : "Save page"}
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
