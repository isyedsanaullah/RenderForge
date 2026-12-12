# RenderForge Implementation Plan v4

Date: 12 December 2026. Replaces v3 (v2 and v3 are kept for history).

Scope: one super admin panel (`panel.renderforge.pk`) for **KAP** (live on Hostinger) and **PrintQ** (built and tested locally; hosting deferred until a server with PostgreSQL + Redis + persistent WebSockets is chosen), plus the public studio site `renderforge.pk`, hosted on **Hostinger shared/web hosting (Node.js 24)** and **Neon PostgreSQL**.

---

## 0. Review: v1 → v2 → v3 → v4

v2 established the safe core architecture (separate database per KAP shop, zero migration on live `kap_database`, typed product adapters, no impersonation/hard delete, PostgreSQL for control data), and v3 grounded that plan in the real repositories (initializing Git where none existed, pinning Node 24 LTS, fixing PrintQ's fail-open RLS, handling Workbox `403` offline sync drops, aligning KAP's Friday `sessionCutoff` JWTs, and adding desired-state `pushState` tracking). **v4 adapts the deployment topology to Hostinger shared Node.js 24 hosting + Neon PostgreSQL (removing VPS/Docker/Caddy from production and deferring PrintQ hosting), locks down separate Atlas account ownership and `admin@kap.com` protection, adds local `.env` safety swaps, and specifies full shop onboarding fields (Name, CNIC, Phone, Email, Company/Shop Name, Logo).**

### Changes from v3

| ID | Section | Summary of Change in v4 |
|---|---|---|
| **H1** | Header & §0 | Updated scope to v4 (12 Dec 2026): KAP live on Hostinger + Neon; PrintQ built/tested locally with hosting deferred. |
| **H2** | §1 | Added `admin@kap.com` immutability, zero live write tooling, local `.env` swap (`P0-T03b`), default-deny Atlas guard (`KAP_ENV=production`), Hostinger live-code download before every deploy, and noted `KAP-Software-backup-2026-12-09` is unverified. |
| **H3** | §2 | Updated architecture diagram to Hostinger Node.js 24 web apps + Neon PostgreSQL + separate Atlas accounts (removed VPS/Docker/Caddy). |
| **H4** | §3 | Placed `renderforge_control` on Neon, `kap_registry` on super admin's free Atlas account, each `kap_shop_<slug>` on its own separate Atlas account, and marked PrintQ local-only for now. |
| **H5** | §4 | Panel API serves `apps/panel` static bundle via `@fastify/static` (same origin); added `POST /api/uploads/logo`, `GET /api/shops/:id/cnic` (`*`), `POST /api/cron/auto-suspend`; made PrintQ adapter optional when env is unset; expanded `createShop` input with onboarding fields. |
| **H6** | §5 | Added `owner_cnic_enc`, `owner_cnic_last4`, `logo_url` on `shops`; stored `owner_phone` as `923XXXXXXXXX`; added CNIC encryption/masking/audit rules (`shop.cnic.viewed`). |
| **H7** | §6 | Panel→KAP calls use public HTTPS (`https://kapi.itrcpak.com/internal/panel/*`) with HMAC + replay + rate limit (removed Docker/Caddy/chrony); added `CRON_SECRET`, logo upload magic-byte/1MB rules, and CNIC Pino redaction. |
| **H8** | §7.1 | Changed Atlas guard to default-deny (`KAP_ENV === 'production'` required for `mongodb.net`); `seed.js` refuses Atlas unconditionally. |
| **H9** | §7.2–7.3 | Switched to separate Atlas account per shop, manual hPanel `<slug>.kap.renderforge.pk` subdomain steps, `KAP_SHOP_ORIGIN_TEMPLATE`, Hostinger outbound IP allow-listing, onboarding fields in `createShop`, and `403 PROTECTED_SHOP` on `reset-owner-password`. |
| **H10** | §7.4 | New shops' Cloudinary uploads go to super admin's `RF_CLOUDINARY_*` account (`kap-shops/<slug>/`); live `kap` keeps `CLOUDINARY_*` untouched. |
| **H11** | §8 | Marked PrintQ hosting deferred (later Railway/Render/Fly or VPS) while keeping all local DB/RLS/adapter build & test work. |
| **H12** | §9 | Added Shop Name, Owner Name, CNIC, Phone, Email, and Logo upload/preview to New Shop form; masked CNIC + TOTP Reveal button on Shop page; WhatsApp links use stored `owner_phone`; hid password reset on protected shops. |
| **H13** | §10 | Site runs as a Hostinger Node.js 24 app; confirmed GitHub `https://github.com/isyedsanaullah` and LinkedIn `#`. |
| **H14** | §11–14 | Updated P5 (local build, not blocking P7) and P7 (Hostinger + Neon go-live); rewrote §12 hosting/backups/cron/monitoring; updated §13 risks & §14 open questions (removing answered items). |

---

## 1. Rules for the live shop (Karachi Auto Parts)

1. No migration script, seed script, or write tooling ever targets `kap_database`. No new fields, no backfill, no index changes, no renames.
2. The live shop keeps using the same connection string in Hostinger's env (`MONGO_URI`).
3. The live owner's login (`admin@kap.com`) and password belong to the shop owner and must **never** be changed. The panel marks this shop **protected**: no auto-suspend, no password reset, and suspending requires typing its exact name.
4. The app connects with `autoIndex: false` and `autoCreate: false`. Never call `syncIndexes()`, because that can drop indexes.
5. `KAP-Software-backup-2026-12-09` is **unverified**. Before any deploy, download the actual code running on Hostinger (`D:\backups\kap\live-code-<date>\`), diff it, keep a snapshot of the live code as the rollback copy, take a `mongodump` restored into `kap_copy` with matching collection counts, and save a read-only index baseline (`docs/live-indexes-<date>.json`).
6. Development and testing use the local Docker copy (`kap_copy`), never the live database. Before running anything locally, swap `KAP-Software/backend/.env` to point to `kap_copy` (saving the original live `.env` outside all repos in `D:\secrets\kap\`).
7. **Default-deny Atlas guard:** `tenancy/connections.js` refuses any `mongodb.net` / `mongodb+srv` URI unless `process.env.KAP_ENV === 'production'`. Hostinger env must have `KAP_ENV=production` set before Release A starts.
8. Keep the same `JWT_SECRET`, domain (`kap.itrcpak.com`), API address (`kapi.itrcpak.com`), error codes/messages, and browser storage names (`kap_token`, `kap_user`, `kap_offline`).
9. Every repository (`KAP-Software`, `Printing-Software`, `Portfolio`, `RenderForge`) is initialized into private Git before any code change (marking the client baseline as unverified until matched against Hostinger).
10. Dev `CLOUDINARY_*` is cleared/overridden locally so dev uploads never touch the owner's live Cloudinary account.

Normal daily use still writes to `kap_database` as before. Because v4 changes code and not stored data, rollback means restoring the Hostinger live-code snapshot.

---

## 2. Architecture

```text
renderforge.pk                      panel.renderforge.pk
Hostinger Node.js 24 App            Hostinger Node.js 24 App
Next.js 16 + /api/contact           Fastify 5 Panel API + @fastify/static (apps/panel/dist)
(no database)                                    |
                                                 +--> renderforge_control (Neon PostgreSQL)
                                    signed HTTPS calls (HMAC-SHA256 + replay check)
                                                 |
                                                 v
                                        KAP API on Hostinger (kapi.itrcpak.com, Express)
                                          |--> kap_registry (super admin free Atlas account)
                                          |--> kap_database (live shop, owner Atlas, unchanged)
                                          |--> kap_shop_b   (shop B separate Atlas account)
                                          |--> kap_shop_c   (shop C separate Atlas account)

PrintQ (local build & tests only; hosting deferred until Postgres + Redis + WebSocket host chosen)
```

The panel never connects to a product's database. It calls the product's API over signed HTTPS.

---

## 3. Databases

| Database | Engine / Host | Holds | Who connects |
|---|---|---|---|
| `renderforge_control` | PostgreSQL (**Neon**) | admins, sessions, shop directory (with encrypted CNIC & logo), plans, payments, audit log | Panel API only (`rf_app`; migrations via `neondb_owner`) |
| `kap_registry` | MongoDB (super admin's free Atlas account) | origin/`tid` routing, encrypted shop URIs, status, limits, replay IDs | KAP API only |
| `kap_database` | MongoDB (live owner's Atlas account) | Karachi Auto Parts | KAP API only |
| `kap_shop_<slug>` | MongoDB (each shop's own separate Atlas account) | one shop | KAP API only |
| `printq` | PostgreSQL (local only for now; hosting deferred) | all print shops, separated by fail-closed RLS | PrintQ API (`printq_app` & `printq_admin`) |

**Why PostgreSQL on Neon for the super admin:** it holds money records. Unique invoice numbers, foreign keys, transactions, and point-in-time recovery are built in. Hostinger shared hosting has no PostgreSQL, so Neon hosts `renderforge_control` cleanly in the nearest region.

**Secrets:** each new KAP shop's connection string is stored once, encrypted (`v1:` AES-256-GCM), in `kap_registry`. The panel passes it on when creating the shop and never stores it.

---

## 4. API stack and structure

| Part | Choice |
|---|---|
| Runtime | **Node.js 24 LTS** (`.nvmrc` = `24`, supported on Hostinger web apps and matches local `v24.13.1`) |
| Framework | Fastify 5, latest patch (v6 is still alpha) |
| Language | TypeScript, strict mode |
| Validation | Zod |
| Database | Drizzle ORM (`postgres-js` with `prepare: false`, `ssl: 'require'` for Neon pooled URL) |
| Passwords and 2FA | Argon2id, TOTP (`otplib`) |
| Uploads & Static | `@fastify/multipart` (logo upload), `@fastify/static` (serves `apps/panel/dist` same-origin) |
| Logs | Pino, with secrets & CNIC redacted |

**Do not rewrite KAP in Fastify.** It serves a live shop on Hostinger. Change only what section 7 lists.

```text
RenderForge/                      npm workspaces
  assets/logo-src/                4 original brand JPEGs
  docs/                           ROADMAP.md, AGENT_RULES.md, LIVE_FACTS.md, signing-spec.md, tasks/
  infra/                          docker-compose.dev.yml (local dev Postgres only)
  apps/
    site/                         renderforge.pk (Next.js 16 on Hostinger Node.js 24)
    panel/                        panel UI (React 19 + Vite, built & served by apps/api)
    api/src/                      Panel API (Fastify 5 on Hostinger Node.js 24)
      server.ts  app.ts
      env.ts                      checked at boot with Zod, no default secrets
      plugins/                    headers, rate-limit, session, origin-check, static, multipart, errors
      modules/
        auth/                     routes.ts  service.ts  repo.ts  schema.ts
        shops/  plans/  billing/  audit/  uploads/  cron/
      products/
        types.ts                  shared interface
        http.ts                   signed fetch client (8s timeout)
        fake.ts                   in-memory adapter for unit/gate tests
        kap.ts                    always registered when PRODUCT_KAP_URL is set
        printq.ts                 registered only when PRODUCT_PRINTQ_URL is configured
        index.ts                  the product list
      lib/                        sign.ts  crypto.ts  cloudinary.ts
  packages/db/                    Drizzle schema, migrations, role grants, seed
```

Layers: **route** (validate, check login) calls **service** (business rules) calls **repo** (queries).

```ts
// products/types.ts
export interface CreateShopInput {
  panelShopId: string;
  slug: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;   // normalized 923XXXXXXXXX
  logoUrl: string;
  mongoUri?: string;    // KAP only; never logged or stored by panel
  planSlug: string;
  limits: Record<string, number>;
  status: 'active' | 'pending';
  paidUntil: string | null;
}

export interface ProductAdapter {
  health(): Promise<{ ok: boolean; latencyMs: number }>;
  listShops(): Promise<ShopSnapshot[]>;
  getShop(externalId: string): Promise<ShopLiveStats>;
  createShop(input: CreateShopInput, ctx: Ctx): Promise<{ externalId: string; loginUrl: string; temporaryPassword: string }>;
  pushState(externalId: string, state: DesiredShopState, ctx: Ctx): Promise<void>;
  resetOwnerPassword(externalId: string, ctx: Ctx): Promise<{ temporaryPassword: string }>;
}
```

When `PRODUCT_PRINTQ_URL` is unset, PrintQ is omitted from active adapters: the dashboard displays `"Not connected"` and the PrintQ Agents screen displays a friendly `"PrintQ is not connected yet"` notice.

### Panel API

```text
POST  /api/auth/login | /api/auth/totp | /api/auth/reauth | /api/auth/logout | /api/auth/logout-all
GET   /api/auth/me
GET   /api/dashboard
POST  /api/uploads/logo                           (admin auth, multipart <= 1 MB, no fresh TOTP needed)
GET   /api/shops                                  POST /api/shops *
GET   /api/shops/:id                              GET  /api/shops/:id/live
GET   /api/shops/:id/cnic *                       (reveals full CNIC + writes shop.cnic.viewed)
POST  /api/shops/:id/retry *                      POST /api/shops/sync
PATCH /api/shops/:id/status *                     PATCH /api/shops/:id/plan
POST  /api/shops/:id/reset-owner-password *
GET   /api/plans       POST /api/plans            PATCH /api/plans/:id
GET   /api/payments    GET  /api/payments/:id     POST /api/payments *       POST /api/payments/:id/void *
GET   /api/audit       GET  /api/health
GET   /api/printq/agents
POST  /api/cron/auto-suspend                      (X-Cron-Secret header, exempt from Origin check, 404 if unset)
```

`*` needs a 2FA code entered within the last 5 minutes (via login or `POST /api/auth/reauth`).

### Product internal API (same shape in KAP and PrintQ)

```text
GET   /internal/panel/health
GET   /internal/panel/shops
GET   /internal/panel/shops/:id
POST  /internal/panel/shops
PUT   /internal/panel/shops/:id/state
POST  /internal/panel/shops/:id/reset-owner-password
```

- `GET /internal/panel/shops/:id` returns `{ usersCount, catalogOrOrdersCount, salesLast30Days, lastActivityAt }`.
- `PUT /internal/panel/shops/:id/state` accepts `{ status, statusReason, planSlug, limits, paidUntil }`.
- `POST /internal/panel/shops/:id/reset-owner-password` returns `403 PROTECTED_SHOP` when `protected: true`.
- PrintQ additionally exposes `GET /internal/panel/agents`.

---

## 5. Super admin schema

```sql
create table admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  totp_secret_enc text,
  totp_last_step bigint,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table admin_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references admin_users(id),
  code_hash text not null,
  used_at timestamptz
);

create table admin_sessions (
  token_hash text primary key,
  admin_id uuid not null references admin_users(id),
  totp_verified_at timestamptz,
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  ip inet,
  user_agent text
);

create table plans (
  id uuid primary key default gen_random_uuid(),
  product text not null,
  slug text not null,
  name text not null,
  price_paisa bigint not null check (price_paisa >= 0),
  billing_cycle text not null check (billing_cycle in ('monthly','yearly')),
  limits jsonb not null default '{}',
  is_active boolean not null default true,
  unique (product, slug)
);

create table shops (
  id uuid primary key default gen_random_uuid(),
  product text not null,
  external_id text,
  slug text not null,
  name text not null,                 -- Company / Shop Name
  owner_name text,                    -- Owner Full Name
  owner_cnic_enc text,                -- v1: AES-256-GCM encrypted XXXXX-XXXXXXX-X; never sent to products
  owner_cnic_last4 text,              -- last 4 chars (e.g. "-7-1" or last 4 digits) for masked display *****-*******-X
  owner_phone text,                   -- normalized 923XXXXXXXXX for WhatsApp links
  owner_email text not null,          -- owner login email in the product
  logo_url text,                      -- uploaded to RF_CLOUDINARY_* renderforge/shop-logos/
  status text not null check (status in
    ('provisioning','pending','trial','active','suspended','archived')),
  status_reason text,
  plan_id uuid references plans(id),
  trial_ends_at date,
  paid_until date,
  is_protected boolean not null default false,
  sync_state text not null default 'ok' check (sync_state in ('ok','pending','error')),
  last_sync_error text,
  last_synced_at timestamptz,
  db_label text,                      -- note such as which Atlas account owns backups, never the URI
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product, slug),
  unique (product, external_id)
);

create index shops_status_idx on shops (status);

create sequence invoice_seq;

create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,    -- RF-<YYYY>-<nextval padded to 5>
  shop_id uuid not null references shops(id),
  amount_paisa bigint not null check (amount_paisa > 0),
  method text not null check (method in
    ('cash','jazzcash','easypaisa','bank','raast','other')),
  reference text,
  period_from date not null,
  period_to date not null check (period_to > period_from),
  notes text,
  recorded_by uuid not null references admin_users(id),
  voided_at timestamptz,
  void_reason text,
  voided_by uuid references admin_users(id),
  created_at timestamptz not null default now()
);

create unique index payments_reference_uniq
  on payments (method, reference) where voided_at is null;
create index payments_shop_created_idx on payments (shop_id, created_at desc);

create table audit_logs (
  id bigserial primary key,
  actor text not null default 'admin' check (actor in ('admin','system')),
  admin_id uuid references admin_users(id),
  action text not null,
  shop_id uuid references shops(id),
  details jsonb,
  ip inet,
  request_id uuid,
  created_at timestamptz not null default now()
);

create index audit_logs_created_idx on audit_logs (created_at desc);
create index audit_logs_shop_idx on audit_logs (shop_id);
```

- **Role privileges:** `rf_app` gets `SELECT, INSERT, UPDATE, DELETE` on operational tables, `USAGE` on `invoice_seq`, and **only `INSERT` and `SELECT`** on `audit_logs`. Migrations run as `neondb_owner` (or `rf_migrator` in local Docker).
- **Onboarding validation & privacy rules:**
  - **Required in `POST /api/shops` create form:** `companyName` (`name`), `ownerName`, `cnic`, `ownerPhone`, `ownerEmail`, `logoUrl`. Columns allow `NULL` in DB so pre-existing synced shops (like live `kap`) can sync cleanly without onboarding fields.
  - **Sync protection:** `POST /api/shops/sync` never overwrites onboarding fields that are already populated in `shops`, and never pushes onboarding fields back into a `protected` shop.
  - **CNIC:** Accepts `^\d{5}-\d{7}-\d$` or 13 plain digits (normalized to `XXXXX-XXXXXXX-X`), stored **only** encrypted (`owner_cnic_enc` using `RF_ENC_KEY`) plus `owner_cnic_last4`. List/detail responses return masked `*****-*******-X`. Revealing the full CNIC uses `GET /api/shops/:id/cnic` (`requireFreshTotp`) and logs `shop.cnic.viewed`. CNIC is **never** sent to products.
  - **Phone:** Accepts `03XXXXXXXXX`, `+923XXXXXXXXX`, or `923XXXXXXXXX`; stored normalized as `923XXXXXXXXX`.
  - **Logo:** Uploaded first via `POST /api/uploads/logo` (`@fastify/multipart`, max `1 MB`, PNG/JPEG/WebP verified by magic bytes, admin auth required without fresh TOTP) to the super admin's RenderForge Cloudinary (`RF_CLOUDINARY_*`) under `renderforge/shop-logos/`.

### Status mapping & billing rules

- **Status mapping (panel → product):** `provisioning` is panel-only; `trial` is sent as `active`; `pending`, `active`, `suspended`, `archived` pass through. Products block anything not `active`.
- **`paid_until`:** `MAX(period_to)` across non-voided `payments`, else `trial_ends_at`.
- **Default payment period:** `from = max(paid_until + 1 day, today_PKT)`; `to = from + 1 month (or 1 year) - 1 day` (`Asia/Karachi` `date`).
- **Voiding:** Requires `void_reason` and recalculates `paid_until` in the same transaction.
- **Desired-state push:** After status, plan, or payment changes, call `pushState` (`sync_state = 'ok'` or `'error'` + `last_sync_error` + Retry button).
- **Auto-suspend:** **OFF by default.** Triggered via `POST /api/cron/auto-suspend` (called daily `09:00 PKT` by hPanel cron when `CRON_SECRET` and `AUTO_SUSPEND_AFTER_DAYS` are set), skips `is_protected = true`, logs `actor = 'system'`.

---

## 6. Security

### Three kinds of login, kept apart

| Who | Signs in at | Account stored in | Proof on each request | What stops crossover |
|---|---|---|---|---|
| Super admin | `panel.renderforge.pk` | `renderforge_control` (Neon) | Host-only cookie `__Host-rf_session` after 2FA | Own table, domain, and cookie |
| KAP shop staff | Shop's domain (`kap.itrcpak.com` or `<slug>.kap.renderforge.pk`) | That shop's Atlas DB | KAP JWT with `tid` | `tid` + `Origin` pick the DB, session checked there |
| PrintQ shop staff | PrintQ `/panel` *(local for now)* | `printq` | PrintQ JWT | `shop_id` + fail-closed RLS |

### Admin login & panel hardening

- First admin created via CLI `scripts/create-admin.ts` (password ≥ 14 chars, Argon2id `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`, encrypted TOTP `v1:`, 10 hashed single-use recovery codes).
- Server-side sessions in Postgres (`30m` idle, `12h` max, `last_seen_at` throttled to 60s), new 32-byte random token issued after 2FA, `__Host-rf_session` (`HttpOnly; Secure; SameSite=Strict; Path=/`).
- `Origin` check on all non-GET requests (exempting ONLY `POST /api/cron/auto-suspend`, which verifies `X-Cron-Secret` via constant-time compare and returns `404` if `CRON_SECRET` is unset).
- Progressive login slowdown up to `10s` per `ip + email` + IP rate limit (`20 / 15m`), `@fastify/helmet` strict CSP, `64 KB` JSON body limit (upload route uses scoped `1 MB` multipart limit), strict `trustProxy` verified on Hostinger.
- Pino logs redact `req.headers.cookie`, `req.headers.authorization`, `*.mongoUri`, `*.password`, `*.code`, `*.cnic`, `*.ownerCnic`.

### Panel to product calls (public HTTPS)

Because Panel and KAP API run as separate Hostinger Node apps, calls go over public HTTPS (`https://kapi.itrcpak.com/internal/panel/*`) protected by:
- Headers: `X-RF-Timestamp` (Hostinger keeps system clock synced via NTP; `±60s` window), `X-RF-Request-Id`, `X-RF-Actor`, `X-RF-Signature`.
- Canonical string in `docs/signing-spec.md`:
  `timestamp \n requestId \n actor \n METHOD \n pathWithQuery \n sha256(rawBody)`
- Products accept `PANEL_SECRET` and `PANEL_SECRET_PREVIOUS` for zero-downtime key rotation.
- Replay stores (`kap_registry.panelrequests` 600s TTL; PrintQ `panel_request_ids` pruning >10m) return `409 REPLAY`.
- Dedicated rate limit on `/internal/panel/*` in addition to HMAC verification.

---

## 7. KAP: one database per shop

### 7.1 Release A: refactor only, still one shop

Real facts: 10 model files export `mongoose.model(...)`; 17 files import `models/*`; `readyState` checked in `auth.controller.js:84` and `auth.middleware.js:51`; `app.js` lines 30–32 & 79–88; zero `startSession()` transactions; error codes/messages must stay identical.

- Models export named + default schemas; `models/index.js` (`registerModels(conn)`) binds all 10 models per connection; test verifies collection names match live baseline.
- `tenancy/connections.js`:
  - `mongoose.set('bufferCommands', false)`.
  - **Default-deny Atlas guard:** if `uri` contains `mongodb.net` or `mongodb+srv` AND `process.env.KAP_ENV !== 'production'`, throw immediately.
  - `seed.js` refuses any `mongodb.net` / `mongodb+srv` URI unconditionally.
  - `autoIndex: false`, `autoCreate: false`, `maxPoolSize: 10`, `serverSelectionTimeoutMS: 10000`.
- `attachShop` sets `req.db`, `req.models`, `req.shop = { slug: 'kap', isLive: true }`; static guard test bans `/models/` imports and `mongoose.connection` across controllers/middlewares/utils/routes.
- Ship Release A alone (adding `KAP_ENV=production` in hPanel **before** restarting), verify live indexes unchanged, watch 1 week, then ship **Release A2** (`isActive === false` check, login rate limit, string checks; never touch `admin@kap.com`).

### 7.2 Release B: registry, more shops, panel control

- `kap_registry` lives in the **super admin's own free Atlas account** (`KAP_REGISTRY_URI`).
- Registry entry for live `kap` (`protected: true`, `uriEnv: 'MONGO_URI'`, `origins: ['https://kap.itrcpak.com', 'http://kap.itrcpak.com']`).
- `MULTI_SHOP_ENABLED` flag deployed `false` first, then `registry-add-live.js`, then switched `true`.
- 5 resolution rules (`tid`, `Origin`, mismatch → `403 SHOP_MISMATCH`, no-`tid` fallback → live until first Friday 12:00 PM PKT ≥ 7 days after flag-on, unknown Origin → `404 SHOP_NOT_FOUND` unless `LIVE_ORIGIN`).
- Non-`active` shops return `403 SHOP_SUSPENDED` on every request except `/api/version`. If `kap_registry` is unreachable, live `kap` still works from `MONGO_URI`.

### 7.3 Adding a shop (Separate Atlas Account + hPanel Subdomain)

1. A **completely separate Atlas account** is created for the shop (either by the shop owner or on their behalf), with a cluster, a `readWrite` DB user on only that shop's DB, and the **Hostinger outbound IP** on its Atlas IP allow-list.
2. In hPanel, create subdomain `<slug>.kap.renderforge.pk` (fallback `<slug>.renderforge.pk` with reserved slugs `www, panel, api, kap, printq, mail, admin` if hPanel refuses nested subdomains), pointed at the generic KAP client build folder with SSL enabled. Origin template in KAP env: `KAP_SHOP_ORIGIN_TEMPLATE=https://{slug}.kap.renderforge.pk`.
3. In `panel.renderforge.pk`, fill Company/Shop Name, Owner Name, CNIC, Phone, Email, Logo (uploaded to `RF_CLOUDINARY_*`), slug, plan, trial/active, and password-masked Mongo URI.
4. `POST /internal/panel/shops` accepts `{ panelShopId, slug, companyName, ownerName, ownerEmail, ownerPhone, logoUrl, mongoUri, planSlug, limits, status, paidUntil }`:
   - Refuses URI matching live host + database; refuses non-empty DB unless `_rf_meta.panelShopId` matches.
   - Creates indexes (`Model.createIndexes()`), stores `companyName`, `ownerName`, `ownerEmail`, `ownerPhone`, `logoUrl` on `Company`, creates owner `admin` user with 16-char temp password, encrypts URI (`v1:` with `KAP_REGISTRY_KEY`), saves `kap_registry` entry with origin from `KAP_SHOP_ORIGIN_TEMPLATE`.
5. `PUT /internal/panel/shops/:slug/state` on a `protected` shop updates **only** `kap_registry` (never writes to `kap_database`). `POST .../reset-owner-password` refuses protected shops with `403 PROTECTED_SHOP`.

### 7.4 Fixes & Cloudinary Ownership

- **Cloudinary isolation:** Live KAP's `CLOUDINARY_*` account belongs to the KAP owner. KAP backend gets optional `RF_CLOUDINARY_CLOUD_NAME`, `RF_CLOUDINARY_API_KEY`, `RF_CLOUDINARY_API_SECRET`. All non-live shops upload into `kap-shops/<slug>/` on `RF_CLOUDINARY_*`; live `kap` keeps `CLOUDINARY_*` and its folders untouched.
- Plan limits (`maxEmployees`, `maxProducts`), per-shop `Company.settings.categories`, and conditional `DEFAULT_COMPANY` / logo fallbacks (live `kap` only).

### 7.5 KAP client

- Two builds: `VITE_BRAND=kap` (live Hostinger `kap.itrcpak.com`) and `VITE_BRAND=generic` (`*.kap.renderforge.pk`).
- Keep `kap_offline` and local storage keys; unify `VITE_API_URL`; Workbox custom `onSync` in `sw.js` retains offline mutations on `403 SHOP_SUSPENDED` (plus `usePWASync` check); Vite `allowedHosts: ['.localhost']` for `*.localhost:5173`.
- Never open a `npm run build` production client locally (it reads `.env.production` pointing at live `kapi.itrcpak.com`); local previews always pass `VITE_API_URL=http://localhost:5000/api` or `--mode development`.

---

## 8. PrintQ (Local Build & Tests; Hosting Deferred)

Keep one database (`printq`) with `shop_id` and fail-closed RLS. **Hosting is deferred** until a host supporting PostgreSQL, Redis, persistent workers, and inbound WebSockets (e.g., Railway, Render, Fly.io, or a VPS) is chosen later—shared Hostinger hosting cannot run it.

Build and test locally in Phase 5:
1. Demo-only data confirmed (`Peshawar Laser Print` needs no import).
2. `PostgresStore` via Drizzle + `withTenant()`, forbidding `USE_LOCAL_STORE=true` in production.
3. `0002_rls_fail_closed.sql`: `nullif(current_setting('app.shop_id', true), '')::uuid` + `FORCE ROW LEVEL SECURITY` on all 17 tables + 3 roles (`printq_owner`, `printq_app`, `printq_admin`).
4. Enforce suspension on login, `requireShopAuth`, public QR, and Socket.IO (`disconnectSockets(true)`).
5. Enforce `maxStaff`/`maxPrinters` (`shops.limits` before `plans`) and fix `register` subscription creation.
6. Add `/internal/panel/*` Fastify plugin (`0003_panel.sql`, `external_panel_id`, `panel_request_ids`, `/agents`) and `printq.ts` adapter (active only when `PRODUCT_PRINTQ_URL` is configured).
7. Disable legacy `/admin` via `ENABLE_LEGACY_ADMIN=false`.

---

## 9. Panel screens (`panel.renderforge.pk`)

1. **Login & 2FA:** Password + TOTP / recovery code; fresh TOTP re-auth modal (`5m` window).
2. **Dashboard:** Shops by product/status (`PrintQ` shows `"Not connected"` when unconfigured), PKR collected this month, expiring in ≤ 7 days, overdue, sync-error alerts, KAP health badge.
3. **Shops:** Filterable list with `sync_state` Retry badge + Sync button; **New Shop form** (Company/Shop Name, Owner Name, CNIC, Phone, Email, Logo upload with preview, slug/subdomain preview, plan, trial/active, plus password-masked Mongo URI for KAP); one-time Temp Password + WhatsApp Welcome modal; **Shop Detail** showing logo, **masked CNIC with TOTP Reveal button**, live counts, status change (typed name confirm for protected), plan, payments, and password reset (hidden for protected shops).
4. **Plans & Billing:** Plans CRUD/deactivate; Record & Void Payment modals; printable `/receipts/:id` showing RenderForge light logo + shop name/logo + owner phone; WhatsApp reminder button using stored `923XXXXXXXXX` phone.
5. **PrintQ Agents:** Shows fleet table when PrintQ is configured, or `"PrintQ not connected"` notice otherwise.
6. **Audit Log:** Cursor-paginated, filterable (`shop.cnic.viewed`, `payment.recorded`, `actor = 'system'`, etc.).

---

## 10. Public site (`renderforge.pk`)

Next.js 16 (`apps/site`) deployed as a **Hostinger Node.js 24 web app** (no database, no admin link):
- Brand tokens (`#CF0E21`, `#050507`, `#0E0E12`, Space Grotesk, Inter, JetBrains Mono) + traced SVG icons.
- `content/site.ts`: Sanaullah (`syyedsanaullah@gmail.com`, `+92 313 5013303`, WhatsApp), GitHub `https://github.com/isyedsanaullah`, LinkedIn `#`, services, skills, flagship products, 8 project case studies.
- Static-generated pages (`/`, `/products/[slug]`, `/projects`, `/projects/[slug]`, `/contact`) + `POST /api/contact` (Zod, honeypot, 5/hr/IP, Nodemailer SMTP) + SEO (`sitemap.ts`, `robots.ts`, JSON-LD, `opengraph-image.tsx`).

---

## 11. Phases

Full checklists in [`docs/ROADMAP.md`](./docs/ROADMAP.md) and [`docs/tasks/`](./docs/tasks/):

| Phase | Work | Done when | Task File |
|---|---|---|---|
| **0** | Hostinger live download & diff, Git init, local `.env` swap, backup & `kap_copy` restore | Counts match; live `.env` safe outside repo; dev runs on `kap_copy` | [phase-0-safety-net.md](./docs/tasks/phase-0-safety-net.md) |
| **1** | Release KAP UI redesign alone | Smoke + PWA upgrade pass on `kap_copy`; live snapshot + deploy clean 3d | [phase-1-kap-ui-release.md](./docs/tasks/phase-1-kap-ui-release.md) |
| **2** | KAP Release A (+ A2 security fixes) | Default-deny guard + Release A pass; live indexes match P0 baseline | [phase-2-kap-release-a.md](./docs/tasks/phase-2-kap-release-a.md) |
| **3** | RenderForge monorepo, Neon-compatible DB schema, Panel API, 2FA, UI shell | 2FA/Origin/audit gate tests pass on `renderforge_test` | [phase-3-panel-foundation.md](./docs/tasks/phase-3-panel-foundation.md) |
| **4** | KAP Release B + panel shops, CNIC/logo onboarding, plans & billing | Multi-shop, CNIC encryption, logo limits, Workbox 403 sync, billing gate pass | [phase-4-kap-multishop-and-billing.md](./docs/tasks/phase-4-kap-multishop-and-billing.md) |
| **5** | PrintQ PostgreSQL, fail-closed RLS & adapter *(local only, non-blocking)* | RLS, suspension & internal panel tests pass locally | [phase-5-printq.md](./docs/tasks/phase-5-printq.md) |
| **6** | Public site (`renderforge.pk`) & SVG pipeline *(parallel after P3-T01)* | Lighthouse ≥ 90; `/api/contact` tested; Hostinger deploy spec ready | [phase-6-site-and-brand.md](./docs/tasks/phase-6-site-and-brand.md) |
| **7** | Hostinger + Neon go-live, first shop onboarding, PC backups & monitors | `renderforge.pk`, `panel.renderforge.pk`, live KAP & shop B verified | [phase-7-infra-cutover.md](./docs/tasks/phase-7-infra-cutover.md) |

---

## 12. Hosting & Operations (Hostinger + Neon)

| Component | Hosting & Configuration |
|---|---|
| `renderforge.pk` | Hostinger Node.js 24 app (Next.js 16), including `POST /api/contact`. |
| `panel.renderforge.pk` | **One** Hostinger Node.js 24 app: Fastify 5 Panel API serves `apps/panel/dist` via `@fastify/static` with SPA fallback so cookie (`__Host-rf_session`) and `Origin` check stay strictly same-origin. Log `req.ip` / `x-forwarded-for` once on Hostinger to set `TRUST_PROXY` accurately. |
| `renderforge_control` | **Neon PostgreSQL** in the region closest to Hostinger server. Pooled URL (`prepare: false`, `ssl: 'require'`) for `rf_app`; direct URL (`neondb_owner`) for migrations run from dev PC. |
| `kap_registry` | Super admin's own free MongoDB Atlas account, allowing Hostinger's outbound IP. |
| KAP API & live client | Stays on existing Hostinger Node app (`kapi.itrcpak.com`) + `kap.itrcpak.com` (`VITE_BRAND=kap`). |
| New KAP shops | One hPanel subdomain per shop (`<slug>.kap.renderforge.pk`; fallback `<slug>.renderforge.pk` with reserved slugs if nested subdomains are unsupported) pointed at shared `VITE_BRAND=generic` dist folder + free SSL. Origin template set via `KAP_SHOP_ORIGIN_TEMPLATE`. |
| Atlas IP allow-lists | Verify Hostinger's outbound IP in hPanel (or `curl ifconfig.me` via SSH). Every new shop's Atlas account + `kap_registry` must allow it. (If Hostinger outbound IP rotates, Stop-and-ask before considering `0.0.0.0/0` + strong credentials.) |
| Scheduled jobs | **hPanel Cron Job** daily `09:00 PKT`: `curl -sS -X POST -H "X-Cron-Secret: ..." https://panel.renderforge.pk/api/cron/auto-suspend` (used only when `AUTO_SUSPEND_AFTER_DAYS` is enabled). |
| Backups | Neon PITR + weekly Windows Task Scheduler script on PC running `pg_dump` (Neon) and read-only `mongodump` (`kap_database` + `kap_registry`), encrypted with `age` and synced off-PC (cloud drive). New shops' Atlas backups belong to each shop's Atlas account owner (noted in `db_label`/`notes`). |
| Monitoring | UptimeRobot checks on `https://renderforge.pk`, `https://panel.renderforge.pk/api/health`, and `https://kapi.itrcpak.com/`. |

---

## 13. Main risks

| Risk | Protection |
|---|---|
| Local `.env` pointing to live Atlas | `P0-T03b` moves live `.env` to `D:\secrets\kap\`, `AGENT_RULES` checks `backend/.env` before running, `tenancy/connections.js` blocks `mongodb.net` unless `KAP_ENV=production` |
| Backup folder doesn't match production | `P0-T02` downloads actual live code from Hostinger first and diffs before creating `live-baseline` |
| Live KAP owner account or data altered | `admin@kap.com` never touched, `protected: true` blocks `reset-owner-password` (`403 PROTECTED_SHOP`) and blocks writes to `kap_database` |
| Hostinger outbound IP changes or rotates | Verified in `P7-T01`; documented in `LIVE_FACTS.md` before provisioning shops |
| Node app sleep / cold start on Hostinger | Accepted behavior on shared hosting; 8s–15s HTTP timeout tolerates wake-up; PrintQ WebSockets deferred |
| Cloudinary account ownership mixing | Live `kap` stays on owner's `CLOUDINARY_*`; new shops & panel logos use super admin's `RF_CLOUDINARY_*` |
| CNIC personal data exposure | Validated, stored only AES-256-GCM encrypted (`v1:`), masked in UI, full reveal gated by fresh TOTP + `shop.cnic.viewed` audit, redacted from Pino logs, never sent to products |
| Cross-shop leak or Workbox 403 drop | Separate Atlas accounts per shop, `tid` + `Origin` cross-check, custom `sw.js` `onSync` keeping queued entries on `403` |
| PrintQ RLS failing open (later) | `0002_rls_fail_closed.sql` + `FORCE ROW LEVEL SECURITY` + separate `printq_app` / `printq_admin` roles |

---

## 14. To confirm

1. **What Atlas tier hosts the live `kap_database` cluster?**
2. **What is your Hostinger plan name and server location?** *(Determines the closest Neon PostgreSQL region.)*
3. **Is SSH access available on your Hostinger plan?**
4. **Does hPanel allow nested subdomains like `<slug>.kap.renderforge.pk`?** *(If not, fallback is `<slug>.renderforge.pk` with reserved slugs.)*
5. **Who will create each new shop's separate Atlas account—the shop owner or you on their behalf?**
6. **Is `renderforge.pk` DNS managed at Hostinger?**
7. **Confirm you have (or will create) a separate RenderForge Cloudinary account (`RF_CLOUDINARY_*`) for shop logos and new shop uploads.**

---

## Sources

- Node.js release schedule (v24 LTS): https://nodejs.org/en/about/releases/
- Fastify support policy: https://tuxcare.com/blog/fastify-eol/
- Hostinger Node.js Web Apps support: https://support.hostinger.com/en/articles/10255586-how-to-host-node-js-applications-at-hostinger
- Neon PostgreSQL documentation: https://neon.tech/docs/introduction
- MongoDB Atlas backup & restore: https://www.mongodb.com/docs/atlas/backup-restore-cluster.md
