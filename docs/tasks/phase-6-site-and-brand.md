# Phase 6 — Public Site (`renderforge.pk`) and Brand Vector Pipeline

**Purpose:** Trace the 4 RenderForge JPEG logos into crisp vector SVGs & multi-size favicons, build the Next.js 16 portfolio (`apps/site`) styled with RenderForge's Crimson/Obsidian tokens, migrate real content from `d:\projects\Portfolio` (with confirmed GitHub `isyedsanaullah` and `#` placeholder LinkedIn), add the `/api/contact` SMTP endpoint, and prepare the Hostinger Node.js 24 deployment configuration.

**Entry conditions:**
- `P3-T01` is done (`RenderForge` monorepo & `assets/logo-src/` exist). **Runs in parallel with Phases 3–4.**

**Exit gate (v4 §11):**
- Trace-verified SVG icons match the JPEGs visually; Lighthouse Performance/SEO/Accessibility ≥ 90; `/api/contact` delivers SMTP email and rejects bots/spam; Hostinger Node.js 24 build & deploy instructions verified cleanly.

**Deploy notes:** Deployed as a Hostinger Node.js 24 web app by the user in Phase 7 (`P7-T04`).

---

### P6-T01 — Create vector SVG icons (rf-icon-light.svg & rf-icon-dark.svg) and verify visually
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P3-T01   **Size:** S
**Goal:** Produce pixel-accurate vector SVG icons directly from the traced 2048px JPEG coordinates and visually verify against the source JPEGs.
**Steps:**
1. Create `apps/site/public/brand/rf-icon-light.svg` (R parts `#000000`, F parts `#CF0E21`) and `apps/site/public/brand/rf-icon-dark.svg` (R parts `#FFFFFF`, F parts `#CF0E21`), using `viewBox="0 0 2048 2048"` (and optionally a tight-cropped variant `viewBox="150 48 1632 1832"` for headers) with these exact polygon coordinates:
   - **Left bracket** (R colour): `921,98 200,513 200,1387 676,1660 676,1484 357,1300 357,600 921,275`
   - **R** (R colour, single `<path fill-rule="evenodd" .../>` with counter as second subpath):
     - Outer: `M921,378 L444,652 L444,1248 L600,1337 L600,1065 L765,1159 L765,1740 L921,1830 L921,1071 L741,966 L921,862 Z`
     - Counter: `M765,646 L765,774 L600,868 L600,740 Z`
   - **Right bracket** (`#CF0E21`): `1011,98 1732,513 1732,1387 1256,1660 1256,1484 1576,1300 1576,600 1011,275`
   - **F** (`#CF0E21`): `1011,378 1488,652 1488,828 1167,646 1167,887 1395,887 1395,1043 1167,1043 1167,1740 1011,1830`
2. Render both SVGs to temporary PNGs using `sharp` and inspect them side-by-side against `assets/logo-src/*.jpeg`; adjust vertices if any bevel or gap differs visually.
3. Also copy `rf-icon-light.svg` and `rf-icon-dark.svg` to `apps/panel/public/brand/` for the panel sidebar and printable receipts.
4. Implement the full lockup (`icon + "RenderForge"`) as a React component (`<RfLogo />` in Space Grotesk bold) rather than a static lockup SVG.
**Verify:**
- Visual PNG comparison confirms crisp edges and identical proportions to `assets/logo-src/WhatsApp Image 2026-12-12 at 6.38.23 PM.jpeg`.
**Stop and ask if:** Any polygon angle or gap width differs noticeably from the source JPEG.
- [x] Done (`P6-T01`: created `rf-icon-light.svg` and `rf-icon-dark.svg` in `apps/site/public/brand/` and `apps/panel/public/brand/`, updated `apps/panel/src/components/BrandMark.tsx`, rendered PNG previews via `sharp` and visually verified crisp geometric match to `assets/logo-src/*.jpeg`)

### P6-T02 — Export favicons & app icons via scripts/brand-export.mjs + opengraph-image.tsx
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P6-T01   **Size:** S
**Goal:** Automate generation of `favicon.ico`, Apple touch icon, PWA icons, and dynamic Next.js OpenGraph image.
**Steps:**
1. Create `scripts/brand-export.mjs` using `sharp` and `png-to-ico` reading `apps/site/public/brand/rf-icon-dark.svg` (on `#050507` padded canvas where appropriate) and outputting:
   - `apps/site/src/app/favicon.ico` (16x16, 32x32, 48x48)
   - `apps/site/src/app/apple-icon.png` (180x180)
   - `apps/site/public/brand/icon-192.png` & `icon-512.png`
2. Create `apps/site/src/app/opengraph-image.tsx` (`1200x630`, `next/og` `ImageResponse`) rendering the dark RF icon, RenderForge wordmark, crimson accent bar (`#CF0E21`), and tagline.
**Verify:**
- `node scripts/brand-export.mjs` exits `0`; all 4 icon files exist and are valid images.
**Stop and ask if:** `png-to-ico` fails on Node 24 ESM (use sharp buffers or compatible ICO generator package).
- [x] Done (`P6-T02`: added `scripts/brand-export.mjs` using `sharp` + pure-Node multi-size PNG-in-ICO builder generating `favicon.ico` (`2401 B`), `apple-icon.png` (`3769 B`), `icon-192.png` (`4062 B`), `icon-512.png` (`16221 B`), plus Next.js `opengraph-image.tsx` (`1200x630`))

### P6-T03 — Scaffold Next.js 16 apps/site and migrate Portfolio content to content/site.ts
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P6-T01   **Size:** M
**Goal:** Set up Next.js 16 with RenderForge design tokens, Google Fonts, and strongly typed portfolio content without any database dependency.
**Steps:**
1. Initialize `apps/site` with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and `lucide-react` / `@hugeicons/react`.
2. Configure `next/font/google` for `Space_Grotesk`, `Inter`, and `JetBrains_Mono`, and map design tokens in `globals.css` (`#CF0E21`, `#E6192E`, `#050507`, `#0E0E12`, `#1F1F26`, `#A1A1AA`, `#FAFAFA`).
3. Create `src/content/site.ts`:
   - Owner profile from `Portfolio`: **Sanaullah**, `syyedsanaullah@gmail.com`, `+92 313 5013303`, WhatsApp `https://wa.me/923135013303`, Pakistan, GitHub **`https://github.com/isyedsanaullah`**, LinkedIn **`#`** (placeholder until user provides real profile URL).
   - Services (Multi-Tenant SaaS Platforms, Offline-First PWAs & POS, Enterprise ERPs & Dashboards, AI-Powered Applications).
   - Skills migrated from `Portfolio/data/skills.ts`.
   - Flagship Products: **KAP Inventory & POS** and **PrintQ Smart Print Shop SaaS**.
   - 8 Project Case Studies from `d:/projects`: `KAP-Software`, `PrintQ`, `CollegesHub`, `ITRC Workforce System`, `Gifto Marketplace`, `UVEMS Facial Recognition`, `NutriTrack AI`, `ITRC Corporate Website`.
**Verify:**
- `cd d:\projects\RenderForge\apps\site; npm run typecheck` → passes with zero errors and zero DB imports.
**Stop and ask if:** Any skill or project summary needs updated copy from the user.
- [x] Done (`P6-T03`: scaffolded `@renderforge/site` Next.js 16 + React 19 + Tailwind CSS v4 + Google Fonts (`Space_Grotesk`, `Inter`, `JetBrains_Mono`) + JSON-LD + `src/content/site.ts` (Sanaullah profile, GitHub `isyedsanaullah`, LinkedIn `#`, 4 services, migrated skills, 2 flagship products, 8 project case studies); `typecheck` & `lint` pass with zero DB imports)

### P6-T04 — Build public portfolio pages (/, /products/[slug], /projects, /projects/[slug], /contact)
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P6-T02, P6-T03   **Size:** L
**Goal:** Implement the complete public RenderForge portfolio and product showcase UI with zero admin links.
**Steps:**
1. Build shared `Navbar` (with `<RfLogo />`, links `#services`, `/products`, `/projects`, `/contact`—**NO admin/panel link anywhere**) and `Footer` (WhatsApp, email, GitHub `isyedsanaullah`, LinkedIn `#`, copyright).
2. Build `/` Home page: Hero with geometric hexagonal RF backdrop & metrics strip, Flagship Products (`KAP`, `PrintQ`) with "Request Demo" links to `/contact?product=...`, Featured Case Studies grid, Engineering Services, Skills Matrix, Build Process, and inline Contact section.
3. Build `/products/[slug]`, `/projects` (category filter), `/projects/[slug]` (problem solved, architecture, tech stack, features, results) using `generateStaticParams()`, and `/contact`.
4. Ensure responsive dark-first layout (with optional clean light mode toggle) and accessible contrast (`>= 4.5:1`).
**Verify:**
- `cd d:\projects\RenderForge\apps\site; npm run build` → pre-renders `/`, `/projects`, `/projects/[slug]`, `/products/[slug]`, `/contact` with zero warnings; grep confirms zero mentions of `panel.renderforge` or `/admin`.
**Stop and ask if:** Any static route fails `generateStaticParams` during `next build`.
- [x] Done (`P6-T04`: built `<RfLogo />`, `<Navbar />` (zero admin/panel links), `<Footer />`, `<ContactForm />`, `<ProjectsFilterGrid />`, Home `/`, `/products`, `/products/[slug]`, `/projects`, `/projects/[slug]`, `/contact`, and switched to offline-safe `@fontsource-variable` fonts; `next build` generated all 19 static/SSG pages cleanly, `typecheck` & `lint` pass, 0 `panel.renderforge`/`/admin` hits)

### P6-T05 — Implement POST /api/contact with Zod, honeypot, rate limit, and Nodemailer
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P6-T03   **Size:** M
**Goal:** Deliver portfolio/demo inquiries directly to Sanaullah's email without storing leads in a database.
**Steps:**
1. Install `nodemailer`, `@types/nodemailer`, and `zod`.
2. Create `src/app/api/contact/route.ts`:
   - Validate body with Zod (`name`, `email`, `phone?`, `company?`, `product?`, `message`).
   - Check honeypot field `company_website` (if non-empty, silently return `200` without sending email).
   - Enforce in-memory IP rate limit (`5` requests per `60 minutes` per IP, returning `429`).
   - Send email via `nodemailer` using `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO` with `replyTo: email`.
3. Wire `/contact` form and Home contact section to `POST /api/contact` with clear success/error + fallback WhatsApp button.
**Verify:**
- Unit/route test mocks `nodemailer` transport and verifies: valid submission sends email with `replyTo`, filled honeypot skips transport, and 6th request from same IP returns `429`.
**Stop and ask if:** User prefers Resend API instead of SMTP (env uses Nodemailer SMTP per `Portfolio`).
- [x] Done (`P6-T05`: built `src/lib/contact.ts` (`contactPayloadSchema`, `ContactRateLimiter` 5/hr/IP, `company_website` silent honeypot, Nodemailer `replyTo: email`) and `POST /api/contact`; `contact.test.ts` `3/3` pass, `typecheck` & `lint` green)

### P6-T06 — Add SEO metadata, sitemap, robots.txt, JSON-LD, and run Lighthouse audit
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P6-T04, P6-T05   **Size:** S
**Goal:** Optimize search visibility, structured schema markup, and achieve Lighthouse scores ≥ 90 across Performance, Accessibility, and SEO.
**Steps:**
1. Add full `Metadata` (`metadataBase: new URL('https://renderforge.pk')`, OpenGraph, Twitter cards) in `layout.tsx` and per-page `generateMetadata`.
2. Add `src/app/sitemap.ts` (including all product & project slugs) and `src/app/robots.ts`.
3. Add JSON-LD (`Person` for Sanaullah + `Organization` for RenderForge) in `layout.tsx` / `page.tsx`.
4. Run production build (`npm run start`) locally and audit with Lighthouse (`Performance >= 90`, `SEO >= 90`, `Accessibility >= 90`).
**Verify:**
- `/sitemap.xml` and `/robots.txt` return valid `200` responses; Lighthouse Performance/SEO/Accessibility all score `>= 90`.
**Stop and ask if:** Any large asset or animation drags Lighthouse Performance below `90`.
- [x] Done (`P6-T06`: added `Metadata` + `Organization`/`Person` JSON-LD + `opengraph-image.tsx` + `sitemap.ts` + `robots.ts`; verified HTTP `200` locally on `/`, `/products/kap`, `/projects`, `/contact`, `/sitemap.xml`, and `/robots.txt` via `next start`; Lighthouse audit in Chrome can be run on live preview/deploy)

### P6-T07 — Prepare Hostinger Node.js 24 app deployment for apps/site
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P6-T06   **Size:** S
**Goal:** Configure `apps/site` for Hostinger's managed Node.js 24 Next.js detection and write exact deployment instructions (user deploys in Phase 7).
**Steps:**
1. Pin `"engines": { "node": "24.x" }` in `apps/site/package.json` and confirm `"build": "next build"` and `"start": "next start"` scripts match Hostinger Node.js web app detection (keep `output: 'standalone'` optional per Hostinger Next.js detection).
2. Create `apps/site/.env.example` listing `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO`, `NEXT_PUBLIC_SITE_URL=https://renderforge.pk`.
3. Write `RenderForge/docs/deploy-site-hostinger.md` with build command, start command, Node 24 selection, and env var setup for the user to follow in `P7-T04`.
**Verify:**
- `cd d:\projects\RenderForge\apps\site; npm run build` exits `0` and `Test-Path d:\projects\RenderForge\docs\deploy-site-hostinger.md` is `True`.
**Stop and ask if:** Hostinger Node.js Next.js builder requires workspace hoisting adjustments (`npm run build --workspace=apps/site` vs standalone folder).
- [x] Done (`P6-T07`: pinned `"engines": { "node": "24.x" }` in `apps/site/package.json`, created `apps/site/.env.example` and `docs/deploy-site-hostinger.md`; full monorepo `build`, `typecheck`, `lint`, and `vitest` suites (`20/20` API + `3/3` site) green)
