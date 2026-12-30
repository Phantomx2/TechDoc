import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

marked.setOptions({ gfm: true, breaks: true });

const ALLOWED_TAGS = sanitizeHtml.defaults.allowedTags.concat(["img", "del", "input"]);

const ALLOWED_ATTRIBUTES = {
  ...sanitizeHtml.defaults.allowedAttributes,
  a: ["href", "name", "target", "rel"],
  img: ["src", "alt", "title", "width", "height"],
  code: ["class"],
  th: ["colspan", "rowspan", "colwidth", "align"],
  td: ["colspan", "rowspan", "colwidth", "align"],
  input: ["type", "checked", "disabled"],
};

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: ALLOWED_ATTRIBUTES,
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href || "";
      const external = /^https?:\/\//i.test(href);
      return {
        tagName,
        attribs: {
          ...attribs,
          ...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {}),
        },
      };
    },
  },
};

/** Clean HTML from the rich-text editor (or rendered Markdown) before storing/showing it. */
export function sanitizeRichHtml(html: string): string {
  return sanitizeHtml(html ?? "", SANITIZE_OPTIONS);
}

export async function renderMarkdown(md: string): Promise<string> {
  const raw = await marked.parse(md ?? "");
  return sanitizeRichHtml(raw);
}

export async function renderPageBody(
  body: string,
  format: "html" | "markdown" | string
): Promise<string> {
  if (format === "markdown") return renderMarkdown(body);
  return sanitizeRichHtml(body);
}
