import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { listPublishedPosts } from "@/lib/db";
import { buildTree } from "@/lib/tree";
import { isAuthenticated } from "@/lib/session";
import {
  THEME_COOKIE_NAME,
  getSiteSettings,
  parseTheme,
  siteLogoUrl,
} from "@/lib/settings";
import { APP_VERSION } from "@/lib/version";
import SidebarTree, { type SidebarNode } from "@/components/SidebarTree";
import SearchBar from "@/components/SearchBar";
import SignOutButton from "@/components/SignOutButton";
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

export default async function RootLayout({ children }: { children: ReactNode }) {
  const title = siteTitle();
  const authed = await isAuthenticated();
  const settings = getSiteSettings();
  const logoUrl = siteLogoUrl(settings);
  const cookieStore = await cookies();
  const activeTheme = parseTheme(cookieStore.get(THEME_COOKIE_NAME)?.value) ?? settings.theme;

  let tree: SidebarNode[] = [];
  if (authed) {
    tree = buildTree(
      listPublishedPosts().map(({ id, parent_id, title: pageTitle, slug }) => ({
        id,
        parent_id,
        title: pageTitle,
        slug,
      }))
    );
  }

  return (
    <html lang="en" data-theme={activeTheme}>
      <body>
        <header className="site-header">
          <div className="container-wide header-inner">
            <Link href={authed ? "/" : "/login"} className="brand">
              {/* A plain img avoids the runtime image optimizer in standalone builds. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoUrl} alt={title} className="brand-logo" width={125} height={40} />
            </Link>
            {authed ? <SearchBar /> : null}
            {authed ? (
              <nav className="nav" aria-label="Account">
                <Link href="/">Home</Link>
                <Link href="/settings">Settings</Link>
                <SignOutButton />
              </nav>
            ) : null}
          </div>
        </header>

        {authed ? (
          <div className="container-wide shell">
            <SidebarTree tree={tree} />
            <main className="content">{children}</main>
          </div>
        ) : (
          <main className="auth-main">{children}</main>
        )}

        <footer className="site-footer">
          <div className="container-wide footer-inner">
            <span>
              {title} &middot; self-hosted with Next.js + SQLite
            </span>
            <span className="footer-version">v{APP_VERSION}</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
