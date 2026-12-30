import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

function siteTitle(): string {
  return process.env.SITE_TITLE || "TechDoc";
}

export const metadata: Metadata = {
  title: siteTitle(),
  description: "Notes, guides and technical documentation.",
  icons: { icon: "/icon.png" },
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const title = siteTitle();
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container header-inner">
            <Link href="/" className="brand">
              <span className="brand-mark">TD</span>
              <span>{title}</span>
            </Link>
            <nav className="nav">
              <Link href="/">Posts</Link>
              <Link href="/admin">Admin</Link>
            </nav>
          </div>
        </header>
        <main className="container main">{children}</main>
        <footer className="site-footer">
          <div className="container">
            {title} &middot; self-hosted with Next.js + SQLite
          </div>
        </footer>
      </body>
    </html>
  );
}
