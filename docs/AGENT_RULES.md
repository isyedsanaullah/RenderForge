# RenderForge Development Agent Rules

Follow these 11 rules strictly on every task across all repositories (`RenderForge`, `KAP-Software`, `Printing-Software`, `Portfolio`):

1. **Never connect to the live `kap_database` or any `mongodb.net` URI** except for the explicit read-only commands named in `P0-T05`, `P0-T06`, `P2-T11`, and `P2-T12`. Before running anything in `KAP-Software`, verify `backend\.env` points to `localhost` (`Select-String backend\.env -Pattern 'mongodb.net'` must return zero matches). Never open a production client build locally.
2. **Never commit `.env` or `.env.*` files** (only `.env.example` is allowed). Run `git ls-files` or `git diff --cached --name-only` before every commit to verify no secrets or environment files are staged.
3. **Execute one task at a time in ID order.** Do not start a task until every task listed under `Depends on` has `- [x] Done` ticked.
4. **Run every command in `Verify` before ticking a task.** Tick `- [x] Done` only when every check passes, and paste a short 1–3 line verification result directly beneath the checkbox.
5. **Commit after each completed task** using the exact commit message format:
   `P<phase>-T<nn>: <title>` (for example, `P2-T03: Add per-shop connection manager`).
6. **Never change live KAP contracts:** Do not alter existing error codes or messages (`DATABASE_UNAVAILABLE`, `DATABASE_TIMEOUT`, `SESSION_REVOKED`, `SESSION_EXPIRED`), browser storage keys (`kap_token`, `kap_user`, `kap_offline`), the live `JWT_SECRET`, or the live domains (`kap.itrcpak.com`, `kapi.itrcpak.com`).
7. **Production deployments and hPanel actions are executed by the user only.** Agents prepare builds, verify locally, and write clear step-by-step deploy instructions—never deploy to production autonomously.
8. **Stop and ask the user immediately** when any `Stop and ask if` condition triggers, when a test or build fails twice in a row, or when a file on disk differs significantly from what the task steps describe.
9. **Windows PowerShell 5.1 syntax:** Never chain commands with `&&` or `||`. Use `;` and check `$LASTEXITCODE` (or `$?`) between commands.
10. **Never alter the live owner `admin@kap.com` or its password, and never write to `kap_database`.** `KAP-Software` live data belongs to the shop owner; the super admin never resets or changes `admin@kap.com`.
11. **Live code snapshot before every deploy:** Before any production deploy, the user downloads the current live code from Hostinger to `D:\backups\kap\live-code-<date>\`. The agent must check that this snapshot folder exists before writing deploy steps.
