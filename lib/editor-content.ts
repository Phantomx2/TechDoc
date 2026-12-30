import { marked } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

marked.setOptions({ gfm: true, breaks: true });

/** Markdown source -> HTML understood by TipTap and the page renderer. */
export function markdownToHtml(md: string): string {
  return marked.parse(md || "", { async: false, gfm: true, breaks: true }) as string;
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
