import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublishedPostBySlug } from "@/lib/db";
import { renderMarkdown } from "@/lib/markdown";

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
  const { slug } = await params;
  const post = getPublishedPostBySlug(decodeURIComponent(slug));
  if (!post) return { title: "Post not found" };
  return {
    title: `${post.title} · ${process.env.SITE_TITLE || "TechDoc"}`,
    description: post.excerpt || undefined,
  };
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPublishedPostBySlug(decodeURIComponent(slug));
  if (!post) notFound();
  const html = await renderMarkdown(post.body);

  return (
    <article className="post">
      <p className="back">
        <Link href="/">&larr; All posts</Link>
      </p>
      <h1>{post.title}</h1>
      <time dateTime={post.created_at}>{formatDate(post.created_at)}</time>
      {post.excerpt ? <p className="post-excerpt">{post.excerpt}</p> : null}
      <div className="post-body" dangerouslySetInnerHTML={{ __html: html }} />
    </article>
  );
}
