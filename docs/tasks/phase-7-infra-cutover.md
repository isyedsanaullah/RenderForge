# Phase 7 — Hostinger + Neon Go-Live

**Purpose:** Inventory Hostinger hosting capabilities and outbound IP, provision `renderforge_control` on **Neon PostgreSQL**, deploy the Panel (`panel.renderforge.pk` as one Node.js 24 app serving both Fastify API + `apps/panel/dist`), deploy the Public Site (`renderforge.pk`), wire super admin's RenderForge Cloudinary (`RF_CLOUDINARY_*`), connect live KAP (`kapi.itrcpak.com`), onboard the first new KAP shop, set up weekly PC backups + UptimeRobot, and retire the legacy KAP no-`tid` JWT fallback.

> **PrintQ Status:** PrintQ hosting is **deferred** (local build/tests in Phase 5 do not block Phase 7).

**Entry conditions:**
- Phase 4 (`P4-T21`) AND Phase 6 (`P6-T07`) are done.
- Remaining Hostinger/Cloudinary questions from v4 §14 answered as needed (`P7-T01` records them in `docs/LIVE_FACTS.md`).

**Exit gate (v4 §11):**
- `renderforge.pk` and `panel.renderforge.pk` live over HTTPS; Neon `renderforge_control` running with `rf_app` least-privilege grants; live KAP (`kap.itrcpak.com`) unaffected and marked `is_protected: true`; first new KAP shop running on `<slug>.kap.renderforge.pk` with separate Atlas account; weekly PC backup + restore drill verified; UptimeRobot monitors green.

**Deploy notes:** All Hostinger hPanel, Neon, Atlas, and DNS actions are executed by the user following the documented step-by-step runbooks.

---

### P7-T01 — Complete Hostinger inventory and update LIVE_FACTS.md
**Repo/folder:** `d:\projects\RenderForge\docs`   **Depends on:** P4-T21, P6-T07   **Size:** S
**Goal:** Confirm Hostinger plan limits, server region, Node 24 selector, SSH, cron availability, outbound IP, and DNS location before provisioning Neon or apps.
**Steps:**
1. Ask the user to verify in hPanel:
   - Hostinger plan name & remaining website/Node app slots (`panel` + `site` = 2 Node apps).
   - Server location (determines Neon region).
   - Node.js 24 availability, SSH availability, and hPanel Cron Job tool.
   - Hostinger server outbound IPv4 (via hPanel server details or `curl ifconfig.me` over SSH).
   - Where `renderforge.pk` DNS is managed (Hostinger DNS vs Cloudflare).
2. Update `RenderForge/docs/LIVE_FACTS.md` with all answers (without secrets).
**Verify:**
- `LIVE_FACTS.md` lists confirmed Hostinger server location, outbound IP, SSH status, and DNS host.
**Stop and ask if:** Hostinger outbound IP is shared/dynamic and rotates frequently (must discuss allow-list strategy before onboarding new Atlas accounts) or website/app slot count is at limit.
- [ ] Done

### P7-T02 — Provision Neon PostgreSQL, rf_app role, migrations, and initial Super Admin
**Repo/folder:** `d:\projects\RenderForge\packages\db`   **Depends on:** P7-T01   **Size:** M
**Goal:** Create `renderforge_control` on Neon in the closest region to Hostinger, apply schema + `rf_app` grants, and create the first 2FA Super Admin from PC.
**Steps:**
1. User creates a Neon project in the region closest to Hostinger's server location (`P7-T01`) with database `renderforge_control`.
2. From the Windows PC using Neon's **direct** URL (`neondb_owner`), run Drizzle migrations (`npm run db:migrate --workspace=packages/db`).
3. Create the restricted `rf_app` role in Neon SQL Editor (with strong password) and verify the grants migration applied (`SELECT, INSERT` only on `audit_logs`, `USAGE` on `invoice_seq`).
4. From the Windows PC using `create-admin.ts` (against direct URL or `rf_app`), create Sanaullah's Super Admin user, scan the TOTP QR code, and store the 10 recovery codes offline.
5. Verify Neon Point-in-Time Restore (PITR) window is active in Neon dashboard.
**Verify:**
- Running `DELETE FROM audit_logs` as `rf_app` on Neon fails with `permission denied`; `admin_users` holds 1 active 2FA admin.
**Stop and ask if:** Neon free-tier role creation or pooled connection requires `sslmode=require` parameter syntax adjustments in `postgres-js`.
- [ ] Done

### P7-T03 — Deploy Panel Node.js 24 app at panel.renderforge.pk (API + static UI)
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P7-T02   **Size:** M
**Goal:** Deploy `panel.renderforge.pk` as one Hostinger Node.js 24 web app serving both Fastify API and built `apps/panel/dist` on the same origin.
**Steps:**
1. Build `apps/panel` (`npm run build --workspace=apps/panel`) and `apps/api` (`npm run build --workspace=apps/api`) so `apps/api` serves `apps/panel/dist` via `@fastify/static`.
2. User configures Hostinger Node.js 24 app for `panel.renderforge.pk` with SSL enabled and sets all env vars in hPanel (`DATABASE_URL` = Neon **pooled** `rf_app` URL with SSL, `RF_ENC_KEY`, `PANEL_ORIGIN=https://panel.renderforge.pk`, `SESSION_COOKIE_NAME=__Host-rf_session`, `NODE_ENV=production`, `PRODUCT_KAP_URL=https://kapi.itrcpak.com`, `PRODUCT_KAP_SECRET`, `RF_CLOUDINARY_*`). Leave `PRODUCT_PRINTQ_URL` unset.
3. Temporarily log `req.ip` and `req.headers['x-forwarded-for']` on `/api/health` (remove logging immediately after) to verify exact hop count and set `TRUST_PROXY` in hPanel accurately.
4. Verify `GET https://panel.renderforge.pk/api/health` returns `200`, and log in with password + TOTP (`__Host-rf_session` cookie set).
**Verify:**
- `https://panel.renderforge.pk` loads Panel UI, login + 2FA succeeds, and `Origin` check blocks cross-origin `POST`s.
**Stop and ask if:** Hostinger Node.js proxy strips `__Host-` cookies, `Origin` headers, or requires specific `dist` path configuration.
- [ ] Done

### P7-T04 — Deploy Public Site Node.js 24 app at renderforge.pk and www
**Repo/folder:** `d:\projects\RenderForge\apps\site`   **Depends on:** P7-T01   **Size:** S
**Goal:** Bring `renderforge.pk` (and `www.renderforge.pk`) live on Hostinger Node.js 24 and verify `/api/contact` email delivery.
**Steps:**
1. User follows `docs/deploy-site-hostinger.md` to create the `renderforge.pk` Node.js 24 web app in hPanel (`www` redirecting/aliased cleanly) with SSL enabled and SMTP env vars (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CONTACT_TO`).
2. Test loading `/`, `/projects`, `/products/kap`, `/sitemap.xml`, and `/robots.txt` over HTTPS.
3. Submit a test message via `/contact` and confirm SMTP email arrives at `syyedsanaullah@gmail.com`.
**Verify:**
- Live `https://renderforge.pk` loads with crimson SVG brand assets, Lighthouse ≥ 90, and contact form email delivers.
**Stop and ask if:** Hostinger blocks outbound SMTP ports (`465`/`587`) on Node apps (switch `SMTP_PORT` or fallback provider if blocked).
- [ ] Done

### P7-T05 — Configure RenderForge Cloudinary account (RF_CLOUDINARY_*) in Panel and KAP
**Repo/folder:** `d:\projects\RenderForge`, `d:\projects\KAP-Software`   **Depends on:** P7-T03   **Size:** S
**Goal:** Ensure super admin's RenderForge Cloudinary account handles panel shop logos and all non-live KAP shop uploads without touching the live KAP owner's Cloudinary.
**Steps:**
1. Confirm user has created/configured the dedicated RenderForge Cloudinary account (`RF_CLOUDINARY_CLOUD_NAME`, `RF_CLOUDINARY_API_KEY`, `RF_CLOUDINARY_API_SECRET`).
2. Set `RF_CLOUDINARY_*` in BOTH `panel.renderforge.pk` hPanel env and `kapi.itrcpak.com` hPanel env (leaving live `CLOUDINARY_*` on `kapi.itrcpak.com` completely unchanged).
3. Test uploading a test shop logo inside `panel.renderforge.pk` via `POST /api/uploads/logo` and confirm the asset lands in `renderforge/shop-logos/` on the RenderForge Cloudinary account.
**Verify:**
- Logo upload returns a valid `res.cloudinary.com/<rf_cloud>/.../renderforge/shop-logos/...` URL.
**Stop and ask if:** Any upload lands in the live KAP Cloudinary account.
- [ ] Done

### P7-T06 — Connect live KAP to Panel and verify protected status via Sync
**Repo/folder:** `d:\projects\RenderForge`, `d:\projects\KAP-Software`   **Depends on:** P7-T03, P7-T05   **Size:** S
**Goal:** Link `panel.renderforge.pk` to `kapi.itrcpak.com`, sync the live `kap` shop, and verify all `protected` safeguards.
**Steps:**
1. Verify matching `PANEL_SECRET` is configured in both `panel.renderforge.pk` and `kapi.itrcpak.com` hPanel envs (and `MULTI_SHOP_ENABLED=true` after `P4-T21` steps complete).
2. In `panel.renderforge.pk` UI, verify KAP health card shows green, then click **Sync Shops** (`POST /api/shops/sync`).
3. Open the synced `kap` shop detail page and confirm:
   - `is_protected` is `true`.
   - Reset Owner Password button is hidden/blocked.
   - `admin@kap.com` and live `kap.itrcpak.com` shop operations continue completely unaffected.
**Verify:**
- Dashboard shows KAP healthy (`200`), `kap` appears as `active` & `protected`, and live shop staff continue normal sales/invoices.
**Stop and ask if:** HMAC clock skew or signature errors appear between Hostinger apps.
- [ ] Done

### P7-T07 — Execute First New Shop Onboarding Runbook (Separate Atlas + hPanel Subdomain)
**Repo/folder:** `d:\projects\RenderForge\docs`   **Depends on:** P7-T06   **Size:** M
**Goal:** Document and run end-to-end onboarding for the first new (or pilot test) shop using a separate Atlas account, hPanel subdomain, and all onboarding fields.
**Steps:**
1. Write `RenderForge/docs/new-shop-runbook.md` and walk through it for the first new shop:
   1. **Separate Atlas account:** Shop owner (or user on their behalf) creates a separate Atlas account + cluster + `readWrite` DB user on only that shop's DB, and adds **Hostinger's outbound IP** (`P7-T01`) to its Atlas allow-list.
   2. **hPanel Subdomain & Generic Client:** Create `<slug>.kap.renderforge.pk` in hPanel (or fallback `<slug>.renderforge.pk` if nested subdomains are refused—Stop-and-ask), point its document root to the shared `VITE_BRAND=generic` client build folder (built with `VITE_API_URL=https://kapi.itrcpak.com/api`, or a copy if sharing is blocked by hPanel), and enable free SSL.
   3. **Panel Onboarding:** Open `panel.renderforge.pk/shops/new`, enter Company/Shop Name, Owner Name, CNIC, Phone, Email, upload Shop Logo, set slug, plan, trial/active, and paste the password-masked Atlas URI.
   4. **Verify Subdomain:** Open `https://<slug>.kap.renderforge.pk` (verify shop's own logo & name appear, zero KAP defaults), log in with the temporary password, create a test product/sale, and confirm upload goes to `RF_CLOUDINARY_*` `kap-shops/<slug>/`.
   5. **Welcome Kit:** Copy the WhatsApp welcome message from the Panel modal and send to the shop owner.
**Verify:**
- New shop logs in cleanly on its subdomain; CNIC is encrypted (`v1:`) and masked in Panel; live `kap.itrcpak.com` shows zero impact.
**Stop and ask if:** hPanel refuses nested subdomains (`<slug>.kap.renderforge.pk`), refuses shared document roots, or Atlas blocks Hostinger's outbound IP.
- [ ] Done

### P7-T08 — Configure optional hPanel Cron for auto-suspend (off by default)
**Repo/folder:** `d:\projects\RenderForge\docs`   **Depends on:** P7-T03   **Size:** S
**Goal:** Document (and optionally activate) the Hostinger hPanel daily `09:00 PKT` cron calling `POST /api/cron/auto-suspend`.
**Steps:**
1. Leave `AUTO_SUSPEND_AFTER_DAYS` and `CRON_SECRET` unset (endpoint returns `404`, auto-suspend OFF) unless the user explicitly chooses to enable auto-suspension.
2. Document the exact hPanel Cron command in `docs/cron-setup.md`:
   `curl -sS -X POST -H "X-Cron-Secret: <secret>" https://panel.renderforge.pk/api/cron/auto-suspend` scheduled at `00 04 * * *` UTC (`09:00 PKT`).
**Verify:**
- With env unset, `POST /api/cron/auto-suspend` returns `404`; if user enables it, valid `X-Cron-Secret` returns `200` and skips `is_protected = true`.
**Stop and ask if:** Hostinger cron limits `curl` headers or frequency.
- [ ] Done

### P7-T09 — Automate weekly PC backups (Task Scheduler: Neon pg_dump + MongoDB + age) & restore drill
**Repo/folder:** `d:\projects\RenderForge`, `D:\backups\`   **Depends on:** P7-T02, P7-T06   **Size:** M
**Goal:** Automate weekly encrypted backups from the user's Windows PC (covering Neon + live `kap_database` + `kap_registry`) and verify restore integrity.
**Steps:**
1. Create `D:\backups\scripts\weekly-backup.ps1` (outside repos, reading secrets from `D:\secrets\`) that runs:
   - `pg_dump -Fc` against Neon `renderforge_control` (direct URL).
   - Read-only `mongodump --archive --gzip` against live `kap_database` and `kap_registry` (plus optional `for-each-shop` dump ONLY for shops whose Atlas allow-list includes the PC's IP; document in `db_label`/`notes` that individual shop backups are the shop owner's responsibility).
   - Encrypts the weekly bundle using `age` (public key on PC; offline private key backup stored safely by user) and reminds/syncs off-PC to cloud drive.
2. Register a Windows Task Scheduler job running weekly.
3. Write `RenderForge/docs/restore-drill.md` and run one full scratch restore drill (decrypt `age` → `pg_restore` into local Docker Postgres + `mongorestore` into scratch Mongo) verifying counts match.
**Verify:**
- Encrypted `.age` backup created cleanly; restore drill succeeds end-to-end and counts match.
**Stop and ask if:** `pg_dump` version on PC is older than Neon's PostgreSQL version (install PostgreSQL 17 client tools).
- [ ] Done

### P7-T10 — Set up UptimeRobot monitors for site, panel, and KAP API
**Repo/folder:** `d:\projects\RenderForge\docs`   **Depends on:** P7-T03, P7-T04, P7-T06   **Size:** S
**Goal:** Configure external uptime monitoring across all production endpoints (accounting for Hostinger app sleep wake-up).
**Steps:**
1. User creates UptimeRobot HTTP(S) monitors (5-minute interval, tolerating Hostinger cold-start wake-up within timeout) for:
   - `https://renderforge.pk`
   - `https://panel.renderforge.pk/api/health`
   - `https://kapi.itrcpak.com/`
2. Record monitor URLs and alert email in `docs/LIVE_FACTS.md`.
**Verify:**
- All 3 UptimeRobot monitors report `Up` (`200 OK`).
**Stop and ask if:** Hostinger rate-limits or blocks UptimeRobot user-agents.
- [ ] Done

### P7-T11 — Remove KAP legacy no-tid JWT fallback after Friday cutoff rule
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P7-T06   **Size:** S
**Goal:** Retire the pre-Release-B no-`tid` JWT fallback once every old token has expired at a Friday 12:00 PM PKT `sessionCutoff`.
**Steps:**
1. Wait until the **first Friday 12:00 PM PKT that is at least 7 days after `MULTI_SHOP_ENABLED=true`** went live on `kapi.itrcpak.com`.
2. Download a fresh Hostinger live snapshot (`D:\backups\kap\live-code-<date>\`) before deploying.
3. In `middlewares/auth.middleware.js` (`protect`): require `decoded.tid` strictly (`401 UNAUTHORIZED` if missing).
4. Update `multishop.test.js` to assert tokens without `tid` are rejected, run `npm test`, and hand off deploy steps for Hostinger.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → token without `tid` returns `401`.
**Stop and ask if:** Less than 7 days or zero Friday 12:00 PM PKT cutoffs have passed since `MULTI_SHOP_ENABLED=true`.
- [ ] Done

### P7-T12 — Execute final Hostinger + Neon production acceptance checklist
**Repo/folder:** `d:\projects\RenderForge\docs`   **Depends on:** P7-T07, P7-T08, P7-T09, P7-T10, P7-T11   **Size:** S
**Goal:** Sign off on the complete live RenderForge + KAP production system (recording PrintQ hosting as deferred).
**Steps:**
1. Create and verify every row in `RenderForge/docs/acceptance-checklist.md`:
   - `renderforge.pk`: all pages live over HTTPS on Hostinger Node 24, `/api/contact` sends SMTP email, zero admin links exposed.
   - `panel.renderforge.pk`: 2FA login enforced on Neon `renderforge_control`, same-origin `@fastify/static` + `Origin` check active, KAP health green, onboarding (Name, encrypted/masked CNIC, Phone, Email, Shop Name, Logo on `RF_CLOUDINARY_*`), billing & `/receipts/:id` verified, `kap` marked `is_protected: true`, `admin@kap.com` untouched.
   - `kap.itrcpak.com`: live Karachi Auto Parts operating smoothly on untouched `kap_database` indexes.
   - `<slug>.kap.renderforge.pk`: new shop serves TLS, isolated separate Atlas DB, isolated `RF_CLOUDINARY_*` folder `kap-shops/<slug>/`, and retains offline sync on `403`.
   - PrintQ: local PostgreSQL + fail-closed RLS verified in Phase 5; production hosting explicitly marked **deferred**.
   - Weekly PC backups (`age` encrypted), restore drill, and UptimeRobot monitors verified green.
2. Update `docs/ROADMAP.md` Live Status Tracker to `Complete (PrintQ hosting deferred)`.
**Verify:**
- All acceptance checklist rows marked `[x]` with date and verification notes.
**Stop and ask if:** Any production surface, backup, or live shop check is incomplete.
- [ ] Done
