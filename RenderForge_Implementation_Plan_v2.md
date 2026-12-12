# RenderForge Implementation Plan v2

Date: 12 December 2026. Replaces v1.

Scope: one super admin panel (`panel.renderforge.pk`) for exactly two products, **KAP** and **PrintQ**, plus the public site `renderforge.pk`.

## 0. What changed from v1

| v1 | v2 |
|---|---|
| Dynamic product registry, connect wizard, extension tabs, protocol package, webhooks, retry outbox | Two adapter files in code. A new product is added by writing code |
| KAP: one shared database, `tenantId` added to all 10 collections | **One database per KAP shop.** The live shop's data is not migrated |
| Rename KAP's offline browser database per tenant | Keep `kap_offline`. Renaming it could strand data saved offline |
| One Next.js app for public site and admin | Separate site, panel UI and Fastify API |
| Portfolio CMS and leads inside the admin panel | Portfolio content in code, leads by email |
| Impersonation and hard delete of shops | Left out. The panel cannot delete shop data |

## 1. Rules for the live shop (Karachi Auto Parts)

1. No migration script runs against `kap_database`. No new fields, no backfill, no index changes, no renames.
2. It keeps using the same connection string, in the same environment variable.
3. The app connects to it with `autoIndex: false` and `autoCreate: false`. Never call `syncIndexes()` on it, because that can drop indexes.
4. Before any deploy: take a `mongodump`, restore it into a scratch database, and compare document counts per collection. Then keep a daily encrypted backup off that cluster. On a free Atlas cluster, turn on the optional daily snapshot if your account offers it (a preview feature), but do not rely on it alone.
5. Development and testing use the restored copy, never the live database.
6. Keep the same JWT secret, domain (`kap.itrcpak.com`), API address and browser storage names.
7. The panel marks this shop **protected**: no auto-suspend, and suspending it needs its name typed in.

Normal daily use still writes to the database as before. Because v2 changes code and not stored data, rollback means redeploying the previous code.

## 2. Architecture

```text
renderforge.pk                 panel.renderforge.pk
Next.js, public only           React + Vite (static files)
no database, no admin code           |
                                     | /api (same origin)
                                     v
                          Panel API (Fastify + TypeScript)
                            |                      |
                            |                      +--> renderforge_control (PostgreSQL)
                  signed HTTPS calls
                    |                       |
                    v                       v
             KAP API (Express)       PrintQ API (Fastify)
                    |                       |
                    +--> kap_registry       +--> printq (PostgreSQL + RLS)
                    +--> kap_database  (live shop, unchanged)
                    +--> kap_shop_b    (own account)
                    +--> kap_shop_c    (own account)
```

The panel never connects to a product's database. It asks the product's API.

## 3. Databases

| Database | Engine | Holds | Who connects |
|---|---|---|---|
| `renderforge_control` | PostgreSQL | admins, sessions, shop directory, plans, payments, audit log | Panel API only |
| `printq` | PostgreSQL | all print shops, separated by row-level security (RLS) | PrintQ API only |
| `kap_registry` | MongoDB, new and small, own database user | which domain uses which database, status, limits | KAP API only |
| `kap_database` | MongoDB, existing | Karachi Auto Parts | KAP API only |
| `kap_shop_<slug>` | MongoDB, that shop's own Atlas account | one shop | KAP API only |

**Why PostgreSQL for the super admin:** it holds money records. Unique invoice numbers, foreign keys and transactions are enforced by the database itself. You already use PostgreSQL and Drizzle in PrintQ. MongoDB would work, but more of these rules would depend on your code.

`renderforge_control` and `printq` may share one PostgreSQL server, with separate databases, users and passwords.

**Secrets:** each shop's connection string is stored once, encrypted, in `kap_registry`. The panel passes it on when the shop is created and does not keep it.

## 4. API stack and structure

| Part | Choice |
|---|---|
| Runtime | Node.js 26 LTS |
| Framework | Fastify 5, latest patch (v6 is still alpha) |
| Language | TypeScript, strict mode |
| Validation | Zod |
| Database | Drizzle ORM |
| Passwords and 2FA | Argon2id, TOTP (`otplib`) |
| Logs | Pino, with secrets redacted |

Fastify is one of the fastest established Node.js frameworks and PrintQ already uses it. Most response time will be database and network, so keep the APIs and databases in the same region.

**Do not rewrite KAP in Fastify.** It serves a live shop. Change only what section 7 lists.

```text
renderforge/                      npm workspaces
  apps/
    site/                         renderforge.pk
    panel/                        panel UI
    api/src/
      server.ts  app.ts
      env.ts                      checked at boot, no default secrets
      plugins/                    headers, rate-limit, session, origin-check, errors
      modules/
        auth/                     routes.ts  service.ts  repo.ts  schema.ts
        shops/  plans/  billing/  audit/
      products/
        types.ts                  shared interface
        kap.ts
        printq.ts
        index.ts                  the product list
      lib/                        sign.ts  crypto.ts
  packages/db/                    Drizzle schema and migrations
```

Layers: **route** (validate, check login) calls **service** (business rules) calls **repo** (queries).

```ts
// products/types.ts
export interface ProductAdapter<TCreate> {
  health(): Promise<{ ok: boolean }>;
  listShops(): Promise<ShopSnapshot[]>;
  createShop(input: TCreate, ctx: Ctx): Promise<{ externalId: string; loginUrl: string }>;
  setStatus(externalId: string, status: ShopStatus, ctx: Ctx): Promise<void>;
  setPlan(externalId: string, plan: PlanUpdate, ctx: Ctx): Promise<void>;
  resetOwnerPassword(externalId: string, ctx: Ctx): Promise<{ temporaryPassword: string }>;
}

// products/index.ts  (new product = one new file + one line here)
export const products = { kap: kapAdapter, printq: printqAdapter } as const;
export type ProductKey = keyof typeof products;
```

### Panel API

```text
POST  /api/auth/login | /api/auth/totp | /api/auth/logout
GET   /api/auth/me
GET   /api/shops                                  POST /api/shops *
GET   /api/shops/:id                              POST /api/shops/:id/retry *
PATCH /api/shops/:id/status *                     PATCH /api/shops/:id/plan
POST  /api/shops/:id/reset-owner-password *       POST /api/shops/sync
GET   /api/plans       POST /api/plans            PATCH /api/plans/:id
GET   /api/payments    POST /api/payments *       POST /api/payments/:id/void *
GET   /api/audit       GET  /api/health
GET   /api/printq/agents
```

`*` needs a 2FA code entered within the last 5 minutes.

### Product internal API (same shape in KAP and PrintQ)

```text
GET   /internal/panel/health
GET   /internal/panel/shops
POST  /internal/panel/shops
PATCH /internal/panel/shops/:id/status
PATCH /internal/panel/shops/:id/plan
POST  /internal/panel/shops/:id/reset-owner-password
```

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
  plan_id uuid references plans(id),
  paid_until date,
  is_protected boolean not null default false,
  db_label text,              -- a note such as which Atlas account, never the URI
  notes text,
  created_at timestamptz not null default now(),
  unique (product, slug),
  unique (product, external_id)
);

create sequence invoice_seq;

create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  shop_id uuid not null references shops(id),
  amount_paisa bigint not null check (amount_paisa > 0),
  method text not null check (method in
    ('cash','jazzcash','easypaisa','bank','raast','other')),
  reference text,
  period_from date not null,
  period_to date not null check (period_to > period_from),
  recorded_by uuid not null references admin_users(id),
  voided_at timestamptz,      -- mistakes are voided, not deleted
  created_at timestamptz not null default now()
);

-- a voided entry can be entered again correctly
create unique index payments_reference_uniq
  on payments (method, reference) where voided_at is null;

create table audit_logs (
  id bigserial primary key,
  admin_id uuid references admin_users(id),
  action text not null,
  shop_id uuid references shops(id),
  details jsonb,
  ip inet,
  request_id uuid,
  created_at timestamptz not null default now()
);
```

The API's database user gets only `INSERT` and `SELECT` on `audit_logs`. Migrations run with a different user.

## 6. Security

### Three kinds of login, kept apart

| Who | Signs in at | Account stored in | Proof on each request | What stops crossover |
|---|---|---|---|---|
| Super admin | `panel.renderforge.pk` | `renderforge_control` | Server session cookie, after 2FA | Own table, domain and cookie |
| KAP shop staff | The shop's domain | That shop's database | KAP's JWT with `tid` | `tid` picks the database, and the session is looked up there |
| PrintQ shop staff | PrintQ `/panel` | `printq` | PrintQ's existing login | `shop_id` plus row-level security |

A shop account can never open the panel, and the panel never logs in as a shop.

### Admin login

- No signup page. The first admin is created by a command line script.
- Argon2id (at least 19 MiB memory, 2 iterations). TOTP is mandatory, its secret encrypted with AES-256-GCM, each code usable once, recovery codes hashed.
- Sessions are server side, not JWT, so you can revoke them at once. Random 32-byte token, only its SHA-256 stored, new token after 2FA.
- Cookie `__Host-rf_session`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`. 30 minutes idle, 12 hours maximum.
- Check the `Origin` header on every non-GET request.
- Slow down repeated failures per IP and account. Avoid a hard lock that lets a stranger lock you out.
- Security headers with a strict CSP, small body limit, unknown input fields rejected.
- Set `trustProxy` to your reverse proxy only, or client IPs can be faked.
- Optional extra door: Cloudflare Access in front of the panel.

### Panel to product calls

Each product has its own secret. Headers: `X-RF-Timestamp`, `X-RF-Request-Id`, `X-RF-Actor`, `X-RF-Signature`.

```text
signature = HMAC_SHA256(secret,
  timestamp \n requestId \n actor \n METHOD \n pathWithQuery \n sha256(rawBody))
```

The product rejects the call if the time is off by more than 60 seconds, if the signature does not match (constant-time compare), or if the request ID was already used (keep IDs for 5 minutes in its database; KAP uses `kap_registry`, never a shop database). In Express, keep the raw body with the `verify` option of `express.json()`. Creating a shop is safe to retry because it is keyed on the panel's shop ID.

## 7. KAP: one database per shop

Each database holds one shop, so the 10 models need **no `tenantId` and no schema change**. `Company.findOne()` stays correct. What changes is which connection a model is bound to.

### 7.1 Release A: refactor only, still one shop

```js
// each model file: export the schema instead of the model
export default saleSchema;

// tenancy/connections.js
mongoose.set('bufferCommands', false); // any leftover global model call now fails

const cache = new Map();

export function getShopDb(shop) {
  if (!cache.has(shop.slug)) {
    const conn = mongoose.createConnection(shop.uri, {
      maxPoolSize: 10,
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

(Written as ES modules. Adjust if KAP uses CommonJS.)

Checklist:
- Remove the global `mongoose.connect()`. This is the guard against one shop reading another's data.
- Replace `mongoose.startSession()` with `req.db.startSession()`, or transactions will fail.
- Utilities that import models (notifications, audit, stock checks) receive `models` as an argument.
- Scheduled jobs and scripts choose a shop explicitly.
- Add a test that fails if a controller imports a model file directly.

Ship this alone, watch it for a week, then start Release B.

### 7.2 Release B: registry, more shops, panel control

Registry entry:

```js
{
  slug: 'kap',
  origins: ['https://kap.itrcpak.com'],
  uriEnv: 'MONGO_URI',   // live shop: string stays where it is (use your real variable name)
                         // new shops store uriEncrypted instead
  status: 'active',
  limits: {},            // empty means unlimited
  protected: true
}
```

The script that adds this entry writes only to `kap_registry`.

**Which shop is this request for?**
- Before login: the browser's `Origin` header (or `Host` if same origin), matched against the registry.
- After login: the `tid` inside the verified JWT. If the request's origin belongs to a different shop, reject it.
- A token with no `tid` was issued by the old code, so it belongs to the live shop and staff stay logged in. Apply the same rule to any refresh tokens, and remove this fallback once old tokens have expired.
- Users and sessions live inside each shop's database, so one shop's token finds no session in another.

A suspended shop is rejected on every request, not only at login. Cache registry entries for 30 seconds and clear the cache on a status change. CORS allows only the origins in the registry, plus the live domain from an environment variable.

If the registry cannot be read, the live shop still works from its environment variable. If the panel is down, all shops keep working.

### 7.3 Adding a shop

1. In that shop's Atlas account: create the cluster and a database user with `readWrite` on only that database. Allow only your server's IP.
2. In the panel: enter name, subdomain, owner, plan and connection string.
3. Panel saves the shop as `provisioning` and calls KAP. Neither side logs the string.
4. KAP refuses the string if the database already has data (this blocks pasting the live shop's string by mistake). A marker with the panel's shop ID allows a safe retry.
5. KAP creates indexes, the company record and the owner user, encrypts the string and saves the registry entry.
6. Add DNS and SSL for `<slug>.kap.renderforge.pk`. The panel shows the temporary password once.

If creation fails, press Retry and paste the string again. The API cannot change an existing shop's connection string; that needs a manual script.

Later schema or index changes must be applied to every shop database. Use a script that reads the registry, and run it on a test shop first and the live shop last.

### 7.4 Fixes to include

- Disabled users can still log in. Block with `if (user.isActive === false)`, so old records without the field are not locked out. First run a read-only count of who is disabled.
- Rate-limit login, and check that email and password are strings.
- Check plan limits on the server (for example `maxEmployees`, `maxProducts`).
- Put each new shop's Cloudinary uploads in its own folder (`kap-shops/<slug>/`). KAP's files stay where they are, so a new shop's upload cannot replace them.
- New shops must not get the hardcoded KAP name, logo links or default company on invoices and PDF or Excel exports. Keep the current fallback for the `kap` shop only, so its documents look the same.
- Categories are fixed to excavator parts. If a new shop needs others, make the list a per-shop setting. KAP keeps its list.

### 7.5 KAP client

- Keep `kap_offline` and current storage keys. Separate subdomains already separate shops in the browser.
- Never clear offline storage while unsynced entries exist.
- Use one `VITE_API_URL`.
- New shops get their own name and logo. Per-shop colors can wait.
- Test the upgrade: install the old app, save data offline, deploy the new one, confirm the data is still there.
- A sync rejected because the shop is suspended must keep the queued entries.
- Your Core 2.0 redesign (`ui-redesign` branch): push it if you have not. Its checks ran against a mock API, so test it on the restored copy, then release it on its own. Do not send it and the multi-shop change to the live shop in one deploy. The same applies to a Node.js version upgrade.

## 8. PrintQ

Keep one database with `shop_id` and RLS. A database per print shop is not needed.

1. Connect `apps/api` to PostgreSQL through Drizzle. It currently runs on a JSON `localStore`. If that file holds any real shop, import it first. Use the `withTenant()` helper and RLS SQL you already have in `packages/db`.
2. The API's database role must not own the tables and must not have `BYPASSRLS`, otherwise RLS is skipped. Set the shop with `set_config('app.shop_id', $1, true)` inside each transaction.
3. The internal panel routes use a separate database role that can see all shops.
4. Block suspended shops at login, in `requireShopAuth` and in public QR ordering, and disconnect their sockets.
5. Enforce `maxStaff` and `maxPrinters`. Create a subscription record at registration. The panel sends the plan slug and paid-until date; keep slugs matching PrintQ's `plans` rows, and update `shops.plan_id` and `subscriptions` in one transaction.
6. Add `/internal/panel/*`, an `external_panel_id` column on shops for safe retries, and a read-only agents list (`GET /internal/panel/agents`). Self-registered shops appear in the panel through Sync.
7. Turn the old `/admin` off with a flag once the panel is proven.

## 9. Panel screens

1. Login and 2FA.
2. Dashboard: shops by product and status, money collected this month, expiring within 7 days, product health.
3. Shops: list and filters, new shop form (KAP asks for a connection string, PrintQ does not), shop page with status, plan, payments and password reset.
4. Billing: plans, manual payments, invoice number and printable receipt, paid-until date, WhatsApp reminder. Reactivating is a button you press.
5. PrintQ agents: shop, device, online status, version, last seen.
6. Audit log.

## 10. Public site (renderforge.pk)

Next.js, mostly static: home, products, project case studies, contact. Content moves from your `Portfolio` repo into a TypeScript file. Contact form sends email, with a WhatsApp link. Brand: crimson `#CF0E21`, black and white, SVG logos made from your four JPEGs. No admin link and no database.

## 11. Phases

| Phase | Work | Done when |
|---|---|---|
| 0 | Backup, restore test, dev copy | Counts per collection match |
| 1 | Release the KAP UI redesign on its own | Screens work on the copy, then live |
| 2 | KAP Release A | All screens work on the copy. Live indexes are the same before and after deploy |
| 3 | Control database, panel API, login | No access without 2FA. Altered or replayed calls are rejected |
| 4 | KAP Release B, panel screens, billing | Tests below pass |
| 5 | PrintQ on PostgreSQL, adapter | RLS tests pass. Suspended shop is fully blocked |
| 6 | Public site (can run in parallel) | Live, contact form delivers |
| 7 | Production cutover | Live shop staff work as usual |

Phase 4 tests, using two test shops plus the copy:
- Shop B's token cannot read or change anything in shop A.
- Suspending shop B does not affect shop A.
- With the panel or registry stopped, the live shop still works.
- A non-empty database is refused when creating a shop.
- A new shop's logo upload does not change KAP's logo.

## 12. Hosting

Run the APIs as long-running processes, not serverless, because they keep database connections open and PrintQ uses sockets. Recommended: one small VPS with Docker and Caddy, which also gives a fixed IP for Atlas allow-lists. Give each service its own container and environment file. A VPS means you must patch it and watch backups yourself.

- PrintQ also needs its worker and Redis on the server.
- Moving the live KAP API to the VPS is its own step, after the code releases are stable. Until then, new shops' clusters must allow the address of its current host.
- Each night, back up both PostgreSQL databases, `kap_registry` and every KAP shop database, encrypted and off the server.
- Keep an offline copy of the encryption keys. Without them the stored connection strings cannot be read.

## 13. Main risks

| Risk | Protection |
|---|---|
| Live data lost or changed | Section 1 rules, tested restore, two-step release |
| One shop sees another's data | Separate databases, no global connection, `tid` check, tests |
| Panel broken into | 2FA, short sessions, fresh code for risky actions, no database strings stored |
| Server broken into | It can decrypt shop strings, so patch it, restrict SSH, give each database user minimum rights |
| A shop owner changes their Atlas password or IP list | Only that shop goes down. Panel health shows it |

## 14. To confirm

1. Is the live shop on a free Atlas cluster, and where does the KAP API run today?
2. For new shops, will you own each Atlas account, or will the shop owner? The code is the same, but an owner can see raw data and can cut off access.
3. Does PrintQ have any real shops yet?

## Sources

- Node.js releases: https://nodejs.org/en/about/releases/
- Node.js 26 LTS status: https://seahawkmedia.com/md/development/nodejs-lts-versions/
- Fastify support status: https://tuxcare.com/blog/fastify-eol/
- Atlas backups: https://www.mongodb.com/docs/atlas/backup-restore-cluster.md
- Free cluster snapshots: https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/
