# Phase 1 — KAP UI Redesign Release (Alone)

**Purpose:** Ship the Core 2.0 UI redesign already sitting in `d:\projects\KAP-Software` on its own—isolated from any multi-shop or Node.js changes—after testing offline PWA upgrade safety against `kap_copy`.

**Entry conditions:**
- Phase 0 (`P0-T01` through `P0-T09`) is completely done (Hostinger snapshot downloaded, `live-baseline` tagged, local `.env` swapped to `kap_copy`).

**Exit gate (v4 §11):**
- All smoke-checklist screens and PWA IndexedDB upgrade test pass on `kap_copy`; fresh Hostinger live snapshot downloaded before deploy; user deploys UI redesign to Hostinger and monitors live shop for 3 days cleanly.

**Deploy notes:** The user executes the Hostinger deployment manually. Prepare the build, verify offline upgrade locally against `http://localhost:5000/api`, and write exact deploy + rollback steps.

---

### P1-T01 — Audit git diff between live-baseline and main
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P0-T02   **Size:** S
**Goal:** Identify every file—especially any backend changes—introduced by the Core 2.0 UI redesign compared to `live-baseline` (Hostinger backend snapshot).
**Steps:**
1. Run `git diff live-baseline..main --stat` inside `d:\projects\KAP-Software`.
2. Separate the changed file list into `client/` vs `backend/` changes.
3. Inspect any `backend/` diffs with `git diff live-baseline..main -- backend/` and present a plain summary to the user so there are no surprises during deployment.
**Verify:**
- `git diff live-baseline..main --stat` → outputs complete list of changed files and user confirms whether backend also needs redeploying.
**Stop and ask if:** Unexpected schema, index, or auth changes appear in `backend/` diffs.
- [ ] Done

### P1-T02 — Build KAP client locally and fix any build errors
**Repo/folder:** `d:\projects\KAP-Software\client`   **Depends on:** P1-T01   **Size:** S
**Goal:** Verify the redesigned React/Vite PWA client compiles cleanly using the local dev API URL without touching production.
**Steps:**
1. Run `npm ci` (or `npm install`) inside `d:\projects\KAP-Software\client`.
2. Build for local verification with `$env:VITE_API_URL='http://localhost:5000/api'; npm run build` (do NOT open a build targeting `.env.production` locally).
3. Fix any TypeScript/JSX/Vite bundling or asset path errors only (do not refactor features or multi-tenancy here).
4. Verify `dist/index.html`, `dist/sw.js`, and `dist/manifest.webmanifest` are emitted.
**Verify:**
- `cd d:\projects\KAP-Software\client; $env:VITE_API_URL='http://localhost:5000/api'; npm run build; Test-Path dist\index.html` → exits `0` and `dist\index.html` exists.
**Stop and ask if:** Fixing a build error requires changing API routes or backend contracts.
- [ ] Done

### P1-T03 — Run smoke checklist on redesigned build against kap_copy
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P0-T08, P1-T02   **Size:** M
**Goal:** Verify every desktop and mobile screen of the redesigned UI works end-to-end against `kap_copy`.
**Steps:**
1. Start backend with `backend\scripts\dev-local.ps1` (pointed at `kap_copy`).
2. Serve the locally built `client/dist` (`VITE_API_URL=http://localhost:5000/api`) via `npm run preview`.
3. Walk through every item in `docs/smoke-checklist.md` at both desktop (`1440x900`) and mobile (`390x844`) viewports.
4. Fix any UI regressions introduced by the redesign and re-test.
**Verify:**
- All items in `docs/smoke-checklist.md` pass on both desktop and mobile viewports against `kap_copy`.
**Stop and ask if:** A screen fails due to a missing backend endpoint not present in the `live-baseline` Hostinger backend.
- [ ] Done

### P1-T04 — Verify PWA offline upgrade compatibility
**Repo/folder:** `d:\projects\KAP-Software\client`   **Depends on:** P1-T03   **Size:** M
**Goal:** Prove that upgrading from the `live-baseline` client source (unverified backup source) to the Core 2.0 build preserves `kap_offline` IndexedDB data and syncs cleanly.
**Steps:**
1. Temporarily check out `live-baseline` in a separate worktree (`git worktree add ../kap-baseline-tmp live-baseline`), explicitly noting that this client source comes from the unverified `KAP-Software-backup-2026-12-09` snapshot.
2. Build its `client/` with `$env:VITE_API_URL='http://localhost:5000/api'; npm run build` and preview it on `http://localhost:4173`.
3. Log in against `kap_copy`, load products/customers, go offline in browser DevTools, and save an offline draft/sale in IndexedDB (`kap_offline`).
4. Stop the baseline preview, start `npm run preview -- --port 4173` from the new `main` `client/dist` (also built with `http://localhost:5000/api`), and reload the page on the same `localhost:4173` origin.
5. Go back online, confirm Service Worker updates cleanly, verify the `kap_offline` data saved under `live-baseline` is still present, and confirm it syncs to `kap_copy`.
6. Remove the temporary worktree (`git worktree remove ../kap-baseline-tmp`).
**Verify:**
- Offline draft saved under `live-baseline` remains intact in `kap_offline` after loading the new `main` build and syncs cleanly to `kap_copy`.
**Stop and ask if:** The new `sw.js` or `localDB.js` wipes, corrupts, or fails to read `kap_offline` records created by `live-baseline`.
- [ ] Done

### P1-T05 — Confirm Hostinger rollback snapshot, deploy UI redesign, and monitor 3 days
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P1-T04   **Size:** S
**Goal:** Safely release the UI redesign to live Hostinger with a verified live download rollback copy and 3-day observation.
**Steps:**
1. Verify `D:\backups\kap\kap-client-live-*.zip` (from `P0-T02`) exists, and ask the user to download a fresh pre-deploy live snapshot (`D:\backups\kap\live-code-<YYYY-MM-DD>\`) from Hostinger if any time has passed.
2. Build the production `main` client `dist` using `.env.production` (`VITE_API_URL=https://kapi.itrcpak.com/api`)—do NOT open this build locally.
3. Write clear deploy + Hostinger rollback instructions in `KAP-Software/docs/deploy-phase-1.md` and hand off to the user to upload to Hostinger (plus backend if `P1-T01` showed backend diffs).
4. Monitor live shop operations for 3 days and record the outcome in `docs/deploy-phase-1.md`.
**Verify:**
- `Test-Path D:\backups\kap\kap-client-live-*.zip` → rollback zip exists; user confirms live `kap.itrcpak.com` runs cleanly for 3 days.
**Stop and ask if:** Live staff report any UI, login, invoice PDF, or offline sync issues after deployment (roll back immediately using the Hostinger snapshot).
- [ ] Done
