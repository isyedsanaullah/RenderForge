# Phase 2 — KAP Release A (+ Release A2 Security Fixes)

**Purpose:** Refactor `KAP-Software/backend` from a global singleton `mongoose.connect()` to per-request connection/model attachment (`req.db`, `req.models`) while still serving only the single live shop—enforcing a **default-deny Atlas guard (`KAP_ENV === 'production'`)**, zero schema/index changes, and zero error-code drift—followed by a small separate Release A2 for `isActive` enforcement and login rate limiting (never altering `admin@kap.com`).

**Entry conditions:**
- Phase 1 (`P1-T05`) is done and live UI redesign has run cleanly on Hostinger for 3 days.

**Exit gate (v4 §11):**
- All smoke-checklist flows and automated tests pass on `kap_copy`; default-deny Atlas guard verified; live indexes identical before and after Release A deploy; 1 week observation completes cleanly before Release A2 / Phase 4.

**Deploy notes:** Release A (`P2-T11`) and Release A2 (`P2-T12`) are **two separate deploys** by the user. Fresh Hostinger live snapshot required before each deploy; `KAP_ENV=production` MUST be set in Hostinger env before Release A starts.

---

### P2-T01 — Set up KAP backend test harness (Vitest + Supertest + mongodb-memory-server)
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P1-T05   **Size:** M
**Goal:** Establish an isolated automated test runner that boots Express without touching external databases.
**Steps:**
1. Install devDependencies `vitest`, `supertest`, and `mongodb-memory-server` in `backend/package.json` and add `"test": "vitest run"`.
2. Create `backend/tests/setup.js` that starts an in-memory MongoDB instance and sets `process.env.MONGO_URI`, `process.env.JWT_SECRET`, and `process.env.KAP_ENV = 'test'` **before** importing `app.js`.
3. Add a sanity test (`tests/health.test.js`) calling `GET /` via `supertest` and asserting `{ status: 'API running' }`.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → passes `health.test.js` without needing network or Docker.
**Stop and ask if:** `mongodb-memory-server` binary download fails on Windows or `app.js` throws at import time.
- [x] Done (`5e07d8c` — installed Vitest + Supertest + `mongodb-memory-server`, configured local `SystemBinary` fallback, `health.test.js` passing)

### P2-T02 — Refactor all 10 models to export schemas + add registerModels(conn)
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T01   **Size:** M
**Goal:** Decouple all 10 Mongoose models from the global default Mongoose instance so any connection can bind them safely.
**Steps:**
1. Update all 10 files in `backend/models/` (`AuditLog`, `Company`, `Customer`, `Notification`, `PaymentHistory`, `Product`, `Sale`, `Session`, `StockLog`, `User`) so each exports its named schema (e.g., `export const saleSchema = ...`) and `export default saleSchema` instead of `mongoose.model(...)`.
2. Create `backend/models/index.js` exporting `registerModels(conn)` which registers all 10 models using `conn.models.X || conn.model('X', xSchema)` with the exact existing model names (ensuring `populate()` refs always resolve).
3. Add `backend/tests/models.test.js` asserting that `Object.values(registerModels(conn)).map(m => m.collection.collectionName).sort()` matches the live collection list captured in `P0-T06` (`sales`, `stocklogs`, etc.).
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → `models.test.js` passes with exact collection name parity.
**Stop and ask if:** Any model file contains custom static/instance methods or hooks that depend on `mongoose.model(...)` directly.
- [x] Done (`e12a8be` — all 10 `models/*.model.js` export schemas; `models/index.js` exports `registerModels(conn)`; `models.test.js` verifies exact live collection names)

### P2-T03 — Create tenancy/connections.js with default-deny Atlas guard & bufferCommands disabled
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T02   **Size:** M
**Goal:** Implement cached per-shop `createConnection` management that fails loudly on leftover global calls and blocks any Atlas URI unless `KAP_ENV === 'production'`.
**Steps:**
1. Inspect `backend/config/db.js` and preserve any DNS override (`dns.setServers`) or connection options logic.
2. Create `backend/tenancy/connections.js`:
   - Call `mongoose.set('bufferCommands', false)` before any connection is created.
   - **Default-deny Atlas guard:** if `(shop.uri.includes('mongodb.net') || shop.uri.includes('mongodb+srv')) && process.env.KAP_ENV !== 'production'`, throw a fatal error (`Refusing Atlas URI because KAP_ENV is not 'production'`).
   - Maintain `cache = new Map()` keyed by `shop.slug`.
   - Use `mongoose.createConnection(shop.uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false })`.
   - Cache the `conn.asPromise().then(() => ({ conn, models: registerModels(conn) }))` promise and delete from `cache` on rejection.
3. Add unit tests verifying `mongodb.net` / `mongodb+srv` URIs are refused when `KAP_ENV` is unset, `'dev'`, or `'test'`, and permitted only when `KAP_ENV === 'production'`.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → connection manager + default-deny Atlas guard tests pass.
**Stop and ask if:** Existing `config/db.js` uses options incompatible with `mongoose.createConnection`.
- [x] Done (`0f116f5` — `tenancy/connections.js` disables `bufferCommands`, enforces `KAP_ENV === 'production'` default-deny Atlas guard with `autoIndex: false` / `autoCreate: false`, and passes `connections.test.js`)

### P2-T04 — Add attachShop middleware, guard seed.js, and remove global mongoose.connect()
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T03   **Size:** M
**Goal:** Attach `req.db`, `req.models`, and `req.shop` on every request, guard `seed.js` unconditionally against Atlas, and remove global `mongoose.connect()`.
**Steps:**
1. Create `backend/middlewares/shop.middleware.js` exporting `attachShop`: resolves `{ slug: 'kap', uri: process.env.MONGO_URI, isLive: true }`, calls `getShopDb(shop)`, sets `req.db = conn`, `req.models = models`, and `req.shop = { slug: 'kap', isLive: true }`. On connection error, return exact `500` JSON (`{ success: false, message: 'Database connection failed. Please try again.' }`).
2. In `backend/app.js`: remove top-level `connectDB()` (lines 30–32) and replace the DB-connect middleware (lines 79–88) with `attachShop`.
3. Update `backend/seed.js` to refuse `mongodb.net` / `mongodb+srv` URIs **unconditionally** (never seed Atlas) and use `mongoose.createConnection(process.env.MONGO_URI)` + `registerModels(conn)`.
4. Verify nothing imports `config/db.js` and delete `backend/config/db.js`.
**Verify:**
- `Select-String -Path d:\projects\KAP-Software\backend\*.js, d:\projects\KAP-Software\backend\*\*.js -Pattern 'config/db'` → zero matches; `seed.js` throws on `mongodb.net`; `npm test` passes.
**Stop and ask if:** Any script other than `seed.js` imports `config/db.js`.
- [x] Done (`6bb3096` — added `middlewares/shop.middleware.js`, updated `app.js` and `seed.js` with unconditional Atlas refusal, removed `config/db.js`, 6 tests pass)

### P2-T05 — Update auth.middleware.js and auth.controller.js to use req.models and req.db
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T04   **Size:** M
**Goal:** Remove global model imports and `mongoose.connection.readyState` checks from authentication.
**Steps:**
1. In `backend/middlewares/auth.middleware.js`: remove `User` and `Session` model imports and `mongoose` default import; use `req.models.User` and `req.models.Session`; replace `mongoose.connection.readyState !== 1` (line 51) with `req.db.readyState !== 1`. Preserve all error codes/messages (`UNAUTHORIZED`, `SESSION_EXPIRED`, `DATABASE_UNAVAILABLE`, `DATABASE_TIMEOUT`, `SESSION_REVOKED`, `FORBIDDEN`).
2. In `backend/controllers/auth.controller.js`: use `req.models` (`User`, `Session`, etc.) and replace `mongoose.connection.readyState !== 1` (line 84) with `req.db.readyState !== 1`. Keep all existing error codes/messages identical.
**Verify:**
- `Select-String -Path d:\projects\KAP-Software\backend\middlewares\auth.middleware.js, d:\projects\KAP-Software\backend\controllers\auth.controller.js -Pattern 'models/|mongoose\.connection'` → zero matches.
**Stop and ask if:** Error payloads or status codes in `auth.middleware.js` / `auth.controller.js` differ from expected client codes.
- [x] Done (`46e94e7` — updated `auth.middleware.js` and `auth.controller.js` to `req.models` and `req.db.readyState`, zero `models/` or `mongoose.connection` refs)

### P2-T06 — Refactor controller batch 1 (auth, session, employee, profile) + auditLogger
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T05   **Size:** M
**Goal:** Convert `session`, `employee`, `profile` controllers and `utils/auditLogger.js` to `req.models` / injected `models`.
**Steps:**
1. Update `utils/auditLogger.js` so its logging function accepts `models` (`const { AuditLog } = models`) as its first argument; grep the entire `backend/` folder for every caller of `auditLogger` and update them to pass `req.models`.
2. Update `controllers/session.controller.js`, `controllers/employee.controller.js`, and `controllers/profile.controller.js` to destructure `const { ... } = req.models` inside each handler and remove top-level `models/*` imports.
**Verify:**
- `Select-String -Path d:\projects\KAP-Software\backend\controllers\session.controller.js, d:\projects\KAP-Software\backend\controllers\employee.controller.js, d:\projects\KAP-Software\backend\controllers\profile.controller.js, d:\projects\KAP-Software\backend\utils\auditLogger.js -Pattern 'models/'` → zero matches.
**Stop and ask if:** Any helper function inside these files calls another module that expects global models.
- [x] Done (`988f11d` — refactored `utils/auditLogger.js` plus `session`, `employee`, and `profile` controllers to `req.models` / `models` parameter)

### P2-T07 — Refactor controller batch 2 (product, customer, sale, checkDue, notification)
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T06   **Size:** L
**Goal:** Convert core POS/inventory/ledger controllers and notification helpers to `req.models` / injected `models`.
**Steps:**
1. Update `controllers/notification.controller.js` so exported helpers (`createNotification`, `checkAndNotifyStock`, `generateSystemNotifications`) take `models` as their first parameter; grep and update every caller across `backend/`.
2. Refactor `controllers/product.controller.js`, `controllers/customer.controller.js`, `controllers/sale.controller.js`, and `controllers/checkDue.controller.js` to destructure models from `req.models` in every route handler and remove top-level `models/*` imports.
**Verify:**
- `Select-String -Path d:\projects\KAP-Software\backend\controllers\product.controller.js, d:\projects\KAP-Software\backend\controllers\customer.controller.js, d:\projects\KAP-Software\backend\controllers\sale.controller.js, d:\projects\KAP-Software\backend\controllers\checkDue.controller.js, d:\projects\KAP-Software\backend\controllers\notification.controller.js -Pattern 'models/'` → zero matches.
**Stop and ask if:** Any `checkDue` or notification helper runs outside a request context (e.g., via `setInterval`) without an explicit connection.
- [x] Done (`e2b13ef` — refactored `notification`, `checkDue`, `product`, `customer`, and `sale` controllers to `req.models` / `models`, zero `models/` refs)

### P2-T08 — Refactor controller batch 3 (analytics, sync, export, masterExport, invoice)
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T07   **Size:** L
**Goal:** Convert reporting, delta-sync, PDF invoice, and export controllers to `req.models`.
**Steps:**
1. Refactor `controllers/analytics.controller.js`, `controllers/sync.controller.js`, `controllers/export.controller.js`, `controllers/masterExport.controller.js`, and `controllers/invoice.controller.js` to destructure all models from `req.models` and remove top-level `models/*` imports.
2. Check `backend/utils/` (`masterPdfBuilder.js`, `excel.js`, etc.) and pass `models` or data objects as arguments if any utility imports models directly.
**Verify:**
- `Select-String -Path d:\projects\KAP-Software\backend\controllers\*.js, d:\projects\KAP-Software\backend\utils\*.js -Pattern 'models/'` → zero matches.
**Stop and ask if:** Any utility spawns background work or references `mongoose.connection`.
- [x] Done (`4186008` — refactored `analytics`, `sync`, `export`, `masterExport`, and `invoice` controllers to `req.models`, zero `models/` refs across all runtime folders)

### P2-T09 — Add static guard test banning global model imports & mongoose.connection
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T08   **Size:** S
**Goal:** Enforce structurally that no controller, middleware, route, or util can regress to global Mongoose models or `mongoose.connection`.
**Steps:**
1. Create `backend/tests/tenant-guard.test.js` that scans all `.js` files inside `controllers/`, `middlewares/`, `utils/`, and `routes/`.
2. Fail the test if any file imports `/models/` (outside `models/index.js`) or references `mongoose.connection`.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → `tenant-guard.test.js` passes with zero violations.
**Stop and ask if:** Any legitimate file in those folders needs a documented exception (there should be none).
- [x] Done (`7cc1675` — `tests/tenant-guard.test.js` passes across all runtime JS files in `controllers/`, `middlewares/`, `utils/`, `routes/`)

### P2-T10 — Write Release A integration tests
**Repo/folder:** `d:\projects\KAP-Software\backend`   **Depends on:** P2-T09   **Size:** M
**Goal:** Verify end-to-end API behavior through `req.db` and `req.models` on an isolated memory DB.
**Steps:**
1. Write `backend/tests/release-a.integration.test.js` covering:
   - Login (`POST /api/auth/login`) returning token + active session.
   - Product create & list (`POST /api/products`, `GET /api/products`).
   - Sale create with partial payment (`POST /api/sales`).
   - Customer payment receive (`POST /api/customers/receive-payment`).
   - Delta sync pull (`GET /api/sync/pull`).
2. Assert every response status and payload matches existing frontend expectations.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → all unit + guard + integration tests pass.
**Stop and ask if:** Any endpoint fails due to missing `populate` model registration or `req.models` destructuring typo.
- [x] Done (`2a9e270` — fixed `StockLog` destructuring in `createProduct`; `tests/release-a.integration.test.js` passes E2E flow; full `npm test` 5 files / 14 tests green)

### P2-T11 — Verify indexes, deploy Release A to Hostinger, and watch 1 week
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P2-T10   **Size:** M
**Goal:** Prove Release A makes zero index or behavioral changes on `kap_copy`, deploy safely to Hostinger with `KAP_ENV=production`, and confirm live indexes match P0 baseline.
**Steps:**
1. Dump `kap_copy` indexes before running the smoke test, run full `docs/smoke-checklist.md` against `kap_copy`, dump `kap_copy` indexes again and diff—must be identical.
2. Require user to download a fresh live backend snapshot from Hostinger (`D:\backups\kap\live-code-<YYYY-MM-DD>\`) for rollback before deploying.
3. Write `KAP-Software/docs/deploy-phase-2a.md` instructing the user to:
   - Add `KAP_ENV=production` in Hostinger hPanel env vars **before** starting the new code (if missing, the default-deny guard refuses Atlas and logs a clear error).
   - Deploy Release A (`backend` only) on Hostinger; restart; user verifies login with an existing staff account (the agent never logs in or alters `admin@kap.com`).
   - Rollback plan: restore the Hostinger live-code snapshot.
4. Immediately after user deploy, run a read-only `mongosh` index dump on live `kap_database` (reading `MONGO_URI` from `D:\secrets\kap\backend.live.env`) and diff against `RenderForge/docs/live-indexes-<date>.json`—must be identical.
5. Watch live logs and shop usage for 1 week before starting Release A2.
**Verify:**
- `Compare-Object` / diff on pre- vs post-deploy live index dumps shows zero differences; user confirms existing staff login works; 1 week passes without incident.
**Stop and ask if:** Any index differs, `KAP_ENV=production` was missed, or any live endpoint returns unexpected errors.
- [ ] Done *(Local pre-deploy verified: `kap_copy` boot with `KAP_ENV=dev` returned HTTP `200` on `/`, `/api/version`, `/api/profile/company/public` with `INDEX_DIFF_COUNT=0`; `backend/docs/deploy-phase-2a.md` committed — awaiting user Hostinger deploy + post-deploy live index diff & 1-week stability watch)*

### P2-T12 — Release A2: enforce isActive, login rate limiting, and string validation
**Repo/folder:** `d:\projects\KAP-Software`   **Depends on:** P2-T11   **Size:** M
**Goal:** Fix the disabled-user login bypass and harden `POST /api/auth/login` as its own small deploy, never altering `admin@kap.com`.
**Steps:**
1. Run read-only `db.users.countDocuments({ isActive: false })` on `kap_copy` and on live `kap_database` (using `D:\secrets\kap\backend.live.env`); show both counts to the user. **Stop and ask immediately if `admin@kap.com` has `isActive: false`**, and never modify `admin@kap.com`.
2. In `auth.controller.js` (`login`) and `middlewares/auth.middleware.js` (`protect`): check `if (req.user.isActive === false)` (or `user.isActive === false` at login) and return `403 { success: false, code: 'ACCOUNT_DISABLED', message: 'Your account has been disabled. Contact the shop admin.' }`.
3. Validate `typeof email === 'string' && typeof password === 'string'` at login, returning `400` otherwise.
4. Add `express-rate-limit` on `POST /api/auth/login` (10 requests per 15 min per `ip + email`).
5. Check `client/src/pages/Login.jsx` and `client/src/api/api.js` so `ACCOUNT_DISABLED` displays the server message clearly and does not trigger an infinite logout/redirect loop.
6. Add tests in `backend/tests/auth-hardening.test.js`, verify on `kap_copy`, check fresh live snapshot exists, and write `docs/deploy-phase-2a2.md` for user deploy.
**Verify:**
- `cd d:\projects\KAP-Software\backend; npm test` → disabled-user (`isActive: false`), non-string input (`400`), and rate-limit (`429`) tests pass; users without `isActive` field still log in.
**Stop and ask if:** Live `countDocuments({ isActive: false })` includes `admin@kap.com` or an active staff user.
- [ ] Done
