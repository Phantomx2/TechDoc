# TechDoc

A small self-hosted blog / technical documentation site: **Next.js (App Router, standalone) + SQLite**, with a password-protected admin panel for writing posts in Markdown.

- Repository: <https://gitlab.com/phantomx/techdoc>
- Container image: `registry.gitlab.com/phantomx/techdoc:latest` (built by GitLab CI on every push to `main`)

## Features

- Public post list (`/`) and post pages (`/posts/<slug>`) with sanitized Markdown rendering
- Admin panel (`/admin`): sign in, create / edit / delete posts, publish or keep as draft
- SQLite database at `/data/blog.db` (mapped to `/mnt/user/appdata/techdoc` on Unraid), created and seeded on first start
- Health endpoint `GET /api/health` (used by the container `HEALTHCHECK`)
- Small multi-stage image, runs as unprivileged user `nextjs` (uid 1001)

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | *(empty)* | Password for `/admin`. Editing is disabled until it is set. |
| `AUTH_SECRET` | `ADMIN_PASSWORD` | Optional secret used to sign the login cookie. Changing it signs everyone out. |
| `SITE_TITLE` | `TechDoc` | Title shown in the header and browser tab. |
| `DATABASE_PATH` | `/data/blog.db` | Path to the SQLite file. |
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

`/root` lives in RAM on Unraid, so the login is lost on reboot unless restored. Add the script in [`unraid/restore-docker-config.sh`](unraid/restore-docker-config.sh) as a **User Script** scheduled **At Startup of Array** to copy the saved credentials back at boot.

### 3. Add the container template

**Option A — template repository (custom repository):** in the Unraid Docker tab, add the repository URL `https://gitlab.com/phantomx/techdoc` under the template repositories setting; the `techdoc` template should then be selectable in *Add Container*.

**Option B — copy the template to flash:**

```bash
# from the repo checkout on the server (e.g. /mnt/user/Projects/Unraid/Blog):
cp unraid/techdoc.xml /boot/config/plugins/dockerMan/templates-user/techdoc.xml
```

Then: **Docker tab → Add Container → Template: techdoc**, set the fields:

| Field | Value |
| --- | --- |
| Repository | `registry.gitlab.com/phantomx/techdoc:latest` |
| WebUI Port | `3100` (host) → `3000` (container) — change 3100 if that port is busy |
| Appdata | `/mnt/user/appdata/techdoc` → `/data` |
| Admin Password | a password you choose |
| Site Title | `TechDoc` (optional) |

Click **Apply**. Open `http://<unraid-ip>:3100` and sign in at `/admin`.

### Updating

Push to `main` → wait for the pipeline to push `:latest` → in the Unraid Docker tab select **techdoc** and click **Force Update** (or run `docker pull registry.gitlab.com/phantomx/techdoc:latest` and restart the container).

### Data & backups

Everything lives in `/mnt/user/appdata/techdoc` (`blog.db`, plus SQLite `-wal`/`-shm` files while running). Your existing **appdata.backup** plugin covers it.

## Project layout

```
app/                 Next.js App Router pages and route handlers
  page.tsx           public post list
  posts/[slug]/      single post page
  admin/             admin page (server component)
  api/               health, auth (login/logout), posts (save/delete)
components/          client components (AdminLogin, AdminPanel)
lib/                 SQLite helpers, Markdown renderer, auth helpers
public/icon.png      app icon (also used by the Unraid template)
unraid/              Unraid Docker template + registry-login restore script
Dockerfile           multi-stage build (deps -> builder -> runner)
docker-entrypoint.sh fixes /data ownership and drops to user `nextjs`
.gitlab-ci.yml       build + push image to GitLab Container Registry
```
