# RenderForge Execution Roadmap

Master plan: [RenderForge_Implementation_Plan_v4.md](../RenderForge_Implementation_Plan_v4.md)
Confirmed environment & open items: [LIVE_FACTS.md](./LIVE_FACTS.md)
Mandatory agent rules: [AGENT_RULES.md](./AGENT_RULES.md)

---

## Dependency Graph

```mermaid
flowchart LR
  P0["Phase 0: Safety Net & Hostinger Snapshot"] --> P1["Phase 1: KAP UI Release"]
  P0 --> P3["Phase 3: Panel Foundation"]
  P1 --> P2["Phase 2: KAP Release A (+A2)"]
  P2 --> P4["Phase 4: KAP Release B, Onboarding & Billing"]
  P3 --> P4
  P4 --> P7["Phase 7: Hostinger + Neon Go-Live"]
  P3 --> P6["Phase 6: Site & Brand (Parallel)"]
  P6 --> P7
  P4 -.->|"PrintQ local, not blocking"| P5["Phase 5: PrintQ (Local Only; Hosting Deferred)"]
```

---

## Phase Overview

| Phase | Name | Primary Repo(s) | Depends On | Est. Days | Task File |
|---|---|---|---|---|---|
| **P0** | Safety net, Hostinger snapshot & `.env` swap | All (`RenderForge`, `KAP-Software`, `Printing-Software`, `Portfolio`) | — | 1–2 | [phase-0-safety-net.md](./tasks/phase-0-safety-net.md) |
| **P1** | KAP UI redesign release (alone) | `KAP-Software` | P0 | 2–3 | [phase-1-kap-ui-release.md](./tasks/phase-1-kap-ui-release.md) |
| **P2** | KAP Release A (+ A2 security fixes) | `KAP-Software` | P1 | 4–6 | [phase-2-kap-release-a.md](./tasks/phase-2-kap-release-a.md) |
| **P3** | Panel foundation (monorepo, DB, API, 2FA, static UI) | `RenderForge` | P0 | 5–7 | [phase-3-panel-foundation.md](./tasks/phase-3-panel-foundation.md) |
| **P4** | KAP Release B + panel shops, CNIC/logo onboarding & billing | `KAP-Software`, `RenderForge` | P2, P3 | 8–12 | [phase-4-kap-multishop-and-billing.md](./tasks/phase-4-kap-multishop-and-billing.md) |
| **P5** | PrintQ (local build & tests; hosting deferred, non-blocking) | `Printing-Software`, `RenderForge` | P4 | 7–10 | [phase-5-printq.md](./tasks/phase-5-printq.md) |
| **P6** | Public site (`renderforge.pk`) & brand SVGs | `RenderForge`, `Portfolio` (ref) | P3-T01 | 3–5 | [phase-6-site-and-brand.md](./tasks/phase-6-site-and-brand.md) |
| **P7** | Hostinger + Neon go-live & first shop onboarding | `RenderForge`, `KAP-Software` | P4, P6 | 3–5 | [phase-7-infra-cutover.md](./tasks/phase-7-infra-cutover.md) |

---

## Live Status Tracker

| Phase | Tasks | Status | Gate Verified Date | Notes |
|---|---|---|---|---|
| Phase 0 — Safety net | T01 – T09 + T03b (10) | `[x] Complete` | 2026-12-12 | All 4 repos in Git; `kap_copy` verified 100%; T09 skipped per user |
| Phase 1 — KAP UI release | T01 – T05 (5) | `[x] Already live on Hostinger` | 2026-12-12 | Live `dba1352` / Core 2.0 HTML verified |
| Phase 2 — KAP Release A (+A2) | T01 – T12 (12) | `[~] In progress` | — | `P2-T01`..`T10` done (`14/14` Vitest pass); `P2-T11` local `kap_copy` `INDEX_DIFF_COUNT=0` & deploy guide ready for Hostinger deploy |
| Phase 3 — Panel foundation | T01 – T11 (11) | `[x] Complete` | 2026-12-12 | All 11 tasks done; `build`, `typecheck`, `lint`, and `7` Vitest suites (`20/20` tests) green on `renderforge_test` |
| Phase 4 — KAP Release B & Billing | T01 – T21 (21) | `[x] Complete` | 2026-12-12 | All 21 tasks done; KAP Release B (`35/35` Vitest), client `kap`+`generic` builds, Panel API (`29/29` incl. `phase4-gate.test.ts` w/ 0 diff on `kap_copy`), and Release B deploy runbook ready |
| Phase 5 — PrintQ (local, non-blocking) | T01 – T12 (12) | `[ ] Not started` | — | Hosting deferred |
| Phase 6 — Site & brand | T01 – T07 (7) | `[x] Complete` | 2026-12-12 | All 7 tasks done; 22 static/SSG pages + `/api/contact` + `sitemap.xml`/`robots.txt` verified (`23/23` total Vitest tests pass) |
| Phase 7 — Hostinger + Neon go-live | T01 – T12 (12) | `[ ] Not started` | — | |

**Total Tasks:** 90 tasks across 8 phases (78 blocking go-live + 12 non-blocking local PrintQ tasks).

---

## How to Use the Task Files

1. Read [AGENT_RULES.md](./AGENT_RULES.md) and [LIVE_FACTS.md](./LIVE_FACTS.md) before starting any work session.
2. Open the active phase file in `docs/tasks/`. Check **Entry Conditions** at the top of the file.
3. Pick the lowest unticked task (`- [ ] Done`) whose `Depends on` tasks are all ticked (`- [x] Done`).
4. Follow the numbered `Steps` carefully—do not add scope beyond the task.
5. Run every command in `Verify` using Windows PowerShell 5.1 (`;` instead of `&&`, checking `$LASTEXITCODE`).
6. Tick `- [x] Done`, paste a 1–3 line summary of the verified output underneath, and commit with `git commit -m "P<phase>-T<nn>: <title>"`.
7. When every task in a phase is ticked, confirm the **Exit Gate** at the top of the phase file and update the **Live Status Tracker** above.
