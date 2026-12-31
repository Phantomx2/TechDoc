export type TocEntry = {
  id: string;
  text: string;
  level: number;
};

function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => {
      const code = parseInt(hex, 16);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    })
    .replace(/&#(\d+);/g, (match, decimal) => {
      const code = parseInt(decimal, 10);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function headingSlug(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

/**
 * Add unique `id` attributes to headings in rendered body HTML and collect them
 * into a table of contents. Headings without text are left untouched.
 */
export function addHeadingAnchors(html: string): { html: string; toc: TocEntry[] } {
  const headingPattern = /<h([1-6])(\s[^>]*)?>([\s\S]*?)<\/h\1>/gi;
  const usedIds = new Set<string>();
  const toc: TocEntry[] = [];

  const output = html.replace(
    headingPattern,
    (match, levelValue: string, attrs: string | undefined, inner: string) => {
      const text = decodeEntities(inner.replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
      if (!text) return match;

      const base = headingSlug(text);
      let id = base;
      let suffix = 2;
      while (usedIds.has(id)) {
        id = `${base}-${suffix}`;
        suffix += 1;
      }
      usedIds.add(id);
      toc.push({ id, text, level: Number(levelValue) });

      // Stored HTML is sanitized without heading ids; strip any stray id just in case.
      const cleanedAttrs = (attrs || "").replace(
        /\sid\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
        ""
      );
      return `<h${levelValue} id="${id}"${cleanedAttrs}>${inner}</h${levelValue}>`;
    }
  );

  return { html: output, toc };
}
