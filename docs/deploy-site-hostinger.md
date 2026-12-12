# RenderForge Public Site (`renderforge.pk`) — Hostinger Node.js 24 Deployment Guide

`apps/site` is a standalone Next.js 16 + React 19 application inside the `RenderForge` npm workspaces monorepo with zero database dependencies and self-hosted `@fontsource-variable/*` typography (no build-time Google Fonts network dependency).

## 1. Hostinger hPanel Setup

1. Create or configure the **Node.js Web App** for `renderforge.pk` (root domain).
2. Set **Node.js version** to **`24.x`** (matching `"engines": { "node": "24.x" }` in `apps/site/package.json`).
3. Set **Application Root / Repository** to the `RenderForge` monorepo root:
   - **Install command:** `npm ci`
   - **Build command:** `npm run build --workspace=@renderforge/site`
   - **Start command:** `npm run start --workspace=@renderforge/site`

> Note: Next.js binds `process.env.PORT` provided by Hostinger automatically. If deploying `apps/site` standalone outside the monorepo root, copy `apps/site/.env.example` and install within `apps/site`.

## 2. Required Environment Variables (Hostinger hPanel)

Set the following variables based on `apps/site/.env.example`:

- `SMTP_HOST` (e.g. `smtp.gmail.com`)
- `SMTP_PORT` (`587` for STARTTLS, `465` for SMTPS)
- `SMTP_USER`
- `SMTP_PASS` (app password)
- `CONTACT_TO=syyedsanaullah@gmail.com`
- `NEXT_PUBLIC_SITE_URL=https://renderforge.pk`

## 3. Post-Deploy Verification Checklist

Verify every endpoint returns HTTP `200`:

1. `https://renderforge.pk/` (portfolio home + JSON-LD + OpenGraph image)
2. `https://renderforge.pk/products/kap` and `/products/printq`
3. `https://renderforge.pk/projects` (and `/projects/kap-software`)
4. `https://renderforge.pk/contact` (test inquiry delivery via `POST /api/contact`)
5. `https://renderforge.pk/sitemap.xml` and `https://renderforge.pk/robots.txt`
6. Run Lighthouse in Chrome on `/` (`Performance`, `Accessibility`, `SEO` >= `90`).
