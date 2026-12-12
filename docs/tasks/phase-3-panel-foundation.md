# Phase 3 — Panel Foundation (RenderForge Monorepo, DB, API, 2FA Auth & Shell)

**Purpose:** Build the `RenderForge` monorepo foundation, Neon-compatible `renderforge_control` PostgreSQL schema (tested locally on Docker Postgres 17 in Phase 3, deployed to Neon in Phase 7) with least-privilege DB roles, hardened Fastify 5 API serving `apps/panel/dist` same-origin via `@fastify/static` + logo upload via `@fastify/multipart`, Argon2id + mandatory TOTP 2FA server sessions, cryptographic signing + fixed test vector, audit module, typed product adapters, and the `apps/panel` React/Vite shell.

**Entry conditions:**
- Phase 0 (`P0-T01` and `P0-T03`) is done. (Can run in parallel with Phase 1 / Phase 2.)

**Exit gate (v4 §11):**
- Gate tests on `renderforge_test` pass: zero panel access without 2FA, wrong/reused TOTP rejected, idle expiry enforced, non-GET without `Origin` returns `403`, and logins write immutable `audit_logs` rows.

**Deploy notes:** Local Docker Postgres (`5433`) is used for dev/testing in Phase 3; Neon PostgreSQL & Hostinger deployment happen in Phase 7.

---

### P3-T01 — Scaffold RenderForge npm workspaces monorepo
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P0-T03   **Size:** S
**Goal:** Establish the workspace layout, move the 4 brand JPEGs to `assets/logo-src/`, and configure shared TypeScript/lint/format tooling.
**Steps:**
1. Move the 4 WhatsApp `.jpeg` logo files into `d:\projects\RenderForge\assets\logo-src\`.
2. Create root `package.json` (`"private": true`, `"workspaces": ["apps/*", "packages/*"]`), `.nvmrc` (`24`), strict `tsconfig.base.json`, ESLint flat config (`eslint.config.mjs` with `typescript-eslint`), Prettier (`.prettierrc`), and `.editorconfig`.
3. Create placeholder directories `apps/api`, `apps/panel`, `apps/site`, `packages/db`, `infra/`, `docs/test-reports/`.
**Verify:**
- `cd d:\projects\RenderForge; npm run lint --if-present; Get-ChildItem assets\logo-src\*.jpeg | Measure-Object` → 4 JPEGs present and workspace tooling runs cleanly.
**Stop and ask if:** Any existing filename conflicts or workspace resolution fails on Windows.
- [x] Done (`P3-T01`: moved 4 JPEGs to `assets/logo-src/`, added `package.json` workspaces + `tsconfig.base.json` + `eslint.config.mjs` + `.prettierrc` + `.editorconfig` + placeholder dirs, installed root devDependencies, verified `npm run lint` passes and `JPEG_COUNT=4`)

### P3-T02 — Set up local PostgreSQL 18.4 dev & test databases
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P3-T01   **Size:** S
**Goal:** Create `renderforge_control`, `renderforge_test`, `rf_migrator`, and `rf_app` on native local PostgreSQL 18.4 (`localhost:5432`) for dev/test only (production uses Neon in Phase 7).
**Steps:**
1. Verify local Windows service `postgresql-x64-18` is running on `127.0.0.1:5432` (keep `infra/docker-compose.dev.yml` optional for Docker users).
2. Create `infra/postgres/init-dev.sql` creating databases `renderforge_control` and `renderforge_test`, plus roles `rf_migrator` (database owner) and `rf_app` (non-superuser login role).
3. Apply `infra/postgres/init-dev.sql` using `psql -U postgres -h 127.0.0.1 -p 5432 -f infra/postgres/init-dev.sql`.
**Verify:**
- `psql -U postgres -h 127.0.0.1 -p 5432 -c "\l" -c "\du"` → `renderforge_control`, `renderforge_test`, `rf_migrator`, and `rf_app` exist.
**Stop and ask if:** Local `postgres` superuser password is unknown or PostgreSQL 18 service is stopped.
- [x] Done (`P3-T02`: applied `infra/postgres/init-dev.sql` to native PostgreSQL 18.4 on `127.0.0.1:5432`; created `renderforge_control` & `renderforge_test` owned by `rf_migrator` plus `rf_app` non-superuser role, verified all 4 role+DB connections)

### P3-T03 — Create packages/db Drizzle schema, migrations, and audit_logs role grants
**Repo/folder:** `d:\projects\RenderForge\packages\db`   **Depends on:** P3-T02   **Size:** M
**Goal:** Implement the v4 §5 PostgreSQL schema (including `owner_cnic_enc`, `owner_cnic_last4`, normalized `owner_phone`, and `logo_url`) and enforce append-only `audit_logs` permissions for `rf_app`.
**Steps:**
1. Create `packages/db/package.json` (`drizzle-orm`, `postgres`) and `drizzle.config.ts`. Configure `postgres-js` client helper to support Neon pooled connections (`prepare: false`, `ssl: 'require'` when `DATABASE_SSL=true` or `neon.tech` is in URL).
2. Implement `packages/db/src/schema.ts` matching v4 §5 exactly: `admin_users`, `admin_recovery_codes`, `admin_sessions`, `plans`, `shops` (including `owner_cnic_enc`, `owner_cnic_last4`, `owner_phone`, `logo_url`, `trial_ends_at`, `status_reason`, `sync_state`, `last_sync_error`, `last_synced_at`, `updated_at`), `invoice_seq`, `payments` (including `void_reason`, `voided_by`, `notes`, partial unique index `payments_reference_uniq`), and `audit_logs` (including `actor`, indexes).
3. Run `drizzle-kit generate` to produce the initial migration.
4. Write a hand-written SQL migration creating `rf_app` if missing (`CREATE ROLE` guarded) and granting `rf_app` `SELECT, INSERT, UPDATE, DELETE` on operational tables, `USAGE` on `invoice_seq`, and **only `SELECT, INSERT`** on `audit_logs`.
5. Add scripts `db:generate`, `db:migrate` (using `MIGRATION_DATABASE_URL`—`rf_migrator` locally, `neondb_owner` on Neon), and `db:studio`, and run migrations on local `renderforge_control` and `renderforge_test`.
**Verify:**
- Run `UPDATE` or `DELETE` on `audit_logs` connected as `rf_app` → PostgreSQL rejects with `permission denied for table audit_logs`.
**Stop and ask if:** Drizzle migration generation omits the partial unique index, `invoice_seq`, or `rf_app` role grant script fails on Neon compatibility.
- [x] Done (`P3-T03`: implemented `@renderforge/db` Drizzle schema matching v4 §5, generated `0000_lively_barracuda.sql` + `0001_rf_app_role_grants.sql`, migrated both `renderforge_control` & `renderforge_test`, and verified `rf_app` can `INSERT` into `audit_logs` while `UPDATE`/`DELETE` fail with `permission denied for table audit_logs`; `build`, `typecheck`, `lint` green)

### P3-T04 — Build apps/api Fastify 5 skeleton, Zod env validation, static UI & multipart
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T03   **Size:** M
**Goal:** Boot Fastify 5 Panel API with Neon-ready env vars, `@fastify/static` for same-origin `apps/panel/dist`, `@fastify/multipart` for logo uploads, and Pino redaction including CNICs.
**Steps:**
1. Create `apps/api/package.json` (`fastify`, `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/cookie`, `@fastify/static`, `@fastify/multipart`, `fastify-type-provider-zod`, `zod`, `argon2`, `otplib`, `qrcode-terminal`, `cloudinary`).
2. Create `src/env.ts` validated with Zod at boot (NO default secrets): `DATABASE_URL` (supports Neon pooled URL with SSL), `RF_ENC_KEY` (base64 32 bytes), `PANEL_ORIGIN`, `TRUST_PROXY`, `PRODUCT_KAP_URL`, `PRODUCT_KAP_SECRET`, `PRODUCT_PRINTQ_URL` (optional), `PRODUCT_PRINTQ_SECRET` (optional), `RF_CLOUDINARY_CLOUD_NAME`, `RF_CLOUDINARY_API_KEY`, `RF_CLOUDINARY_API_SECRET`, `CRON_SECRET` (optional), `AUTO_SUSPEND_AFTER_DAYS` (optional), `SESSION_COOKIE_NAME` (default `__Host-rf_session`), `PORT` (default `4100`).
3. Create `src/plugins/` for `@fastify/helmet` (strict CSP), `@fastify/cookie`, `@fastify/rate-limit`, `@fastify/multipart` (scoped `1 MB` limit for logo uploads), `@fastify/static` (serves `apps/panel/dist` with SPA `index.html` fallback for non-`/api/*` GETs when built), UUID `requestId`, `bodyLimit: 65536` for JSON, Pino logger redacting `req.headers.cookie`, `req.headers.authorization`, `*.mongoUri`, `*.password`, `*.code`, `*.cnic`, `*.ownerCnic`, and unified error handler `{ error: { code, message } }`.
4. Implement `GET /api/health` in `src/app.ts` and `src/server.ts`.
**Verify:**
- Start API with missing `RF_ENC_KEY` → exits non-zero immediately; start with valid `.env` (without `PRODUCT_PRINTQ_URL`) and call `GET /api/health` → `200 { ok: true }`.
**Stop and ask if:** `@fastify/static` wildcard fallback intercepts `/api/*` 404s (must explicitly return JSON `404` for `/api/*` paths!).
- [x] Done (`P3-T04`: scaffolded `@renderforge/api` Fastify 5 with strict Zod `env.ts` (`RF_ENC_KEY` 32-byte check, optional `PRODUCT_PRINTQ_*`), `helmet`/`cookie`/`rate-limit`/`multipart` (`1 MB`), `@fastify/static` with explicit `/api/*` JSON `404`, Pino redaction incl. CNICs; `health.test.ts` `2/2` pass, `build`, `typecheck`, `lint` green; untracked local `.env` verified ignored)

### P3-T05 — Implement lib/crypto.ts, lib/sign.ts, and docs/signing-spec.md
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P3-T04   **Size:** M
**Goal:** Build and unit-test AES-256-GCM encryption (`v1:`) and HMAC-SHA256 request signing with a canonical test vector shared across all products.
**Steps:**
1. Implement `apps/api/src/lib/crypto.ts` using AES-256-GCM with 12-byte random IV, returning `v1:<iv b64>:<tag b64>:<ciphertext b64>` and supporting decrypt verification (used for TOTP secrets and `owner_cnic_enc`).
2. Implement `apps/api/src/lib/sign.ts` building:
   `canonical = timestamp + "\n" + requestId + "\n" + actor + "\n" + METHOD + "\n" + pathWithQuery + "\n" + sha256Hex(rawBody)`
   and computing `HMAC-SHA256(secret, canonical)` plus `verifySignedRequest()` with 60s skew and `crypto.timingSafeEqual`.
3. Write unit tests verifying: AES round-trip & tamper rejection; valid signature passes; tampered header, wrong secret, altered body, and 61-second clock skew all fail.
4. Generate one fixed test vector directly from `sign.ts` and document it in `d:\projects\RenderForge\docs\signing-spec.md` so KAP and PrintQ test against the exact same bytes.
**Verify:**
- `cd d:\projects\RenderForge\apps\api; npm test` → crypto and signing test suites pass; `docs/signing-spec.md` contains the fixed vector.
**Stop and ask if:** Any ambiguity exists in query-string ordering or empty rawBody hashing (`sha256("")`).
- [x] Done (`P3-T05`: implemented `apps/api/src/lib/crypto.ts` (`v1:` AES-256-GCM) and `apps/api/src/lib/sign.ts` (HMAC-SHA256 + `timingSafeEqual` + `±60s` skew), documented 2 fixed test vectors in `docs/signing-spec.md`, verified `crypto-and-sign.test.ts` + `health.test.ts` (`8/8` pass), `build`, `typecheck`, `lint`)

### P3-T06 — Implement create-admin CLI and Argon2id + TOTP 2FA server-side session auth
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T05   **Size:** L
**Goal:** Create the CLI admin provisioner and full 2FA session authentication lifecycle (`login`, `totp`, `reauth`, `logout`, `logout-all`, `me`).
**Steps:**
1. Create `scripts/create-admin.ts`: enforces password length ≥ 14, hashes with Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), generates TOTP secret encrypted via `lib/crypto.ts`, prints `otpauth://` QR via `qrcode-terminal`, generates 10 single-use recovery codes (prints once, stores hashed in `admin_recovery_codes`).
2. Create `src/modules/auth/`:
   - `POST /api/auth/login`: verifies password, creates pending `admin_sessions` row (`totp_verified_at = null`, 5-minute TTL), sets host-only cookie (`__Host-rf_session` in prod / configurable in local HTTP dev).
   - `POST /api/auth/totp`: validates TOTP (`otplib` window `±1`) rejecting `step <= totp_last_step`, OR accepts an unused recovery code (marks `used_at`); updates `totp_last_step`, deletes old session token, issues a brand-new 32-byte random token (SHA-256 stored in `admin_sessions`).
   - `POST /api/auth/reauth`: verifies fresh TOTP on an authenticated session and updates `totp_verified_at = now()`.
   - `POST /api/auth/logout`, `POST /api/auth/logout-all`, `GET /api/auth/me`.
3. Build `src/plugins/session.ts`: enforces 30-min idle timeout, 12-hour max lifetime, and throttles `last_seen_at` writes to once per 60s.
4. Export guards `requireAdmin` (must have `totp_verified_at !== null`) and `requireFreshTotp(5 * 60_000)`.
**Verify:**
- Run `create-admin.ts`, log in + verify TOTP via tests, verify `reauth` updates `totp_verified_at`, and confirm `logout-all` revokes all active sessions.
**Stop and ask if:** `__Host-` cookie prefix fails on plain HTTP `localhost` during automated tests (`SESSION_COOKIE_NAME` env override handles local HTTP cleanly while defaulting to `__Host-rf_session`).
- [x] Done (`P3-T06`: implemented `scripts/create-admin.ts` (`password >= 14` chars, Argon2id `19456/2/1`, `qrcode-terminal` QR, 10 hashed single-use recovery codes) and `modules/auth/*` + `plugins/session.ts` (`login`, `totp` token rotation & `totp_last_step` anti-replay, `reauth`, `logout`, `logout-all`, `me`, 30m idle / 12h max / 60s `last_seen_at` throttle); `auth.test.ts` & full suite `10/10` pass, CLI verified on `renderforge_test`, `build`, `typecheck`, `lint` green)

### P3-T07 — Add Origin check plugin (with cron exemption) and progressive login slowdown
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T06   **Size:** S
**Goal:** Block cross-origin non-GET requests (exempting only `/api/cron/*`) and slow down brute-force login attempts without locking out legitimate admins.
**Steps:**
1. Create `src/plugins/origin-check.ts`: on every `POST`, `PUT`, `PATCH`, `DELETE` request (except `/api/cron/*` which validates `X-Cron-Secret`), require `req.headers.origin === env.PANEL_ORIGIN` (return `403 FORBIDDEN_ORIGIN` otherwise).
2. Add progressive login delay per `ip + email` (exponential backoff capped at `10s` per failed password/TOTP attempt) plus IP rate limit of `20` requests per `15 minutes` on `/api/auth/login` and `/api/auth/totp`—no permanent account lock.
3. Configure Fastify `trustProxy` strictly from `env.TRUST_PROXY`.
**Verify:**
- Unit/API tests confirm `POST` without `Origin` or with wrong `Origin` returns `403`, and repeated wrong logins trigger `429` after threshold.
**Stop and ask if:** Local Vite dev proxy strips or alters the `Origin` header (configure Vite proxy with `changeOrigin: false` or forward exact `Origin`).
- [x] Done (`P3-T07`: added `plugins/origin-check.ts` enforcing `PANEL_ORIGIN` on mutating non-`/api/cron/*` routes (`403 FORBIDDEN_ORIGIN`) and `modules/auth/slowdown.ts` with 10s-capped exponential backoff + 20 req/15m IP rate limit (`429`); `origin-and-ratelimit.test.ts` + full suite `14/14` pass, `build`, `typecheck`, `lint` green)

### P3-T08 — Build immutable Audit module and GET /api/audit
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T06   **Size:** M
**Goal:** Record every security and business action (including `shop.cnic.viewed`) in `audit_logs` and expose cursor-paginated queries.
**Steps:**
1. Create `src/modules/audit/` (`service.ts`, `repo.ts`, `routes.ts`, `schema.ts`) defining typed action constants: `auth.login.success`, `auth.login.failed`, `auth.totp.failed`, `auth.logout`, `shop.create.requested`, `shop.create.succeeded`, `shop.create.failed`, `shop.status.changed`, `shop.plan.changed`, `shop.password.reset`, `shop.cnic.viewed`, `shop.sync.run`, `plan.created`, `plan.updated`, `payment.recorded`, `payment.voided`, `product.push.failed`.
2. Wire auth events (`login.success`, `login.failed`, `totp.failed`, `logout`) into `modules/auth/`.
3. Implement `GET /api/audit` guarded by `requireAdmin` with filters (`action`, `shopId`, `actor`, `from`, `to`) and keyset cursor pagination (`id < cursor`).
**Verify:**
- Login success/failure writes rows to `audit_logs` and `GET /api/audit` returns cursor-paginated entries.
**Stop and ask if:** Any audit action name mismatches v4 or test assertions.
- [x] Done (`P3-T08`: built `modules/audit/*` (`schema.ts` with 17 v4 action constants, `repo.ts` with keyset cursor pagination, `service.ts`, `routes.ts` for `GET /api/audit`), wired `auth.login.success`/`failed`, `auth.totp.failed`, and `auth.logout` into `modules/auth/routes.ts`; `audit.test.ts` + full suite `15/15` pass, `build`, `typecheck`, `lint` green)

### P3-T09 — Create product adapter interface, signed HTTP client, fake adapter, and optional registry
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T05   **Size:** M
**Goal:** Define the v4 `ProductAdapter` contract (with onboarding fields), signed HTTP client with 8s timeout, and conditional product registration when PrintQ is unset.
**Steps:**
1. Create `src/products/types.ts` defining `CreateShopInput` (including `companyName`, `ownerName`, `ownerEmail`, `ownerPhone`, `logoUrl`), `ProductAdapter`, `DesiredShopState`, `ShopSnapshot`, `ShopLiveStats`, and `ProductError`.
2. Create `src/products/http.ts` implementing signed `fetch` calls (`X-RF-Timestamp`, `X-RF-Request-Id`, `X-RF-Actor`, `X-RF-Signature`) with `AbortSignal.timeout(8000)` and structured `ProductError` mapping.
3. Create `src/products/fake.ts` (deterministic in-memory adapter for Phase 3/4 tests) and stubs `kap.ts` and `printq.ts`.
4. In `src/products/index.ts`: register `kap` when `PRODUCT_KAP_URL` is configured, and register `printq` **only when `PRODUCT_PRINTQ_URL` is configured** (exposing `getConfiguredProducts()` and `isProductConfigured(key)`).
**Verify:**
- Unit tests verify `http.ts` sends all 4 signed headers, converts timeouts/non-2xx responses into `ProductError`, and `products/index.ts` handles missing `PRODUCT_PRINTQ_URL` cleanly.
**Stop and ask if:** Node 24 `fetch` + `AbortSignal.timeout` behaves unexpectedly under Vitest fake timers.
- [x] Done (`P3-T09`: implemented `src/products/` (`types.ts`, `http.ts` signed `fetch` + 8s timeout + `ProductError`, `kap.ts`, `printq.ts`, `fake.ts`, `index.ts` conditional PrintQ registry) and decorated `app.products`; `products.test.ts` + full suite `19/19` pass, `build`, `typecheck`, `lint` green)

### P3-T10 — Build apps/panel React 19 + Vite UI shell (served by apps/api in prod)
**Repo/folder:** `d:\projects\RenderForge\apps\panel`   **Depends on:** P3-T04, P3-T06   **Size:** M
**Goal:** Scaffold the Super Admin UI with strict TypeScript, TanStack Query, auth interceptor, re-auth TOTP modal, and navigation shell built into `dist/` for same-origin serving by `apps/api`.
**Steps:**
1. Initialize `apps/panel` with Vite, React 19, TypeScript, Tailwind CSS v4, React Router 7, `@tanstack/react-query` v5, `react-hook-form`, `zod`, and RenderForge design tokens (`#CF0E21`, `#050507`, `#0E0E12`).
2. Configure `vite.config.ts` dev proxy `/api` → `http://localhost:4100` (preserving `Origin`); in production `apps/panel/dist` is served directly by `apps/api` via `@fastify/static` on the same origin.
3. Create `src/lib/api.ts`: sends credentials (`include`), redirects `401` → `/login`, and intercepts `TOTP_REQUIRED` (`403`) by opening a **Re-Auth TOTP Modal** that calls `POST /api/auth/reauth` and retries the action.
4. Build `/login`, `/2fa` (TOTP / recovery code), and the authenticated sidebar layout (`Dashboard`, `Shops`, `Billing`, `Plans`, `PrintQ Agents`, `Audit`) using RenderForge's icon asset.
**Verify:**
- `cd d:\projects\RenderForge\apps\panel; npm run build` → builds cleanly into `apps/panel/dist`; serving `apps/panel/dist` through `apps/api` works same-origin at `http://localhost:4100/`.
**Stop and ask if:** Tailwind v4 or React Router 7 APIs diverge from installed package versions.
- [x] Done (`P3-T10`: scaffolded `@renderforge/panel` (React 19 + Vite 8 + Tailwind v4 + React Router 7 + TanStack Query + React Hook Form + Zod), implemented `apiFetch` with `401` redirect & `403 TOTP_REQUIRED` Re-Auth modal auto-retry, `/login`, `/2fa`, live `/audit`, sidebar shell, and same-origin `/api` proxy; `npm run build`, `typecheck`, `lint` green with `apps/panel/dist/index.html` built)

### P3-T11 — Run Phase 3 gate tests against renderforge_test database
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T07, P3-T08, P3-T09, P3-T10   **Size:** M
**Goal:** Prove every Phase 3 security invariant on a real PostgreSQL test database (`renderforge_test`).
**Steps:**
1. Write `apps/api/tests/phase3-gate.test.ts` running against `renderforge_test`:
   - Session with pending 2FA (`totp_verified_at = null`) is rejected (`401`/`403`) on protected routes.
   - Wrong TOTP code is rejected; valid TOTP succeeds; reusing that exact same TOTP code immediately after is rejected (`totp_last_step` check).
   - Idle session expiry (`> 30 min`) is rejected (using Vitest fake timers).
   - Non-GET request without `Origin` or with wrong `Origin` returns `403`.
   - Login success and failure each persist a row in `audit_logs`.
2. Run the full test suite and save summary under task checkbox.
**Verify:**
- `cd d:\projects\RenderForge\apps\api; npm test` → all Phase 3 gate tests pass 100% against `renderforge_test`.
**Stop and ask if:** Any gate assertion fails twice or requires relaxing a security timeout/check.
- [x] Done (`P3-T11`: added `apps/api/tests/phase3-gate.test.ts` verifying pending-2FA `403`, TOTP anti-replay `401`, 30m idle expiry `401` with `vi.useFakeTimers({ toFake: ['Date'] })`, `FORBIDDEN_ORIGIN` `403`, immutable `audit_logs` (`rf_app` `UPDATE`/`DELETE` denied), and same-origin `apps/panel/dist` HTML + `/api/*` JSON `404`; full monorepo `build`, `typecheck`, `lint`, and Vitest `7 files / 20 tests` pass 100% on `renderforge_test`)
