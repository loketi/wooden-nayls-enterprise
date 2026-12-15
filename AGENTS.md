# AGENTS.md — Wooden Nayls Enterprise Portal

Read this file fully before every task. It is the source of truth for scope, stack, security and workflow.
If a task conflicts with this file, stop and ask the developer. Never silently change the stack.

## 1. Project summary

A modern, mobile-first website with an owner admin area for **Wooden Nayls Enterprise** (carpentry, fabrication and supplies, Athi River, Machakos, Kenya). It **replaces the client's existing site**.

Public site: Home, About, Services, Projects, Catalog, Gallery, Contact (English only).
Admin area: the owner logs in and manages Projects and Catalog items without any technical knowledge.

This is first a **demo** to pitch to the client (must cost $0 to build and host), and later the **production** site (target: under $100/year all-in). Prefer free-tier-friendly choices. Do not add paid services or new vendors.

## 2. Stack (fixed)

- **Everything on Cloudflare**, one project serving both frontend and backend from one GitHub repo.
- **Astro** (server-rendered, TypeScript) with the Cloudflare adapter. Vanilla CSS and minimal vanilla JS; no UI framework unless a phase prompt says so.
- **Cloudflare D1** (SQLite) for data. **Cloudflare R2** for photos and videos. **Cloudflare Access** (emailed one-time code) for admin login.
- Hosting/CI-CD: GitHub, with Cloudflare's Git integration building and deploying on push. Do NOT deploy from the laptop except an initial smoke test.
- Dev machine: Linux Mint, VS Code, OpenCode, Node LTS, npm, Wrangler, ffmpeg.
- **Verify against current official docs** (Astro, Cloudflare Workers static assets/Pages, D1, R2, Access JWT validation, Wrangler config) before writing setup code. Do not rely on memory; APIs change. Pin exact dependency versions.
- Workers Free limits apply: keep per-request CPU very light (about 10 ms). No heavy server-side libraries (no server-side markdown parsing, image processing or PDF generation on requests).

## 3. Design inputs (read before any UI work)

- **Colour palette:** read `Website Color Scheme (CSS Variables).css` from the project/local folder. Copy the variables unchanged into `src/styles/tokens.css`. Never invent colours or hard-code hex values in components.
- **How to apply the palette:** read `Quick-Web-Design-Tips-for-This-Palette` and follow it for backgrounds, text, buttons, accents and contrast.
- **Logo:** in the local `images` folder. Find it, optimise it (SVG if available, else WebP/PNG), and use it in the header, footer and favicon.
- If any of these files cannot be found, stop and ask the developer for the path. Do not guess.
- Typography: system font stack or one self-hosted font. No external font or script CDNs.

## 4. Business facts (for copy, metadata and structured data)

- Name: Wooden Nayls Enterprise. Proprietor: Vijay K. Bhudia.
- Location: Opposite Top Tank, Athi River, Machakos, Kenya. **Do not show a postal code** until the developer confirms one (the source value looks wrong).
- Phone/WhatsApp: +254737786390 (WhatsApp link uses `254737786390`, no plus). Email: sales.woodennayls@gmail.com.
- Services:
  - Carpentry and joinery: custom kitchen cabinets, wardrobes, general woodwork, joinery items.
  - Metal and glass fabrication: aluminium windows, doors and office partitions; steel fabrication; frameless glass work; canvas roof work.
  - Interior work: gypsum partitions and ceilings, acoustic ceilings.
  - Supplies: hardware and safety items; tiles and sanitary ware; CCTV cameras and related materials.
- **Do not mention** bentonite manufacturing or electric appliances anywhere.
- Serves residential and commercial clients in Athi River and surrounding areas. Reputation: professionalism, reliability, attention to detail, craftsmanship combined with modern techniques, steel fabrication durability.
- **Voice:** first person, in the owner's voice. Use "we" for the company, and a short first-person "I" note on the About page signed by Vijay K. Bhudia. **Rephrase; never copy the source text verbatim.** Warm, plain, confident English. Reading level: simple.
- Include `LocalBusiness` JSON-LD with the facts above.

## 5. Features and rules

### Publishing model (projects and products)
Two separate fields, never merged:
- `progress_status` (projects only): `upcoming | in_progress | completed`.
- `publish_state` (projects and products): `draft | scheduled | published | archived`, plus `publish_at` (UTC ISO; the admin enters Africa/Nairobi time).
- **Public visibility rule (enforced in one shared server function and tested):** visible if `publish_state = 'published'`, or `publish_state = 'scheduled' AND publish_at <= now`. Drafts and archived items are never public. No cron job or rebuild is needed for scheduling.
- Slugs are generated once at creation and stay stable.
- Owners can **archive** anything and **delete only drafts** (with confirmation).

### Projects
Title, description, location, progress status, publish state/date, photos, videos (uploaded file or YouTube link), cover image. Public list with status filter; detail page with media gallery.

### Catalog
Name, description, category, photos (first is the main image), price in KES, optional old price, publish state/date.
- Show old price struck through next to the new price **only when old price is greater than price** (WooCommerce style). Format: `KES 12,500`.
- Grid cards show the image with a visible **"Click to view"** label on both desktop and mobile (always visible on touch; no hover-only behaviour).
- Clicking opens a **modal**: full image(s), description, pricing, Inquiry button, and a Close button. Also close on Esc and backdrop click; trap focus; restore focus on close; accessible (`aria-modal`, labelled).
- **Inquiry button** opens `https://wa.me/254737786390?text=...` with a pre-filled message naming the product, price and its **share URL**.
- WhatsApp links cannot attach a photo. The photo shows as a **link preview** because each product has a server-rendered share page `/p/{slug}` with Open Graph tags (`og:title`, `og:description`, `og:image` as an **absolute URL**, `og:url`, `twitter:card`). Generate a 1200x630 JPEG derivative for `og:image` at upload (target under 300 KB). Crawlers do not run JavaScript, so this page must be fully server-rendered.
- Simple category filter. No cart, checkout or payments.

### Gallery
A "Featured projects" section showing four videos from the repo: `videos/wardrobe-project1.mp4` to `wardrobe-project4.mp4`.
- Compress with ffmpeg before committing, for example: `ffmpeg -i in.mp4 -vf "scale=-2:720" -c:v libx264 -crf 28 -preset slow -c:a aac -b:a 96k -movflags +faststart out.mp4`. Make a poster image for each.
- **Each static asset must be under 25 MiB** (platform limit; verify current limit). Aim for under 10 MB each. If a file is still too large, store it in R2 instead and tell the developer.
- Keep original large files out of git (`.gitignore`); commit only compressed versions.
- Markup: `preload="none"`, `playsinline`, `controls`, poster image, no autoplay.

### Admin (non-technical owner)
- Login is **only** through Cloudflare Access (emailed code). No passwords, no custom auth, no signup.
- Mobile-first, one-column, very large buttons, plain-English labels and help text, no jargon.
- Dashboard: two big cards, Projects and Catalog, each with counts per state.
- Edit forms have clear buttons: **Save as draft**, **Publish now**, **Schedule** (date/time picker), **Archive**. Show a coloured status badge on every item. Confirm destructive actions. Show friendly success and error messages.
- Photo upload with preview and remove. Require alt text (default to the title).
- **Resize images in the browser before upload** (max 1600 px WebP, 600 px thumbnail, 1200x630 OG JPEG). Videos: upload to R2 up to a configurable limit (default 100 MB; verify the platform request-size limit and fall back to presigned/multipart R2 uploads if needed), or paste a YouTube link.

## 6. Security rules (non-negotiable)

1. Cloudflare Access protects `/admin/*` and `/api/admin/*`. **Also verify the Access JWT in the Worker** (`Cf-Access-Jwt-Assertion`: check signature against the team JWKS, audience and expiry) on every admin route, so protection cannot be bypassed.
2. Disable or also protect any `workers.dev`/preview URL that exposes the admin on the production project.
3. Validate all input with a schema library (for example zod). Use **parameterised D1 queries only**. Never build SQL from strings.
4. Escape all output. Admin text fields are plain text (preserve line breaks). No raw HTML from the database.
5. Uploads: allowlist types (JPEG, PNG, WebP; MP4), check magic bytes and size, generate random R2 keys, never trust filenames.
6. State-changing admin requests: POST/PUT/DELETE only, same-origin check plus a custom header; no GET with side effects.
7. Security headers on all responses: strict CSP (no external scripts), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `frame-ancestors 'none'`, HSTS.
8. Secrets live in Cloudflare environment settings and a git-ignored `.dev.vars`. **Never commit secrets, emails of admins or API tokens.** Admin emails are configured in the Access policy via the dashboard.
9. Public endpoints get rate limiting (Cloudflare rules; document the setup). Admin responses: `Cache-Control: no-store`.
10. Run `npm audit` before releases. Do not add dependencies without a stated reason.

## 7. Data and storage

- D1 migrations as versioned SQL files in `/migrations`. Apply to production **deliberately**, never automatically on deploy.
- Suggested tables: `projects`, `products`, `categories`, `media` (owner_type, owner_id, kind image/video/youtube, r2_key, alt, position), `settings`.
- Serve media through a Worker route `/media/*` with long immutable cache headers (the `r2.dev` URL is not for production).
- Public pages are server-rendered with `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`.
- Store times in UTC; display in Africa/Nairobi.

## 8. Environments

- Two environments with **separate D1 databases and R2 buckets**: `demo` and `production`. Variable `APP_ENV` selects behaviour.
- Demo: free Cloudflare URL, placeholder data only, clearly labelled "Sample" images and text. `npm run seed:demo` and `npm run reset:demo` restore sample data. The developer will replace placeholders with real photos later.
- Replacement-site duty: the developer will supply old URLs; add 301 redirects for them, a generated `sitemap.xml`, `robots.txt`, and proper titles/meta descriptions.

## 9. Workflow

- GitHub first, Cloudflare deploys from Git: feature branch gets a preview deploy; merge to `main` deploys production.
- Small, reviewable commits. Conventional commit messages.
- Work **phase by phase**. After each phase: run build, lint and type checks; list what changed; state acceptance results; then **stop and wait** for the developer's go-ahead. Do not start the next phase.
- Never run destructive commands (dropping databases, deleting buckets, force-push) without explicit approval.
- Ask a single focused question when blocked instead of guessing.
- Maintain `README.md` with setup, scripts, environment variables, deployment and backup steps.

## 10. Quality bar

- Mobile-first, tested at 360 px, 768 px and desktop. No horizontal scroll.
- Lighthouse targets on key pages: Performance 90+, Accessibility 95+, Best Practices 95+, SEO 95+.
- Lazy-load images with width/height set, WebP, `loading="lazy"`, descriptive alt text.
- Colour contrast per the palette tips; visible focus states; works with keyboard only.
- Floating WhatsApp and call buttons on all public pages (mobile-friendly, not blocking content).
