# Wooden Nayls Enterprise — website and admin area

Server-rendered website and owner admin area for **Wooden Nayls Enterprise** (carpentry, fabrication and supplies — Athi River, Machakos, Kenya). It replaces the client's existing site.

**Status:** public pages + catalog/projects share pages + admin (Projects & Catalog management) are implemented. Read [`AGENTS.md`](./AGENTS.md) before making changes; it is the source of truth for scope, stack, security, and workflow.

## Stack (fixed)

| Layer | Choice |
|---|---|
| Framework | Astro 7.5.1 (TypeScript, strict, `output: 'server'`) |
| Runtime | Cloudflare Workers (static assets + Worker), `@astrojs/cloudflare` |
| Database | Cloudflare D1 (SQLite), versioned SQL migrations in `/migrations` |
| Files | Cloudflare R2 (photos/videos) served via Worker route `/media/*` |
| Admin auth | Cloudflare Access (email one-time code) + Worker JWT verification |
| Hosting / CI/CD | GitHub → Cloudflare Git integration (Workers Builds) |
| CSS/JS | Vanilla CSS + minimal vanilla JS (no UI framework) |

Everything runs on Cloudflare from one GitHub repo. Do not add paid services/vendors.

## Fresh-clone setup (follow in order)

### 0) Local requirements
- Linux/macOS terminal, git
- Node.js **24.24.0** (see `.nvmrc`) and npm (see `package.json` engines)
- ffmpeg (for gallery video compression only)
- A Cloudflare account (free tier is enough for demo)

Check:
```sh
node -v
npm -v
git --version
```

### 1) Clone and install
```sh
git clone <YOUR_GITHUB_REPO_URL> wooden-nayls-enterprise
cd wooden-nayls-enterprise
npm install
```
Dependencies are pinned; `.npmrc` enforces exact saves / engine checks.

### 2) Sign in to Cloudflare (Wrangler)
Wrangler is a local dependency (do not install globally).
```sh
npx wrangler login
npx wrangler whoami
```

### 3) Create Cloudflare resources (demo and production)
Run these once. Copy the IDs/names Cloudflare prints.

#### D1 databases
```sh
npx wrangler d1 create wooden-nayls-demo
npx wrangler d1 create wooden-nayls-production
```
Copy each `database_id` into `wrangler.jsonc`:
- `env.demo.d1_databases[0].database_id`
- `env.production.d1_databases[0].database_id`

#### R2 buckets
```sh
npx wrangler r2 bucket create wooden-nayls-media-demo
npx wrangler r2 bucket create wooden-nayls-media-production
```
The bucket names must match `wrangler.jsonc` (`wooden-nayls-media-demo`, `wooden-nayls-media-production`).

### 4) Apply D1 migrations (deliberately)
Migrations are SQL files in `/migrations`. **Never apply automatically on deploy.**

Local (demo):
```sh
npm run db:migrate:local
```

Remote demo:
```sh
npm run db:migrate:demo
```

Remote production (only when ready):
```sh
npm run db:migrate:production
```

### 5) Seed demo data (demo only)
```sh
npm run seed:demo          # local demo DB + local R2
npm run seed:demo -- --remote  # deployed demo DB + demo R2 (after real IDs exist)
npm run reset:demo         # clears ALL demo content then reseeds (never use on production)
```
The seed creates clearly labelled SAMPLE projects/products/images. `reset:demo` is destructive to demo content only.

### 6) Local development
```sh
cp .dev.vars.example .dev.vars   # local only, git-ignored
npm run dev
```
Open `http://localhost:4321`.

Local admin bypass: only when `APP_ENV=dev` and hostname is localhost/127.0.0.1/::1 (see `.dev.vars.example`). It is disabled in demo/production.

## Environment variables

| Variable | Where | Required | Purpose |
|---|---|---:|---|
| `APP_ENV` | Worker var | yes | `dev`, `demo`, or `production` |
| `SITE_URL` | Worker var | yes | Canonical site origin (used for sitemap/robots/OG) |
| `WHATSAPP_NUMBER` | Worker var | yes | WhatsApp number, no `+` (default `254737786390`) |
| `ACCESS_TEAM_DOMAIN` | Worker var/secret | admin | `https://<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | Worker var/secret | admin | Cloudflare Access application AUD tag |
| `ADMIN_VIDEO_MAX_MB` | Worker var | no | Max MP4 upload size in MB (default `100`) |

Set real values in Cloudflare (dashboard/Workers settings). Never commit secrets. `.dev.vars` is git-ignored.

## Cloudflare Access (admin) — exact dashboard setup

Admin is protected by **Cloudflare Access at the edge** and **Worker-side JWT verification** (`Cf-Access-Jwt-Assertion`: signature via team JWKS, audience, expiry). Admin responses are `no-store`.

1. **Zero Trust team domain**
   - Cloudflare Dashboard → Zero Trust (create org if needed).
   - Note team domain: `https://<team-name>.cloudflareaccess.com`.
   - Set `ACCESS_TEAM_DOMAIN` to that origin.

2. **Create Access application (self-hosted)**
   - Zero Trust → Access controls → Applications → Add application → Self-hosted.
   - Name: `Wooden Nayls Admin`. Session duration: 24 hours (or preferred).
   - Public hostname (production): `woodennayls.co.ke` (or your domain), path `admin*`.
   - Add second path in same app: `api/admin*`.
   - (For demo, add demo hostname with same paths, or a separate demo app.)
   - Save, copy **Application Audience (AUD)**. Set `ACCESS_AUD`.

3. **Policy (owner only)**
   - Add Allow policy named `Owner only`.
   - Include: **Emails** = owner's email address (only). Do not commit emails.
   - Login method: **One-time PIN** (email code).

4. **Worker vars**
   - Set `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `APP_ENV` per environment.

## GitHub + Cloudflare Git builds (CI/CD)

### Create the GitHub repo
```sh
git init
git add .
git commit -m "chore: initial site"
git branch -M main
git remote add origin git@github.com:<org>/<repo>.git
git push -u origin main
```

### Connect Cloudflare Git integration (Workers Builds)
1. Cloudflare Dashboard → **Workers & Pages** (Workers Builds / Compute) → **Create** → connect to Git.
2. Authorize GitHub and select the repo.
3. Configure build (both environments use the same repo):
   - **Production branch:** `main`
   - **Non-production/preview branches:** enabled (preview deploys for feature branches/PRs)
   - **Build command:** `npm run build:production` (production) / `npm run build:demo` (demo preview) as appropriate. If using one Worker config with environments, prefer:
     - Production deploy command: `npx wrangler deploy --env production`
     - Demo/preview deploy command: `npx wrangler deploy --env demo`
   - Build output is handled by Wrangler/Astro Worker build (not a static Pages folder).
4. Set environment variables/bindings in Cloudflare for each deployed Worker (D1/R2 bindings come from `wrangler.jsonc`; set `SITE_URL`, `ACCESS_*`, `APP_ENV`).
5. Make sure Node version matches `.nvmrc` in build settings (`NODE_VERSION=24.24.0`).

Recommended Git workflow:
- Feature branch → PR → Cloudflare preview deploy.
- Merge to `main` → production deploy.

## Deploy (manual/initial smoke test only)
Normal deploys are from Git. For an initial smoke test:
```sh
npm run build:demo
npx wrangler deploy --env demo
```
Do not deploy from laptop as the normal workflow.

## Disable/protect workers.dev & preview URLs (production) — AGENTS.md rule 2
1. Attach custom domain to the production Worker (see below).
2. In `wrangler.jsonc`, production has `"workers_dev": false` (already set). Redeploy.
3. In Cloudflare Dashboard → Worker → Settings/Domains: disable `workers.dev` route for production.
4. Ensure Cloudflare Access protects `/admin/*` and `/api/admin/*` on the production hostname.
5. Do not expose a publicly reachable preview URL with admin enabled for production data. If previews are used, point them to demo environment/resources only.

## Custom domain setup
1. Ensure the domain is in Cloudflare DNS.
2. Cloudflare Dashboard → Workers & Pages → `wooden-nayls` (production) → **Settings** → **Domains & Routes** → Add **Custom Domain**.
3. Add `woodennayls.co.ke` (and `www` if desired; redirect `www` to apex or vice versa).
4. Set production `SITE_URL=https://woodennayls.co.ke`.
5. Update Access application public hostname to the production domain.
6. Confirm HTTPS works, then keep HSTS enabled (app sends HSTS on HTTPS).

## D1 migrations (deliberate)
```sh
npm run db:migrate:local        # local demo
npm run db:migrate:demo         # remote demo
npm run db:migrate:production   # remote production
```
Review migration SQL before applying. Never auto-apply on deploy.

## Backup and restore

### Backup command
```sh
npm run backup:demo
npm run backup:production
# or
node scripts/backup.mjs --env production --with-media
```
Creates `backups/<env>/<timestamp>/` containing:
- D1 SQL export (`wrangler d1 export --remote`)
- `r2-keys.json` (media keys found in export)
- downloaded media files (when `--with-media`)
- `backup-manifest.json`

Backups are local files; store them securely (encrypted disk/offsite). Do not commit `backups/`.

### Restore (D1)
1. Create/choose the target D1 database.
2. Apply migrations first if restoring into a fresh DB: `npm run db:migrate:production` (or demo).
3. Import SQL (review before running):
```sh
npx wrangler d1 execute wooden-nayls-production --remote --env production --file backups/production/<timestamp>/wooden-nayls-production.sql
```
For a clean restore, restore into a fresh database and switch the `database_id` binding.

### Restore (R2 media)
The D1 export contains media keys (`r2_key`, `thumb_r2_key`, `og_r2_key`). Restore objects to the same keys:
```sh
# example for one object
npx wrangler r2 object put wooden-nayls-media-production/<KEY> --file backups/production/<timestamp>/media/<KEY> --remote --env production
```
For bulk restores, use rclone with Cloudflare R2 S3 credentials:
```sh
rclone copy backups/production/<timestamp>/media r2:wooden-nayls-media-production
```

## Uptime monitoring suggestion
Use a free uptime monitor (e.g. Cloudflare Health Checks if available, UptimeRobot free tier, or Better Stack free). Monitor:
- `https://woodennayls.co.ke/` (200)
- `https://woodennayls.co.ke/catalog/` (200)
- `https://woodennayls.co.ke/sitemap.xml` (200)
Alert the owner/developer email/SMS on downtime. Do not monitor admin URLs publicly beyond a simple 401/403 expectation.

## Rate limiting (Cloudflare dashboard) — AGENTS.md rule 9
Configure a Cloudflare WAF Rate Limiting rule for public endpoints:
1. Cloudflare Dashboard → Security → WAF → Rate limiting rules.
2. Rule name: `Public site rate limit`.
3. Match: hostname equals `woodennayls.co.ke` and URI path does not start with `/admin` and not `/api/admin` (or apply generally).
4. Suggested: 60 requests / 10 seconds / IP, action Managed Challenge or Block for 1 minute.
5. Add stricter rule for `/media/*` if abused (e.g. 120/60s/IP).
6. Admin API is protected by Access+JWT+same-origin+custom header, but still rate-limit `/api/admin/*` (e.g. 30/60s/IP).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Astro dev server (`CLOUDFLARE_ENV=demo`) |
| `npm run build` | Production build |
| `npm run build:demo` | Demo build |
| `npm run build:production` | Production build |
| `npm run check` | Astro/TypeScript diagnostics |
| `npm run lint` | ESLint |
| `npm run test` | Unit tests (Node built-in runner) |
| `npm run db:migrate:local` | Apply D1 migrations locally (demo) |
| `npm run db:migrate:demo` | Apply D1 migrations to remote demo |
| `npm run db:migrate:production` | Apply D1 migrations to remote production |
| `npm run seed:demo` | Seed demo sample content |
| `npm run reset:demo` | Reset demo DB content and reseed |
| `npm run backup:demo` | Export demo D1 + download media |
| `npm run backup:production` | Export production D1 + download media |
| `npm run verify` | check + lint + test + build |

## Security notes (implementation)
- Access JWT verified in Worker for every `/admin/*` and `/api/admin/*` request.
- Admin mutation API requires same-origin + `x-wooden-nayls-admin: 1` header; POST/PUT/PATCH/DELETE only.
- All input validated with zod; D1 uses parameterised `.bind(...)` queries only.
- Uploads: type allowlist + magic-byte sniff + size limits; random R2 keys.
- Security headers/CSP applied to all responses; admin responses `no-store`.
- No secrets in git. Use `.dev.vars` locally and Cloudflare env vars in deployed environments.

## Handover checklist
- [ ] GitHub repo owner access transferred.
- [ ] Cloudflare account access transferred.
- [ ] Domain/DNS access transferred.
- [ ] Zero Trust Access owner email(s) confirmed.
- [ ] `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `SITE_URL` set in demo+production.
- [ ] D1 migrations applied to demo and production.
- [ ] Demo seeded; production has real content only.
- [ ] workers.dev disabled/protected for production.
- [ ] Custom domain attached and HTTPS confirmed.
- [ ] Rate limiting rule enabled.
- [ ] Uptime monitor enabled.
- [ ] First backup taken and restore path tested.

## Notes
- Public visibility rule is shared in `src/lib/visibility.ts` (scheduled becomes visible when `publish_at <= now`, no rebuild/cron).
- Product share pages (`/p/<slug>/`) are server-rendered with absolute OG image URLs for WhatsApp/social previews.
- Gallery videos are compressed static assets in `public/videos/` (source files ignored).
