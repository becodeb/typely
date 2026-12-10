# Automatizacion Verificacion Navegador Specification

## Purpose

Defines the browser verification harness that closes the 8 tasks blocked on
"manual browser check — no browser available" across
`automatizacion-lienzo-de-bloques` and `automatizacion-rutinas-y-contador`.
The harness proves UI wiring only; rule correctness stays owned by
`scripts/probar-automatizacion.mjs`.

## Requirements

### Requirement: Harness Lifecycle

The harness MUST boot its own `vite dev` child on a port distinct from the
pinned `5210` (`vite.config.ts:36`), poll until it answers, run its checks,
and kill the child in a `finally` block on any outcome. It MUST NOT attach to
a pre-existing server, MUST exit `1` on any failure and `0` clean, matching
`scripts/probar-automatizacion.mjs`'s contract.

#### Scenario: Clean and failing runs both terminate the child

- GIVEN port `5210` is already occupied
- WHEN the harness boots its own server on a distinct port and runs
- THEN it exits `0` on all-pass or `1` on any failure, and no `vite` child survives either way

### Requirement: Session Seeding

The harness MUST reach `/automatizacion` (`ProtectedRoute roles={["alumno"]}`)
with zero `/api` calls, by seeding `localStorage["edutic_demo_mode"] = "true"`
before first paint.

#### Scenario: Demo alumno reaches the mode without the API

- GIVEN `edutic_demo_mode` is seeded before navigation
- WHEN the harness navigates to `/automatizacion`
- THEN the mode renders for the demo alumno and no `/api` request occurs

### Requirement: Snapshot Fixtures

The harness MUST load fixtures at `typely_automatizacion_v1:demo` and prove
each opens and plays: a v1 snapshot, a v2 snapshot with no `def`/`call`
nodes, and a v2 snapshot carrying routines. `validarCampo()` accepts
`schemaVersion` 1–3 and migrates in place (current write version: 3).

#### Scenario: Each fixture shape loads and migrates

- GIVEN one fixture is seeded at the demo key
- WHEN the harness navigates to `/automatizacion`
- THEN the field renders the fixture's expected state with no load error

### Requirement: Task 4.5 / 7.5 closure — old-snapshot round-trip

Loading a pre-v3 snapshot MUST leave the field playable: node/HUD state
asserted after load, then at least one action run with its resulting state
change asserted.

#### Scenario: Legacy snapshot plays after migration

- GIVEN a v2 fixture with no routines is seeded
- WHEN the field loads and one action runs
- THEN the DOM/HUD reflects the expected post-action state

### Requirement: Task 1.16 closure — inherited routine display and run

A routine authored elsewhere MUST display in the palette and `Hacer A` MUST
run it identically to its expanded block sequence.

#### Scenario: Inherited routine runs identically

- GIVEN a v2-with-routines fixture defining routine `A`
- WHEN `Hacer A` executes
- THEN the resulting state matches running the routine's blocks directly

### Requirement: Task 4.4 closure — nested Repetir[Si], recursion, shop order

`Repetir[Si]` MUST be accepted inside a routine body and refused at a 3rd
nesting level. A recursive routine MUST run, pause, and unwind at the depth
bound. The routine card MUST be purchasable in the shop in its defined order.

#### Scenario: Depth bound rejects; recursion pauses and unwinds

- GIVEN a routine with `Repetir[Si]` nested two levels deep
- WHEN a 3rd nested `Repetir[Si]` is dropped, and separately a recursive routine is run and paused
- THEN the drop is refused, and the paused run reports the correct call depth and unwinds without exceeding the bound

### Requirement: Task 7.4 closure — numeric slot and pastilla cycling

The widened numeric slot and pastilla MUST cycle through every value in
`AJUSTES.opcionesRepetir` / `opcionesContador` plus `"lado"`, on a 3×3 and a
4×4 field. The counter HUD MUST update live and reset between runs.

#### Scenario: Pastilla cycles the full option set on both grid sizes

- GIVEN a 3×3 or 4×4 field
- WHEN the pastilla is clicked through its full option list including `"lado"`
- THEN each value is selectable and the counter HUD updates live and resets on a new run

### Requirement: Task 2a.13 closure (split) — transform and no-scroll

The HUD layer's computed transform MUST stay identity during pan/zoom while
the canvas layer's changes. At 1366×768,
`document.scrollingElement.scrollHeight` MUST be `<= innerHeight`. Visual
"looks right" stays an explicit human screenshot check, not an assertion.

#### Scenario: HUD stays identity while canvas transforms

- GIVEN a pan/zoom gesture at 1366×768
- WHEN the gesture completes
- THEN the HUD's computed transform is identity, the canvas's is not, and `scrollHeight <= innerHeight`

### Requirement: Task 2b.8 / 3.8 closure (partial) — drag/drop and back-nav logic

MUST prove: a loose stack forms on empty-canvas drop; bin/palette deletes
the whole connected chain; a height-2 `Repetir[Si]` chain is refused at
nesting depth 1; the palette shows capacity-full grey with red memory dots;
`Alt+ArrowLeft` fires no `popstate` and does not navigate. `RADIO_ENCASTRE =
28`px real-finger reachability MUST remain an explicitly named open manual
requirement — emulated touch hits an exact pixel, stricter than a finger, so
it MUST NOT be used to claim that residual closed.

#### Scenario: Chain deletion and depth refusal

- GIVEN a connected block chain on the canvas
- WHEN it is dropped on the bin/palette, and separately a height-2 `Repetir[Si]` chain is dropped at nesting depth 1
- THEN the chain is fully removed, and the depth-1 drop is refused

#### Scenario: Alt+ArrowLeft never navigates

- GIVEN the field is focused
- WHEN `Alt+ArrowLeft` is pressed
- THEN no `popstate` fires and the URL is unchanged

### Requirement: Determinism

Pass/fail MUST derive only from DOM state, text content, or computed style.
Golden-image pixel comparison MUST NOT be used, because the mode animates
continuously and font hinting/GPU rasterization differ across machines
(consistent with honouring `prefers-reduced-motion: reduce`, CLAUDE.md §5).

#### Scenario: No pixel-diff gate exists

- WHEN the harness's assertions are inspected
- THEN none compares rendered pixels against a stored image

### Requirement: Screenshot Evidence

Screenshots MUST be human-eyeball evidence only, never assertions, written to
a gitignored directory, named per task id, and overwritten each run.

#### Scenario: Screenshot is overwritten, not appended

- WHEN the harness runs twice in a row
- THEN the same task-id-named file is overwritten, no duplicate is created

### Requirement: Production Safety

Any `import.meta.env.DEV`-gated hook in `AutomatizacionPage.tsx` MUST be
proven absent from the production bundle by grepping the built `dist/` for
the hook name, expecting an empty result — mirroring the existing
`?editor=1` DEV-gated pattern (CLAUDE.md §12). Analogy with Órbita's hooks
MUST NOT substitute for this proof.

#### Scenario: Hook name absent from dist

- GIVEN `npm run build` has completed
- WHEN `dist/` is grepped for the DEV hook's global name
- THEN the result is empty

### Requirement: Non-Regression

`node scripts/probar-automatizacion.mjs` and `npm run build`
(`tsc --noEmit && vite build`) MUST both still pass after this change. The
harness MUST NOT duplicate any rule already owned by `motor.ts`,
`programa.ts`, or `balance.ts` — it proves UI wiring only.

#### Scenario: Existing gates stay green

- WHEN both commands run after this change
- THEN both exit `0`
