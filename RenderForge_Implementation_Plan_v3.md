> Superseded by v4 ([RenderForge_Implementation_Plan_v4.md](./RenderForge_Implementation_Plan_v4.md)).

# RenderForge Implementation Plan v3

Date: 12 December 2026. Replaces v2 (v2 is kept for history).

Scope: one super admin panel (`panel.renderforge.pk`) for **KAP** and **PrintQ** (structured cleanly so future multi-tenant products can be added via one adapter file), plus the public studio site `renderforge.pk`.

---

## 0. Review: v1 → v2 → v3

v2 is stronger, simpler, and safer than v1, and stays the architectural base. This revision keeps all of v2's core decisions:
- **One database per KAP shop** with zero schema changes or data migration on the live `kap_database`.
- **Separate public site (`apps/site`), panel UI (`apps/panel`), and Fastify panel API (`apps/api`)** instead of one coupled app.
- **Two typed product adapter files in code** (`kap.ts`, `printq.ts`) instead of a generic dynamic plugin registry and schema-driven extension UI.
- **No impersonation and no hard delete of shop data** from the panel; the live Karachi Auto Parts shop is marked **protected**.
- **PostgreSQL** (`renderforge_control`) for the super admin control plane, money records, invoices, and append-only audit logs.

From v1, v3 restores three high-value details:
- **Exact brand design tokens and typography** derived from the 4 RenderForge logos (`#CF0E21`, `#050507`, `#0E0E12`, Space Grotesk, Inter, JetBrains Mono).
- **Detailed, verifiable done-checks per phase** (broken out into 8 granular task files in `docs/tasks/`).
- **Protection against panel-to-product state drift**, implemented cleanly as a synchronous **desired-state push** tracked via `sync_state` / `last_sync_error` and a manual Retry button (instead of v1's background outbox).

### Facts Verified in the Real Repositories (v2 Corrections)

Inspecting `KAP-Software`, `Printing-Software`, `Portfolio`, and `RenderForge` uncovered concrete code realities that v2 missed or assumed incorrectly:

1. **None of the repos are under Git:** `KAP-Software`, `Printing-Software`, `Portfolio`, and `RenderForge` all lack `.git`. v2's "`ui-redesign` branch" does not exist—the redesign is the current `KAP-Software` directory, and `KAP-Software-backup-2026-12-09` is the pre-redesign snapshot.
2. **KAP has no refresh tokens:** Every JWT ends at the next **Friday 12:00 PM Asia/Karachi** (`sessionCutoff` in `backend/utils/jwt.js`, with a `7d` JWT ceiling). Therefore, the temporary "token without `tid`" fallback can be safely removed on the first Friday noon that is at least 7 days after `MULTI_SHOP_ENABLED=true`.
3. **KAP uses no MongoDB transactions:** There are zero calls to `startSession()` or `withTransaction()` anywhere in `KAP-Software/backend`. Replacing `mongoose.startSession()` is not needed for Release A, though passing `req.db.startSession()` remains the rule for any future transactional code.
4. **Exact KAP Release A code surface:**
   - All 10 model files end with `export default mongoose.model(...)`.
   - Exactly **17 files** import models: the 14 controllers, `middlewares/auth.middleware.js`, `utils/auditLogger.js`, and `seed.js`.
   - `mongoose.connection.readyState` is checked in `controllers/auth.controller.js:84` and `middlewares/auth.middleware.js:51`.
   - `app.js` calls `connectDB()` at top level (lines 30–32) and runs the DB-connection middleware (lines 79–88).
   - The database env var is `MONGO_URI`.
   - The React client depends on exact error codes and messages (`DATABASE_UNAVAILABLE`, `DATABASE_TIMEOUT`, `SESSION_REVOKED`, `SESSION_EXPIRED`), which must not change.
5. **PrintQ `.data/printq-dev-db.json` holds demo data only:** Inspection shows only the seeded shop `"Peshawar Laser Print"` (`peshawar-laser-print`). There appears to be no production shop data to import (to be confirmed with the user).
6. **PrintQ's existing RLS fails open:** In `packages/db/drizzle/0001_rls_and_indexes.sql`, the `tenant_isolation` policy allows all rows when `current_setting('app.shop_id', true)` is empty or null. One forgotten `withTenant()` wrapper would leak every shop's data. It must be replaced with a fail-closed policy plus `FORCE ROW LEVEL SECURITY` and a dedicated `BYPASSRLS` role for platform/cross-shop routes.
7. **Workbox `BackgroundSyncPlugin` drops 4xx responses:** In `KAP-Software/client/src/sw.js`, Workbox only retries on network failures; an HTTP `403 SHOP_SUSPENDED` counts as "delivered" and silently discards the queued offline mutation. Keeping queued offline entries when a shop is suspended requires a custom `onSync` handler in `sw.js` plus verification of `usePWASync`.
8. **Node version:** The local development machine runs **Node.js v24.13.1**. Pin **Node 24 LTS** (`.nvmrc` = `24`, supported until April 2028) everywhere now rather than jumping straight to Node 26.
9. **Public site contact form needs a server:** Use a Next.js 16 `output: 'standalone'` container with an `/api/contact` route handler rather than a static export.
10. **Portfolio social links need confirmation:** `Portfolio` contains `github.com/sanaullah` and `linkedin.com/in/sanaullah`, which appear to be placeholders.

### Changes from v2

| ID | Section | Summary of Change in v3 |
|---|---|---|
| **E1** | Header & §0 | Added v3 header, v1→v2→v3 review, and this summary table. |
| **E2** | §1 | Added rule 8 (private git before any change), baseline index dump (`docs/live-indexes-<date>.json`), and rule 9 (dev Atlas URI block + Cloudinary dev override). |
| **E3** | §4 | Pinned runtime to **Node.js 24 LTS** (`.nvmrc = 24`); updated Sources accordingly. |
| **E4** | §4 | Added `POST /api/auth/reauth`, `POST /api/auth/logout-all`, `GET /api/dashboard`, `GET /api/shops/:id/live`, `GET /api/payments/:id`; clarified `POST /api/shops/:id/retry`. |
| **E5** | §4 | Replaced separate status/plan product routes with one idempotent `PUT /internal/panel/shops/:id/state`; added `GET /internal/panel/shops/:id` and PrintQ `GET /internal/panel/agents`; updated `ProductAdapter` interface. |
| **E6** | §5 | Added `trial_ends_at`, `status_reason`, `sync_state`, `last_sync_error`, `last_synced_at`, `updated_at` on `shops`; `void_reason`, `voided_by`, `notes` on `payments`; `actor` on `audit_logs`; indexes; `RF-<YYYY>-00001` invoice format; typed plan limits. |
| **E7** | §5 | Added **Status mapping**, **Billing rules**, `paid_until` calculation, `pushState` sync tracking, and optional `AUTO_SUSPEND_AFTER_DAYS` daily 09:00 PKT `croner` job. |
| **E8** | §6 | Specified `v1:` AES-GCM encryption format, dual `PANEL_SECRET` / `PANEL_SECRET_PREVIOUS` rotation, `docs/signing-spec.md` fixed test vector, replay stores, Docker-internal calls + Caddy 404, chrony NTP, and Pino secret redaction. |
| **E9** | §7.1 | Added real KAP code facts, 10-model registration on every connection, collection-name parity test, unchanged error codes/messages, and removed unused `startSession()` refactor item. |
| **E10** | §7.2 | Added `MULTI_SHOP_ENABLED` rollout flag, 5 explicit shop-resolution rules, `SHOP_SUSPENDED` / `SHOP_MISMATCH` / `SHOP_NOT_FOUND` codes, Friday-cutoff removal timing, and separate `kap_registry` Atlas project. |
| **E11** | §7.3 | Recommended one Atlas *project* per shop inside the user's Atlas org; added live host+DB collision block and `Model.createIndexes()` for new empty shops. |
| **E12** | §7.4 | Split `isActive`, rate limiting, and string input checks into **Release A2**; made categories an optional `Company.settings.categories` field. |
| **E13** | §7.5 | Defined dual client builds (`VITE_BRAND=kap` vs `generic`), custom Workbox `onSync` 403 handling, `*.localhost` Vite dev setup, and corrected `KAP-Software-backup-2026-12-09` history. |
| **E14** | §8 | Recorded PrintQ demo-only finding; specified fail-closed RLS migration (`0002_rls_fail_closed.sql`), 3 Postgres roles, `shops.limits` override, and `external_panel_id` + billing columns. |
| **E15** | §9 | Added printable receipt view, `sync_state` Retry badge, one-time temp password + WhatsApp welcome copy, and typed-name confirmation for protected shop suspension. |
| **E16** | §10 | Switched public site to Next.js 16 standalone with `/api/contact`, added v1 design tokens & fonts, traced vector SVG polygon coordinates, SEO/JSON-LD, and social URL confirmation. |
| **E17** | §11 | Updated phase roadmap table to 8 phases linked to `docs/tasks/`. |
| **E18** | §12 | Specified custom Caddy build with Cloudflare DNS-01 module, nightly encrypted `age` + `rclone` backups (14d/8w + healthchecks + restore drill), UptimeRobot, and Docker log rotation. |
| **E19** | §13 | Added 5 newly discovered risks (RLS fail-open, Workbox 4xx drop, missing git, dev hitting live DB, dev hitting live Cloudinary). |
| **E20** | §14 | Expanded confirmation list to 7 concrete operational questions. |

---

## 1. Rules for the live shop (Karachi Auto Parts)

1. No migration script runs against `kap_database`. No new fields, no backfill, no index changes, no renames.
2. It keeps using the same connection string, in the same environment variable (`MONGO_URI`).
3. The app connects to it with `autoIndex: false` and `autoCreate: false`. Never call `syncIndexes()` on it, because that can drop indexes.
4. Before any deploy: take a `mongodump`, restore it into a scratch database, and compare document counts per collection. Also save a read-only dump of the live index list (`docs/live-indexes-<date>.json`) as the baseline for later checks. Then keep a daily encrypted backup off that cluster. On a free Atlas cluster, turn on the optional daily snapshot if your account offers it (a preview feature), but do not rely on it alone.
5. Development and testing use the restored copy (`kap_copy` on local Docker), never the live database.
6. Keep the same `JWT_SECRET`, domain (`kap.itrcpak.com`), API address (`kapi.itrcpak.com`), error codes/messages, and browser storage names (`kap_token`, `kap_user`, `kap_offline`).
7. The panel marks this shop **protected**: no auto-suspend, and suspending it requires typing its exact name to confirm.
8. Every repository (`KAP-Software`, `Printing-Software`, `Portfolio`, `RenderForge`) goes into private Git before any code change.
9. Development tooling refuses any Atlas URI (`mongodb.net`) when `KAP_ENV=dev`, and in dev `CLOUDINARY_*` variables are overridden with blank or sandbox values so dev uploads never reach the live Cloudinary account.

Normal daily use still writes to the database as before. Because v3 changes code and not stored data, rollback means redeploying the previous code.

---

## 2. Architecture

```text
renderforge.pk                 panel.renderforge.pk
Next.js 16 (standalone)        React + Vite (static files)
no DB, email contact API             |
                                     | /api (same origin)
                                     v
                          Panel API (Fastify + TypeScript)
                            |                      |
                            |                      +--> renderforge_control (PostgreSQL)
                  signed HTTPS / Docker internal calls
                    |                       |
                    v                       v
             KAP API (Express)       PrintQ API (Fastify)
                    |                       |
                    +--> kap_registry       +--> printq (PostgreSQL + fail-closed RLS)
                    +--> kap_database  (live shop, unchanged)
                    +--> kap_shop_b    (own Atlas project)
                    +--> kap_shop_c    (own Atlas project)
```

The panel never connects to a product's database. It asks the product's API.

---

## 3. Databases

| Database | Engine | Holds | Who connects |
|---|---|---|---|
| `renderforge_control` | PostgreSQL | admins, sessions, shop directory, plans, payments, audit log | Panel API only (`rf_app`; migrations via `rf_migrator`) |
| `printq` | PostgreSQL | all print shops, separated by fail-closed RLS | PrintQ API (`printq_app` & `printq_admin`; migrations via `printq_owner`) |
| `kap_registry` | MongoDB, own Atlas project/cluster | which origin/tid uses which database, status, limits, replay IDs | KAP API only |
| `kap_database` | MongoDB, existing | Karachi Auto Parts | KAP API only |
| `kap_shop_<slug>` | MongoDB, shop's own Atlas project | one shop | KAP API only |

**Why PostgreSQL for the super admin:** it holds money records. Unique invoice numbers, foreign keys, and transactions are enforced by the database itself. You already use PostgreSQL and Drizzle in PrintQ. MongoDB would work, but more of these rules would depend on your code.

`renderforge_control` and `printq` may share one PostgreSQL server, with separate databases, users, and passwords.

**Secrets:** each new KAP shop's connection string is stored once, encrypted (`v1:` AES-256-GCM), in `kap_registry`. The panel passes it on when the shop is created and does not keep it.

---

## 4. API stack and structure

| Part | Choice |
|---|---|
| Runtime | **Node.js 24 LTS** (`.nvmrc` = `24`, matches local `v24.13.1`) |
| Framework | Fastify 5, latest patch (v6 is still alpha) |
| Language | TypeScript, strict mode |
| Validation | Zod |
| Database | Drizzle ORM |
| Passwords and 2FA | Argon2id, TOTP (`otplib`) |
| Logs | Pino, with secrets redacted |

Fastify is one of the fastest established Node.js frameworks and PrintQ already uses it. Most response time will be database and network, so keep the APIs and databases in the same region.

**Do not rewrite KAP in Fastify.** It serves a live shop. Change only what section 7 lists.

```text
RenderForge/                      npm workspaces
  assets/logo-src/                4 original brand JPEGs
  docs/                           ROADMAP.md, AGENT_RULES.md, signing-spec.md, tasks/
  infra/                          docker-compose.dev.yml, docker-compose.prod.yml, Caddyfile
  apps/
    site/                         renderforge.pk (Next.js 16 standalone)
    panel/                        panel.renderforge.pk UI (React 19 + Vite)
    api/src/                      Panel API (Fastify 5)
      server.ts  app.ts
      env.ts                      checked at boot with Zod, no default secrets
      plugins/                    headers, rate-limit, session, origin-check, errors
      modules/
        auth/                     routes.ts  service.ts  repo.ts  schema.ts
        shops/  plans/  billing/  audit/
      products/
        types.ts                  shared interface
        http.ts                   signed fetch client (8s timeout)
        fake.ts                   in-memory adapter for unit/gate tests
        kap.ts
        printq.ts
        index.ts                  the product list
      lib/                        sign.ts  crypto.ts
  packages/db/                    Drizzle schema, migrations, role grants, seed
```

Layers: **route** (validate, check login) calls **service** (business rules) calls **repo** (queries).

```ts
// products/types.ts
export interface ProductAdapter<TCreate> {
  health(): Promise<{ ok: boolean; latencyMs: number }>;
  listShops(): Promise<ShopSnapshot[]>;
  getShop(externalId: string): Promise<ShopLiveStats>;
  createShop(input: TCreate, ctx: Ctx): Promise<{ externalId: string; loginUrl: string; temporaryPassword: string }>;
  pushState(externalId: string, state: DesiredShopState, ctx: Ctx): Promise<void>;
  resetOwnerPassword(externalId: string, ctx: Ctx): Promise<{ temporaryPassword: string }>;
}

// products/index.ts  (new product = one new file + one line here)
export const products = { kap: kapAdapter, printq: printqAdapter } as const;
export type ProductKey = keyof typeof products;
```

### Panel API

```text
POST  /api/auth/login | /api/auth/totp | /api/auth/reauth | /api/auth/logout | /api/auth/logout-all
GET   /api/auth/me
GET   /api/dashboard
GET   /api/shops                                  POST /api/shops *
GET   /api/shops/:id                              GET  /api/shops/:id/live
POST  /api/shops/:id/retry *                      POST /api/shops/sync
PATCH /api/shops/:id/status *                     PATCH /api/shops/:id/plan
POST  /api/shops/:id/reset-owner-password *
GET   /api/plans       POST /api/plans            PATCH /api/plans/:id
GET   /api/payments    GET  /api/payments/:id     POST /api/payments *       POST /api/payments/:id/void *
GET   /api/audit       GET  /api/health
GET   /api/printq/agents
```

`*` needs a 2FA code entered within the last 5 minutes (via login or `POST /api/auth/reauth`).

`POST /api/shops/:id/retry`: resumes creation if the shop's status is still `provisioning` (prompting for the URI again on KAP); otherwise pushes the current desired state (`status`, `statusReason`, `planSlug`, `limits`, `paidUntil`) to the product API again.

### Product internal API (same shape in KAP and PrintQ)

```text
GET   /internal/panel/health
GET   /internal/panel/shops
GET   /internal/panel/shops/:id
POST  /internal/panel/shops
PUT   /internal/panel/shops/:id/state
POST  /internal/panel/shops/:id/reset-owner-password
```

- `GET /internal/panel/shops/:id` returns read-only live metrics: `{ usersCount, catalogOrOrdersCount, salesLast30Days, lastActivityAt }`.
- `PUT /internal/panel/shops/:id/state` is one idempotent endpoint accepting `{ status, statusReason, planSlug, limits, paidUntil }`.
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
  name text not null,
  owner_name text,
  owner_email text not null,
  owner_phone text,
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
  db_label text,              -- a note such as which Atlas account/project, never the URI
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
  invoice_no text not null unique,   -- RF-<YYYY>-<nextval padded to 5>, e.g. RF-2026-00001
  shop_id uuid not null references shops(id),
  amount_paisa bigint not null check (amount_paisa > 0),
  method text not null check (method in
    ('cash','jazzcash','easypaisa','bank','raast','other')),
  reference text,
  period_from date not null,
  period_to date not null check (period_to > period_from),
  notes text,
  recorded_by uuid not null references admin_users(id),
  voided_at timestamptz,             -- mistakes are voided, not deleted
  void_reason text,
  voided_by uuid references admin_users(id),
  created_at timestamptz not null default now()
);

-- a voided entry can be entered again correctly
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

- **Role privileges:** `rf_app` gets `SELECT, INSERT, UPDATE, DELETE` on operational tables, `USAGE` on `invoice_seq`, and **only `INSERT` and `SELECT`** on `audit_logs`. Schema migrations run under `rf_migrator`.
- **Validated `plans.limits` shapes:**
  - `kap`: `{ maxEmployees?: number, maxProducts?: number }`
  - `printq`: `{ maxStaff?: number, maxPrinters?: number }`

### Status mapping

| Panel `shops.status` | Sent to product (`PUT .../state`) | Meaning |
|---|---|---|
| `provisioning` | *(not pushed — panel-only)* | Shop record created in panel, waiting for product provisioning completion. |
| `pending` | `pending` | Awaiting activation (products treat any non-`active` status as blocked). |
| `trial` | `active` | Shop is active during its trial window (`trial_ends_at`). |
| `active` | `active` | Normal active shop. |
| `suspended` | `suspended` | Blocked everywhere (login, API, offline sync, PrintQ QR). |
| `archived` | `archived` | Retired/blocked; data kept read-only in product DB. |

Products treat anything other than `active` as blocked.

### Billing rules

1. **`paid_until` calculation:** Always `MAX(period_to)` across non-voided `payments` for that shop; if none exist, `trial_ends_at` (or `NULL`).
2. **Default new payment period:** `from = max(paid_until + 1 day, today_PKT)`; `to = from + 1 month (or 1 year) - 1 day`. All calendar dates are computed in `Asia/Karachi` and stored as PostgreSQL `date`.
3. **Voiding a payment:** Requires a `void_reason`, sets `voided_at` and `voided_by`, and recalculates `shops.paid_until` inside the same database transaction.
4. **Desired-state push:** After any status, plan, or payment change, the panel calls `pushState` to the product API. On success: `sync_state = 'ok'`, `last_synced_at = now()`, `last_sync_error = null`. On failure: `sync_state = 'error'`, `last_sync_error = <message>`, `audit_logs` records `product.push.failed`, and the UI surfaces an error banner + **Retry** button.
5. **Auto-suspend:** **OFF by default.** When `AUTO_SUSPEND_AFTER_DAYS` is configured, a daily `09:00 PKT` job (`croner`) suspends overdue shops past grace days—always skipping `is_protected = true` shops—pushes `suspended` to the product, and writes an `audit_logs` entry with `actor = 'system'`.

---

## 6. Security

### Three kinds of login, kept apart

| Who | Signs in at | Account stored in | Proof on each request | What stops crossover |
|---|---|---|---|---|
| Super admin | `panel.renderforge.pk` | `renderforge_control` | Server session cookie, after 2FA | Own table, domain, and host-only cookie |
| KAP shop staff | The shop's domain | That shop's database | KAP's JWT with `tid` | `tid` picks the database, and the session is looked up there |
| PrintQ shop staff | PrintQ `/panel` | `printq` | PrintQ's existing login | `shop_id` plus fail-closed RLS |

A shop account can never open the panel, and the panel never logs in as a shop.

### Admin login

- No signup page. The first admin is created by a CLI script (`scripts/create-admin.ts`) requiring a password ≥ 14 characters.
- Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`). TOTP is mandatory, its secret encrypted with AES-256-GCM (`v1:<iv b64>:<tag b64>:<ciphertext b64>`), each code usable once (`totp_last_step`), and 10 single-use recovery codes stored hashed.
- Sessions are server-side in PostgreSQL (not JWT), so you can revoke one or all immediately. Random 32-byte token, only its SHA-256 stored, new token issued after 2FA verification.
- Cookie `__Host-rf_session`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`. 30 minutes idle, 12 hours maximum (`last_seen_at` updates throttled to once every 60 seconds).
- `POST /api/auth/reauth` verifies a fresh TOTP for sensitive actions (`requireFreshTotp(5min)`).
- Check the `Origin` header on every non-GET request (`403` if missing or mismatched).
- Slow down repeated login failures per IP and account (progressive delay up to 10s, plus IP rate limit 20 per 15 min). Avoid a hard account lock that lets a stranger lock you out.
- Security headers (`@fastify/helmet` with strict CSP), `64 KB` body limit, unknown input fields rejected (`.strict()` Zod schemas).
- Set `trustProxy` to your reverse proxy only, or client IPs can be faked.
- Pino logs redact `req.headers.cookie`, `req.headers.authorization`, `*.mongoUri`, `*.password`, and `*.code`.
- Optional extra door: Cloudflare Access in front of `panel.renderforge.pk`.

### Panel to product calls

Each product has its own secret (`PANEL_SECRET`, plus optional `PANEL_SECRET_PREVIOUS` for zero-downtime secret rotation). Headers: `X-RF-Timestamp`, `X-RF-Request-Id`, `X-RF-Actor`, `X-RF-Signature`.

```text
signature = HMAC_SHA256(secret,
  timestamp \n requestId \n actor \n METHOD \n pathWithQuery \n sha256(rawBody))
```

- `docs/signing-spec.md` defines one fixed test vector generated by `apps/api/src/lib/sign.ts` that Panel API, KAP, and PrintQ must all pass in unit tests.
- The product rejects the call if the timestamp is off by more than 60 seconds (`401`), if the signature does not match via constant-time compare (`401 BAD_SIGNATURE`), or if `X-RF-Request-Id` was already seen (`409 REPLAY`):
  - **KAP replay store:** `kap_registry.panelrequests` collection with a 600-second TTL index on `createdAt`.
  - **PrintQ replay store:** `panel_request_ids` table; each insert also deletes rows older than 10 minutes.
- In Express (KAP), keep the raw body with the `verify` option of `express.json()`. In Fastify (PrintQ), capture `rawBody` inside the scoped `/internal/panel` plugin.
- Creating a shop is safe to retry because it is keyed on the panel's shop ID (`external_panel_id` / `panelShopId`).
- Once everything runs on one VPS, the panel calls products directly over the internal Docker network, and Caddy returns `404` for `/internal/*` on all public hosts. The VPS runs `chrony` (NTP) so clocks stay synced.

---

## 7. KAP: one database per shop

Each database holds one shop, so the 10 existing Mongoose models need **no `tenantId` and no schema change**. `Company.findOne()` stays correct. What changes is which connection a model is bound to.

### 7.1 Release A: refactor only, still one shop

Real facts in `KAP-Software/backend`:
- All 10 model files (`AuditLog`, `Company`, `Customer`, `Notification`, `PaymentHistory`, `Product`, `Sale`, `Session`, `StockLog`, `User`) currently end with `export default mongoose.model(...)`.
- Exactly **17 files** import `models/*`: the 14 controllers, `middlewares/auth.middleware.js`, `utils/auditLogger.js`, and `seed.js`.
- `mongoose.connection.readyState` is checked in `controllers/auth.controller.js:84` and `middlewares/auth.middleware.js:51`.
- `app.js` calls `connectDB()` at lines 30–32 and runs the DB-connection middleware at lines 79–88.
- KAP uses **no transactions** (zero calls to `startSession()` in the codebase). Keep `req.db.startSession()` as the rule if transactions are added in the future.
- Error codes and messages (`DATABASE_UNAVAILABLE`, `DATABASE_TIMEOUT`, `SESSION_REVOKED`, `SESSION_EXPIRED`, etc.) are consumed by the frontend and must remain **identical**.

```js
// each model file: export the named schema and default export the schema
export const saleSchema = new mongoose.Schema(/* ... */);
export default saleSchema;

// models/index.js: register all 10 models on every shop connection so populate() refs always resolve
export function registerModels(conn) {
  return {
    User: conn.models.User || conn.model('User', userSchema),
    Company: conn.models.Company || conn.model('Company', companySchema),
    Customer: conn.models.Customer || conn.model('Customer', customerSchema),
    Product: conn.models.Product || conn.model('Product', productSchema),
    Sale: conn.models.Sale || conn.model('Sale', saleSchema),
    PaymentHistory: conn.models.PaymentHistory || conn.model('PaymentHistory', paymentHistorySchema),
    StockLog: conn.models.StockLog || conn.model('StockLog', stockLogSchema),
    AuditLog: conn.models.AuditLog || conn.model('AuditLog', auditLogSchema),
    Notification: conn.models.Notification || conn.model('Notification', notificationSchema),
    Session: conn.models.Session || conn.model('Session', sessionSchema),
  };
}

// tenancy/connections.js
mongoose.set('bufferCommands', false); // any leftover global model call fails immediately

const cache = new Map();

export function getShopDb(shop) {
  if (process.env.KAP_ENV === 'dev' && shop.uri.includes('mongodb.net')) {
    throw new Error('Refusing Atlas URI in KAP_ENV=dev');
  }
  if (!cache.has(shop.slug)) {
    const conn = mongoose.createConnection(shop.uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
      autoIndex: false,
      autoCreate: false,
    });
    const ready = conn.asPromise()
      .then(() => ({ conn, models: registerModels(conn) }));
    ready.catch(() => cache.delete(shop.slug));
    cache.set(shop.slug, ready);
  }
  return cache.get(shop.slug);
}

// in every controller
const { Sale, Product, Customer } = req.models;
```

Checklist:
- Remove the global `mongoose.connect()` (`config/db.js`). This is the guard against one shop reading another's data.
- Keep DNS/connection options logic from `config/db.js` inside `tenancy/connections.js`.
- Utilities that import models (`utils/auditLogger.js`, notification helpers) receive `models` as their first argument.
- Scheduled jobs and scripts (`seed.js`) create their own connection explicitly.
- Add a test asserting collection names on `registerModels(conn)` (`Sale` → `sales`, `StockLog` → `stocklogs`, etc.) match the Phase 0 live collection list.
- Add a guard test that fails if any file in `controllers/`, `middlewares/`, `utils/`, or `routes/` imports `/models/` directly or references `mongoose.connection`.

Ship Release A alone, watch it for 1 week, then ship **Release A2** (security & input fixes from §7.4), then start Release B.

### 7.2 Release B: registry, more shops, panel control

By default, `kap_registry` lives in its own Atlas project/cluster (`KAP_REGISTRY_URI`) so the live cluster gets no new database.

Registry entry:

```js
{
  slug: 'kap',
  origins: ['https://kap.itrcpak.com', 'http://kap.itrcpak.com'],
  uriEnv: 'MONGO_URI',   // live shop: string stays where it is
                         // new shops store uriEncrypted instead (`v1:` format via KAP_REGISTRY_KEY)
  status: 'active',
  statusReason: null,
  planSlug: 'enterprise',
  limits: {},            // empty means unlimited
  paidUntil: null,
  protected: true,
  panelShopId: '<uuid>'
}
```

Deploy Release B with **`MULTI_SHOP_ENABLED=false`** first (behaves identically to Release A), verify, run `scripts/registry-add-live.js`, then switch **`MULTI_SHOP_ENABLED=true`**.

**Which shop is this request for? (5 explicit resolution rules)**
1. If the verified JWT has a `tid`, look up that shop in `kap_registry`.
2. If the request has an `Origin` header, look up the shop by origin in `kap_registry`.
3. If both exist and refer to different shops, reject with **`403 SHOP_MISMATCH`**.
4. A verified JWT **without** `tid` (issued before Release B), or a public request with neither token nor `Origin`, resolves to the **live shop** (`kap`).
5. An unknown `Origin` with no token gets **`404 SHOP_NOT_FOUND`**, unless it matches the `LIVE_ORIGIN` environment variable.

Additional runtime rules:
- **No refresh tokens exist in KAP.** Every JWT expires at the next Friday 12:00 PM PKT (`sessionCutoff`). Remove the "no-`tid`" fallback after the **first Friday 12:00 PM PKT that is at least 7 days after `MULTI_SHOP_ENABLED=true`**.
- Any shop whose status is not `active` gets **`403 SHOP_SUSPENDED`** on every request (except `GET /api/version`). Cache registry entries for 30 seconds and clear the cache immediately when `PUT /internal/panel/shops/:slug/state` runs.
- CORS allows only the origins in `kap_registry`, plus the existing live/dev allowlist. Allowed headers remain unchanged.
- If `kap_registry` cannot be read, the live shop still works from its `MONGO_URI` env var; other shops return `503`. If `panel.renderforge.pk` is down, all shops keep working normally.

### 7.3 Adding a shop

1. Create **one Atlas project per shop** inside your own Atlas organization (M0 allows one free cluster per project—this still isolates cluster, database user, and IP allow-list per shop with far less admin overhead than separate Atlas accounts). Create a DB user with `readWrite` on only that shop's database and allow only your server's IP.
2. In the panel: enter shop name, subdomain slug, owner, plan, and connection string (password-type input).
3. Panel saves the shop as `provisioning` and calls `POST /internal/panel/shops` on KAP. Neither side logs the connection string.
4. KAP refuses the string if:
   - Its parsed host + database name match the live `MONGO_URI`.
   - The target database already has any data (unless `_rf_meta` holds a matching `panelShopId`, which makes retries safe).
5. KAP runs `Model.createIndexes()` on the new empty database, creates the `Company` record (no KAP defaults) and the owner `admin` user with a random 16-character temporary password, encrypts the URI (`v1:` format), and saves the `kap_registry` entry with origin `https://<slug>.kap.renderforge.pk`.
6. Add DNS/SSL for `<slug>.kap.renderforge.pk` (handled automatically by wildcard DNS + Caddy in Phase 7). The panel displays the temporary password once with a copyable WhatsApp welcome message.

If creation fails, press **Retry** in the panel and paste the connection string again. The API cannot change an existing shop's connection string; that requires a manual script.

Later schema or index changes must be applied to every shop database via `scripts/for-each-shop.js` (`--only`, `--dry-run`), always running on a test shop first and the live shop (`kap`) last.

### 7.4 Fixes to include

- **Release A2 (shipped separately after Release A stabilizes):**
  - Disabled users can still log in. Block in both `login` and `protect` with `if (user.isActive === false)` → `403 { success: false, code: 'ACCOUNT_DISABLED', message: 'Your account has been disabled. Contact the shop admin.' }`. Run a read-only `countDocuments({ isActive: false })` on live first and confirm with the user.
  - Add `express-rate-limit` on `POST /api/auth/login` (10 requests per 15 min per IP + email).
  - Validate that `email` and `password` are strings (`400` otherwise).
- **Release B (multi-shop):**
  - Enforce `limits.maxEmployees` and `limits.maxProducts` on create → `403 PLAN_LIMIT_REACHED` (only when the limit is set).
  - Put each new shop's Cloudinary uploads in `kap-shops/<slug>/`. Live `kap` files stay where they are so no new shop can overwrite them.
  - Keep `DEFAULT_COMPANY` and hardcoded KAP logo fallbacks for the live `kap` shop only (`profile.controller.js`, `invoice.controller.js`, `masterPdfBuilder.js`, `export.controller.js`). New shops use their own `Company` fields.
  - Categories move to an optional `Company.settings.categories` array (adding an optional schema field does not touch stored documents; live `kap` keeps its excavator/machinery default list).

### 7.5 KAP client

- **Two builds from one codebase:**
  - `VITE_BRAND=kap` → built for Hostinger (`kap.itrcpak.com`), keeping title, manifest, icons, and `kap_offline` unchanged.
  - `VITE_BRAND=generic` → built for the VPS (`*.kap.renderforge.pk`), fetching shop name and logo at runtime.
- Keep `kap_offline` and current `localStorage` keys (`kap_token`, `kap_user`). Separate subdomains already isolate storage per shop in the browser.
- **Workbox 4xx fix:** In `client/src/sw.js`, replace default `BackgroundSyncPlugin` behavior with a custom `onSync` handler that re-queues failed requests and **stops/keeps entries** if the server returns `403 SHOP_SUSPENDED` (never dropping offline mutations on suspension). Also verify `usePWASync` preserves local drafts on `403`.
- Render a full-screen `SHOP_SUSPENDED` notice when blocked.
- Unify the 4 mismatched `VITE_API_URL` fallbacks (`src/config.js`, `src/api/api.js`, `vite.config.js`, `src/pages/CompanyProfile.jsx`) into one `VITE_API_URL` config.
- Local multi-shop dev uses `kap.localhost:5173` and `shopb.localhost:5173` with Vite `server.allowedHosts: ['.localhost']`.
- The Core 2.0 UI redesign is already in `KAP-Software` (with `KAP-Software-backup-2026-12-09` as the pre-redesign snapshot). Test it on `kap_copy` and release it on its own in **Phase 1** before Release A. Never mix a UI redesign, multi-shop refactor, or Node.js upgrade into one deploy.

---

## 8. PrintQ

Keep one database with `shop_id` and PostgreSQL Row-Level Security (RLS). A database per print shop is not needed.

1. **Demo-only check:** Confirm with the user that `.data/printq-dev-db.json` (which only holds `"Peshawar Laser Print"`) is demo data and needs no production import.
2. **Wire PostgreSQL + Drizzle:** Connect `apps/api` to PostgreSQL via a clean `Store` interface (`PostgresStore` implementing `localStore.ts` methods). `USE_LOCAL_STORE=true` is allowed only in dev/tests and refused in production.
3. **Fix RLS to fail closed (`0002_rls_fail_closed.sql`):**
   - Replace the existing fail-open policy on all 17 tenant-scoped tables with:
     `USING (shop_id = nullif(current_setting('app.shop_id', true), '')::uuid)` and matching `WITH CHECK`.
   - Enable `FORCE ROW LEVEL SECURITY` on all 17 tables.
   - Use 3 Postgres roles:
     - `printq_owner`: owns tables, runs migrations.
     - `printq_app`: used by `withTenant()` for shop-scoped traffic; **no `BYPASSRLS`**.
     - `printq_admin`: has `BYPASSRLS`; used **only** by `/internal/panel/*`, maintenance timers, and device token lookup.
4. **Enforce shop suspension:** Reject non-`active` shops in `/v1/auth/login`, `requireShopAuth` (30s status cache), and public `/s/:publicId` QR routes with `403 SHOP_SUSPENDED`. When `PUT /internal/panel/shops/:id/state` suspends a shop, immediately call `io.in('shop:' + id).disconnectSockets(true)` and disconnect all paired device sockets for that shop.
5. **Enforce limits & fix registration:** Check `shops.limits` first, then `plans` values for `maxStaff` and `maxPrinters` (`403 PLAN_LIMIT_REACHED`). Self-registration (`POST /v1/auth/register`) must create a `subscriptions` row and default to `DEFAULT_NEW_SHOP_STATUS=pending`.
6. **Add `/internal/panel/*` Fastify plugin (`0003_panel.sql`):**
   - Add `shops.external_panel_id uuid unique`, `shops.limits jsonb`, `shops.paid_until date`, `shops.status_reason text`, and `panel_request_ids` table (auto-pruning entries >10 min old on insert).
   - Capture `rawBody` inside the scoped `/internal/panel` plugin and verify signatures against `docs/signing-spec.md`.
   - Implement the same 6 endpoints as KAP plus `GET /internal/panel/agents`. Creation is idempotent on `external_panel_id`. Self-registered shops appear in the panel via Sync (`POST /api/shops/sync`).
7. **Retire legacy `/admin`:** Gate `/v1/admin/*` and web `/admin` behind `ENABLE_LEGACY_ADMIN=false` (`404` on API, redirect to `panel.renderforge.pk` on web) once the panel is verified.

---

## 9. Panel screens (`panel.renderforge.pk`)

1. **Login & 2FA:** Email + password → 6-digit TOTP (or recovery code); re-auth TOTP modal for risky actions.
2. **Dashboard:** Shops grouped by product and status, PKR collected this month (Asia/Karachi), shops expiring within 7 days, overdue count, live product health cards (`3s` timeout, `60s` cache), and sync-error alerts.
3. **Shops:** Filterable list (product, status, search, overdue) with `sync_state` error badge + **Retry** button; New Shop form (KAP asks for password-masked Mongo URI + subdomain preview; PrintQ does not); one-time Temporary Password modal with copyable WhatsApp welcome message; Shop detail page with live counts, status change (with reason + typed shop name confirmation when `is_protected = true`), plan assignment, payment history, and password reset.
4. **Plans & Billing:** Plans CRUD per product (no hard delete, deactivate only); Record Payment modal (Rs → paisa, period pre-filled, method, TID/reference) and Void Payment modal (with reason); sequential **printable receipt page** (`/receipts/:id`) with RenderForge light logo; WhatsApp payment reminder link (`https://wa.me/92XXXXXXXXXX?text=...` with normalized `92...` phone number and Urdu/English template).
5. **PrintQ Agents:** Read-only cross-shop fleet table (shop name, device name, online status, agent version, last seen).
6. **Audit Log:** Cursor-paginated, filterable log (`actor`, `action`, `shop`, `date range`, `request_id`).

---

## 10. Public site (`renderforge.pk`)

Next.js 16 (`apps/site`, `output: 'standalone'`) running on the VPS—no database and no admin link anywhere in the UI:

- **Brand & Design Tokens (from v1 + 4 JPEGs):**
  - Crimson `#CF0E21` (hover `#E6192E`, muted `rgba(207, 14, 33, 0.12)`)
  - Dark canvas `#050507`, elevated card `#0E0E12`, border `#1F1F26`, muted `#A1A1AA`, text `#FAFAFA`
  - Fonts via `next/font`: `Space Grotesk` (headings), `Inter` (body), `JetBrains Mono` (metrics/tags)
  - Vector SVG icons (`rf-icon-light.svg`, `rf-icon-dark.svg`) traced directly from the 2048px JPEG; lockup rendered as a React component (`<RfLogo />`) using Space Grotesk bold.
- **Content (`content/site.ts`):** Migrated from `Portfolio`—owner **Sanaullah** (`syyedsanaullah@gmail.com`, `+92 313 5013303`, WhatsApp; GitHub & LinkedIn marked `TODO-confirm`), services, skills from `Portfolio/data/skills.ts`, flagship products (KAP, PrintQ), and 8 project case studies (KAP, PrintQ, CollegesHub, ITRC Workforce, Gifto, UVEMS, NutriTrack, ITRC Website).
- **Pages:** `/`, `/products/[slug]`, `/projects`, `/projects/[slug]`, `/contact` (statically pre-rendered via `generateStaticParams`).
- **Contact API (`POST /api/contact`):** Zod validation, `company_website` honeypot field, in-memory rate limit (5/hr/IP), Nodemailer SMTP (`SMTP_HOST/PORT/USER/PASS`, `CONTACT_TO`, `replyTo` = sender).
- **SEO:** Metadata, `opengraph-image.tsx`, `sitemap.ts`, `robots.ts`, and JSON-LD (`Person` + `Organization`).

---

## 11. Phases

Full step-by-step execution checklists live in [`docs/ROADMAP.md`](./docs/ROADMAP.md) and [`docs/tasks/`](./docs/tasks/):

| Phase | Work | Done when | Task File |
|---|---|---|---|
| **0** | Backup, restore test, git init, dev copy | Counts per collection match; live baseline tagged | [phase-0-safety-net.md](./docs/tasks/phase-0-safety-net.md) |
| **1** | Release the KAP UI redesign on its own | Screens & PWA upgrade work on `kap_copy`, then live | [phase-1-kap-ui-release.md](./docs/tasks/phase-1-kap-ui-release.md) |
| **2** | KAP Release A (+ A2 security fixes) | All screens work on `kap_copy`; live indexes unchanged before/after deploy | [phase-2-kap-release-a.md](./docs/tasks/phase-2-kap-release-a.md) |
| **3** | Control database, panel API, 2FA login, UI shell | No access without 2FA; altered/replayed calls rejected | [phase-3-panel-foundation.md](./docs/tasks/phase-3-panel-foundation.md) |
| **4** | KAP Release B, panel shops, plans & billing | Cross-shop isolation, 403 offline sync, and panel gate tests pass | [phase-4-kap-multishop-and-billing.md](./docs/tasks/phase-4-kap-multishop-and-billing.md) |
| **5** | PrintQ on PostgreSQL, fail-closed RLS, adapter | Fail-closed RLS tests pass; suspended shop fully blocked & socket cut | [phase-5-printq.md](./docs/tasks/phase-5-printq.md) |
| **6** | Public site (`renderforge.pk`) & SVG brand pipeline *(parallel after P3-T01)* | Lighthouse ≥ 90; contact form delivers SMTP email | [phase-6-site-and-brand.md](./docs/tasks/phase-6-site-and-brand.md) |
| **7** | VPS hardening, Caddy wildcard SSL, backups, production cutover | Live shop staff work as usual; backups & monitors verified | [phase-7-infra-cutover.md](./docs/tasks/phase-7-infra-cutover.md) |

---

## 12. Hosting

Run the APIs and site as long-running Docker containers, not serverless, because they keep database connection pools open and PrintQ uses Socket.IO. Recommended: one VPS (e.g., Hostinger KVM 2 / Ubuntu 24.04) with Docker Compose and **Caddy built with the Cloudflare DNS module** (required for wildcard `*.kap.renderforge.pk` DNS-01 SSL certificates), which also gives a fixed IP for Atlas allow-lists.

- PrintQ also runs its BullMQ worker and Redis on the VPS.
- Moving the live KAP API (`kapi.itrcpak.com`) to the VPS is its own step (Phase 7 T09), after code releases are stable. Until then, new shops' Atlas clusters must allow the IP of KAP's current host.
- **Automated nightly backups (`02:30 PKT`):** `pg_dump -Fc` for both PostgreSQL databases + `mongodump --archive --gzip` for `kap_registry`, `kap_database`, and every shop DB (run via script inside the `kap-api` container so decrypted URIs never leave it). Encrypt with `age`, upload via `rclone` to Cloudflare R2 / Backblaze B2, keep 14 daily and 8 weekly, ping `healthchecks.io`, and run a monthly restore drill.
- **Monitoring & logs:** UptimeRobot external checks on all domains + Docker `json-file` log rotation (`max-size`).
- **Offline key backup:** Store an offline copy of the `age` private key, `RF_ENC_KEY`, `KAP_REGISTRY_KEY`, and `PANEL_SECRET` values. Without them, backups and stored connection strings cannot be read.

---

## 13. Main risks

| Risk | Protection |
|---|---|
| Live KAP data lost or schema altered | Section 1 rules, tested restore into `kap_copy`, baseline index diffing, two-step release (A then B) |
| One KAP shop sees another's data | Separate Atlas databases per shop, no global `mongoose.connect()`, `tid` + `Origin` cross-check, guard & isolation tests |
| PrintQ RLS failing open on missed `withTenant()` | `0002_rls_fail_closed.sql` (`nullif(..., '')` + `FORCE ROW LEVEL SECURITY` + separate `printq_app` / `printq_admin` roles) |
| Workbox dropping queued offline syncs on `403` | Custom `onSync` handler in `sw.js` that retains entries on `403 SHOP_SUSPENDED` + `usePWASync` check |
| No version control / accidental `.env` leak | Private Git initialized in Phase 0 across all 4 repos before any edits; `.gitignore` + `git ls-files` rule |
| Dev environment hitting live DB or live Cloudinary | `KAP_ENV=dev` blocks `mongodb.net` URIs + `dev-local.ps1` overrides `MONGO_URI` and `CLOUDINARY_*` |
| Panel broken into | Mandatory TOTP 2FA, short idle/max sessions, fresh TOTP for risky actions, no DB URIs stored in panel |
| VPS broken into | Can decrypt shop strings—so SSH keys only, UFW, fail2ban, unattended-upgrades, least-privilege Atlas users |
| Shop owner alters their Atlas password/IP list | Only that single shop goes down; panel health and `sync_state` surface it immediately |

---

## 14. To confirm

1. **Where does the KAP API run today (`kapi.itrcpak.com`), and which Atlas tier hosts `kap_database`?**
2. **Who will own new KAP shops' Atlas projects—your own Atlas organization or the shop owner's account?**
3. **Confirm PrintQ `.data/printq-dev-db.json` (`Peshawar Laser Print`) is demo-only with zero real shops to migrate.**
4. **Confirm `d:\projects\KAP-Software-backup-2026-12-09` is the exact code currently running in production (pre-UI-redesign).**
5. **Confirm your real GitHub and LinkedIn URLs** (currently `github.com/sanaullah` and `linkedin.com/in/sanaullah` in `Portfolio`).
6. **Is creating one Atlas *project* per shop inside your own Atlas organization acceptable** (gives M0 free tier + isolated DB user/IP per shop)?
7. **Which VPS provider and plan/size will you use** (e.g., Hostinger KVM 2)?

---

## Sources

- Node.js release schedule (v24 LTS Active/Maintenance): https://nodejs.org/en/about/releases/
- Fastify support policy: https://tuxcare.com/blog/fastify-eol/
- MongoDB Atlas backup & restore: https://www.mongodb.com/docs/atlas/backup-restore-cluster.md
- MongoDB Atlas free cluster snapshots: https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/
- Caddy Cloudflare DNS plugin: https://github.com/caddy-dns/cloudflare
