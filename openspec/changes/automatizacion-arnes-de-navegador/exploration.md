# Exploration — Browser verification harness for Modo Automatización

> Phase: `sdd-explore`. Artifact store: `openspec`. Change:
> `automatizacion-arnes-de-navegador`.
>
> Every environment claim below was independently re-verified by the
> orchestrator against the working tree before this file was written.

## Current state

Two live SDD changes — `automatizacion-lienzo-de-bloques` and
`automatizacion-rutinas-y-contador` — are logic-complete but blocked from
archive by exactly **8 open tasks**: `1.16`, `2a.13`, `2b.8`, `3.8` and
`4.4`, `4.5`, `7.4`, `7.5`. Every one of them has the same shape: *"manual
browser check — NOT PERFORMED, no browser available."* None is a logic gap.
All of them are visual or touch verification against the real running page.

### The existing verification convention

`scripts/probar-automatizacion.mjs` is the pattern to mirror. It esbuild-
bundles the real `src/utils/automatizacion/{motor,programa,interprete,almacenamiento}.ts`
and `src/data/automatizacion/balance.ts` on the fly, so the rules are never
duplicated. It runs named `prueba(...)` assertions with a red/green console
reporter, writes only to the gitignored `.preview-automatizacion/`, and exits
`1` on any failure — a CI-friendly gate. Its comments are Spanish, matching
repo convention. It never touches a browser or the DOM.

The new harness must be a sibling with the same philosophy: **drive the real
app, never re-implement the rules**. Playwright proves UI wiring (drag hit
tests, disabled states, migration through the UI); `probar-automatizacion.mjs`
keeps owning rule correctness. The two are complementary, not overlapping.

### Reaching the mode

The route is `/automatizacion` in `src/App.tsx:226`, lazy-loaded, nested
inside `<ProtectedRoute roles={["alumno"]}>` and wrapped in
`<SoloEnComputadora>`. Reaching it needs an authenticated `alumno` session.

The unlock is **demo mode**. `src/utils/storage.ts:17` defines
`DEMO_MODE_KEY = "edutic_demo_mode"`, and `src/hooks/useAuth.tsx:74` checks it
first, synchronously, inside the auth-bootstrap effect, returning the full
`DEMO_USER` (id `"demo"`, role `alumno`) **without ever calling
`api.bootstrap()`**. Seeding that key before first paint yields a complete,
network-free session.

`AutomatizacionPage.tsx` then derives `usuario = user.id` → `"demo"`, and
`src/utils/automatizacion/almacenamiento.ts:76` resolves the storage key via
`clave(usuario)`:

```ts
const CLAVE = "typely_automatizacion_v1";
const CLAVE_DEMO = "typely_automatizacion_demo_v1";
function clave(usuario: string | null): string {
  return usuario ? `${CLAVE}:${usuario}` : CLAVE_DEMO;
}
```

So a fixture needs exactly two pre-seeded `localStorage` keys:
`edutic_demo_mode` and `typely_automatizacion_v1:demo`. (`CLAVE_DEMO` is the
null-user fallback and is not the path demo mode takes — verified.)

`validarCampo()` accepts `schemaVersion` 1, 2 and 3 and migrates v1/v2 in
place; the current write version is `3` (`almacenamiento.ts:294`). That is
precisely the surface tasks `1.16`, `4.5` and `7.5` need exercised.

### Timing and determinism surface

`src/data/automatizacion/balance.ts` holds `msPorAccion: 650` (ship movement),
`msPorEtapa: 3000` (crystal growth) and `dtMaximoMs: 250`. None is currently
overridable from outside — there is no escape hatch for Automatización.

> **Correction, applied after `sdd-design`.** This exploration originally said
> `msPorAccion` was driven by `requestAnimationFrame`. It is not. There are
> **two independent clocks**, verified in the tree:
> `AutomatizacionPage.tsx:274` is `setTimeout(siguiente, msPorAccion(e))` — the
> interpreter step clock — while `requestAnimationFrame(paso)` at
> `AutomatizacionPage.tsx:176` drives only `avanzarMundo`, the crystal-growth
> clock. `design.md` is authoritative on this point and its ADRs are built on
> the corrected model.

There is, however, a trusted in-repo precedent. `src/pages/orbita/TormentaPage.tsx`
already ships dev-only test hooks: `?bot=N` (`:456`, `:466`),
`window.__tormentaTecla` and `window.__tormentaVivas` (`:605`, `:606`), each
gated behind `import.meta.env.DEV` (`:211`, `:463`, `:603`) — the same gate
`App.tsx` uses to strip `/editor-login` and `/editor-glass` from production.
Automatización should copy that precedent rather than invent a new one.

### Build and serve

`vite.config.ts:36` pins the dev server to port `5210` and proxies `/api` to
production by default (irrelevant here — demo mode never touches `/api`).
`vite preview` requires a prior `vite build`, which runs `tsc --noEmit` first
— slower, and it adds a build-freshness dependency the node harness
deliberately avoids.

`.gitignore` already ignores `.preview-niveles/`, `.preview-orbita/` and
`.preview-automatizacion/`, establishing the output-directory convention.

## Affected areas

Nothing is modified by this exploration. The eventual implementation touches:

- `scripts/probar-navegador-automatizacion.mjs` — new, sibling to the existing harness
- `scripts/fixtures/automatizacion/*.json` — new v1 / v2 / v2-with-routines snapshots
- `src/pages/automatizacion/AutomatizacionPage.tsx` — a `DEV`-gated test hook, shaped like `TormentaPage.tsx`'s
- `.gitignore` — the new screenshot output directory
- `package.json` — one new devDependency (`playwright-core`), deferred to a later phase

## Findings

### 1. Booting the app

Use `vite dev`, spawned as a managed child process, not `vite preview`. It
skips the `tsc --noEmit` + build step before every run and matches the
zero-build philosophy of the existing harness; HMR and the error overlay are
irrelevant to a single scripted navigation. The harness must spawn the
server, poll until it responds, run its checks, and kill the child in a
`finally` — deterministic start and stop, never attaching to a server the
developer happens to have running.

### 2. Seeding state

Use Playwright's `context.addInitScript()`, which runs before any page script
including the auth-bootstrap effect, to write both `localStorage` keys, then
`page.goto("/automatizacion")`.

Fixtures live at `scripts/fixtures/automatizacion/` as plain JSON: one v1
(single `saldo`), one v2 (multi-mineral, no `def`/`call`), and one
v2-with-routines (`def`/`call` nodes, exercising the v2→v3 migration that
tasks `1.16`, `4.5` and `7.5` actually ask about). Proving the *browser*
loads them is the harness's job; re-validating the schema is already
`probar-automatizacion.mjs`'s.

### 3. Automatable vs. genuinely human

| Task | Verdict | How |
| --- | --- | --- |
| `4.5` — pre-existing v2 snapshot still loads and plays | **Fully automatable** | Seed fixture, `goto`, assert HUD/node count via DOM |
| `7.5` — same, plus a Slice-1-only snapshot | **Fully automatable** | Same technique, second fixture |
| `1.16` — child's routine still displays, `Hacer A` runs identically | **Fully automatable**, screenshot recommended | Assert DOM/HUD before and after; "identically" is partly visual |
| `2a.13` — pan/zoom on touch, HUD not magnified, 1366×768 no-scroll | **Split** | Touch emulation executes the gesture and computed-transform assertions prove the HUD layer stays identity while the canvas layer does not — automatable. "Looks right" is a screenshot; no-scroll has a cheap automatable proxy (`scrollHeight <= innerHeight`) |
| `2b.8` — loose stack, bin/palette delete, depth-1 rejection, connector snap | **Logic automatable; `RADIO_ENCASTRE = 28` is not** | Assert resulting node counts and capacity HUD. Touch emulation hits an exact pixel, which is *stricter* than a real finger — it proves the code path, it cannot prove a finger lands within 28 px on glass |
| `3.8` — bin/palette delete, capacity-full state, `Alt` chords, `RADIO_ENCASTRE` | **Mostly automatable** | "Back is never hijacked" is a genuine automatable proof: press `Alt+ArrowLeft`, listen for `popstate`, assert none fired. Capacity-full state is screenshot + computed style. `RADIO_ENCASTRE` carries the same caveat as `2b.8` |
| `4.4` — `Repetir[Si]` accept/refuse, recursive run, pause, unwind, shop order | **Fully automatable** | Accept/refuse and shop order are DOM assertions. Pause/unwind is state-machine logic reachable by clicking Pausar and reading the DOM, not eyeballing motion |
| `7.4` — cycle numeric slot and pastilla through `"lado"` on 3×3 and 4×4 | **Fully automatable** | Click through the exact `AJUSTES.opcionesRepetir` / `opcionesContador` + `"lado"` set; assert the counter HUD live and after reset |

**Net: 5 of 8 close fully. 2 keep a named residual** (`RADIO_ENCASTRE = 28`
finger reachability in `2b.8` and `3.8` — no browser automation can honestly
prove it, because emulated touch is more precise than a finger). **1
(`2a.13`) splits** into an automated transform assertion plus a screenshot.

The harness must not claim to close `2b.8`, `3.8` or `2a.13` outright. It
closes their automatable sub-claims and leaves a narrower, explicitly named
manual check.

### 4. Screenshot strategy

Screenshots go to a new gitignored `.preview-automatizacion-navegador/`,
following the existing preview-directory convention. Name them
`<task-id>-<short-description>.png` (e.g. `2a13-pan-zoom-1366x768.png`), one
per assertion point, overwritten every run so diffing is a plain file
compare rather than an ever-growing pile.

**Do not adopt golden-image pixel comparison.** This mode animates
continuously; font hinting and GPU rasterization differ across machines, and
any deliberate animation tuning invalidates a golden with no signal about
whether the feature broke. Screenshots are for a human to eyeball; automated
pass/fail comes from DOM and computed-style assertions, which are stable
across renders. This mirrors why `probar-automatizacion.mjs` asserts on
engine state and never on pixels.

### 5. aarch64 — the top technical risk

`~/.cache/ms-playwright` is populated (`chromium-1234`,
`chromium_headless_shell-1234`, `ffmpeg-1011`), so some prior
`playwright install` succeeded on this Raspberry Pi. That does not prove the
binary is aarch64-native and executable rather than a stale or partial
download — Playwright's bundled Chromium has had inconsistent Linux-arm64
coverage across release lines.

**Recommendation: pin `executablePath: "/usr/bin/chromium"`** — the system
Chromium, confirmed present and necessarily aarch64-native. Fall back to the
bundled build only if that path is missing. This inverts Playwright's usual
default deliberately, and it also means `playwright-core` suffices:
`executablePath` needs none of Playwright's browser-download machinery,
which removes the aarch64 risk from the dependency entirely.

### 6. Determinism

Three parts, in order of preference:

1. **Assert from a stopped state.** Most DOM and HUD checks are static-state
   checks (`corriendo === false`) and need no animation handling at all.
2. **`page.emulateMedia({ reducedMotion: "reduce" })`** for the CSS
   transitions that already respect `prefers-reduced-motion` (present in
   `CampoCristales.tsx`). Free, no app changes — but it touches neither of the
   two JS clocks (`setTimeout`-driven interpreter steps, `rAF`-driven crystal
   growth), which are game logic.
3. **A narrow `DEV`-gated hook** for the few checks that must observe a run
   in progress (`4.4`'s pause and unwind), following `TormentaPage.tsx`
   exactly: a `window.__automatizacionPaso()` that steps the interpreter one
   tick synchronously, bypassing `requestAnimationFrame`, so the harness
   asserts on discrete steps instead of racing wall-clock animation.

## Approaches

### A. Playwright via `playwright-core`, `executablePath` → system Chromium, `vite dev` boot — RECOMMENDED

- **Pros:** reuses every convention this repo already trusts (gitignored
  preview dir, Spanish comments, exit-code gate, no vendored rules);
  `executablePath` sidesteps the aarch64 risk; `vite dev` avoids a build
  step; demo-mode seeding needs zero app changes for 5 of 8 tasks.
- **Cons:** needs one new devDependency; the two finger-reachability claims
  stay open no matter how the harness is built and must be named, not
  silently dropped.
- **Effort:** Medium — roughly 200–350 lines by the shape of the existing
  harness, small JSON fixtures, one small `DEV`-gated hook.

### B. Raw CDP against `/usr/bin/chromium --remote-debugging-port`

- **Pros:** no new dependency; maximal control over the binary.
- **Cons:** reinvents navigation, selectors and touch emulation that
  Playwright already provides robustly; far more code for the same coverage;
  no material aarch64 benefit once `executablePath` is used, because
  approach A already solves that.
- **Effort:** High, for a worse outcome.

### C. A browser MCP server

- Rejected. An MCP added with `claude mcp add` does not load into a running
  session, and more importantly it produces no repo-versioned, reproducible
  CI gate. It is a session capability, not an artifact.

## Recommendation

Approach A. A `scripts/probar-navegador-automatizacion.mjs` harness using
`playwright-core` against `/usr/bin/chromium`, booting `vite dev` as a
managed child process, seeding demo mode and snapshot fixtures via
`addInitScript`, asserting on DOM and computed style where possible and
screenshotting only where a human eyeball is the honest answer.

This closes 5 of 8 blocked tasks fully, narrows the other 3 to a small named
residual, and gives both blocked changes a reproducible gate instead of a
permanently open "no browser available" task. The `DEV`-gated stepping hook
should be scoped as narrowly as Órbita's and reviewed as its own small work
unit.

## Risks

- **aarch64 launch (top risk).** A populated Playwright cache does not prove
  a working launch. Mitigated by pinning `executablePath` to the system
  Chromium, but it must be empirically verified at the first real
  `chromium.launch()` during `sdd-apply`, not assumed here.
- **New dependency.** `playwright-core` is not in `package.json`. Adding it
  belongs to an explicit, reviewed task — never bundled silently into an
  unrelated one.
- **Dev-hook leak.** Any `window.__automatizacion*` hatch must be *verified*
  stripped from the production bundle by grepping the built `dist/` output,
  not assumed by analogy with Órbita.
- **Two claims are unautomatable.** `RADIO_ENCASTRE = 28` finger reachability
  in `2b.8` and `3.8` must stay explicitly named as human tasks.
- **Port collision.** `vite.config.ts` pins `5210`; the harness should take a
  distinct port or fail loudly rather than silently attach to a live session.
- **Fixture drift.** Hand-authored JSON can silently stop exercising what it
  claims if the schema moves. Generate at least one fixture programmatically
  from `estadoInicial()` plus a scripted mutation, using the same esbuild
  technique as the existing harness, to keep one fixture schema-honest.
- **Engram unavailable.** `mem_save` fails with `ambiguous_project` for this
  repo (multiple git repos under `~/projects`). This exploration is persisted
  in OpenSpec only.

## Ready for proposal

Yes. The path is concrete and low-risk, and the automatability boundary is
honest. `sdd-propose` must call out explicitly: 5 of 8 blocking tasks close
fully, 3 close partially with a named residual, and implementation requires
one new devDependency plus one small `DEV`-gated hook.
