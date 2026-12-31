import type { Metadata } from "next";
import { requireAuth } from "@/lib/session";
import { getSiteSettings, siteLogoUrl } from "@/lib/settings";
import { getExportStats } from "@/lib/transfer";
import ContentTransferPanel from "@/components/settings/ContentTransferPanel";
import ThemeSettingsPanel from "@/components/settings/ThemeSettingsPanel";
import UsersPanel from "@/components/settings/UsersPanel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  await requireAuth("/settings");
  const settings = getSiteSettings();
  const stats = await getExportStats();

  return (
    <div className="settings-page">
      <div className="settings-head">
        <h1>Settings</h1>
        <p className="muted">
          Manage content backups, site appearance and user accounts.
        </p>
      </div>

      <nav className="settings-nav" aria-label="Settings sections">
        <a href="#content">Content &amp; media</a>
        <a href="#theme">Theme</a>
        <a href="#users">Users</a>
      </nav>

      <ContentTransferPanel postCount={stats.posts} mediaCount={stats.mediaFiles} />
      <ThemeSettingsPanel
        initialTheme={settings.theme}
        initialLogoUrl={siteLogoUrl(settings)}
        hasCustomLogo={Boolean(settings.logoFile)}
      />
      <UsersPanel />
    </div>
  );
}
