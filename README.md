# TechDoc

A small self-hosted wiki / technical documentation site: **Next.js (App Router, standalone) + SQLite**, with a Confluence-style page tree, a login-gated UI and inline page editing in a rich-text editor (with an optional Markdown source mode).

- Repository: <https://gitlab.com/phantomx/techdoc>
- Container image: `registry.gitlab.com/phantomx/techdoc:latest` (built by GitLab CI on every push to `main`)

## Features

- Left-hand navigation tree of all published pages, with collapsible branches and the active page highlighted (auto-expands to the current page)
- **Search bar** in the header: searches published page titles, excerpts and content (including text inside code blocks), with ranked results, page-path breadcrumbs, matching snippets and highlighted terms
- Page hierarchy: every page can have a parent page; pages show breadcrumbs, their child pages, and `/` lists the top-level pages
- Login gate: opening the site while signed out shows a login screen (`/login`); everything except `/api/health` and the login endpoints requires a session
- WYSIWYG body editor (TipTap / ProseMirror) with headings, bold/italic/underline/strikethrough, inline code, lists, quotes, links, images, tables and horizontal rules
- **Code block** format with a language selector and syntax highlighting on page view for **C++**, **C#**, **HLSL**, **Python** and **vex** (plus GLSL, Markdown, Bash, JSON, JavaScript, TypeScript, SQL and plain text); fence aliases like `c++`, `c#` and `py` work in Markdown too
- **Markdown** source mode in the same editor modal: switch between Rich text and Markdown at any time, edit the Markdown, and switch back to see it formatted
- **Images and videos** in the body editor: use **Image / Video** to pick files, or drag and drop / paste pictures and videos straight into the page (works in Markdown mode too, inserting Markdown image syntax or `<video>` HTML). Uploads are authenticated, size-limited (default 100 MB per file), stored under `/data/uploads`, and served through an authenticated media route with HTTP range support for video seeking. PNG, JPEG, GIF, WebP, AVIF, MP4, WebM, OGG and MOV are supported
- Optional **table of contents** at the top of a page: enable **Show table of contents** when editing; it is built from the page's Heading 1–4 formatting and each entry links straight to that heading
- **Settings page** (`/settings`, linked from the header nav) with three categories:
  - **Content & media**: export a `.zip` archive containing all pages (including drafts and page hierarchy), uploaded media, the theme setting and the custom logo; import an archive to restore all of these. Importing **replaces** all current pages, media, theme and logo (the UI asks for confirmation first)
  - **Theme**: switch the site between **Dark** and **Light**, and upload a custom **header logo** image (PNG, JPEG, GIF, WebP or AVIF, up to 5 MB) or reset it to the default `logo.png`. Custom logos are stored under `/data/branding`
  - **Users**: placeholder reserved for future user management (access is still controlled by `ADMIN_PASSWORD`)
- Content is stored sanitized (rich-text pages as HTML, Markdown pages as Markdown) and rendered sanitized on page views (`/posts/<slug>`)
- Inline editing (no separate admin area):
  - **Home** has a **New page** button on the top right of the home section
  - Every page view has **New page**, **Edit** and **Delete** buttons on the top right of the post box
  - The editor modal lets you set title, parent page, slug, excerpt, body (Rich text or Markdown), table-of-contents visibility and published/draft state; **New page** inside a post defaults its parent to the current page
- Moving a page moves its whole sub-tree; cycles are rejected; deleting a page moves its child pages up one level; changing a slug redirects to the new URL
- SQLite database at `/data/blog.db` (mapped to `/mnt/user/appdata/techdoc` on Unraid), created and seeded on first start. Existing databases are migrated automatically: the `parent_id` column is added for the page hierarchy, `body_format` (default `markdown`) keeps existing Markdown pages editable as before, `show_toc` (default `0`) controls the optional table of contents, and a `settings` table stores the theme and custom logo
- Health endpoint `GET /api/health` (used by the container `HEALTHCHECK`)
- Small multi-stage image, runs as unprivileged user `nextjs` (uid 1001)

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | *(empty)* | Password for the site login. Until it is set, nobody can sign in. |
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
DATABASE_PATH=./data/blog.db ADMIN_PASSWORD=dev npm run dev
# open http://localhost:3000
```

## Docker (manual test)

```bash
docker build -t techdoc:latest .
docker run --rm -p 3000:3000 \
  -e ADMIN_PASSWORD=change-me \
  -v /tmp/techdoc-data:/data \
  techdoc:latest
```

## CI/CD

`.gitlab-ci.yml` has a single `build_image` job that runs on pushes to the default branch:

1. Logs in to the project's GitLab Container Registry with the automatic `CI_REGISTRY_*` credentials
2. Builds the image with Docker BuildKit (`docker:27` + `docker:27-dind`)
3. Pushes two tags: `latest` and `$CI_COMMIT_SHORT_SHA`

The pipeline needs **shared runners enabled** for the project (Settings → CI/CD → Runners). If no runner is available the job stays pending until one is.

## Installing on Unraid

The image is in a **private** registry, so Unraid needs a read-only deploy token to pull it.

### 1. Create a deploy token (GitLab UI)

Project → **Settings → Repository → Deploy tokens**:

- Name: `unraid-pull`
- Scopes: `read_registry`
- Copy the generated **username** and **token** (shown once).

### 2. Log Unraid in to the registry (one time, in the Unraid web Terminal)

```bash
docker login registry.gitlab.com -u <deploy-token-username> -p <deploy-token>
mkdir -p /boot/config
cp /root/.docker/config.json /boot/config/docker-config.json
```

`/root` lives in RAM on Unraid, so the login is lost on reboot unless restored. Either:

- add a block to `/boot/config/go` **before** the `emhttp` line that copies `/boot/config/docker-config.json` to `/root/.docker/config.json` (`chmod 600`), or
- add [`unraid/restore-docker-config.sh`](unraid/restore-docker-config.sh) as a **User Script** scheduled **At Startup of Array**.

```bash
if [ -f /boot/config/docker-config.json ]; then
  mkdir -p /root/.docker
  cp /boot/config/docker-config.json /root/.docker/config.json
  chmod 600 /root/.docker/config.json
fi
```

### 3. Add the container template

**Option A — template repository (custom repository):** in the Unraid Docker tab, add the repository URL `https://gitlab.com/phantomx/techdoc` under the template repositories setting; the `techdoc` template should then be selectable in *Add Container*.

**Option B — copy the template to flash:**

```bash
# from the repo checkout on the server (e.g. /mnt/user/Projects/Unraid/Blog):
cp unraid/techdoc.xml /boot/config/plugins/dockerMan/templates-user/my-techdoc.xml
```

Then: **Docker tab → Add Container → Template: TechDoc**, set the fields:

| Field | Value |
| --- | --- |
| Repository | `registry.gitlab.com/phantomx/techdoc:latest` |
| WebUI Port | `3100` (host) → `3000` (container) — change 3100 if that port is busy |
| Appdata | `/mnt/user/appdata/techdoc` → `/data` |
| Admin Password | a password you choose |
| Site Title | `TechDoc` (optional) |

Click **Apply**. Open `http://<unraid-ip>:3100` and sign in with the Admin Password.

The template icon points to `http://127.0.0.1:3100/icon.png`, served by the running TechDoc container itself (the GitLab repo is private, so Unraid cannot download it from GitLab). If you change the host WebUI port from `3100`, update the template's **Icon** URL to match.

### Updating

Push to `main` → wait for the pipeline to push `:latest` → in the Unraid Docker tab select **techdoc** and click **Force Update** (or run `docker pull registry.gitlab.com/phantomx/techdoc:latest` and restart the container).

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
public/icon.png      app icon / favicon (also used by the Unraid template)
public/logo.png      logo shown in the site header
unraid/              Unraid Docker template + registry-login restore script
Dockerfile           multi-stage build (deps -> builder -> runner)
docker-entrypoint.sh fixes /data ownership and drops to user `nextjs`
.gitlab-ci.yml       build + push image to GitLab Container Registry
```
