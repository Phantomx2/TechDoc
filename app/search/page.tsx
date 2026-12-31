import Link from "next/link";
import type { Metadata } from "next";
import { listPublishedPosts } from "@/lib/db";
import { buildTree, findPath } from "@/lib/tree";
import { getSearchTerms, searchPosts } from "@/lib/search";
import { isAuthenticated, requireAuth } from "@/lib/session";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!text || terms.length === 0) return <>{text}</>;
  const orderedTerms = [...terms].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${orderedTerms.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? <mark key={index}>{part}</mark> : part
      )}
    </>
  );
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (!(await isAuthenticated())) return { title: "Sign in" };
  const { q } = await searchParams;
  const raw = Array.isArray(q) ? q[0] : q;
  const query = (raw ?? "").trim().slice(0, 200);
  const site = process.env.SITE_TITLE || "TechDoc";
  return { title: query ? `Search: ${query} · ${site}` : `Search · ${site}` };
}

export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const raw = Array.isArray(q) ? q[0] : q;
  const query = (raw ?? "").trim().slice(0, 200);
  await requireAuth(query ? `/search?q=${encodeURIComponent(query)}` : "/search");

  const posts = listPublishedPosts();
  const results = searchPosts(posts, query);
  const tree = buildTree(posts);
  const terms = getSearchTerms(query);

  return (
    <section className="search-page">
      <div className="search-head">
        <h1>Search</h1>
        {query ? (
          <p className="search-summary">
            {results.length} result{results.length === 1 ? "" : "s"} for{" "}
            <strong>&ldquo;{query}&rdquo;</strong>
          </p>
        ) : (
          <p className="search-summary">
            Find published pages by their title, excerpt or content.
          </p>
        )}
      </div>

      {!query ? (
        <p className="empty">Type a word or phrase in the search bar above to get started.</p>
      ) : results.length === 0 ? (
        <p className="empty">
          No pages matched <strong>&ldquo;{query}&rdquo;</strong>. Try different keywords.
        </p>
      ) : (
        <ul className="search-results">
          {results.map(({ post, snippet }) => {
            const trail = findPath(tree, (node) => node.id === post.id) ?? [];
            const ancestors = trail.slice(0, -1);
            return (
              <li key={post.id} className="search-result">
                <div className="search-result-path">
                  {ancestors.length === 0 ? (
                    <span>Top level</span>
                  ) : (
                    ancestors.map((node, index) => (
                      <span key={node.id}>
                        {index > 0 ? (
                          <span className="crumb-sep" aria-hidden="true">
                            {" "}
                            /{" "}
                          </span>
                        ) : null}
                        <Link href={`/posts/${node.slug}`}>{node.title}</Link>
                      </span>
                    ))
                  )}
                </div>
                <h2>
                  <Link href={`/posts/${post.slug}`}>
                    <Highlight text={post.title} terms={terms} />
                  </Link>
                </h2>
                {post.excerpt ? (
                  <p className="search-result-excerpt">
                    <Highlight text={post.excerpt} terms={terms} />
                  </p>
                ) : null}
                {snippet ? (
                  <p className="search-result-snippet">
                    <Highlight text={snippet} terms={terms} />
                  </p>
                ) : null}
                <time dateTime={post.updated_at}>Updated {formatDate(post.updated_at)}</time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
