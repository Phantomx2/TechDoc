import Link from "next/link";
import { listAllPosts, listPublishedPosts } from "@/lib/db";
import { buildTree } from "@/lib/tree";
import { canEdit, requireAuth } from "@/lib/session";
import HomeActions from "@/components/HomeActions";

export const dynamic = "force-dynamic";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default async function HomePage() {
  const session = await requireAuth("/");
  const allPosts = listAllPosts();
  const tree = buildTree(listPublishedPosts());

  return (
    <>
      <section className="hero home-head">
        <div>
          <h1>Notes, guides &amp; documentation</h1>
          <p>
            Browse the knowledge base from the navigation tree, or start from one of the top-level
            pages below.
          </p>
        </div>
        {canEdit(session.role) ? <HomeActions allPosts={allPosts} /> : null}
      </section>

      {tree.length === 0 ? (
        <p className="empty">No pages published yet.</p>
      ) : (
        <ul className="post-list">
          {tree.map((node) => (
            <li key={node.id} className="post-card">
              <h2>
                <Link href={`/posts/${node.slug}`}>{node.title}</Link>
              </h2>
              <time dateTime={node.updated_at}>{formatDate(node.updated_at)}</time>
              {node.excerpt ? <p>{node.excerpt}</p> : null}
              {node.children.length > 0 ? (
                <p className="child-count">
                  {node.children.length} sub-page{node.children.length === 1 ? "" : "s"}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
