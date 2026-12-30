import Link from "next/link";
import { listPublishedPosts } from "@/lib/db";

export const dynamic = "force-dynamic";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function HomePage() {
  const posts = listPublishedPosts();
  return (
    <>
      <section className="hero">
        <h1>Notes, guides &amp; documentation</h1>
        <p>Long-form technical notes, published from a tiny Next.js + SQLite app.</p>
      </section>

      {posts.length === 0 ? (
        <p className="empty">No posts published yet.</p>
      ) : (
        <ul className="post-list">
          {posts.map((post) => (
            <li key={post.id} className="post-card">
              <h2>
                <Link href={`/posts/${post.slug}`}>{post.title}</Link>
              </h2>
              <time dateTime={post.created_at}>{formatDate(post.created_at)}</time>
              {post.excerpt ? <p>{post.excerpt}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
