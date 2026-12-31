import type { Post } from "@/lib/db";

export type SearchResult = {
  post: Post;
  snippet: string;
  score: number;
};

const MAX_QUERY_LENGTH = 200;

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

function normalizeWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

function htmlToPlainText(html: string): string {
  return normalizeWhitespace(
    decodeEntities(
      (html ?? "")
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]*>/g, " ")
    )
  );
}

function markdownToPlainText(markdown: string): string {
  const code: string[] = [];
  const stashCode = (value: string) => {
    code.push(value);
    return ` \u0001${code.length - 1}\u0001 `;
  };

  let text = markdown ?? "";
  // Protect code first so identifiers like inline_token keep their underscores.
  text = text.replace(/```[^\n]*\n?([\s\S]*?)```/g, (_match, value: string) => stashCode(value));
  text = text.replace(/~~~[^\n]*\n?([\s\S]*?)~~~/g, (_match, value: string) => stashCode(value));
  text = text.replace(/`([^`\n]+)`/g, (_match, value: string) => stashCode(value));
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, " ");
  text = text.replace(/^\s{0,3}>\s?/gm, " ");
  text = text.replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, " ");
  text = text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
  text = text.replace(/__([^_\n]+)__/g, "$1");
  text = text.replace(/\*([^*\n]+)\*/g, "$1");
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,;:!?])/gm, "$1$2");
  text = text.replace(/~~([^~\n]+)~~/g, "$1");
  text = text.replace(/<\/?[a-z][^>]*>/gi, " ");
  text = text.replace(/\u0001(\d+)\u0001/g, (_match, index: string) => code[Number(index)] ?? "");
  return normalizeWhitespace(decodeEntities(text));
}

/** Plain text used for matching and snippets, regardless of how the page body is stored. */
export function pageBodyPlainText(body: string, format: Post["body_format"] | string): string {
  return format === "markdown" ? markdownToPlainText(body) : htmlToPlainText(body);
}

/** Split a search query into unique lower-case terms. */
export function getSearchTerms(query: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const word of query.trim().toLowerCase().split(/\s+/)) {
    const term = word.trim();
    if (!term || seen.has(term)) continue;
    seen.add(term);
    terms.push(term);
  }
  return terms;
}

function buildSnippet(plainText: string, terms: string[]): string {
  if (!plainText) return "";
  const lower = plainText.toLowerCase();
  let index = -1;
  for (const term of terms) {
    const found = lower.indexOf(term);
    if (found !== -1 && (index === -1 || found < index)) index = found;
  }
  if (index === -1) {
    // The match may have been in the title or excerpt; still show a bit of body context.
    return plainText.length > 200 ? `${plainText.slice(0, 200).trim()}…` : plainText;
  }

  const radiusBefore = 90;
  const maxLength = 240;
  let start = Math.max(0, index - radiusBefore);
  if (start > 0) {
    const space = plainText.indexOf(" ", start);
    if (space !== -1 && space < index) start = space + 1;
  }
  let end = Math.min(plainText.length, start + maxLength);
  if (end < plainText.length) {
    const space = plainText.lastIndexOf(" ", end);
    if (space > index) end = space;
  }
  const snippet = plainText.slice(start, end).trim();
  return `${start > 0 ? "…" : ""}${snippet}${end < plainText.length ? "…" : ""}`;
}

/**
 * Search published pages by title, excerpt and body content.
 * Every query term must appear somewhere in the page (AND search).
 */
export function searchPosts(posts: Post[], rawQuery: string): SearchResult[] {
  const query = rawQuery.trim().slice(0, MAX_QUERY_LENGTH).toLowerCase();
  const terms = getSearchTerms(query);
  if (terms.length === 0) return [];
  const phrase = normalizeWhitespace(query);

  const results: SearchResult[] = [];
  for (const post of posts) {
    const title = post.title.toLowerCase();
    const excerpt = post.excerpt.toLowerCase();
    const bodyPlain = pageBodyPlainText(post.body, post.body_format);
    const body = bodyPlain.toLowerCase();
    const haystack = `${title}\n${excerpt}\n${body}`;
    if (!terms.every((term) => haystack.includes(term))) continue;

    let score = 0;
    for (const term of terms) {
      if (title.includes(term)) score += 20;
      if (excerpt.includes(term)) score += 6;
      if (body.includes(term)) score += 1;
    }
    if (title.includes(phrase)) score += 15;
    if (excerpt.includes(phrase)) score += 5;

    results.push({
      post,
      snippet: buildSnippet(bodyPlain, terms),
      score,
    });
  }

  results.sort(
    (a, b) =>
      b.score - a.score || a.post.title.localeCompare(b.post.title, undefined, { sensitivity: "base" })
  );
  return results;
}
