import { marked } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

marked.setOptions({ gfm: true, breaks: true });

/**
 * marked wraps standalone images/videos in <p> tags. TipTap treats images and
 * videos as block nodes, so unwrap paragraphs that contain nothing but media to
 * avoid empty paragraphs being left behind when the HTML is loaded into the editor.
 */
function unwrapMediaParagraphs(html: string): string {
  return html.replace(
    /<p>\s*((?:(?:<img\b[^>]*>|<video\b[^>]*>[\s\S]*?<\/video>|<br\s*\/?>)\s*)+)<\/p>/gi,
    (_match, inner: string) => inner.trim()
  );
}

/** Markdown source -> HTML understood by TipTap and the page renderer. */
export function markdownToHtml(md: string): string {
  const html = marked.parse(md || "", { async: false, gfm: true, breaks: true }) as string;
  return unwrapMediaParagraphs(html);
}

const turndown = new TurndownService({
  headingStyle: "atx",
  hr: "---",
  bulletListMarker: "-",
  codeBlockStyle: "fenced",
  emDelimiter: "*",
  strongDelimiter: "**",
  linkStyle: "inlined",
});

turndown.use(gfm);
// Markdown has no underline syntax; keep the inline HTML tag instead of dropping it.
turndown.keep(["u"]);

// Standard GFM strikethrough uses double tildes.
turndown.addRule("strikethrough", {
  filter: (node) => ["DEL", "S", "STRIKE"].includes(node.nodeName),
  replacement: (content) => `~~${content}~~`,
});

function htmlAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

// Standalone images in the editor are block nodes; emit them as their own
// Markdown paragraphs. Images inside a paragraph stay inline.
const INLINE_IMAGE_PARENTS = new Set([
  "P",
  "LI",
  "TD",
  "TH",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "A",
  "BLOCKQUOTE",
]);

// Markdown has no native alignment syntax; aligned media is kept as HTML so
// the `data-align` attribute survives a round-trip through Markdown mode.
const MEDIA_ALIGNMENTS = new Set(["left", "center", "right"]);

turndown.addRule("image", {
  filter: "img",
  replacement: (_content, node) => {
    const element = node as HTMLElement;
    const src = element.getAttribute("src");
    if (!src) return "";
    const rawAlt = (element.getAttribute("alt") || "").replace(/[\r\n]+/g, " ");
    const title = element.getAttribute("title");
    const align = element.getAttribute("data-align") || "";
    if (MEDIA_ALIGNMENTS.has(align)) {
      const attrs = [`src="${htmlAttribute(src)}"`];
      if (rawAlt) attrs.push(`alt="${htmlAttribute(rawAlt)}"`);
      if (title) attrs.push(`title="${htmlAttribute(title)}"`);
      attrs.push(`data-align="${align}"`);
      return `\n\n<img ${attrs.join(" ")}>\n\n`;
    }
    const alt = rawAlt.replace(/\]/g, "\\]");
    const markdown = `![${alt}](${src}${title ? ` "${htmlAttribute(title)}"` : ""})`;
    const parent = element.parentNode as Node | null;
    if (parent && INLINE_IMAGE_PARENTS.has(parent.nodeName)) return markdown;
    return `\n\n${markdown}\n\n`;
  },
});

// Markdown has no native video syntax; keep uploaded videos as inline HTML,
// which marked passes through and the sanitizer allows.
turndown.addRule("video", {
  filter: "video",
  replacement: (_content, node) => {
    const element = node as HTMLElement;
    const src = element.getAttribute("src");
    if (!src) return "";
    const poster = element.getAttribute("poster");
    const align = element.getAttribute("data-align") || "";
    const attrs = [`src="${htmlAttribute(src)}"`];
    if (poster) attrs.push(`poster="${htmlAttribute(poster)}"`);
    if (MEDIA_ALIGNMENTS.has(align)) attrs.push(`data-align="${align}"`);
    return `\n\n<video ${attrs.join(" ")} controls></video>\n\n`;
  },
});

// TipTap wraps table cell contents in <p>; collapse those newlines so tables
// turn into valid GFM pipe tables instead of breaking across paragraphs.
turndown.addRule("tableCell", {
  filter: ["th", "td"],
  replacement: (content, node) => {
    const clean = content.replace(/\s*\n+\s*/g, " ").replace(/\|/g, "\\|").trim();
    const parent = node.parentNode as Node | null;
    const index = parent ? Array.prototype.indexOf.call(parent.childNodes, node) : 1;
    return `${index === 0 ? "| " : " "}${clean} |`;
  },
});

/** TipTap puts a single <p> inside list items and table cells; unwrap those for cleaner Markdown. */
function unwrapSingleParagraphs(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  doc
    .querySelectorAll("li > p:only-child, th > p:only-child, td > p:only-child")
    .forEach((paragraph) => {
      paragraph.replaceWith(...Array.from(paragraph.childNodes));
    });
  return doc.body.innerHTML;
}

/** Rich-text editor HTML -> Markdown source for the Markdown mode. */
export function htmlToMarkdown(html: string): string {
  return turndown.turndown(unwrapSingleParagraphs(html));
}
