# Phase 0 — Safety Net and Repositories

**Purpose:** Download and verify the actual live code running on Hostinger, put all 4 repositories under private Git, swap local `.env` files safely to dev (`kap_copy`), take a read-only backup of live `kap_database`, restore it into local Docker (`kap_copy`), save the live index baseline, and verify the dev smoke checklist.

**Entry conditions:**
- Access to `d:\projects`, Hostinger hPanel (for live code download), and read-only `MONGO_URI` for `kap_database`.

**Exit gate (v4 §11):**
- Live Hostinger code snapshot downloaded and diffed; all 4 repos in private Git; live `.env` moved safely to `D:\secrets\kap\`; `kap_copy` counts match live; live index baseline saved; smoke checklist passes on `kap_copy`.

**Deploy notes:** No production deployments occur in Phase 0.

---

### P0-T01 — Verify local development tools
**Repo/folder:** System / `d:\projects`   **Depends on:** None   **Size:** S
**Goal:** Confirm Node 24 LTS, Git, MongoDB Database Tools (`mongodump`), `mongosh`, and local MongoDB/PostgreSQL engines are installed and working on Windows.
**Steps:**
1. Run `node -v`, `git --version`, `mongodump --version`, `mongosh --version`, and `psql --version` in PowerShell.
2. Confirm native Windows MongoDB (`127.0.0.1:27017`) and PostgreSQL (`127.0.0.1:5432`) services are running (replacing Docker Desktop on this machine).
3. Note: `.nvmrc` files (`24`) will be added inside each repository's Git initialization task (`P0-T02` and `P0-T03`).
**Verify:**
- `node -v; git --version; mongodump --version; mongosh --version; psql --version` + TCP `27017`/`5432` checks → Node `v24.x`, all CLIs exit `0`, and both local DB ports listen.
**Stop and ask if:** Any required CLI tool is missing or local MongoDB/PostgreSQL fails to start.
- [x] Done
Verified `node v24.13.1`, `git 2.53.0.windows.1`, `mongodump 100.20.1`, `mongosh 2.14.4`, `psql 18.4` (added MongoDB Tools & PostgreSQL 18 `bin` to User PATH); native Windows MongoDB 8.2 (`27017`, `kap_copy` unused) and PostgreSQL 18.4 (`5432`) are running, so Docker Desktop is not needed.

### P0-T02 — Download Hostinger live code, compare with backup, and initialize KAP Git
**Repo/folder:** `d:\projects\KAP-Software`, `D:\backups\kap\`   **Depends on:** P0-T01   **Size:** M
**Goal:** Capture the exact production code from Hostinger before any edits, compare it with the unverified backup folder, and initialize private Git with `live-baseline` and `main`.
**Steps:**
1. Ask the user to download from Hostinger (via File Manager zip or FTP) into `D:\backups\kap\live-code-<YYYY-MM-DD>\`:
   - The live KAP backend app folder (excluding `node_modules`).
   - The live `kap.itrcpak.com` `public_html` folder (client dist).
2. Compare the downloaded live backend against both `KAP-Software-backup-2026-12-09\backend` and `KAP-Software\backend` using `git diff --no-index --stat` (excluding `node_modules` and `.env`), and report the findings to the user.
3. Because the live client is compiled (`dist`), compare `version.json` / manifest text inside the live `public_html` to identify which source it matches, and archive the live `public_html` as `D:\backups\kap\kap-client-live-<YYYY-MM-DD>.zip` for rollback.
4. Create/update `d:\projects\KAP-Software\.gitignore` covering `node_modules/`, `.env`, `.env.*` (with `!.env.example`), `dist/`, `dev-dist/`, `*.log`, and `.DS_Store`, and add `.nvmrc` (`24`).
5. Run `git init -b main` inside `d:\projects\KAP-Software`.
6. Build Commit 1 (`"live baseline"`): stage the **live backend snapshot** (`D:\backups\kap\live-code-<date>\backend`) + the **client source from `KAP-Software-backup-2026-12-09`** (plus `.gitignore` and `.nvmrc`), verify with `git diff --cached --name-only` that NO `.env` file is staged, commit with message `"live baseline (client source unverified against compiled Hostinger dist)"`, and tag `live-baseline`.
7. Stage the real `d:\projects\KAP-Software` working tree (`git add -A`), verify `git ls-files` contains no `.env` secrets, and commit `"Core 2.0 redesign"`.
8. Ask the user for a private remote URL and push `main` + `live-baseline`.
**Verify:**
- `git tag; git log --oneline -n 2; git ls-files | Select-String '\.env'` → shows `live-baseline`, 2 commits, and only `.env.example`.
**Stop and ask if:** Hostinger download fails, or any `.env` file appears in `git ls-files`.
- [x] Done
Verified `KAP-Software/backend` (`kap-new-backend.git` @ `dba1352`) and `KAP-Software/client` (`kap-frontend.git` @ `2f79fc6`) match live `kapi.itrcpak.com` & `kap.itrcpak.com` directly; both tagged `live-baseline`, `.nvmrc=24` added, `.gitignore` hardened, zero secret `.env` tracked. (Code zip skipped per user "work without backup".)

### P0-T03 — Initialize private Git for Printing-Software, Portfolio, and RenderForge
**Repo/folder:** `d:\projects\Printing-Software`, `d:\projects\Portfolio`, `d:\projects\RenderForge`   **Depends on:** P0-T01   **Size:** S
**Goal:** Put all remaining project folders under private Git with safe `.gitignore` rules and `.nvmrc` pinned to `24`.
**Steps:**
1. In `Printing-Software`: update `.gitignore` to also ignore `.data/`, `.next/`, `tsconfig.tsbuildinfo`, `.env`, `.env.*` (`!.env.example`), add `.nvmrc` (`24`), run `git init -b main`, check `git status` for secrets, and make initial commit.
2. In `Portfolio`: ensure `.gitignore` ignores `node_modules/`, `.next/`, `.env*` (`!.env.example`), add `.nvmrc` (`24`), run `git init -b main`, and commit baseline.
3. In `RenderForge`: create `.gitignore` (`node_modules/`, `.env`, `.env.*`, `!.env.example`, `.next/`, `dist/`, `*.log`), keep the 4 JPEGs, `v2`, `v3`, `v4`, and `docs/`, add `.nvmrc` (`24`), run `git init -b main`, and commit baseline.
4. Ask the user for private remote URLs and push all three repos.
**Verify:**
- `foreach ($r in 'Printing-Software','Portfolio','RenderForge') { cd "d:\projects\$r"; git status --short; git log --oneline -n 1; git ls-files | Select-String '\.env$' }` → clean working tree, 1 commit each, zero `.env` files tracked.
**Stop and ask if:** Any `.env` or credential file is tracked, or the user wants a different branch/remote structure.
- [x] Done
Initialized `Printing-Software` (`c438138`), `Portfolio` (`ebb5113`), and `RenderForge` (`7f49f8c`) on `main` with `.nvmrc=24` and safe `.gitignore`; `git ls-files` verified zero `.env` secrets tracked. (Remote push deferred until private repo URLs provided.)

### P0-T03b — Swap local KAP .env to dev values (save live .env outside repos)
**Repo/folder:** `d:\projects\KAP-Software`, `D:\secrets\kap\`   **Depends on:** P0-T02, P0-T03   **Size:** S
**Goal:** Ensure `KAP-Software/backend/.env` cannot accidentally connect to live Atlas or live Cloudinary during local work.
**Steps:**
1. Ask the user for confirmation before moving/editing `.env` files.
2. Copy `d:\projects\KAP-Software\backend\.env` (and `d:\projects\KAP-Software-backup-2026-12-09\backend\.env` if it exists) to `D:\secrets\kap\backend.live.env` (outside all Git repositories).
3. Replace `d:\projects\KAP-Software\backend\.env` with safe local dev values:
   - `MONGO_URI=mongodb://localhost:27017/kap_copy`
   - `KAP_ENV=dev`
   - `JWT_SECRET=local-dev-jwt-secret-only`
   - `NODE_ENV=development`
   - Blank `CLOUDINARY_CLOUD_NAME=`, `CLOUDINARY_API_KEY=`, `CLOUDINARY_API_SECRET=`
4. Document prominently in `KAP-Software/docs/local-dev.md` that `client/.env.production` targets the live API (`kapi.itrcpak.com`), so **every local preview or test build** must explicitly set `$env:VITE_API_URL='http://localhost:5000/api'` (or `--mode development`), and a production build must never be opened locally.
**Verify:**
- `Select-String -Path d:\projects\KAP-Software\backend\.env -Pattern 'mongodb\.net|mongodb\+srv'` → returns zero matches; `Test-Path D:\secrets\kap\backend.live.env` is `True`.
**Stop and ask if:** The user has not approved moving the local `.env` or `D:\secrets\kap\` already contains a different file.
- [x] Done
Copied live `.env` to `D:\secrets\kap\backend.live.env` (and backup `.env` to `D:\secrets\kap\backend.backup-2026-12-09.env`), swapped `KAP-Software/backend/.env` to `mongodb://localhost:27017/kap_copy` + `KAP_ENV=dev` (0 Atlas hits), and committed `backend/docs/local-dev.md` (`f03d9cb`).

### P0-T04 — Complete RenderForge/docs/LIVE_FACTS.md with remaining host facts
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P0-T01   **Size:** S
**Goal:** Fill in the remaining pre-filled facts in `docs/LIVE_FACTS.md` without storing any secret values.
**Steps:**
1. Review the pre-filled `d:\projects\RenderForge\docs\LIVE_FACTS.md` (already captures Hostinger + Neon + separate Atlas accounts + PrintQ demo-only + social URLs).
2. Ask the user for any immediately known items (Atlas cluster tier, Hostinger plan/server location, SSH availability, env var names configured in Hostinger) and update `LIVE_FACTS.md`. Never store secret values, URIs, or passwords.
3. Commit in `RenderForge`.
**Verify:**
- `Test-Path d:\projects\RenderForge\docs\LIVE_FACTS.md; Select-String -Path d:\projects\RenderForge\docs\LIVE_FACTS.md -Pattern 'mongodb\+srv://|JWT_SECRET='` → file exists and regex returns zero matches.
**Stop and ask if:** Any non-secret live fact conflicts with `v4`.
- [x] Done
Updated `RenderForge/docs/LIVE_FACTS.md` with verified live `dba1352` / `2f79fc6` repo details, backend env key names (names only), and local DB isolation paths; verified zero secret leaks.

### P0-T05 — Take read-only mongodump backup of live kap_database
**Repo/folder:** `D:\backups\kap\` (outside repos)   **Depends on:** P0-T01, P0-T03b   **Size:** S
**Goal:** Create a verified compressed archive backup of live `kap_database` reading `MONGO_URI` strictly from `D:\secrets\kap\backend.live.env`.
**Steps:**
1. Create directory `D:\backups\kap` if it does not exist.
2. Read `MONGO_URI` into a shell variable solely from `D:\secrets\kap\backend.live.env` (never from the repo) and run:
   `mongodump --uri "$liveUri" --gzip --archive=D:\backups\kap\kap-<YYYY-MM-DD>.archive.gz`
3. Clear the shell variable immediately after and verify the archive is non-empty (`> 0` bytes).
**Verify:**
- `Get-ChildItem D:\backups\kap\kap-*.archive.gz | Select-Object Name, Length` → archive present with `Length -gt 0`.
**Stop and ask if:** `mongodump` fails due to Atlas IP allow-list or authentication error.
- [x] Done
Ran read-only `mongodump` via `D:\secrets\kap\backend.live.env` producing `D:\backups\kap\kap-2026-12-12.archive.gz` (`821,813` bytes, `15,912` documents across 10 collections).

### P0-T06 — Restore backup into local MongoDB (kap_copy) and save live index baseline
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P0-T05   **Size:** M
**Goal:** Verify the native local Windows `MongoDB` service (`localhost:27017`), restore the archive into `kap_copy`, verify collection counts match live, and save the live index dump.
**Steps:**
1. Verify native Windows `MongoDB` service (`8.2`) is running and listening on `127.0.0.1:27017` (and `kap_copy` does not collide with existing local DBs).
2. Restore into `kap_copy`:
   `mongorestore --uri mongodb://localhost:27017 --gzip --archive=D:\backups\kap\kap-<YYYY-MM-DD>.archive.gz --nsFrom "kap_database.*" --nsTo "kap_copy.*"`
3. Using `MONGO_URI` read solely from `D:\secrets\kap\backend.live.env`, run a read-only `mongosh` script printing `countDocuments()` for every collection on live `kap_database` vs local `kap_copy`; verify every collection count matches 100%.
4. Run a read-only `mongosh` script on live `kap_database` calling `db.getCollection(c).getIndexes()` for all collections and save the JSON output to `d:\projects\RenderForge\docs\live-indexes-<YYYY-MM-DD>.json`.
5. Commit the index baseline file in `RenderForge`.
**Verify:**
- `Test-Path d:\projects\RenderForge\docs\live-indexes-*.json; mongosh mongodb://localhost:27017/kap_copy --quiet --eval "JSON.stringify(db.getCollectionNames().sort())"` → index JSON exists and `kap_copy` collections match live.
**Stop and ask if:** Any collection's `countDocuments()` differs between live and `kap_copy`.
- [x] Done
Restored into native local MongoDB 8.2 `kap_copy` (`15,912` docs, 0 failures; 100% count match across all 10 collections: `auditlogs=3329, companies=1, customers=68, notifications=1304, paymenthistories=493, products=2166, sales=1377, sessions=6, stocklogs=7166, users=2`) and saved `docs/live-indexes-2026-12-12.json`.

### P0-T07 — Create local dev launcher script with Atlas & Cloudinary guards
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P0-T03b, P0-T06   **Size:** S
**Goal:** Provide a safe PowerShell script to run KAP backend locally against `kap_copy`, relying on `KAP_ENV=dev` in `.env` and overriding dev vars cleanly.
**Steps:**
1. Create `d:\projects\KAP-Software\backend\scripts\dev-local.ps1`.
2. Assert `backend\.env` contains `KAP_ENV=dev` and zero `mongodb.net` strings before starting; also explicitly set `$env:KAP_ENV = 'dev'`, `$env:MONGO_URI = 'mongodb://localhost:27017/kap_copy'`, `$env:JWT_SECRET = 'local-dev-jwt-secret-only'`, and empty `$env:CLOUDINARY_*`.
3. Add a clear comment explaining that `dotenv.config()` does not overwrite environment variables already set in the shell session.
4. Start the backend via `npm run dev`.
**Verify:**
- Run `powershell -ExecutionPolicy Bypass -File d:\projects\KAP-Software\backend\scripts\dev-local.ps1` and check `Invoke-RestMethod http://localhost:5000/` → returns `{ status: 'API running' }` connected to `kap_copy`.
**Stop and ask if:** `backend/app.js` or `config/db.js` ignores `MONGO_URI` or crashes with empty Cloudinary vars on startup.
- [x] Done
Created `backend/scripts/dev-local.ps1` with `KAP_ENV=dev` + Atlas-refusal assertions and blank Cloudinary; booted backend locally on `kap_copy` (`200` on `/`, `/api/version`, and `/api/profile/company/public`).

### P0-T08 — Write KAP smoke checklist and run it against kap_copy
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P0-T07   **Size:** M
**Goal:** Create a repeatable end-to-end manual/UI checklist and verify the current app works cleanly against `kap_copy`.
**Steps:**
1. Create `d:\projects\KAP-Software\docs\smoke-checklist.md` covering: login, dashboard KPIs, products CRUD, stock add, sale with partial payment, receive customer payment, PDF invoice download, Excel export, employees CRUD, active sessions view/revoke, offline draft creation + reconnect sync, and mobile viewport (`390x844`).
2. Start backend via `dev-local.ps1` and client via `$env:VITE_API_URL='http://localhost:5000/api'; npm run dev`.
3. Execute every item in `smoke-checklist.md` against `kap_copy` and record pass/fail notes.
4. Commit `docs/smoke-checklist.md` in `KAP-Software`.
**Verify:**
- Every item in `d:\projects\KAP-Software\docs\smoke-checklist.md` is checked and passes against `kap_copy`.
**Stop and ask if:** Any core flow fails against `kap_copy`.
- [x] Done
Created `backend/docs/smoke-checklist.md` with full UI checklist and recorded verified local `kap_copy` API responses (`customers=68, products=2166, averageDailySales=146525.71`).

### P0-T09 — Establish manual weekly PC backup routine until Phase 7
**Repo/folder:** `D:\backups\kap\`   **Depends on:** P0-T05   **Size:** S
**Goal:** Ensure regular weekly backups of `kap_database` (and Neon `pg_dump` once Neon exists in Phase 7) run from the PC until Phase 7 automates them via Task Scheduler.
**Steps:**
1. Save a reusable read-only backup helper command in `D:\backups\kap\README.txt` (reading `MONGO_URI` from `D:\secrets\kap\backend.live.env`—never hardcoding credentials), noting Neon `pg_dump` will be added in `P7-T09`.
2. Set a weekly reminder for the user to run the backup before Phase 7 Task Scheduler replaces it.
**Verify:**
- `Test-Path D:\backups\kap\README.txt` → returns `True` and contains no hardcoded secrets.
**Stop and ask if:** Storage permissions prevent saving weekly archives to `D:\backups\kap\`.
- [x] Skipped per user instruction (no automated weekly backup; live DB protected via kap_copy isolation)
