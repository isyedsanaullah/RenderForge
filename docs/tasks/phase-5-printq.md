# Phase 5 — PrintQ (Local Build and Tests; Hosting Deferred)

**Purpose:** Wire `Printing-Software` (`apps/api`) from JSON `LocalStore` to real PostgreSQL + Drizzle ORM locally, fix the existing fail-open RLS policy into a strict fail-closed 3-role setup, enforce suspension + quotas + Socket.IO disconnects, add `/internal/panel/*`, wire `printq.ts` in `panel.renderforge.pk` (activated only when `PRODUCT_PRINTQ_URL` is set), and disable PrintQ's legacy `/admin`.

> **Non-Blocking / Deferred Hosting Notice:** PrintQ requires PostgreSQL, Redis, persistent background workers, and inbound WebSockets—none of which exist on Hostinger shared web hosting. Therefore, **Phase 5 is built and verified locally only and does NOT block Phase 7 (`Hostinger + Neon go-live`)**. Hosting PrintQ (e.g., on Railway, Render, Fly.io, or a VPS) is deferred until later.

**Entry conditions:**
- Phase 4 (`P4-T20`) is done (Panel API & UI proven end-to-end).

**Exit gate (v4 §11):**
- PrintQ Vitest suite passes on local PostgreSQL; fail-closed RLS tests pass; a suspended print shop fails login + public QR returns `404` + paired agent sockets disconnect; Panel shop creation, state push, sync, and `/agents` view pass locally.

**Deploy notes:** Local build & test only; no production deployment in Phase 5.

---

### P5-T01 — Record PrintQ demo-only data confirmation
**Repo/folder:** `d:\projects\Printing-Software`   **Depends on:** P0-T03   **Size:** S
**Goal:** Confirm `.data/printq-dev-db.json` (`Peshawar Laser Print`) is recorded as demo-only with no real shops to migrate.
**Steps:**
1. Verify `RenderForge/docs/LIVE_FACTS.md` already records the user's 12 Dec 2026 confirmation that PrintQ holds demo data only (`Peshawar Laser Print`) and has zero real shops.
2. Add a brief note in `Printing-Software/README.md` noting production hosting is deferred and `.data/printq-dev-db.json` is dev seed data only.
**Verify:**
- `Select-String -Path d:\projects\RenderForge\docs\LIVE_FACTS.md -Pattern 'PrintQ.*demo'` → confirms recorded fact.
**Stop and ask if:** Any other local JSON data file with real shop data appears in `Printing-Software`.
- [ ] Done

### P5-T02 — Write PrintQ SQL migrations 0002_rls_fail_closed.sql and 0003_panel.sql
**Repo/folder:** `d:\projects\Printing-Software\packages\db`   **Depends on:** P5-T01   **Size:** M
**Goal:** Make RLS fail closed across all 17 tenant tables, create 3 Postgres roles, and add Panel integration columns + replay table.
**Steps:**
1. Create `packages/db/drizzle/0002_rls_fail_closed.sql`:
   - Create roles `printq_owner` (table owner, runs migrations), `printq_app` (NO `BYPASSRLS`), and `printq_admin` (WITH `BYPASSRLS`—used ONLY for `/internal/panel/*`, maintenance timers, and device token lookup).
   - Drop the existing fail-open `tenant_isolation` policy from `0001_rls_and_indexes.sql` on all 17 tenant-scoped tables.
   - Recreate policy on all 17 tables:
     `USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid)`
     `WITH CHECK (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid)`
   - Run `ALTER TABLE <t> ENABLE ROW LEVEL SECURITY; ALTER TABLE <t> FORCE ROW LEVEL SECURITY;` on all 17 tables.
   - Grant appropriate privileges to `printq_app` and `printq_admin`.
2. Create `packages/db/drizzle/0003_panel.sql` (and update `packages/db/src/schema.ts`):
   - Add to `shops`: `external_panel_id uuid unique`, `limits jsonb not null default '{}'`, `paid_until date`, `status_reason text`.
   - Create `panel_request_ids` table (`request_id uuid primary key`, `created_at timestamptz not null default now()`).
3. Apply migrations to local test Postgres database and update `packages/db/src/client.ts` to expose `createAppDb` (`printq_app`) and `createAdminDb` (`printq_admin`).
**Verify:**
- Migration runs cleanly on local Postgres; `pg_policies` confirms `FORCE ROW LEVEL SECURITY` and `nullif` check on all 17 tables.
**Stop and ask if:** Any table in `schema.ts` lacks a `shop_id` column or was missed in the 17-table list.
- [ ] Done

### P5-T03 — Extract Store interface from localStore.ts
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T02   **Size:** M
**Goal:** Define a clean async `PrintQStore` interface implemented by `LocalStore` without breaking existing tests.
**Steps:**
1. Inspect every method and return type of `apps/api/src/store/localStore.ts` used by `routes/*`, `auth.ts`, `realtime.ts`, and `api.test.ts`.
2. Extract `apps/api/src/store/types.ts` (`PrintQStore` interface—making methods `Promise<...>` so both `LocalStore` and `PostgresStore` share identical signatures).
3. Update `LocalStore` to implement `PrintQStore` and update callers to `await` store calls.
**Verify:**
- `cd d:\projects\Printing-Software; npm run typecheck; npm test` → all existing PrintQ tests pass with `LocalStore`.
**Stop and ask if:** Any synchronous `realtime.ts` event handler assumes sync store return values without `await`.
- [ ] Done

### P5-T04 — Implement PostgresStore across 4 sub-tasks (a–d)
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T03   **Size:** L
**Goal:** Implement the complete `PrintQStore` backed by PostgreSQL + Drizzle, routing tenant operations through `withTenant()` (`printq_app`) and cross-shop operations through `printq_admin`.
**Steps:**
1. **Sub-task (a) — Users, shops, auth & public lookup:** Implement shop registration, login lookup (`printq_admin` to resolve user's shop, then `withTenant` for shop data), shop settings, payment methods, tables, price rules, quick services, and staff CRUD.
2. **Sub-task (b) — Orders, items, payments & events:** Implement customer order creation/submit (`publicToken` lookup via `printq_admin` or scoped transaction), shop order queue updates, payments, and `order_events` inside `withTenant(appDb, shopId, ...)`.
3. **Sub-task (c) — Devices, printers, print jobs & pairing:** Implement 6-digit pairing code creation/exchange, device token SHA-256 lookup (`printq_admin`), printer sync, and print job queue updates.
4. **Sub-task (d) — Stats, audit logs & maintenance timers:** Implement `daily_shop_stats`, `/v1/shop/reports`, `/v1/admin/*` queries (via `printq_admin`), and expired-order cleanup using `printq_admin`.
**Verify:**
- `cd d:\projects\Printing-Software; npm run typecheck` → zero TypeScript errors across `PostgresStore` and routes.
**Stop and ask if:** Any Drizzle column type or join in `localStore.ts` mismatches `packages/db/src/schema.ts`.
- [ ] Done

### P5-T05 — Wire PostgresStore into apps/api/src/app.ts
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T04   **Size:** S
**Goal:** Require `DATABASE_URL` + `DATABASE_ADMIN_URL` in production and forbid `USE_LOCAL_STORE=true` when `NODE_ENV=production`.
**Steps:**
1. Update `apps/api/src/config.ts` to validate `DATABASE_URL` (`printq_app`), `DATABASE_ADMIN_URL` (`printq_admin`), and `USE_LOCAL_STORE` boolean.
2. In `apps/api/src/app.ts`: refuse startup if `NODE_ENV === 'production' && USE_LOCAL_STORE === true`. Instantiate `PostgresStore` unless `USE_LOCAL_STORE=true`.
**Verify:**
- Booting with `NODE_ENV=production USE_LOCAL_STORE=true` exits non-zero; booting with valid local Postgres URLs connects and passes `/health`.
**Stop and ask if:** `api.test.ts` needs a separate test config or Postgres test DB connection setup.
- [ ] Done

### P5-T06 — Write fail-closed RLS isolation tests
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T05   **Size:** M
**Goal:** Prove PostgreSQL RLS blocks every un-scoped query and cross-shop write even if application code has a bug.
**Steps:**
1. Create `apps/api/src/rls.test.ts` running directly against local PostgreSQL with `printq_app` (non-owner, no `BYPASSRLS`):
   - Querying `orders` / `printers` / `shop_users` as `printq_app` with NO `app.shop_id` set returns `0` rows (and does NOT throw an invalid UUID cast error thanks to `nullif`).
   - Setting `app.shop_id = shopA.id` returns ONLY Shop A's rows.
   - Attempting `INSERT` or `UPDATE` with `shop_id = shopB.id` while `app.shop_id = shopA.id` throws a PostgreSQL RLS violation error.
**Verify:**
- `cd d:\projects\Printing-Software\apps\api; npm test` → `rls.test.ts` passes against local PostgreSQL.
**Stop and ask if:** Test DB connection runs as table owner (`printq_owner`) instead of `printq_app` (verify `SELECT current_user` equals `printq_app`).
- [ ] Done

### P5-T07 — Enforce shop suspension at login, requireShopAuth, public QR, and Socket.IO
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T05   **Size:** M
**Goal:** Immediately block suspended print shops across every API, UI, QR, and WebSocket channel.
**Steps:**
1. Add a 30-second status cache (`clearShopStatusCache(shopId)`) in `apps/api`.
2. Reject non-`active` shops with `403 SHOP_SUSPENDED` in `POST /v1/auth/login` (`routes/auth.ts`) and `requireShopAuth` (`auth.ts`).
3. Ensure public QR routes (`GET /v1/public/shops/:publicId`, `POST /v1/public/orders`, submit) reject non-`active` shops (`404` for shop info so QR renders closed/unavailable, `403 SHOP_SUSPENDED` on order mutations).
4. Expose `disconnectShopSockets(shopId)` in `realtime.ts`: call `io.in('shop:' + shopId).disconnectSockets(true)` and disconnect every `device:<deviceId>` room belonging to that shop whenever state changes to suspended.
**Verify:**
- Integration test logs in a shop + connects a Socket.IO client/agent, suspends the shop, and verifies subsequent `/v1/shop/*` calls return `403` and the socket disconnects immediately.
**Stop and ask if:** Any PrintQ socket room uses a naming format other than `shop:${id}` and `device:${id}`.
- [ ] Done

### P5-T08 — Enforce staff/printer limits and fix registration subscription creation
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T05   **Size:** M
**Goal:** Enforce `shops.limits` before `plans` limits and make self-registration create proper `subscriptions` rows in `pending` status.
**Steps:**
1. Create a `getEffectiveLimits(shop, plan)` helper: read `shop.limits.maxStaff ?? plan.maxStaff` and `shop.limits.maxPrinters ?? plan.maxPrinters`.
2. Enforce `maxStaff` in `POST /v1/shop/staff` and `maxPrinters` in `printers:sync` (`403 PLAN_LIMIT_REACHED`).
3. Update `POST /v1/auth/register`: set initial `shop.status = process.env.DEFAULT_NEW_SHOP_STATUS || 'pending'`, create the `subscriptions` row inside the same DB transaction, and use `planSlug` consistently.
**Verify:**
- Tests verify exceeding `maxStaff` or `maxPrinters` returns `403 PLAN_LIMIT_REACHED`, and `register` creates a `pending` shop with a matching `subscriptions` row.
**Stop and ask if:** Existing self-serve flow tests expect newly registered shops to be `active` by default.
- [ ] Done

### P5-T09 — Build PrintQ /internal/panel Fastify plugin
**Repo/folder:** `d:\projects\Printing-Software\apps\api`   **Depends on:** P5-T07, P5-T08   **Size:** L
**Goal:** Implement the signed `/internal/panel/*` endpoints in Fastify using `printq_admin` and matching `docs/signing-spec.md`.
**Steps:**
1. Create `apps/api/src/routes/internalPanel.ts` as an encapsulated Fastify plugin using `addContentTypeParser('application/json', { parseAs: 'buffer' }, ...)` to capture `rawBody` ONLY inside this plugin scope.
2. Verify `X-RF-*` signatures (`PANEL_SECRET` + `PANEL_SECRET_PREVIOUS`) against the exact test vector in `RenderForge/docs/signing-spec.md`.
3. Enforce replay protection: inside a transaction, `DELETE FROM panel_request_ids WHERE created_at < now() - interval '10 minutes'` and `INSERT INTO panel_request_ids (request_id)` → return `409 REPLAY` on conflict.
4. Implement all 6 standard endpoints + `GET /internal/panel/agents`:
   - `POST /internal/panel/shops`: idempotent on `external_panel_id`; accepts onboarding fields (`companyName`, `ownerName`, `ownerEmail`, `ownerPhone`, `logoUrl`, etc.—no CNIC); creates shop, owner user (16-char temp password), starter `subscriptions` row, default `T1` table, `cash` payment method, and starter price rules.
   - `PUT /internal/panel/shops/:id/state`: updates `shops.status`, `status_reason`, `limits`, `paid_until`, and `plan_id` + `subscriptions.plan_id` in one transaction; clears status cache and calls `disconnectShopSockets` if not `active`.
   - `POST /internal/panel/shops/:id/reset-owner-password`: resets shop owner password.
   - `GET /internal/panel/agents`: lists all paired devices across shops (`shopName`, `name`, `agentVersion`, `status`, `lastSeenAt`).
**Verify:**
- Shared test vector passes; replay returns `409`; repeated `POST /internal/panel/shops` with same `external_panel_id` returns the existing shop idempotently; `/agents` omits `tokenHash`.
**Stop and ask if:** Fastify's encapsulated content-type parser conflicts with global body parsing.
- [ ] Done

### P5-T10 — Wire optional PrintQ adapter and Agents page in RenderForge Panel
**Repo/folder:** `d:\projects\RenderForge`   **Depends on:** P4-T19, P5-T09   **Size:** M
**Goal:** Implement `printq.ts` in Panel API (registered ONLY when `PRODUCT_PRINTQ_URL` is configured), PrintQ new-shop form (without Mongo URI), and `/printq-agents` screen (with `"Not connected"` fallback when unconfigured).
**Steps:**
1. Implement `apps/api/src/products/printq.ts` (`health`, `listShops`, `getShop`, `createShop`, `pushState`, `resetOwnerPassword`, plus `listAgents()`), registered in `products/index.ts` ONLY when `PRODUCT_PRINTQ_URL` and `PRODUCT_PRINTQ_SECRET` are set.
2. Add `GET /api/printq/agents` route in Panel API (`requireAdmin`): returns `{ connected: false, agents: [] }` when PrintQ is not configured, or live agents list when connected.
3. Update `apps/panel` New Shop form: when `product === 'printq'` (selectable only when PrintQ is configured), hide the Mongo URI input and show PrintQ fields (`city`, `plan`, `trialDays`).
4. Update `/printq-agents` page in `apps/panel` to display paired agents when connected, or a clear `"PrintQ is not connected yet (hosting deferred)"` notice when `connected === false`.
**Verify:**
- With `PRODUCT_PRINTQ_URL` set locally, Panel UI creates a PrintQ shop, syncs, and displays paired agents; with `PRODUCT_PRINTQ_URL` unset, Dashboard & `/printq-agents` render cleanly without errors.
**Stop and ask if:** Any PrintQ shop field (`publicId` vs `slug`) requires special handling in `createShop` response.
- [ ] Done

### P5-T11 — Disable PrintQ legacy /admin via ENABLE_LEGACY_ADMIN=false
**Repo/folder:** `d:\projects\Printing-Software`   **Depends on:** P5-T10   **Size:** S
**Goal:** Retire PrintQ's duplicate `/admin` portal behind an env flag once `panel.renderforge.pk` handles all PrintQ admin actions.
**Steps:**
1. In `apps/api`: gate `/v1/admin/*` route registration behind `process.env.ENABLE_LEGACY_ADMIN === 'true'` (default `'false'`, returning `404`).
2. In `apps/web`: check `NEXT_PUBLIC_ENABLE_LEGACY_ADMIN === 'true'` in `AdminShell.tsx` / `/admin/*` pages—when `'false'`, redirect cleanly to `https://panel.renderforge.pk` (or configured `NEXT_PUBLIC_RF_PANEL_URL`).
**Verify:**
- With `ENABLE_LEGACY_ADMIN=false`, `GET /v1/admin/shops` returns `404` and visiting `/admin` in `apps/web` redirects to Panel URL.
**Stop and ask if:** Any automated PrintQ test explicitly hits `/v1/admin/*` (pass `ENABLE_LEGACY_ADMIN=true` only in legacy test file or update test to `/internal/panel`).
- [ ] Done

### P5-T12 — Run Phase 5 local PrintQ & Panel gate suite
**Repo/folder:** `d:\projects\Printing-Software`, `d:\projects\RenderForge`   **Depends on:** P5-T06, P5-T11   **Size:** M
**Goal:** Verify the entire PrintQ + RenderForge Panel integration locally on PostgreSQL (no production deploy).
**Steps:**
1. Run full Vitest suite in `Printing-Software` against local PostgreSQL (including `rls.test.ts` and `internalPanel` tests).
2. Boot local Panel API (with `PRODUCT_PRINTQ_URL` set) + Panel UI + PrintQ API + PrintQ Web + PrintQ Agent (`--mock`):
   - Create a print shop from Panel UI and confirm it appears in PrintQ.
   - Self-register a print shop in PrintQ (`pending`), run **Sync** in Panel, and activate it from Panel.
   - Suspend the print shop from Panel → verify login returns `403`, `/s/:publicId` returns `404`, and mock Print Agent socket disconnects immediately.
3. Save local results to `RenderForge/docs/test-reports/phase-5.md`.
**Verify:**
- `Test-Path d:\projects\RenderForge\docs\test-reports\phase-5.md` → all local tests and gate checks pass on local PostgreSQL.
**Stop and ask if:** Any RLS, Socket.IO disconnect, or Drizzle query check fails locally.
- [ ] Done
