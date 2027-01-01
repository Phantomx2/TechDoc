import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { listAllPosts, listPublishedPosts } from "@/lib/db";
import { buildTree, findPath } from "@/lib/tree";
import { canEdit, isAuthenticated, requireAuth } from "@/lib/session";
import { renderPageBody } from "@/lib/markdown";
import { addHeadingAnchors, type TocEntry } from "@/lib/toc";
import PostActions from "@/components/PostActions";
import PostBody from "@/components/PostBody";
import TableOfContents from "@/components/TableOfContents";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!(await isAuthenticated())) return { title: "Sign in" };
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const post = listPublishedPosts().find((page) => page.slug === decoded);
  if (!post) return { title: "Page not found" };
  return {
    title: `${post.title} · ${process.env.SITE_TITLE || "TechDoc"}`,
    description: post.excerpt || undefined,
  };
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const session = await requireAuth(`/posts/${encodeURIComponent(decoded)}`);

  const posts = listPublishedPosts();
  const post = posts.find((page) => page.slug === decoded);
  if (!post) notFound();

  const allPosts = listAllPosts();
  const tree = buildTree(posts);
  const trail = findPath(tree, (node) => node.slug === decoded) ?? [];
  const current = trail[trail.length - 1];
  const ancestors = trail.slice(0, -1);
  const children = current ? current.children : [];

  let html = await renderPageBody(post.body, post.body_format);
  let toc: TocEntry[] = [];
  if (post.show_toc) {
    ({ html, toc } = addHeadingAnchors(html));
  }

  return (
    <article className="post">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        {ancestors.map((node) => (
          <span key={node.id} className="crumb">
            <span className="crumb-sep" aria-hidden="true">
              /
            </span>
            <Link href={`/posts/${node.slug}`}>{node.title}</Link>
          </span>
        ))}
        <span className="crumb">
          <span className="crumb-sep" aria-hidden="true">
            /
          </span>
          <span aria-current="page">{post.title}</span>
        </span>
      </nav>

      <div className="post-head">
        <div className="post-heading">
          <h1>{post.title}</h1>
          <time dateTime={post.updated_at}>Updated {formatDate(post.updated_at)}</time>
        </div>
        {canEdit(session.role) ? <PostActions post={post} allPosts={allPosts} /> : null}
      </div>

      {post.excerpt ? <p className="post-excerpt">{post.excerpt}</p> : null}
      {post.show_toc ? <TableOfContents entries={toc} /> : null}
      <PostBody html={html} />

      {children.length > 0 ? (
        <section className="child-pages" aria-label="Child pages">
          <h2>Child pages</h2>
          <ul className="child-list">
            {children.map((child) => (
              <li key={child.id}>
                <Link href={`/posts/${child.slug}`} className="child-card">
                  <span className="child-title">{child.title}</span>
                  {child.excerpt ? <span className="child-excerpt">{child.excerpt}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
