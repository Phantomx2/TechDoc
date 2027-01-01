# TechDoc

A small self-hosted wiki / technical documentation site: **Next.js (App Router, standalone) + SQLite**, with a Confluence-style page tree, a login-gated UI and inline page editing in a rich-text editor (with an optional Markdown source mode).

- Repository: <https://github.com/Phantomx2/TechDoc>
- Container image: `ghcr.io/phantomx2/techdoc:latest` (built by GitHub Actions on every push to `main`)

## Screenshots

Demo content showing the page tree, rich-text and Markdown pages, search, settings and the editor.

**Home and page tree**

![Home page with the page tree](docs/screenshots/home.png)

**Example page â€” rich formatting, table of contents, tables, lists, syntax-highlighted code blocks, image, child pages and actions**

![Example post with all features](docs/screenshots/post-full.png)

**Text editor â€” rich text mode and Markdown source mode**

| Rich text | Markdown source |
| --- | --- |
| ![Rich-text editor](docs/screenshots/editor-rich-text.png) | ![Markdown source mode](docs/screenshots/editor-markdown.png) |

**Markdown-rendered page, full-text search and settings**

| Markdown page | Search |
| --- | --- |
| ![Markdown-rendered page](docs/screenshots/post-markdown.png) | ![Search results with highlighted matches](docs/screenshots/search.png) |

**Settings â€” content export/import, theme and logo, users**

![Settings page](docs/screenshots/settings-users.png)

## Features

- Left-hand navigation tree of all published pages, with collapsible branches and the active page highlighted (auto-expands to the current page)
- **Search bar** in the header: searches published page titles, excerpts and content (including text inside code blocks), with ranked results, page-path breadcrumbs, matching snippets and highlighted terms
- Page hierarchy: every page can have a parent page; pages show breadcrumbs, their child pages, and `/` lists the top-level pages
- Login gate: opening the site while signed out shows a login screen (`/login`); everything except `/api/health` and the login endpoints requires a session
- **User roles**: the administrator account (configured with `ADMIN_USERNAME` and `ADMIN_PASSWORD`) has full access. Additional local accounts are managed by the admin under **Settings â†’ Users** and can be **Viewer** (read-only â€” no page edit buttons and no user management section) or **Editor** (can create, edit and delete pages, upload media and manage site content/theme)
- WYSIWYG body editor (TipTap / ProseMirror) with headings, bold/italic/underline/strikethrough, inline code, lists, quotes, links, images, tables and horizontal rules
- **Code block** format with a language selector and syntax highlighting on page view for **C++**, **C#**, **HLSL**, **Python** and **vex** (plus GLSL, Markdown, Bash, JSON, JavaScript, TypeScript, SQL and plain text); fence aliases like `c++`, `c#` and `py` work in Markdown too
- **Markdown** source mode in the same editor modal: switch between Rich text and Markdown at any time, edit the Markdown, and switch back to see it formatted
- **Images and videos** in the body editor: use **Image / Video** to pick files, or drag and drop / paste pictures and videos straight into the page (works in Markdown mode too, inserting Markdown image syntax or `<video>` HTML). Uploads are authenticated, size-limited (default 100 MB per file), stored under `/data/uploads`, and served through an authenticated media route with HTTP range support for video seeking. PNG, JPEG, GIF, WebP, AVIF, MP4, WebM, OGG and MOV are supported
- Optional **table of contents** at the top of a page: enable **Show table of contents** when editing; it is built from the page's Heading 1â€“4 formatting and each entry links straight to that heading
- **Settings page** (`/settings`, linked from the header nav) with three categories:
  - **Content & media**: export a `.zip` archive containing all pages (including drafts and page hierarchy), uploaded media, the theme setting and the custom logo; import an archive to restore all of these. Importing **replaces** all current pages, media, theme and logo (the UI asks for confirmation first)
  - **Theme**: switch between **Dark** and **Light**. Admins set the site-wide default; every other signed-in user can pick their own personal theme. Editors and admins can also upload a custom **header logo** image (PNG, JPEG, GIF, WebP or AVIF, up to 5 MB) or reset it to the default `logo.png`. Custom logos are stored under `/data/branding`
  - **Users** (admin only): create, edit and delete local accounts and choose a **Viewer** or **Editor** role. The built-in administrator account is configured by the container's `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables and cannot be edited here
- Content is stored sanitized (rich-text pages as HTML, Markdown pages as Markdown) and rendered sanitized on page views (`/posts/<slug>`)
- Inline editing (no separate admin area):
  - **Home** has a **New page** button on the top right of the home section
  - Every page view has **New page**, **Edit** and **Delete** buttons on the top right of the post box
  - The editor modal lets you set title, parent page, slug, excerpt, body (Rich text or Markdown), table-of-contents visibility and published/draft state; **New page** inside a post defaults its parent to the current page
- Moving a page moves its whole sub-tree; cycles are rejected; deleting a page moves its child pages up one level; changing a slug redirects to the new URL
- SQLite database at `/data/blog.db` (mapped to `/mnt/user/appdata/techdoc` on Unraid), created and seeded on first start. Existing databases are migrated automatically: the `parent_id` column is added for the page hierarchy, `body_format` (default `markdown`) keeps existing Markdown pages editable as before, `show_toc` (default `0`) controls the optional table of contents, a `settings` table stores the theme and custom logo, and a `users` table stores viewer/editor accounts (passwords hashed with scrypt)
- Health endpoint `GET /api/health` (used by the container `HEALTHCHECK`)
- Small multi-stage image, runs as unprivileged user `nextjs` (uid 1001)

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_USERNAME` | `admin` | Username for the built-in administrator account. |
| `ADMIN_PASSWORD` | *(empty)* | Password for the built-in administrator account. Until it is set, nobody can sign in. |
| `AUTH_SECRET` | `ADMIN_PASSWORD` | Optional secret used to sign the login cookie. Changing it signs everyone out. |
| `SITE_TITLE` | `TechDoc` | Title shown in the header and browser tab. |
| `DATABASE_PATH` | `/data/blog.db` | Path to the SQLite file. Uploaded media and the custom logo are stored in `uploads` and `branding` folders next to it. |
| `MAX_UPLOAD_MB` | `100` | Maximum size (in MB) of an uploaded image or video. |
| `MAX_IMPORT_MB` | `1024` | Maximum size (in MB) of a `.zip` archive uploaded on the Settings page for import. |
| `PORT` | `3000` | Port the server listens on inside the container. |

## Local development

Requires Node.js 22+ (or 24).

```bash
npm install
DATABASE_PATH=./data/blog.db ADMIN_USERNAME=admin ADMIN_PASSWORD=dev npm run dev
# open http://localhost:3000
```

## Docker (manual test)

```bash
docker build -t techdoc:latest .
docker run --rm -p 3000:3000 \
  -e ADMIN_USERNAME=admin \
  -e ADMIN_PASSWORD=change-me \
  -v /tmp/techdoc-data:/data \
  techdoc:latest
```

## CI/CD

`.github/workflows/docker.yml` builds and pushes the image on pushes to `main` (and can be run manually from the Actions tab):

1. Logs in to GitHub Container Registry (`ghcr.io`) with the automatic `GITHUB_TOKEN`
2. Builds the image with Docker BuildKit
3. Pushes two tags: `latest` and `${{ github.sha }}`

The package must be **public** for Unraid users to pull it: check GitHub â†’ your profile â†’ Packages â†’ `techdoc` â†’ Package settings â†’ Change visibility â†’ Public (linked to this repository).

## Installing on Unraid

The image is published publicly on GitHub Container Registry, so no registry login is needed.

### Via Community Apps (once listed)

Search for **TechDoc** in the **Apps** tab and install it.

### Manual install (before or without Community Apps)

In the Unraid web Terminal:

```bash
mkdir -p /boot/config/plugins/dockerMan/templates-user
wget -O /boot/config/plugins/dockerMan/templates-user/my-techdoc.xml \
  https://raw.githubusercontent.com/Phantomx2/TechDoc/main/templates/techdoc.xml
```

Then: **Docker tab â†’ Add Container â†’ Template: techdoc** (under *User templates*), set the fields:

| Field | Value |
| --- | --- |
| Repository | `ghcr.io/phantomx2/techdoc:latest` |
| WebUI Port | `3100` (host) â†’ `3000` (container) â€” change 3100 if that port is busy |
| Appdata | `/mnt/user/appdata/techdoc` â†’ `/data` |
| Admin Username | `admin` (or your preferred admin username) |
| Admin Password | a password you choose |
| Site Title | `TechDoc` (optional) |

Click **Apply**. Open `http://<unraid-ip>:3100` and sign in with the Admin Username and Admin Password. Further viewer/editor accounts can then be created under **Settings â†’ Users**.

### Updating

Push to `main` â†’ wait for the GitHub Actions workflow to push `:latest` â†’ in the Unraid Docker tab select **techdoc** and click **Force Update** (or run `docker pull ghcr.io/phantomx2/techdoc:latest` and restart the container).

### Data & backups

Everything lives in `/mnt/user/appdata/techdoc` (`blog.db`, SQLite `-wal`/`-shm` files while running, and the `uploads` folder with images/videos added to pages). Your existing **appdata.backup** plugin covers it. Deleting a page also deletes the images and videos that were only used by that page (media still referenced by another page is kept). Uploads that were never inserted into a saved page, or were removed from a page during an edit, remain in the `uploads` folder.

## Project layout

```
app/                 Next.js App Router pages and route handlers
  layout.tsx         header/footer + persistent left navigation tree
  login/             login screen
  page.tsx           home: top-level pages + New page button
  posts/[slug]/      page view with breadcrumbs, inline actions, page body, child pages
  admin/             legacy URL, redirects to home
  api/               health, auth (login/logout), posts (save/delete),
                     media (upload + authenticated streaming with Range support)
components/          client components (LoginForm, SignOutButton, HomeActions,
                     PostActions, PageEditorModal, PostBody, SidebarTree)
lib/                 SQLite helpers (lib/db.ts), tree utilities (lib/tree.ts),
                     session guards (lib/session.ts), sanitizer + Markdown renderer
                     (lib/markdown.ts), rich-text/Markdown conversion (lib/editor-content.ts),
                     media storage helpers (lib/media.ts), TipTap video node
                     (lib/video-extension.ts), code languages + syntax highlighter
                     (lib/code-languages.ts, lib/highlight-client.ts), auth helpers
public/icon.png      app icon / favicon
public/logo.png      logo shown in the site header
icon.png             512x512 icon used by the Unraid template and Community Apps profile
templates/techdoc.xml  Unraid Docker template
ca_profile.xml       Unraid Community Applications repository metadata
LICENSE              MIT license
Dockerfile           multi-stage build (deps -> builder -> runner)
docker-entrypoint.sh fixes /data ownership and drops to user `nextjs`
.github/workflows/docker.yml  build + push image to GitHub Container Registry
```
