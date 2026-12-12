# RenderForge Live Environment & Confirmed Facts

Last updated: 12 December 2026. **Never commit secrets, URIs, or passwords to this file.**

---

## Confirmed Facts

- **KAP API (`kapi.itrcpak.com`):** Hosted on **Hostinger** (shared/web hosting Node.js). Live `/api/version` verified on 2026-12-12: commit `dba1352` (`2026-12-10`), matching `d:\projects\KAP-Software\backend\version.json`.
- **KAP Client (`kap.itrcpak.com`):** Hosted on **Hostinger** (`public_html` static SPA). Live HTML verified on 2026-12-12: matches `d:\projects\KAP-Software\client\index.html` (Core 2.0 redesign is already live; `KAP-Software-backup-2026-12-09` is older commit `8627846` from `2026-10-15`).
- **KAP Live Database (`kap_database`):** Hosted on **MongoDB Atlas** (cluster tier not yet confirmed). Live backend env var keys (names only): `PORT`, `MONGO_URI`, `JWT_SECRET`, `NODE_ENV`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- **Local DB Snapshot & Secrets:** Live `.env` moved outside all repos to `D:\secrets\kap\backend.live.env` (`P0-T03b`). Read-only Atlas archive saved at `D:\backups\kap\kap-2026-12-12.archive.gz` (`821,813` bytes, restored to local `kap_copy` with 100% count match) and live index baseline saved at `RenderForge/docs/live-indexes-2026-12-12.json`.
- **KAP Git Repositories:** `KAP-Software/backend` (`isyedsanaullah/kap-new-backend.git`, tagged `live-baseline` at `dba1352`) and `KAP-Software/client` (`isyedsanaullah/kap-frontend.git`, tagged `live-baseline` at `2f79fc6`) are independent Git repos.
- **Live KAP Shop Ownership & Rules:**
  - Owned by another shop owner; primary login is `admin@kap.com`.
  - `admin@kap.com` and its password must **never** be changed, and live `kap_database` data must never be modified, seeded, or migrated.
  - Marked `is_protected: true` in `panel.renderforge.pk`.
- **Backup Folder (`KAP-Software-backup-2026-12-09`):** Verified older pre-redesign snapshot (`8627846`, `2026-10-15`); live `KAP-Software/backend` (`dba1352`) and `KAP-Software/client` (`2f79fc6`) already match production.
- **Local `.env` Safety:** In-repo `KAP-Software/backend/.env` points strictly to `mongodb://localhost:27017/kap_copy` with `KAP_ENV=dev` and blank Cloudinary vars.
- **New KAP Shops:** Each new shop uses a **completely separate MongoDB Atlas account** and credentials (not a project inside Sanaullah's Atlas organization). Their encrypted connection strings live in `kap_registry`.
- **PrintQ (`Printing-Software`):** Confirmed **demo data only** (`Peshawar Laser Print` in `.data/printq-dev-db.json`); still in development with no real shops to migrate. **Hosting deferred** (shared hosting lacks PostgreSQL, Redis, and inbound WebSockets); continue building/testing locally only.
- **Hosting Topology:** Hostinger shared/web hosting (Node.js 24 LTS supported; Fastify and Next.js supported; idle apps sleep & wake on request; 120s request timeout; hPanel cron for scheduled jobs; no inbound WebSockets or always-on workers) + **Neon PostgreSQL** for `renderforge_control` + super admin's free Atlas account for `kap_registry` + RenderForge Cloudinary account (`RF_CLOUDINARY_*`) for new shops' logos and uploads. **No VPS.**
- **Local Dev Engines (Windows):** Native **MongoDB Server 8.2** running on `127.0.0.1:27017` and native **PostgreSQL 18.4** running on `127.0.0.1:5432` (no Docker Desktop required locally).
- **Portfolio Social Links:**
  - GitHub: `https://github.com/isyedsanaullah`
  - LinkedIn: `#` (placeholder)

---

## Open Items to Confirm Later (Do Not Block Phase 0)

| # | Item | Blocks |
|---|---|---|
| 1 | Atlas tier of the live `kap_database` cluster | Reference / backup notes |
| 2 | Hostinger plan name & server location (sets Neon region) | Phase 7 (`P7-T01`, `P7-T02`) |
| 3 | Whether SSH access is available on Hostinger | Phase 7 (`P7-T01`) |
| 4 | Whether hPanel allows nested `<slug>.kap.renderforge.pk` subdomains | Phase 7 (`P7-T07`) / fallback `<slug>.renderforge.pk` |
| 5 | Who creates each new shop's Atlas account (shop owner or user on their behalf) | First real new shop (`P7-T07`) |
| 6 | Whether `renderforge.pk` DNS is managed at Hostinger | Phase 7 (`P7-T01`, `P7-T04`) |
| 7 | Confirm RenderForge Cloudinary account (`RF_CLOUDINARY_*`) setup for logos & new shop uploads | Phase 4 deploy / Phase 7 (`P7-T05`) |
