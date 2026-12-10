# Proposal: Browser verification harness for Modo Automatización

## Intent

`automatizacion-lienzo-de-bloques` and `automatizacion-rutinas-y-contador` are
logic-complete but unarchivable: 8 tasks (`1.16`, `2a.13`, `2b.8`, `3.8`, `4.4`,
`4.5`, `7.4`, `7.5`) all read *"manual browser check — no browser available."*
None is a logic gap. The gate is permanently stuck, so finished work cannot
reach `production`. This change buys a repo-versioned, repeatable browser gate
instead of a check nobody can ever perform.

## Scope

### In Scope

- `scripts/probar-navegador-automatizacion.mjs` — `playwright-core`, pinned
  `executablePath: "/usr/bin/chromium"`, `vite dev` as a managed child process
  killed in a `finally`, DOM/computed-style assertions, exit `1` on failure.
- Demo-mode seeding via `addInitScript` (`edutic_demo_mode`,
  `typely_automatizacion_v1:demo`).
- `scripts/fixtures/automatizacion/*.json` — v1, v2, v2-with-routines.
- `.preview-automatizacion-navegador/` screenshots + its `.gitignore` entry.
- One `import.meta.env.DEV`-gated stepping hook in `AutomatizacionPage.tsx`,
  shaped exactly like `TormentaPage.tsx`'s.
- One devDependency: `playwright-core`.

### Out of Scope

- Golden-image pixel comparison (animated mode; goldens produce noise, not signal).
- E2E for the rest of TYPELY (Órbita, islands, auth).
- Any change to game rules, balance, or UI copy.
- A test runner in `package.json` beyond that single devDependency.
- CI wiring. No `.github/workflows/` (CLAUDE.md §13).

## Capabilities

### New Capabilities

- `automatizacion-verificacion-navegador`: the browser gate — what it must
  assert, what it may only screenshot, and what stays human.

### Modified Capabilities

- None. The two blocked changes' artifacts are not touched by this change.

## Approach

Exploration approach A. `playwright-core` + system Chromium removes the
aarch64 browser-download risk entirely. `vite dev` skips the `tsc --noEmit`
build. Rules stay owned by `probar-automatizacion.mjs`; this harness only
proves UI wiring. Assert from a stopped state first, `reducedMotion: "reduce"`
second, the `DEV` hook only for `4.4`'s pause/unwind.

## Closure claim (deliberately not rounded up)

| Task | Outcome |
|---|---|
| `4.5`, `7.5`, `4.4`, `7.4`, `1.16` | Close fully |
| `2a.13` | Automated transform + no-scroll assertion; "looks right" stays a human-eyeballed screenshot |
| `2b.8`, `3.8` | Logic sub-claims close; **residual stays open** |

The residual is `RADIO_ENCASTRE = 28` px real-finger reachability on a physical
touch Chromebook. Emulated touch hits an exact pixel — stricter than a finger —
so no browser automation can honestly prove it. **After this change the two
blocked changes are archivable only once that residual is either performed by a
human or explicitly accepted**; it is already an open question in
`automatizacion-lienzo-de-bloques/design.md`.

## Affected Areas

| Area | Impact | Description |
|---|---|---|
| `scripts/probar-navegador-automatizacion.mjs` | New | The harness (Spanish comments, repo convention) |
| `scripts/fixtures/automatizacion/*.json` | New | Three schema snapshots |
| `src/pages/automatizacion/AutomatizacionPage.tsx` | Modified | One `DEV`-gated hook — **this file is among the 12 uncommitted files**; see Branch & sequencing |
| `.gitignore` | Modified | One line |
| `package.json` | Modified | One devDependency |

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| aarch64 `chromium.launch()` fails | Med | **Top risk. Task 0: cheap fail-fast launch probe before any harness code.** System Chromium is aarch64-native |
| Dev hook leaks to production | Low | Grep the built `dist/` for the hook name — proof, not analogy |
| Port collision with `5210` | Med | Distinct port; fail loudly, never attach to a live server |
| Fixture drift vs. schema | Med | Generate at least one fixture from `estadoInicial()` via the existing esbuild technique |
| Residual read as "done" | Med | Named explicitly above and in the spec |

## Rollback Plan

No auth/RBAC, no migration, no deploy-pipeline change. Everything except the
hook is additive tooling: deleting `scripts/probar-navegador-automatizacion.mjs`,
`scripts/fixtures/automatizacion/`, the `.gitignore` line and the devDependency
restores the prior state exactly.

The only production-reachable surface is the `DEV`-gated hook. Roll it back by
reverting that one hunk in `AutomatizacionPage.tsx`. Prove its absence from the
shipped bundle — do **not** assume the gate works by analogy with Órbita:

```bash
npm run build
grep -r "__automatizacionPaso" dist/   # must return nothing
```

That grep is a required acceptance check, not an optional one.

## Branch & sequencing

- **Targets `dev`**, via a branch off `dev`. Never `production` (CLAUDE.md §17).
- The working tree holds 12 uncommitted files on `fix/lienzo-ajustes` (user-owned
  WIP, ~719 insertions). **`src/pages/automatizacion/AutomatizacionPage.tsx` is
  one of them**, and it is the single app file this change edits. That is a
  direct collision, not a theoretical one.
- **Hard prerequisite:** the WIP on `fix/lienzo-ajustes` MUST be committed
  before the `DEV`-gated hook is added. Editing a file that already carries
  ~24 lines of uncommitted user changes risks mixing this change's hunk into
  someone else's unreviewed work, and makes the rollback below — "revert that
  one hunk" — impossible to perform cleanly.
- Everything else in scope (`scripts/probar-navegador-automatizacion.mjs`, the
  fixtures, `.gitignore`, `package.json`) touches no uncommitted file and can
  proceed immediately. Only the hook waits.
- Sequencing: the harness may be authored in parallel, but the run that closes
  the 8 tasks must execute against the merged state of `fix/lienzo-ajustes`.
  Asserting against a moving canvas produces a receipt for code that no longer
  ships.

## Delivery forecast

`delivery_strategy: auto-chain`, budget 800 lines. Estimate: harness 200–350,
fixtures 60–120, hook ~15, `.gitignore` + `package.json` ~4 → **roughly 300–500
changed lines**. **Chaining not expected**; single PR into `dev`. Two work-unit
commits keep it reviewable: (1) devDependency + launch probe + harness skeleton,
(2) fixtures, assertions and the `DEV` hook with its `dist/` grep proof. If the
harness lands at the top of the range plus a programmatic fixture generator,
promote (2) into a chained PR.

## Spanish-facing copy

None produced. No user-facing string changes. The harness's own comments follow
the repo's existing Spanish convention, matching `probar-automatizacion.mjs`.

## Success Criteria

- [ ] `node scripts/probar-navegador-automatizacion.mjs` boots Chromium on
      aarch64, runs, and exits `0`.
- [ ] Tasks `4.5`, `7.5`, `4.4`, `7.4`, `1.16` close on automated assertions.
- [ ] `2a.13` closes its transform/no-scroll assertions; its screenshot is written.
- [ ] `2b.8` and `3.8` close their logic sub-claims and carry the named
      `RADIO_ENCASTRE` residual forward, unrounded.
- [ ] `npm run build` passes and `grep -r "__automatizacionPaso" dist/` is empty.
- [ ] The 12 uncommitted files on `fix/lienzo-ajustes` are untouched.

## Proposal question round (auto mode — assumptions for review)

Execution mode is `auto`, so these were not asked. Correct any that are wrong:

1. Closing 5 of 8 tasks and narrowing 3 is acceptable progress — the two blocked
   changes are *not* expected to become archivable without a human decision on
   the `RADIO_ENCASTRE` residual.
2. A `DEV`-gated hook in shipped page code is an acceptable price for `4.4`, on
   the Órbita precedent.
3. This harness is for developers and agents, not a classroom-facing artifact;
   it never runs in CI, matching the repo's deliberate no-autodeploy stance.
