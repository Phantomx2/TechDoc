import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { listPublishedPosts } from "@/lib/db";
import { buildTree } from "@/lib/tree";
import SidebarTree, { type SidebarNode } from "@/components/SidebarTree";
import "./globals.css";

export const dynamic = "force-dynamic";

function siteTitle(): string {
  return process.env.SITE_TITLE || "TechDoc";
}

export const metadata: Metadata = {
  title: siteTitle(),
  description: "Notes, guides and technical documentation.",
  icons: { icon: "/icon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const title = siteTitle();
  const tree: SidebarNode[] = buildTree(
    listPublishedPosts().map(({ id, parent_id, title: pageTitle, slug }) => ({
      id,
      parent_id,
      title: pageTitle,
      slug,
    }))
  );

  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container-wide header-inner">
            <Link href="/" className="brand">
              <span className="brand-mark">TD</span>
              <span>{title}</span>
            </Link>
            <nav className="nav">
              <Link href="/">Home</Link>
              <Link href="/admin">Admin</Link>
            </nav>
          </div>
        </header>

        <div className="container-wide shell">
          <SidebarTree tree={tree} />
          <main className="content">{children}</main>
        </div>

        <footer className="site-footer">
          <div className="container-wide">{title} &middot; self-hosted with Next.js + SQLite</div>
        </footer>
      </body>
    </html>
  );
}
