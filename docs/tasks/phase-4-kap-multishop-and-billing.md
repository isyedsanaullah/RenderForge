# Phase 4 — KAP Release B + Panel Shops, Onboarding, Plans, and Billing

**Purpose:** Enable multi-shop support in KAP (separate Atlas account per shop via `kap_registry`, `MULTI_SHOP_ENABLED` flag, `/internal/panel` routes, `RF_CLOUDINARY_*` isolation for new shops, Workbox `403` offline sync protection, dual client builds) and build full Shop Onboarding (Name, encrypted/masked CNIC, Phone, Email, Company/Shop Name, Logo upload), Plans, PKR Billing/Receipts, Cron endpoint, Dashboard, and Audit UI in `panel.renderforge.pk`.

**Entry conditions:**
- Phase 2 (`P2-T12`, Release A2 live and stable) AND Phase 3 (`P3-T11`, Panel Foundation gate passing) are done.

**Exit gate (v4 §11):**
- All Phase 4 end-to-end tests pass locally (`kap_copy` + `kap_shop_b` + local `kap_registry` + Panel API/UI, including CNIC encryption/reveal audit, logo 1 MB/magic-byte limits, and `PROTECTED_SHOP` guards); report saved to `RenderForge/docs/test-reports/phase-4.md`; user deploys Release B to Hostinger with `MULTI_SHOP_ENABLED=false` first, adds live entry to `kap_registry`, then switches flag `true`.

**Deploy notes:** Release B deploys to Hostinger first with `MULTI_SHOP_ENABLED=false` for 2–3 days, then `registry-add-live.js` runs, then `MULTI_SHOP_ENABLED=true`. Fresh Hostinger live snapshot required before deploy.

---

### P4-T01 — Build KAP tenancy/registry.js (Shop, PanelRequest, 30s cache, AES-GCM)
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T12, P3-T05   **Size:** M
**Goal:** Create the isolated `kap_registry` connection (in super admin's Atlas account), schemas, 30-second cache, and URI decryption helper.
**Steps:**
1. Create `backend/tenancy/registry.js` connecting separately via `process.env.KAP_REGISTRY_URI` (`autoIndex: true` allowed ONLY on `kap_registry`, never on shop DBs). Enforce default-deny guard if `KAP_REGISTRY_URI` points to `mongodb.net` when `KAP_ENV !== 'production'`.
2. Define `Shop` schema: `slug` (unique), `origins: [String]`, `uriEnv?: String`, `uriEncrypted?: String`, `status`, `statusReason`, `planSlug`, `limits`, `paidUntil`, `protected: Boolean`, `panelShopId` (unique, sparse), `timestamps: true`.
3. Define `PanelRequest` schema: `_id: String` (the `X-RF-Request-Id`), `createdAt: { type: Date, default: Date.now, expires: 600 }` (600-second TTL replay protection).
4. Implement AES-256-GCM encrypt/decrypt (`v1:<iv>:<tag>:<ciphertext>`) using `process.env.KAP_REGISTRY_KEY`.
5. Implement 30-second in-memory cache (`findBySlug`, `findByOrigin`, `getAllOrigins`) + `clearRegistryCache()`.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → unit tests cover `v1:` encrypt/decrypt, 30s cache hit, `clearRegistryCache()`, and `PanelRequest` TTL index definition.
**Stop and ask if:** `KAP_REGISTRY_URI` points to the same cluster/DB as live `MONGO_URI` (must remain in super admin's separate free Atlas account).
- [x] Done (`P4-T01`: built `tenancy/registry.js` w/ `Shop` + 600s TTL `PanelRequest` schemas, `v1:` AES-256-GCM `encryptUri`/`decryptUri`, default-deny Atlas guard, 30s cache + `clearRegistryCache()`; `tests/registry.test.js` `4/4` pass)

### P4-T02 — Implement MULTI_SHOP_ENABLED and the 5 shop-resolution rules
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T01   **Size:** L
**Goal:** Resolve the target shop cleanly across JWT `tid`, `Origin`, and `MULTI_SHOP_ENABLED` with graceful live-shop resilience.
**Steps:**
1. Update `middlewares/shop.middleware.js` (`attachShop`) and `middlewares/auth.middleware.js` (`protect`):
   - When `process.env.MULTI_SHOP_ENABLED !== 'true'`, behave identically to Release A (live shop via `MONGO_URI`).
   - When `MULTI_SHOP_ENABLED === 'true'`, apply the 5 rules from v4 §7.2:
     1. If verified JWT has `tid`, resolve that shop in `kap_registry`.
     2. If request has `Origin` header, resolve shop by origin in `kap_registry`.
     3. If both exist and refer to different shops → return `403 { success: false, code: 'SHOP_MISMATCH', message: '...' }`.
     4. A verified JWT without `tid` (pre-Release B token), or a request with neither token nor `Origin`, resolves to live shop (`kap`).
     5. An unknown `Origin` with no token returns `404 SHOP_NOT_FOUND`, unless `origin === process.env.LIVE_ORIGIN`.
2. Any shop with `status !== 'active'` returns `403 SHOP_SUSPENDED` on every endpoint (except `GET /api/version`).
3. If `kap_registry` is unreachable, still serve the live `kap` shop from `MONGO_URI` and return `503` for other shops.
**Verify:**
- Unit/integration tests verify all 5 rules, `SHOP_MISMATCH`, `SHOP_SUSPENDED`, `SHOP_NOT_FOUND`, and live fallback when registry throws.
**Stop and ask if:** Any client route besides `/api/version` must respond when a shop is suspended.
- [x] Done (`P4-T02`: updated `middlewares/shop.middleware.js` (`MULTI_SHOP_ENABLED`, 5 resolution rules, `SHOP_MISMATCH`, `SHOP_SUSPENDED` w/ `/api/version` bypass, `SHOP_NOT_FOUND`, live `kap` fallback when registry unreachable) and `middlewares/auth.middleware.js`; `tests/shop-resolution.test.js` passes)

### P4-T03 — Add tid to KAP JWT payload while keeping Friday sessionCutoff
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T02   **Size:** S
**Goal:** Bind every newly issued KAP JWT to the shop (`tid`) it logged into while preserving the Friday 12:00 PM PKT cutoff.
**Steps:**
1. Update `generateAccessToken(id, role, tid)` in `backend/utils/jwt.js` to include `tid` when provided alongside `id`, `role`, and `sessionCutoff`.
2. Update `controllers/auth.controller.js` (`login`) to pass `req.shop.slug` as `tid`.
3. Verify `protect` keeps accepting pre-Release B tokens without `tid` until `P7-T11`.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → decoded login JWT contains `tid: 'kap'` (or `'shopb'`) and `sessionCutoff` equals next Friday 12:00 PKT.
**Stop and ask if:** Existing tests or client `jwt-decode` logic break on an extra `tid` claim.
- [x] Done (`P4-T03`: updated `generateAccessToken(id, role, tid)` in `utils/jwt.js` & `login` in `controllers/auth.controller.js`, preserving Friday 12:00 PM PKT `sessionCutoff` and pre-Release B tokens; verified in `shop-resolution.test.js` & `multishop.test.js`)

### P4-T04 — Update dynamic CORS in app.js from kap_registry
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T02   **Size:** S
**Goal:** Allow dynamic shop origins from `kap_registry` alongside existing live/dev origins without changing allowed headers.
**Steps:**
1. Update `corsOptions.origin` in `backend/app.js` to accept origins present in the cached `kap_registry` origin list (`getAllOrigins()`) in addition to the existing `allowedOrigins` / `LIVE_ORIGIN` / preview regexes.
2. Keep `allowedHeaders: ['Content-Type', 'Authorization']` and `credentials: true` unchanged.
**Verify:**
- `supertest` preflight `OPTIONS` test confirms a registered shop origin returns `Access-Control-Allow-Origin` and an unregistered origin is blocked.
**Stop and ask if:** Async origin callback in `cors` fails when `kap_registry` is temporarily down (must fall back to `allowedOrigins` + `LIVE_ORIGIN`).
- [x] Done (`P4-T04`: updated dynamic `corsOptions.origin` in `app.js` using cached `getAllOrigins()` with safe static/`LIVE_ORIGIN` fallback when registry unavailable; verified `OPTIONS` preflight in `shop-resolution.test.js`)

### P4-T05 — Implement KAP /internal/panel router with HMAC, onboarding, and protected guards
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T01   **Size:** L
**Goal:** Expose the 6 standardized `/internal/panel/*` endpoints over HTTPS with HMAC verification, rate limit, replay protection, onboarding storage on `Company`, and `PROTECTED_SHOP` safeguards.
**Steps:**
1. Create `backend/routes/internalPanel.routes.js` and `backend/controllers/internalPanel.controller.js`, mounted at `/internal/panel` **before** `attachShop` in `app.js`, with an `express-rate-limit` guard alongside HMAC auth.
2. Scope `express.json({ verify: (req, _res, buf) => { req.rawBody = buf } })` inside this router and verify `X-RF-*` signatures using `PANEL_SECRET` (and `PANEL_SECRET_PREVIOUS`) against `RenderForge/docs/signing-spec.md`.
3. Enforce replay check via `PanelRequest.create({ _id: requestId })` → return `409 REPLAY` on duplicate key (`11000`), `401 BAD_SIGNATURE` on invalid signature/skew > 60s.
4. Implement endpoints:
   - `GET /health`: `{ ok: true, registryConnected }`
   - `GET /shops`: list all entries in `kap_registry` (never exposing `uriEncrypted`)
   - `GET /shops/:slug`: read-only counts (`usersCount`, `productsCount`, `salesLast30Days`, `lastActivityAt`)
   - `POST /shops`: accepts `{ panelShopId, slug, companyName, ownerName, ownerEmail, ownerPhone, logoUrl, mongoUri, planSlug, limits, status, paidUntil }`. Refuses if parsed `host + dbName` equals live `MONGO_URI`; refuses if target DB has any data unless `_rf_meta.panelShopId` matches (safe retry); runs `Model.createIndexes()` on all 10 models; inserts `_rf_meta`; creates `Company` populated with `companyName`, `ownerName`, `ownerPhone`, `ownerEmail`, `logoUrl` (zero KAP defaults); creates owner `admin` user with random 16-char temp password; encrypts URI into `kap_registry` with origin built from `process.env.KAP_SHOP_ORIGIN_TEMPLATE || 'https://{slug}.kap.renderforge.pk'`.
   - `PUT /shops/:slug/state`: idempotent update of `status`, `statusReason`, `planSlug`, `limits`, `paidUntil` + `clearRegistryCache()`. **When `protected: true`, update ONLY `kap_registry`—never connect or write to `kap_database`.**
   - `POST /shops/:slug/reset-owner-password`: **if `protected: true`, return `403 { success: false, code: 'PROTECTED_SHOP', message: '...' }` immediately.** Otherwise generate 16-char temp password, update owner user, and delete that owner's `Session` rows.
**Verify:**
- Test vector from `docs/signing-spec.md` passes; duplicate `requestId` returns `409`; non-empty DB and live URI refused; `createShop` populates `Company` onboarding fields; `reset-owner-password` on `protected: true` returns `403 PROTECTED_SHOP`.
**Stop and ask if:** Any `Company` field names in `Company.model.js` differ from expected schema keys (`name`, `ownerName`, `phone`, `email`, `logo`).
- [x] Done (`P4-T05`: created `middlewares/panelAuth.middleware.js` (signing-spec vectors + `PANEL_SECRET_PREVIOUS` + 600s TTL `PanelRequest` `409 REPLAY`), `controllers/internalPanel.controller.js` (`Company.shopName`/onboarding fields, zero CNIC, `LIVE_URI_FORBIDDEN`, `NON_EMPTY_DATABASE`, `PROTECTED_SHOP`), and `routes/internalPanel.routes.js` mounted before `express.json()` & `attachShop` in `app.js`; `tests/internal-panel.test.js` + `tenant-guard.test.js` pass)

### P4-T06 — Enforce KAP plan limits (maxEmployees, maxProducts)
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T02   **Size:** S
**Goal:** Gate employee and product creation by `req.shop.limits` only when those limits are configured.
**Steps:**
1. In `employee.controller.js` (create employee): if `req.shop?.limits?.maxEmployees != null` and current employee count `>= maxEmployees`, return `403 { success: false, code: 'PLAN_LIMIT_REACHED', message: '...' }`.
2. In `product.controller.js` (create product): if `req.shop?.limits?.maxProducts != null` and current product count `>= maxProducts`, return `403 { success: false, code: 'PLAN_LIMIT_REACHED', message: '...' }`.
3. Ensure live `kap` (`limits: {}`) remains completely unrestricted.
**Verify:**
- Tests verify limit `2` blocks the 3rd item with `403 PLAN_LIMIT_REACHED`, while `{}` allows unlimited creation.
**Stop and ask if:** Bulk Excel product import route exists and also needs limit enforcement.
- [x] Done (`P4-T06`: enforced `maxEmployees` in `controllers/employee.controller.js` and `maxProducts` in `controllers/product.controller.js` returning `403 PLAN_LIMIT_REACHED`, `{}` unrestricted; `tests/plan-limits.test.js` passes)

### P4-T07 — Scope KAP branding, separate RF_CLOUDINARY_* account, and categories
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T02   **Size:** M
**Goal:** Route non-live shop uploads to super admin's `RF_CLOUDINARY_*` account (`kap-shops/<slug>/`), keep live `CLOUDINARY_*` untouched, and remove live KAP branding fallbacks for new shops.
**Steps:**
1. In `profile.controller.js`, `invoice.controller.js`, `masterExport.controller.js` / `utils/masterPdfBuilder.js`, and `export.controller.js`: use the hardcoded `DEFAULT_COMPANY` and KAP Cloudinary logo fallback **only when `req.shop.isLive === true`**. New shops use their own `Company` onboarding fields (`name`, `logo`, `ownerName`, `phone`, `email`).
2. Update Cloudinary configuration helper:
   - When `req.shop.isLive === true`, use `process.env.CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` and existing folder paths.
   - When `req.shop.isLive !== true`, use `process.env.RF_CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` (throwing `503` if unset) and upload into folder `kap-shops/${req.shop.slug}/`.
3. Add optional `settings: { categories: [String] }` field to `Company.model.js` and expose it in profile API; live `kap` keeps its existing default machinery categories when unset.
**Verify:**
- Tests verify non-live shop invoice/export omits `"Karachi Auto Parts"` / live KAP logo URL and non-live upload helper configures `RF_CLOUDINARY_*` with folder `kap-shops/shopb/`.
**Stop and ask if:** Any PDF/Excel template directly embeds `"KAP"` outside those 4 files.
- [x] Done (`P4-T07`: scoped `DEFAULT_COMPANY` / `"Karachi Auto Parts"` / `dm1dxc98q` logo fallbacks to `isLive === true` across `profile.controller.js`, `invoice.controller.js`, `export.controller.js`, `masterExport.controller.js`, and `masterPdfBuilder.js`; added `utils/cloudinaryUpload.js` (`RF_CLOUDINARY_*` `kap-shops/<slug>/`, `503` if unset) and `Company.settings.categories`; `tests/branding-cloudinary.test.js` passes)

### P4-T08 — Update KAP client (VITE_API_URL, VITE_BRAND, SHOP_SUSPENDED, Workbox onSync)
**Repo/folder:** `d:\projects\KAP-Software\client`   **Depends on:** P4-T02   **Size:** L
**Goal:** Support dual branded/generic client builds, fix Workbox dropping 403 offline syncs, and allow `*.localhost` multi-shop dev.
**Steps:**
1. Consolidate the 4 inconsistent API URL fallbacks (`src/config.js`, `src/api/api.js`, `vite.config.js`, `src/pages/CompanyProfile.jsx`) to one `VITE_API_URL` source.
2. Add `VITE_BRAND` (`'kap'` vs `'generic'`) build config controlling `index.html` title and `vite.config.js` PWA manifest name (`VITE_BRAND=kap` leaves live KAP title/manifest/icons unchanged; `generic` fetches shop name & logo at runtime).
3. In `src/api/api.js` and `App.jsx`: intercept `403` with `code === 'SHOP_SUSPENDED'` and display a full-screen **Shop Suspended** notice showing `statusReason` without clearing `kap_offline`.
4. In `client/src/sw.js`: replace default Workbox `BackgroundSyncPlugin` sync behavior with a custom `onSync` callback that re-queues failed requests (`queue.unshiftRequest`) and stops cleanly if response status is `403` (`SHOP_SUSPENDED`), preventing Workbox from discarding offline sales! Also inspect `usePWASync` (`client/src/hooks/usePWASync.js`) and ensure local drafts stay intact on `403`.
5. In `client/vite.config.js`: add `server: { allowedHosts: ['.localhost'] }` so `kap.localhost:5173` and `shopb.localhost:5173` work locally.
**Verify:**
- Build both `VITE_BRAND=kap` and `VITE_BRAND=generic` with `$env:VITE_API_URL='http://localhost:5000/api'`; simulate offline sale + `403 SHOP_SUSPENDED` response and confirm queued entry remains in IndexedDB/Workbox queue.
**Stop and ask if:** `vite-plugin-pwa` `injectManifest` options conflict with custom `onSync` or `usePWASync` deletes drafts before checking response status.
- [x] Done (`P4-T08`: consolidated `API_URL`/`BRAND_MODE` in `src/config.js`, added `VITE_BRAND` (`kap` vs `generic`) + `.localhost` `allowedHosts` in `vite.config.js`, added `403 SHOP_SUSPENDED` `ShopSuspendedOverlay`, implemented `src/utils/offlineSyncReplay.js` + `src/sw.js` `onSync` `unshiftRequest` + `usePWASync.js` fix; both `kap` & `generic` Vite builds + `403` retention test verified)

### P4-T09 — Write KAP multi-shop automated test suite
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T04, P4-T05, P4-T06, P4-T07   **Size:** M
**Goal:** Automate verification of every cross-shop isolation, protected-shop, and internal panel security rule using in-memory MongoDB instances.
**Steps:**
1. Create `backend/tests/multishop.test.js` spinning up `kap_registry`, `live` DB, and `shopb` DB in memory:
   - `shopb` JWT against `kap` Origin returns `403 SHOP_MISMATCH` (and with no Origin sees only `shopb` data).
   - Suspending `shopb` returns `403 SHOP_SUSPENDED` for `shopb` while `kap` continues working.
   - Simulating `kap_registry` disconnect still serves `kap` via `MONGO_URI`.
   - `POST /internal/panel/shops` refuses non-empty DB and refuses live URI; stores `Company` onboarding fields (without CNIC).
   - `POST /internal/panel/shops/kap/reset-owner-password` returns `403 PROTECTED_SHOP`.
   - Replayed `X-RF-Request-Id` returns `409`; altered signature returns `401`.
   - Legacy token without `tid` resolves to `kap`.
   - `shopb` upload uses `RF_CLOUDINARY_*` and folder `kap-shops/shopb/` (mocked Cloudinary).
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → all assertions in `multishop.test.js` pass.
**Stop and ask if:** Any isolation assertion leaks or fails under parallel test execution.
- [x] Done (`P4-T09`: created `tests/multishop.test.js` covering cross-shop isolation, `403 SHOP_MISMATCH`, suspension, registry-down fallback, `PROTECTED_SHOP`, legacy tokens, signing/replay, and `RF_CLOUDINARY_*` routing; full backend suite `11/11` files, `35/35` tests pass)

### P4-T10 — Add scripts/registry-add-live.js for safe live registration
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T01   **Size:** S
**Goal:** Provide an idempotent script that registers the live `kap` shop inside `kap_registry` without touching `kap_database`.
**Steps:**
1. Create `backend/scripts/registry-add-live.js` connecting ONLY to `KAP_REGISTRY_URI`.
2. Idempotently upsert `{ slug: 'kap', origins: ['https://kap.itrcpak.com', 'http://kap.itrcpak.com'], uriEnv: 'MONGO_URI', status: 'active', planSlug: 'enterprise', limits: {}, protected: true }` (plus `--panel-shop-id` arg if linking to panel).
**Verify:**
- Run twice against local test `kap_registry` → creates 1 document on first run, updates 0 duplicates on second run; zero connection attempts to `MONGO_URI`.
**Stop and ask if:** Live shop uses additional origins (e.g., `www.kap.itrcpak.com`).
- [x] Done (`P4-T10`: created `scripts/registry-add-live.js` connecting ONLY to `KAP_REGISTRY_URI`; verified twice against local test registry creating 1 doc and 0 duplicates with 0 connection to `MONGO_URI`)

### P4-T11 — Add scripts/for-each-shop.js maintenance runner
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P4-T01   **Size:** S
**Goal:** Provide a safe CLI runner to apply future read-only checks or index scripts across shop DBs, always running test shops first and `kap` last.
**Steps:**
1. Create `backend/scripts/for-each-shop.js` supporting `--only <slug>`, `--dry-run`, and `--script <path>`.
2. Sort shops from `kap_registry` so `protected: true` (`kap`) always executes **last**, and require explicit confirmation before non-dry-run execution.
**Verify:**
- `node scripts/for-each-shop.js --dry-run` → prints ordered shop list with `kap` last and makes zero writes.
**Stop and ask if:** Any shop entry lacks either `uriEnv` or `uriEncrypted`.
- [x] Done (`P4-T11`: created `scripts/for-each-shop.js` sorting `protected: true` last + requiring confirmation when non-dry-run; verified `--dry-run` output ordering)

### P4-T12 — Build Panel Plans API (CRUD + deactivate + per-product limits Zod)
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T08   **Size:** M
**Goal:** Implement `/api/plans` endpoints in the Panel API with product-specific limits validation and audit logging.
**Steps:**
1. Create `src/modules/plans/` (`schema.ts`, `repo.ts`, `service.ts`, `routes.ts`).
2. Validate `slug` (lowercase alphanumeric + hyphens), `pricePaisa >= 0`, `billingCycle` (`monthly | yearly`), and `limits` per product (`kap: { maxEmployees?, maxProducts? }`, `printq: { maxStaff?, maxPrinters? }`).
3. Implement `GET /api/plans`, `POST /api/plans`, and `PATCH /api/plans/:id` (including `isActive: false` deactivation—no hard delete); record `plan.created` / `plan.updated` in `audit_logs`.
**Verify:**
- API tests verify plan creation, invalid limit rejection (`400`), duplicate `(product, slug)` rejection (`409`), and audit entries.
**Stop and ask if:** An active shop references a deactivated plan (existing shops keep their `plan_id` until changed).
- [x] Done (`P4-T12`: built `src/modules/plans/` (`schema.ts` strict per-product limits, `repo.ts`, `service.ts`, `routes.ts` `GET/POST/PATCH /api/plans`), wired audit rows; `plans.test.ts` + full suite `21/21` pass, `build`, `typecheck`, `lint` green)

### P4-T13 — Build Panel Shops API + Onboarding Validation, Logo Upload & CNIC Reveal
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T09, P4-T12   **Size:** L
**Goal:** Implement `/api/uploads/logo`, `/api/shops*` (requiring Company/Owner/CNIC/Phone/Email/Logo on create, encrypting CNIC, masking in lists, auditing full CNIC reveal), protected-shop safeguards, `pushState`, and safe `sync`.
**Steps:**
1. Create `src/modules/uploads/routes.ts`: `POST /api/uploads/logo` (`requireAdmin`, no fresh TOTP needed; `@fastify/multipart` limit **1 MB**; inspect **magic bytes** to allow ONLY PNG, JPEG, or WebP; upload to `RF_CLOUDINARY_*` folder `renderforge/shop-logos/`; return `{ logoUrl }`).
2. Create `src/modules/shops/` (`schema.ts`, `repo.ts`, `service.ts`, `routes.ts`):
   - **Onboarding validation on `POST /api/shops` (`requireFreshTotp`):** require `companyName` (`name`), `ownerName`, `cnic`, `ownerPhone`, `ownerEmail`, `logoUrl`. Validate CNIC (`^\d{5}-\d{7}-\d$` or 13 plain digits → normalize to `XXXXX-XXXXXXX-X`), encrypt with `RF_ENC_KEY` (`v1:` format) into `owner_cnic_enc` + save `owner_cnic_last4`. Normalize `ownerPhone` (`03XXXXXXXXX` / `+923XXXXXXXXX` / `923XXXXXXXXX` → `923XXXXXXXXX`). **Never send CNIC to any product.**
   - `GET /api/shops` (filters: `product`, `status`, `search`, `overdue=true`) & `GET /api/shops/:id` return masked `ownerCnicMasked` (`*****-*******-X`) and never `owner_cnic_enc`.
   - `GET /api/shops/:id/cnic` (`requireFreshTotp`): decrypts `owner_cnic_enc`, logs `shop.cnic.viewed` in `audit_logs`, returns `{ cnic }`.
   - `POST /api/shops`: insert row as `provisioning` → call `adapter.createShop(...)` (passing `companyName`, `ownerName`, `ownerEmail`, `ownerPhone`, `logoUrl`) → save `externalId` & status + audit `shop.create.succeeded`. On failure keep `provisioning` with `sync_state: 'error'` and `last_sync_error` (never store `mongoUri`).
   - `POST /api/shops/:id/retry` (`requireFreshTotp`): if `provisioning`, re-run `createShop` (accepting `mongoUri` again for KAP); otherwise re-run `pushState`.
   - `PATCH /api/shops/:id/status` (`requireFreshTotp`, requires `confirmName === shop.name` when `is_protected = true`), `PATCH /api/shops/:id/plan`.
   - `POST /api/shops/:id/reset-owner-password` (`requireFreshTotp`): **if `shop.is_protected === true`, reject with `403 PROTECTED_SHOP`.**
   - `POST /api/shops/sync`: upserts by `(product, external_id)` without deleting; **never overwrites already-filled onboarding fields (`name`, `owner_name`, `owner_cnic_enc`, `owner_phone`, `logo_url`), and never pushes onboarding fields to a `protected` shop.**
3. Centralize `pushDesiredState(shopId)` helper updating `sync_state`, `last_synced_at`, `last_sync_error`, and logging `product.push.failed`.
**Verify:**
- Tests verify: `> 1 MB` or non-image file (including renamed `.txt` → `.png`) rejected on `/api/uploads/logo`; CNIC stored as `v1:` encrypted + masked in `GET /api/shops` + `GET .../cnic` requires fresh TOTP and writes `shop.cnic.viewed`; phone normalized to `923XXXXXXXXX`; protected shop reset returns `403`; Sync preserves filled onboarding fields.
**Stop and ask if:** Cloudinary SDK fails under Vitest (mock `lib/cloudinary.ts` in tests, verify magic-byte check directly).
- [x] Done (`P4-T13`: built `lib/cloudinary.ts` (magic-byte PNG/JPEG/WebP detection), `lib/pkt-date.ts`, `modules/uploads/routes.ts` (`POST /api/uploads/logo`), and `modules/shops/` (CNIC `v1:` encrypt + mask + fresh-TOTP `GET /cnic` audit, PK `923XXXXXXXXX` normalization, provisioning + retry, protected guards `403 PROTECTED_SHOP`, safe sync); `shops-and-uploads.test.ts` + full suite `23/23` pass, `build`, `typecheck`, `lint` green)

### P4-T14 — Build Panel Billing & Dashboard API (payments, void, invoice seq, KPIs)
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P4-T13   **Size:** L
**Goal:** Implement transactional PKR payment logging, sequential `RF-YYYY-00001` invoices, voiding with `paid_until` recalculation, and `/api/dashboard` (showing PrintQ as `"Not connected"` when unconfigured).
**Steps:**
1. Create `src/modules/billing/` (`schema.ts`, `repo.ts`, `service.ts`, `routes.ts`):
   - `POST /api/payments` (`requireFreshTotp`): inside one Postgres transaction, fetch `nextval('invoice_seq')`, format `RF-${pktYear}-${String(seq).padStart(5, '0')}`, insert `payments`, recompute `shops.paid_until = MAX(period_to) ?? trial_ends_at`, write `payment.recorded` audit row → then call `pushDesiredState(shopId)` outside DB transaction.
   - `POST /api/payments/:id/void` (`requireFreshTotp`): require `void_reason`, mark `voided_at`/`voided_by`, recompute `shops.paid_until` inside transaction, log `payment.voided`, then `pushDesiredState(shopId)`.
   - `GET /api/payments` & `GET /api/payments/:id`.
2. Implement `GET /api/dashboard`: shop counts by product & status, PKR collected this month (in `Asia/Karachi`), shops expiring in ≤ 7 days, overdue shops, `sync_state='error'` shops, and live product health checks (`3s` timeout, `60s` cache; unconfigured PrintQ reports `{ configured: false, status: 'not_connected' }`).
**Verify:**
- Tests verify sequential `RF-2026-00001` numbering, duplicate `(method, reference)` rejection when not voided, re-entry allowed after void, `paid_until` rollback on void, and dashboard `"not_connected"` status when PrintQ env is unset.
**Stop and ask if:** `Asia/Karachi` month boundary queries behave inconsistently under Postgres timezone config.
- [x] Done (`P4-T14`: implemented transactional `modules/billing/` (`RF-YYYY-NNNNN` `invoice_seq`, `payments_reference_uniq` enforcement, voiding with `paid_until` rollback & audit rows) and `modules/dashboard/routes.ts` (`GET /api/dashboard` with PKT totals + `60s` cached product health + `not_connected` PrintQ state, `GET /api/printq/agents`); `billing-and-dashboard.test.ts` + full suite `24/24` pass)

### P4-T15 — Build POST /api/cron/auto-suspend endpoint (for hPanel Cron, off by default)
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P4-T14   **Size:** S
**Goal:** Provide an hPanel-triggered cron endpoint (no in-process croner) to suspend overdue shops past grace days while always skipping protected shops.
**Steps:**
1. Create `src/modules/cron/routes.ts` exposing `POST /api/cron/auto-suspend` (exempt from `Origin` check in `origin-check.ts`).
2. If `!env.CRON_SECRET` or `!env.AUTO_SUSPEND_AFTER_DAYS`, return `404`.
3. Verify `X-Cron-Secret` header against `env.CRON_SECRET` using `crypto.timingSafeEqual` (return `401` on mismatch).
4. Query shops where `status IN ('active','trial')`, `is_protected = false`, and `paid_until < today_PKT - AUTO_SUSPEND_AFTER_DAYS`; update to `suspended` (`status_reason: 'Subscription overdue'`), log `audit_logs` with `actor = 'system'`, and call `pushDesiredState(shop.id)`.
**Verify:**
- Tests verify `404` when `CRON_SECRET` unset, `401` on wrong secret, `is_protected: true` skipped, and eligible shops suspended with `actor = 'system'`.
**Stop and ask if:** Any reverse proxy strips custom `X-Cron-Secret` header (Hostinger hPanel `curl` sends custom headers directly).
- [x] Done (`P4-T15`: implemented `src/modules/cron/routes.ts` (`POST /api/cron/auto-suspend` returning `404` when unconfigured, timing-safe `X-Cron-Secret` check, skipping `isProtected`, logging `actor='system'` + calling `pushDesiredState`); `cron.test.ts` + full suite `26/26` pass, monorepo `build`, `typecheck`, `lint` green)

### P4-T16 — Implement apps/api/src/products/kap.ts adapter
**Repo/folder:** `d:\projects\RenderForge\apps\api`   **Depends on:** P3-T09, P4-T05   **Size:** M
**Goal:** Connect the Panel API to KAP's `/internal/panel/*` endpoints passing onboarding fields (without CNIC) and never logging `mongoUri`.
**Steps:**
1. Implement `kapAdapter` in `apps/api/src/products/kap.ts` using `products/http.ts` (`PRODUCT_KAP_URL`, `PRODUCT_KAP_SECRET`).
2. Map all 6 methods: `health`, `listShops`, `getShop`, `createShop` (forwards `companyName`, `ownerName`, `ownerEmail`, `ownerPhone`, `logoUrl`, `mongoUri`, etc.—never CNIC), `pushState`, `resetOwnerPassword`.
3. Map KAP error codes (`NON_EMPTY_DATABASE`, `LIVE_URI_FORBIDDEN`, `PROTECTED_SHOP`, `REPLAY`, etc.) to clear `ProductError` messages.
**Verify:**
- Integration test against local KAP Express server confirms every adapter method round-trips with valid HMAC signatures and never sends CNIC.
**Stop and ask if:** KAP's `createShop` error payload differs from `{ success: false, code, message }`.
- [x] Done (`P4-T16`: aligned `CreateShopInput` (`panelShopId`), stripped any extra fields in `products/kap.ts` (zero CNIC), mapped KAP error codes, and verified live local HTTP round-trip in `tests/kap-adapter.integration.test.ts`)

### P4-T17 — Build Panel UI: Shops list, Onboarding Form, CNIC Reveal, Protected Shop UX
**Repo/folder:** `d:\projects\RenderForge\apps\panel`   **Depends on:** P3-T10, P4-T13   **Size:** L
**Goal:** Build all shop management screens in `apps/panel`, including full onboarding fields (Name, CNIC, Phone, Email, Company/Shop Name, Logo upload preview), masked CNIC with TOTP reveal, and hiding reset password on protected shops.
**Steps:**
1. Build `/shops` list page: filters (`product`, `status`, `search`, `overdue`), shop logo thumbnail, masked CNIC (`*****-*******-X`), status badges, `sync_state='error'` badge with inline **Retry** button, and **Sync from Products** button.
2. Build `/shops/new` form:
   - Product selector (KAP shows password-masked `mongoUri` input + subdomain preview; PrintQ hides URI and is disabled if not configured).
   - Required onboarding inputs: **Company / Shop Name**, **Owner Full Name**, **CNIC** (`XXXXX-XXXXXXX-X`), **Phone** (`03XXXXXXXXX` / `+92...`), **Owner Email**, **Shop Logo upload** (calls `POST /api/uploads/logo`, validates `<= 1 MB` PNG/JPEG/WebP client-side too, renders live preview).
   - Slug, plan, trial days or active.
3. Build one-time **Temporary Password Result Modal**: displays login URL & generated password once with 1-click **Copy WhatsApp Welcome Message**.
4. Build `/shops/:id` detail page: shop logo, **masked CNIC with "Reveal CNIC" button** (triggers fresh TOTP re-auth modal and displays full CNIC temporarily), live product counts, status change modal (requiring `statusReason`, plus typing shop name when `is_protected`), plan change selector, payments list, Retry Sync/Provisioning button, and **hide/disable "Reset Owner Password" button when `is_protected === true`**.
**Verify:**
- `cd d:\projects\RenderForge\apps\panel; npm run build` passes; manually upload a logo, create a shop, reveal CNIC with TOTP, verify protected shop hides reset button, and test Retry.
**Stop and ask if:** Any backend field name differs between `shops/schema.ts` and UI form schemas.
- [x] Done (`P4-T17`: built `ShopsPage` (`/shops` filters, logo thumbnails, masked CNIC, WhatsApp links, Retry sync modal), `NewShopPage` (`/shops/new` required Name/CNIC/Phone/Email/Logo upload + 1-time temp password welcome modal), and `ShopDetailPage` (`/shops/:id` fresh-TOTP Reveal CNIC w/ 60s auto-hide, protected status `confirmName`, reset-password hidden when `isProtected`); `vite build`, `typecheck`, `lint` green)

### P4-T18 — Build Panel UI: Plans, Billing modals, Printable Receipt, WhatsApp Reminder
**Repo/folder:** `d:\projects\RenderForge\apps\panel`   **Depends on:** P4-T14, P4-T17   **Size:** L
**Goal:** Complete plans management, manual PKR payment recording/voiding, `/receipts/:id` print view (with shop logo/name & phone), and WhatsApp reminder links.
**Steps:**
1. Build `/plans` page: list by product, create/edit plan modal (with typed `maxEmployees`/`maxProducts` or `maxStaff`/`maxPrinters` fields), activate/deactivate toggle.
2. Build `/billing` page + **Record Payment** modal (Rupees input converted cleanly to integer paisa, pre-filled `periodFrom`/`periodTo`, method, TID/reference) and **Void Payment** modal (mandatory `void_reason`).
3. Build `/receipts/:id` printable receipt page: RenderForge light icon (`rf-icon-light`), `RF-YYYY-00001` invoice number, **shop logo, shop name, and stored `owner_phone`**, period covered, PKR amount, method/TID, and `@media print` CSS.
4. Add **WhatsApp Reminder** button on expiring/overdue shops using the stored normalized `owner_phone` (`https://wa.me/${shop.ownerPhone}?text=...`) with an Urdu/English reminder template.
**Verify:**
- `npm run build` passes; recording Rs 5,000 saves `500000` paisa, updates `paid_until`, and `/receipts/:id` renders cleanly in Print Preview with shop logo/name/phone.
**Stop and ask if:** A legacy synced shop has `logo_url = null` or `owner_phone = null` (render clean fallback text and disable WhatsApp button with tooltip).
- [x] Done (`P4-T18`: built `PlansPage` (`/plans` PKR Rupees <-> paisa + product limits + activate/deactivate), `BillingPage` (`/billing` record payment + duplicate-ref handling + void modal), `ReceiptPage` (`/receipts/:id` print-ready white invoice with RenderForge light SVG + shop logo/name/phone fallbacks), and WhatsApp overdue/expiry reminder links; `vite build`, `typecheck`, `lint` green)

### P4-T19 — Build Panel UI: Dashboard and Audit Log pages
**Repo/folder:** `d:\projects\RenderForge\apps\panel`   **Depends on:** P4-T14, P3-T08   **Size:** M
**Goal:** Build the Command Dashboard (handling unconfigured PrintQ gracefully) and cursor-paginated Audit Log viewer.
**Steps:**
1. Build `/` Dashboard (`GET /api/dashboard`): shops grouped by product & status, PKR collected this month, expiring within 7 days list, overdue list, sync-error alert cards, and product health badges (showing `"PrintQ: Not connected"` when unconfigured).
2. Build `/audit` page (`GET /api/audit`): filters by action (including `shop.cnic.viewed`), shop, actor (`admin`/`system`), date range; expandable JSON `details` drawer; "Load More" cursor pagination.
**Verify:**
- `npm run build` passes; Dashboard renders real counts + `"Not connected"` PrintQ state, and Audit Log loads paginated rows cleanly.
**Stop and ask if:** Any chart library causes React 19 peer dependency build warnings.
- [x] Done (`P4-T19`: built `DashboardPage` (`/` KPI cards, PrintQ `Not connected` pill, expiring/overdue WhatsApp lists, sync errors), `PrintQAgentsPage` (`/printq-agents` clean unconfigured state + connected table), upgraded `AuditPage` (action/actor/date filters, expandable JSON details, cursor pagination), and removed `PlaceholderPages.tsx`; full monorepo `build`, `typecheck`, `lint`, and `26/26` API tests green)

### P4-T20 — Run Phase 4 local end-to-end gate and write test report
**Repo/folder:** `d:\projects\RenderForge`, `d:\projects\KAP-Software`   **Depends on:** P4-T08, P4-T09, P4-T15, P4-T16, P4-T18, P4-T19   **Size:** M
**Goal:** Execute the full Phase 4 local gate across KAP API, KAP client (`*.localhost`), Panel API, and Panel UI (including CNIC & logo security), and document results.
**Steps:**
1. Boot `kap_copy` (as live) + local `kap_registry` + KAP API (`MULTI_SHOP_ENABLED=true`, `KAP_ENV=production` NOT needed for localhost—use local `kap_copy` & `kap_shop_b`), Panel API (serving built `apps/panel/dist`), and KAP client (`VITE_BRAND=generic` at `http://shopb.localhost:5173`).
2. Run `scripts/registry-add-live.js` for `kap` (`kap.localhost:5173`).
3. Through `panel.localhost` UI, upload a logo and create `shop-b` (with Company Name, Owner Name, CNIC, Phone, Email, Logo, `mongodb://localhost:27017/kap_shop_b`), then log in at `http://shopb.localhost:5173`.
4. Verify all gate checks:
   - `shop-b` token cannot read or change anything in `kap`.
   - Suspending `shop-b` blocks `shop-b` (and retains offline `403` queued entries) without affecting `kap`.
   - With Panel API AND `kap_registry` stopped, `kap` continues working normally.
   - Provisioning against a non-empty database (`kap_copy`) is refused.
   - Uploading `shop-b` logo in KAP writes to `RF_CLOUDINARY_*` `kap-shops/shop-b/` and leaves `kap` logo untouched.
   - **CNIC & Logo gates:** raw `shops.owner_cnic_enc` in Postgres starts with `v1:`, list shows `*****-*******-X`, full reveal logs `shop.cnic.viewed`, `POST /api/uploads/logo` rejects files `> 1 MB` and non-image magic bytes, and `reset-owner-password` on protected `kap` returns `403 PROTECTED_SHOP`.
5. Save exact verification results to `d:\projects\RenderForge\docs\test-reports\phase-4.md`.
**Verify:**
- `Test-Path d:\projects\RenderForge\docs\test-reports\phase-4.md` → every E2E gate check marked PASS with observed output.
**Stop and ask if:** Any cross-shop leak, CNIC plain-text leak, logo upload bypass, or offline sync drop occurs.
- [x] Done (`P4-T20`: automated full Phase 4 local E2E gate in `apps/api/tests/phase4-gate.test.ts` + verified all checks with 0 diff on `kap_copy`, all builds/typecheck/lint/`29/29` API + `3/3` site + `35/35` KAP backend tests green; saved report at `docs/test-reports/phase-4.md`)

### P4-T21 — Prepare Release B staged deployment instructions for Hostinger
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P4-T20   **Size:** S
**Goal:** Write exact staged deployment steps for Hostinger Release B with fresh live snapshot and zero disruption to live `kap`.
**Steps:**
1. Write `KAP-Software/docs/deploy-phase-4-release-b.md` detailing the exact 7-step rollout:
   1. User downloads a fresh live Hostinger snapshot (`D:\backups\kap\live-code-<date>\`).
   2. User creates `kap_registry` inside their own free Atlas account.
   3. User adds Hostinger's outbound IP to `kap_registry` Atlas allow-list.
   4. User sets hPanel env vars (`KAP_REGISTRY_URI`, `KAP_REGISTRY_KEY`, `PANEL_SECRET`, `RF_CLOUDINARY_*`, `KAP_SHOP_ORIGIN_TEMPLATE`, `LIVE_ORIGIN=https://kap.itrcpak.com`) with `MULTI_SHOP_ENABLED=false` and deploys Release B.
   5. Watch live shop cleanly for 2–3 days.
   6. Run `node scripts/registry-add-live.js`.
   7. Switch `MULTI_SHOP_ENABLED=true` in hPanel and verify live shop operation.
**Verify:**
- `Test-Path d:\projects\KAP-Software\docs\deploy-phase-4-release-b.md` → checklist covers instant rollback (`MULTI_SHOP_ENABLED=false` or live snapshot) and zero secret values.
**Stop and ask if:** Hostinger outbound IP is unknown before step 3.
- [x] Done (`P4-T21`: wrote staged 7-step Hostinger deployment guide at `KAP-Software/backend/docs/deploy-phase-4-release-b.md` covering `MULTI_SHOP_ENABLED=false` watch -> `registry-add-live.js` -> `MULTI_SHOP_ENABLED=true` and instant rollback with zero secret values)
