"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Theme = "dark" | "light";

type ThemeResponse = { theme?: Theme; error?: string };
type LogoResponse = { logoUrl?: string; filename?: string; error?: string };

export default function ThemeSettingsPanel({
  initialTheme,
  initialLogoUrl,
  hasCustomLogo: initialHasCustomLogo,
  canManageLogo,
}: {
  initialTheme: Theme;
  initialLogoUrl: string;
  hasCustomLogo: boolean;
  canManageLogo: boolean;
}) {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [savedTheme, setSavedTheme] = useState<Theme>(initialTheme);
  const [themeBusy, setThemeBusy] = useState(false);
  const [themeError, setThemeError] = useState("");
  const [themeNotice, setThemeNotice] = useState("");

  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [hasCustomLogo, setHasCustomLogo] = useState(initialHasCustomLogo);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [logoNotice, setLogoNotice] = useState("");

  async function saveTheme() {
    if (theme === savedTheme) return;
    setThemeBusy(true);
    setThemeError("");
    setThemeNotice("");
    try {
      const res = await fetch("/api/settings/theme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme }),
      });
      const data = (await res.json().catch(() => ({}))) as ThemeResponse;
      if (!res.ok) {
        setThemeError(data.error || "Could not save the theme.");
        return;
      }
      setSavedTheme(theme);
      document.documentElement.dataset.theme = theme;
      setThemeNotice(`${theme === "light" ? "Light" : "Dark"} theme saved.`);
      router.refresh();
    } catch {
      setThemeError("Network error. Try again.");
    } finally {
      setThemeBusy(false);
    }
  }

  async function uploadLogo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = logoInputRef.current?.files?.[0];
    if (!file) {
      setLogoError("Choose an image file to upload.");
      return;
    }
    setLogoBusy(true);
    setLogoError("");
    setLogoNotice("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/settings/logo", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as LogoResponse;
      if (!res.ok) {
        setLogoError(data.error || "Logo upload failed.");
        return;
      }
      setLogoUrl(data.logoUrl || "/logo.png");
      setHasCustomLogo(Boolean(data.filename));
      setLogoNotice("Header logo updated.");
      if (logoInputRef.current) logoInputRef.current.value = "";
      router.refresh();
    } catch {
      setLogoError("Network error. Try again.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function resetLogo() {
    setLogoBusy(true);
    setLogoError("");
    setLogoNotice("");
    try {
      const res = await fetch("/api/settings/logo", { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as LogoResponse;
      if (!res.ok) {
        setLogoError(data.error || "Could not reset the logo.");
        return;
      }
      setLogoUrl(data.logoUrl || "/logo.png");
      setHasCustomLogo(false);
      setLogoNotice("Default logo restored.");
      if (logoInputRef.current) logoInputRef.current.value = "";
      router.refresh();
    } catch {
      setLogoError("Network error. Try again.");
    } finally {
      setLogoBusy(false);
    }
  }

  return (
    <section id="theme" className="settings-section">
      <div className="settings-section-head">
        <div>
          <h2>Theme</h2>
          <p className="muted">
            {canManageLogo
              ? "Choose the site color theme and the logo shown in the header."
              : "Choose the color theme for your account."}
          </p>
        </div>
      </div>

      <div className="settings-group">
        <h3>Color theme</h3>
        <div className="theme-options" role="radiogroup" aria-label="Color theme">
          <label className={`theme-option ${theme === "dark" ? "selected" : ""}`}>
            <input
              type="radio"
              name="theme"
              value="dark"
              checked={theme === "dark"}
              disabled={themeBusy}
              onChange={() => {
                setTheme("dark");
                setThemeNotice("");
                setThemeError("");
              }}
            />
            <span className="theme-option-text">
              <strong>Dark</strong>
              <span className="muted">Deep navy panels with soft light text.</span>
            </span>
          </label>
          <label className={`theme-option ${theme === "light" ? "selected" : ""}`}>
            <input
              type="radio"
              name="theme"
              value="light"
              checked={theme === "light"}
              disabled={themeBusy}
              onChange={() => {
                setTheme("light");
                setThemeNotice("");
                setThemeError("");
              }}
            />
            <span className="theme-option-text">
              <strong>Light</strong>
              <span className="muted">Bright background with dark text.</span>
            </span>
          </label>
        </div>
        <div className="settings-actions">
          <button
            type="button"
            className="btn primary"
            onClick={saveTheme}
            disabled={themeBusy || theme === savedTheme}
          >
            {themeBusy ? "Saving…" : "Save theme"}
          </button>
        </div>
        {themeError ? (
          <p className="error" role="alert">
            {themeError}
          </p>
        ) : null}
        {themeNotice ? (
          <p className="notice" role="status">
            {themeNotice}
          </p>
        ) : null}
      </div>

      {canManageLogo ? (
        <>
          <div className="settings-divider" />

          <form className="settings-group" onSubmit={uploadLogo}>
        <h3>Header logo</h3>
        <p className="muted">
          Upload an image to replace the logo in the site header. PNG, JPEG, GIF, WebP or AVIF,
          up to 5 MB. The logo is displayed at 40px height on desktop and 32px on mobile.
        </p>
        <div className="logo-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl} alt="Current header logo" className="logo-preview-img" />
        </div>
        <label className="settings-field">
          <span>New logo image</span>
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
            className="settings-file-input"
            disabled={logoBusy}
            onChange={() => {
              setLogoError("");
              setLogoNotice("");
            }}
          />
        </label>
        <div className="settings-actions">
          <button type="submit" className="btn primary" disabled={logoBusy}>
            {logoBusy ? "Uploading…" : "Upload logo"}
          </button>
          {hasCustomLogo ? (
            <button
              type="button"
              className="btn"
              onClick={resetLogo}
              disabled={logoBusy}
            >
              Reset to default
            </button>
          ) : null}
        </div>
        {logoError ? (
          <p className="error" role="alert">
            {logoError}
          </p>
        ) : null}
            {logoNotice ? (
              <p className="notice" role="status">
                {logoNotice}
              </p>
            ) : null}
          </form>
        </>
      ) : null}
    </section>
  );
}
