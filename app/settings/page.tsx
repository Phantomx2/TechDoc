import type { Metadata } from "next";
import { adminUsername } from "@/lib/auth";
import { canEdit, isAdmin, requireAuth } from "@/lib/session";
import { getSiteSettings, siteLogoUrl } from "@/lib/settings";
import { getExportStats } from "@/lib/transfer";
import { listUsers } from "@/lib/users";
import ContentTransferPanel from "@/components/settings/ContentTransferPanel";
import ThemeSettingsPanel from "@/components/settings/ThemeSettingsPanel";
import UsersPanel from "@/components/settings/UsersPanel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const session = await requireAuth("/settings");
  const settings = getSiteSettings();
  const stats = await getExportStats();
  const allowSettings = canEdit(session.role);
  const admin = isAdmin(session.role);

  return (
    <div className="settings-page">
      <div className="settings-head">
        <h1>Settings</h1>
        <p className="muted">
          Manage content backups, site appearance and user accounts.
        </p>
      </div>

      {allowSettings || admin ? (
        <nav className="settings-nav" aria-label="Settings sections">
          {allowSettings ? <a href="#content">Content &amp; media</a> : null}
          {allowSettings ? <a href="#theme">Theme</a> : null}
          {admin ? <a href="#users">Users</a> : null}
        </nav>
      ) : null}

      {allowSettings ? (
        <>
          <ContentTransferPanel postCount={stats.posts} mediaCount={stats.mediaFiles} />
          <ThemeSettingsPanel
            initialTheme={settings.theme}
            initialLogoUrl={siteLogoUrl(settings)}
            hasCustomLogo={Boolean(settings.logoFile)}
          />
        </>
      ) : (
        <div className="settings-empty">
          <p>
            <strong>Read-only account.</strong>
          </p>
          <p className="muted">
            Your account can view documentation but cannot change pages or site settings.
          </p>
        </div>
      )}

      {admin ? <UsersPanel initialUsers={listUsers()} adminUsername={adminUsername()} /> : null}
    </div>
  );
}
