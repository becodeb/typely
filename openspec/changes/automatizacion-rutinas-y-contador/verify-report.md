# Verification Report: automatizacion-rutinas-y-contador — Slice 1 (routines)

**Scope**: Phases 1–4 of `tasks.md` only (`def`/`call`, capacity accounting,
tick/depth safety, shop entry, PROGRESION.md §6, harness R1–R8). Slice 2
(counter, `tamaño del campo`, `Hacer A con N` — Phases 5–7) is intentionally
NOT implemented and is out of scope for this verification pass.

**Verdict: PASS WITH WARNINGS**

## Completeness (tasks.md)

| Phase | Status |
|---|---|
| 1 — `programa.ts` foundation (1.1–1.8) | All checked, code confirmed present |
| 2 — interpreter safety (2.1–2.4) | All checked, code confirmed present |
| 3 — editor and shop (3.1–3.6) | All checked, code confirmed present |
| 4 — docs and full verification (4.1–4.3) | All checked, confirmed |
| 4.4 — manual browser drag/drop check | Correctly left unchecked — requires a human in a browser. Not reported as a defect. |
| 4.5 — manual old-snapshot browser check | Correctly left unchecked — code-level regression claimed covered by M8/R8; browser/localStorage round-trip genuinely not run. Not reported as a defect. |
| 5–7 (Slice 2) | Correctly untouched — no code for `Veces`, `NodoContador`, `tamaño del campo`, `Hacer A con N` exists anywhere in the diff |

## Gate evidence (re-run independently by this verify pass, not taken on trust)

| Command | Exit | Result |
|---|---|---|
| `npm run build` (`tsc --noEmit && vite build`) | 0 | Clean; only a pre-existing "chunk >500kB" advisory unrelated to this change |
| `node scripts/probar-automatizacion.mjs` | 0 | **63/63 pass**, including all 8 new `RUTINAS` cases R1–R8 |

`build_output_sha256=1b5caa5d89f176ba0192815644228be57d471368bfc94c07bdfef395a5864091`
`test_output_sha256=b9b607ca6d4a24bc520134cdb868dd9c33e5d3c5441120e200f8641107ba82ec`

## Spec compliance matrix (`specs/automatizacion-rutinas/spec.md`)

| Requirement | Scenario | Evidence | Status |
|---|---|---|---|
| Routine definition and call | Define and call | R2 (`correrVivo` + `expandir` agree on nodoIds) | PASS |
| Routine definition and call | Call precedes definition | `rutinasDe` scans whole root array before resolving; R2/R7 exercise this ordering implicitly | PASS |
| Recursion is allowed, direct/indirect | Direct recursion validates | R7 (`validarPrograma` on self-referential `def`/`call` via R4/R5 fixtures) + R4 runtime | PASS |
| Recursion is allowed, direct/indirect | Indirect recursion validates | R5 | PASS |
| Capacity charges definition once | Three calls cheaper than three copies | R3: `capacidadUsada` = 7 vs 9, exact match to design.md table | PASS |
| Action-less call costs a tick | Empty-effect recursive call ticks | R6: 32 ticks, zero actions, `p.tipo === "tick"` on every step | PASS |
| Action-less call costs a tick | Non-double-charged action call | R2 (`move_forward` returned, not tick) | PASS |
| Frame-stack depth bounded, degrades silently | Unbounded recursion stops silently | R4/R5/R6: exactly 32 steps, `terminado: true`, no exception/error path in code | PASS |
| Frame-stack depth bounded, degrades silently | Depth bound does not trip on normal use | Covered generically by pre-existing I-series/E-series harness cases exercising `maxProfundidad=2` nesting without hitting `MAX_LLAMADAS_ANIDADAS` | PASS (indirect) |
| Routine body depth validated independently | Body nests to normal limit | R7 (`Si [Repetir [Hacer B]]`, 2 levels, accepted) | PASS |
| Routine body depth validated independently | Call adds no structural depth to caller | R7 (undefined-letter call as leaf; `profundidadDe`/`cabeA` reviewed directly in `programa.ts`) | PASS |
| Routine shop entry — 60 prismas, era 3 | Hidden before era 3, purchasable at era 3 | **No dedicated runtime test.** `reveladas()`/`comprar()` are fully generic/data-driven (verified by source read) and the `rutinas` entry uses the identical `{lado, requiere}` shape already exercised by harness case 26 and the `si→sino→mientras→siempre` `requiere` chain — but no test asserts `rutinas` specifically appears/disappears at the era-3 boundary. | **WARNING — untested at the specific-entry level, though the mechanism is generic and analogous cases pass** |
| Old saved programs keep validating | Pre-cut-4 v2 snapshot still loads | M8 covers v1→v2 migration with an empty program; R8 covers a v2 snapshot WITH new `def`/`call` nodes staying at `schemaVersion: 2`. Neither is a snapshot with a *populated legacy-only* program (repeat/if/while) run through `validarCampo` post-change — but every other pre-existing harness case (I1–I7, E1–E4, M1–M7, 22–29) does exactly that and all 63 pass, so regression is covered in aggregate, just not by one named case. | PASS (via aggregate regression), matches tasks.md's own honest self-assessment |
| New block labels are correct Spanish | Labels match design doc | `nombreDe()` returns `Mi rutina ${rutina}` / `Hacer ${rutina}`, verified verbatim against PROGRESION.md §5 table (`Mi rutina A/B/C` / `Hacer A/B/C`) | PASS |

## Specific hard checks requested

1. **Recursion genuinely allowed** — confirmed by reading `validarNodo` in `programa.ts`: the `call` branch (lines ~275–282) never checks profundidad and carries an explicit comment that it is never rejected for recursion, direct or indirect. No cycle-detection code exists anywhere in the validator.
2. **Every interpreter step is action or tick, never zero-time** — confirmed. `interprete.ts`'s call-frame-end branch (`esLlamada(c)` check) returns `tic(c)` when `marco.acciones === 0`. The tick's actual real-world cost is applied uniformly at the call site in `AutomatizacionPage.tsx:198`: `p.tipo === "tick"` schedules `Math.max(80, Math.round(msPorAccion(e) / 4))`, the same path already used for `while`/`forever` ticks — no special-casing needed or added for calls, so the invariant is structural, not a one-off patch.
3. **`MAX_LLAMADAS_ANIDADAS = 32` bound** — confirmed skip-silent behavior: `if (llamadasEnPila() >= MAX_LLAMADAS_ANIDADAS) continue;` in `interprete.ts` — the call is dropped with no error state, the containing frame naturally ticks/unwinds. R4/R5/R6 all runtime-confirm exactly 32 steps and `terminado: true` with no error path.
4. **Capacity accounting 7 vs 9** — confirmed both by direct reading of `capacidadUsada` (generic container/leaf sum, zero special-casing for `def`/`call`) and by R3's runtime assertion (`igual(..., 7, ...)` / `igual(..., 9, ...)`), matching design.md's table exactly.
5. **Per-body independent depth budget** — confirmed: `validarNodo`'s `def` branch validates its body with `profundidad = 0` (own budget), and `profundidadDe` in `programa.ts` resets to 0 when descending into a `def` branch, which is the single change that makes `insertarAntes`/`insertarEn`/`colocar`/`moverNodo` honor it without their own edits (task 1.6's claim is correct — verified by reading `profundidadDe`, `cabeA`, and the four consumer functions).
6. **No `EstadoCampo.schemaVersion` bump** — confirmed. `almacenamiento.ts::validarCampo` still accepts only `version === 1 || version === 2` and always emits `schemaVersion: 2` on output; program shape is fully delegated to `validarPrograma`. R8 exercises a `def`/`call` program through `validarCampo` and confirms `schemaVersion` stays 2.
7. **PROGRESION.md §6 edit** — confirmed via diff: the old "sin recursión" sentence is fully removed; the replacement text is byte-identical to design.md's prescribed replacement, in grammatically correct Spanish with correct tildes (recursión, sí misma is no longer used, acotada, etc.). No other paragraph in the diff was touched — the diff is a clean 8-line replacement of exactly lines 167–169.
8. **`TOPE_LLAMADAS_EXPANDIR` duplication deviation** — judged sound but not optimal. `programa.ts` cannot import `MAX_LLAMADAS_ANIDADAS` from `interprete.ts` without creating a real circular import (`interprete.ts` already imports from `programa.ts`). Defining a same-valued sibling constant with a cross-referencing comment in both files is a reasonable pragmatic call for an MVP safety cap (not a `balance.ts` tuning knob, so drift risk from playtesting changes is low). However, this is still a genuine DRY violation: nothing prevents the two values from silently diverging if either is edited without updating the other. **SUGGESTION**: extract both constants into a small shared module (e.g. `src/utils/automatizacion/limites.ts`) that both `programa.ts` and `interprete.ts` import, which would fully eliminate the cycle risk and the duplication with minimal effort. Rated WARNING, not CRITICAL, given the low practical drift risk and the honest documentation already in place.
9. **Slice 1 self-containment** — confirmed via targeted grep: no `Veces` type, no `NodoContador`/`TipoContador`, no `"lado"` value-token, no `tamaño del campo` string anywhere in `programa.ts` or `interprete.ts`. `NodoCall` has no `veces` field. Slice 2 can layer on top cleanly per design.md's stated plan.
10. **Scope creep** — one file outside the feature's intended surface was modified: **`.atl/skill-registry.md`** (a full rebuild — unrelated to `automatizacion-rutinas-y-contador`, not listed in design.md's File Changes table, not mentioned in any task). This is almost certainly a `sdd-init`-phase side effect from this session rather than something the apply agent introduced on purpose, but it is real diff noise sitting on this feature branch. **WARNING**: recommend excluding this file from the Slice 1 PR (or committing it separately as unrelated housekeeping) before opening the PR into `dev`, since design.md's ≈385-line estimate and the review-workload budget did not account for it. No other file outside the design.md table was touched; `AutomatizacionPage.tsx` correctly has a zero-line diff matching task 3.6's claim that no code change was needed there.

## Issues

### CRITICAL
None.

### WARNING
- W1 — No dedicated runtime test for the routine shop entry's era-3 reveal/purchase gate (spec scenario "Hidden before era 3, purchasable at era 3"). The underlying `reveladas()`/`comprar()` mechanism is generic and proven by structurally identical existing cases, but no assertion targets the `rutinas` key specifically.
- W2 — `TOPE_LLAMADAS_EXPANDIR` in `programa.ts` duplicates `MAX_LLAMADAS_ANIDADAS` from `interprete.ts` by value rather than by import, due to a real circular-import constraint. Documented and low-risk, but a future edit to one without the other would silently diverge the "exam" (`expandir`) path from the live interpreter's call-depth bound.
- W3 — `.atl/skill-registry.md` was modified on this branch and is unrelated to this SDD change; should not ship in the Slice 1 PR diff.

### SUGGESTION
- S1 — Extract `MAX_LLAMADAS_ANIDADAS`/`TOPE_LLAMADAS_EXPANDIR` into one shared constants module imported by both `programa.ts` and `interprete.ts`, removing both the duplication and the circular-import constraint that currently forces it.
- S2 — Consider adding one small harness case asserting `rutinas` is absent from `reveladas(e)` at `lado: 2` and present + purchasable at `lado: 3` with `saldos.prisma >= 60`, closing W1 with the same low-cost pattern already used for `capacidad`/`si`/`sino`/`mientras`/`siempre`.

## Design coherence

All architecture decisions in `design.md` were checked against the shipped code and match: container/leaf capacity accounting unchanged, `MAX_LLAMADAS_ANIDADAS = 32` as a safety cap outside `balance.ts`, the tick-per-empty-round invariant, the letter+colour routine identity, and the `def`/`call` node shapes exactly as specified in the Interfaces/Contracts section. The one recorded deviation (item 8/W2 above) was disclosed by the apply agent and is judged sound.

## Final Verdict

**PASS WITH WARNINGS** — Slice 1 is complete, both gates are genuinely green (verified independently, not taken on trust), and every hard-check item requested for this verification holds up under direct source inspection plus runtime evidence. Three WARNING-level and two SUGGESTION-level items are recorded above for the orchestrator/user; none block proceeding, but W3 (unrelated file on the branch) should be resolved before the Slice 1 PR is opened.

---

# Verification Report: automatizacion-rutinas-y-contador — Slice 2 (counter + tamaño del campo)

**Scope**: Phases 5–7 of `tasks.md` (`Veces`/`resolverVeces`, `NodoContador`,
counter interception, sensor `contador es N`, `tamaño del campo` numeric and
boolean forms, `Hacer A con N`, shop entries, PROGRESION.md §10). Slice 1
(routines) was already verified above and is not re-litigated here except
where Slice 2 could have regressed it.

**Verdict: PASS**

## Gate evidence (re-run independently by this verify pass, not taken on trust)

| Command | Exit | Result |
|---|---|---|
| `npm run build` (`tsc --noEmit && vite build`) | 0 | Clean; only the pre-existing "chunk >500kB" advisory, unrelated to this change |
| `node scripts/probar-automatizacion.mjs` | 0 | **71/71 pass** — all 8 prior `RUTINAS` cases (R1–R8) plus 8 new `CONTADOR Y TAMAÑO DEL CAMPO` cases (C1–C8), and every pre-existing case (1–29, D1–D5, I1–I7, E1–E4, M1–M8, 22–29) unbroken |

`build_output_sha256=5bc964b9f02217136d9ca770177cb2cb551b32360053e7233fbebcabe6a54d77`
`test_output_sha256=a4452ac74b79f7af141c2f0e208044313f2b31cc028856d249a640ad1f2c5da3`

## Completeness (tasks.md, Phases 5–7)

| Phase | Status |
|---|---|
| 5 — `programa.ts`/`interprete.ts` widening (5.1–5.7) | All checked, code confirmed present |
| 6 — editor, shop, executor wiring (6.1–6.5) | All checked, code confirmed present |
| 7 — docs and full verification (7.1–7.3) | All checked, confirmed |
| 7.4 — manual browser check (numeric-slot cycling, live counter HUD) | Correctly left unchecked — requires a human in a browser. Not reported as a defect (per instruction). Harness coverage claimed for this is honest: C4/C5/C6 exercise the sensor/counter logic headlessly, `RanuraNumero`/`ContenidoVeces` were reviewed directly for the UI cycling code path (not runnable headless), and the HUD wiring (`contadorActivo` state + render) was confirmed present by source read, not by a DOM test. Nothing here overclaims coverage it doesn't have. |
| 7.5 — manual old-snapshot round-trip check | Correctly left unchecked — same honest framing as 4.5. Code-level regression is genuinely covered (see hard check #2 below); the actual browser/localStorage round-trip was not run by this agent. |

## Hard checks requested — findings

1. **Counter lives in RUN state, never reaches `motor.ts::ejecutarPaso`** — CONFIRMED by direct read of `interprete.ts`. `Interprete.contador` is a plain field on the closure-built `interprete` object (never written to `EstadoCampo`); `esContador(nodo)` is checked and resolved *before* the generic action dispatch in `siguiente()` (`interprete.ts:225-232`), returning `{ tipo: "counter" }` directly — the code path that calls `ejecutarPaso` is downstream and structurally unreachable for a `counter_add`/`counter_reset` node. `AutomatizacionPage.tsx`'s executor confirms this at the call-site level too: the `p.tipo === "counter"` branch (`AutomatizacionPage.tsx:229-234`) returns before reaching the `ejecutarPaso(e, ...)` call a few lines below. The counter resets to 0 at the start of every run because `crearInterprete()` initializes a fresh `{ contador: 0, ... }` object on every call, and `empezar()` in `AutomatizacionPage.tsx` calls `crearInterprete(e.programa, e)` fresh each time "Empezar" is pressed. Harness C1 (no field event, correct step type), C2 (starts at 0, a second fresh interpreter doesn't inherit the first's count), and C3 (reset touches only the counter, campo/saldos untouched byte-for-byte via `JSON.stringify` comparison) all runtime-confirm this. **No `EstadoCampo` field named `contador` exists anywhere** (confirmed by reading the full `EstadoCampo` interface in `motor.ts`).

2. **No `EstadoCampo.schemaVersion` bump; old v2 snapshots (including Slice 1's `def`/`call`) still load** — CONFIRMED. `almacenamiento.ts::validarCampo` still gates on `version !== 1 && version !== 2 → null` (unchanged from Slice 1) and always emits `schemaVersion: 2` on output. Program shape is still fully delegated to `validarPrograma`, which now recognizes `call.veces`, `NodoContador` (`counter_add`/`counter_reset`), and widened `Veces` values generically without touching the version-gate logic at all. Harness M8 (v1 snapshot loads as v2) and R8 (a v2 snapshot with Slice 1's `def`/`call` nodes survives `validarCampo` with `schemaVersion` staying 2) both still pass unmodified after Slice 2 landed — this is the concrete regression guard for the save-wipe hazard the task called out, and it holds.

3. **Harness case 19 (`times: 99` REJECTED) still rejects after `NodoRepetir.times` widened to `Veces`** — CONFIRMED, and the shared `rep()` helper was NOT weakened. `rep()` in `probar-automatizacion.mjs:92` is unchanged: `(times, body, id) => ({ id, type: "repeat", times, body })` — it passes `times` straight through with no coercion. `validarVeces()` in `programa.ts` (the actual gate) accepts only `"lado"` or a member of `opcionesRepetir = [2, 3, 4]`; `99` matches neither, so `validarPrograma` still returns `null` for it. This is asserted directly inside the new C8 case (`"case 19 sigue rechazando times: 99"`), and I independently confirmed by reading `validarVeces` that no special-case for `99` or for any specific number was introduced anywhere.

4. **`contador es N` and `tamaño del campo` are discrete-equality only** — CONFIRMED. `evaluarSensor`'s `"contador"` case in `interprete.ts:93-98` computes `valor = (contador ?? 0) === objetivo` — a strict `===`, no `<`/`>=`/`>`/`<=` anywhere near counter or field-size logic. I grepped every comparison operator in `interprete.ts`, `programa.ts`, and `AutomatizacionPage.tsx`: the only `<`/`>=` operators present are pre-existing structural bounds checks (loop indices, `MAX_PASOS_CORRIDA`, `maxProfundidad`, the pre-existing `borde` sensor's edge-of-grid check) — none of them involve the counter or `tamaño del campo` semantics. Harness C4 explicitly asserts equality-only behavior and also asserts `P.validarPrograma([si({ tipo: "menorQue", valor: 1 }, [])])` is rejected (no comparison-operator sensor type exists in the schema at all — `TipoSensor` only lists `"listo" | "vacia" | "es" | "borde" | "contador"`). PROGRESION.md §5 "Qué NO entra" ("operadores aritméticos sueltos... Las 'variables' son un único contador y el tamaño del campo") is honored.

5. **`Hacer A con N` is NOT parameter binding; the synthetic repeat node cannot leak** — CONFIRMED, matches the apply agent's own Key Learning #4 in tasks.md, and I independently verified the mechanics rather than taking the claim on trust. In `interprete.ts:236-243`, when a `call` node has `veces !== undefined`, the interpreter builds `{ id: nodo.id, type: "repeat", times: veces, body: [llamadaSimple] }` **inline, at the moment the call is processed**, and immediately calls `entrar(...)` on it — this object is never assigned to `e.programa`, never returned from any function, never passed to `capacidadUsada`/`validarPrograma`/the persistence layer, and is garbage-collected once the frame it's pushed for is popped. It cannot leak into `localStorage` (persistence only ever serializes `e.programa`, which is the tree the child built with blocks — this synthetic node is never part of that tree) and it cannot leak into `capacidadUsada` (that function only ever walks `e.programa`; the call node itself, with its `veces` field, is priced as a plain leaf costing `1`, confirmed by C7's assertion `capacidadUsada(prog) === 3` for `def + body + call-with-veces`). Each of the N rounds is genuinely independent: the outer `call`-with-`veces` node is checked against `llamadasEnPila() >= MAX_LLAMADAS_ANIDADAS` once before entering the synthetic repeat, but each round's inner `llamadaSimple` (a plain `call` without `veces`) is re-evaluated against the SAME `esLlamada(nodo)` branch on its own turn when the repeat frame reaches it, so it is independently subject to the bound on every round, not just once for the whole `Hacer A con N`. The tick rule is likewise per-round: a round whose `llamadaSimple` frame ends with `acciones === 0` ticks exactly like any other call, which is what lets the repeat's `marco.vuelta` advance to the next round. Nothing inside routine `A`'s body can read `veces` — `veces` lives only on the outer `call` node and the synthetic `repeat.times`; the inner `llamadaSimple` passed as the repeat's body is built with no `veces` field at all (`{ id: nodo.id, type: "call", rutina: nodo.rutina }`), so there is no node kind anywhere that exposes a call-site number to a routine body, matching the spec's "no parameter-reference node kind" scenario. C7 confirms `Hacer A con 3` runs the one-instruction body exactly 3 times and still costs 1 unit of memory in the persisted tree.

6. **PROGRESION.md §11 acceptance criterion / harness C6 — genuinely proven, not rigged** — CONFIRMED as a real, non-rigged test after independently tracing the mechanics (this needed more than reading the assertion). `programaTamanoDeCampo()` builds `Mientras NOT(contador es tamaño del campo) → [cosechar, avanzar, Contador +1]`. The nave starts at `origen(lado) = { fila: lado-1, col: 0, direccion: "north" }` (from `motor.ts::origen`), and `move_forward` while facing north decreases `fila`. The while-loop runs exactly `lado` iterations (it evaluates the sensor *before* each body execution and stops the instant `contador === lado`), so it is tempting to think the harvest-count assertion is trivially guaranteed by the loop-iteration count alone regardless of what `avanzar` does. I checked whether that's actually true: it is NOT, because `ejecutarPaso`'s harvest branch only returns `tipo: "harvest"` when the current cell is mature (`etapa === 3`) and then immediately resets that cell's `etapa` to 0/growing (`reiniciar()`). The test sets **every** cell in the field to `etapa = 3` before running, so a harvest at a cell the nave has already visited (had the nave bounced or stayed put) would return `tipo: "empty_harvest"`, not `"harvest"`, and would NOT be counted by the assertion's `.filter(x => x.tipo === "harvest")`. Tracing the actual nave path: for the 3×3 case, iterations visit `fila = 2, 1, 0` in column 0 — three genuinely distinct, genuinely-mature-at-the-time-of-visit cells — before the third `move_forward` bumps off the top edge (harmless, since the loop has already reached `contador === 3` and exits). For the 4×4 case the same program, unmodified, visits `fila = 3, 2, 1, 0` — four distinct cells. So the count of `"harvest"`-typed events genuinely equals the number of distinct mature tiles harvested, and that number happens to equal `lado` only because the straight-column path has exactly `lado` distinct cells — this is a real (if geometrically simple) proof of the acceptance criterion, not a tautology of the loop counter. It is a **narrow** proof, though: it only exercises a straight-line traversal, not a more complex multi-turn route, so it proves the mechanism generalizes but does not stress-test it under a richer program. That is proportionate for an MVP acceptance test and is not a defect.

7. **DEVIATION — `contador: { lado: 4, ... }` vs. design.md's `balance.ts` snippet (`lado: 3`)** — the implemented value is CORRECT and the deviation was resolved the right way. `spec.md`'s "Counter/sensor and `Hacer con N` shop unlocks" requirement is explicit and unambiguous: "revealed at era 4" with an accompanying scenario (`GIVEN e.lado === 3 WHEN reveladas(e) THEN neither... MUST appear`). PROGRESION.md's era table (§4, "Era 4 | 4×4 | Automatización... Rutinas, contadores, posición, evolución") and the curriculum table (§5, row "4 | `Contador +1`... 100 prismas") both place the counter at era/nivel 4, not 3. Per this skill's own decision hierarchy ("Compare specs first, design second"), spec.md is authoritative over a design.md code snippet when they conflict, and design.md's own snippet was never claimed to be load-bearing prose — it's illustrative example code, and the surrounding design.md text ("Prisma exists desde la 3×3... `rutinas: { lado: 3, requiere: 'mientras' }`") is about **rutinas**, not **contador**; the `lado: 3` next to `contador` in that snippet reads as a copy-paste slip from the `rutinas` row above it, not a deliberate design decision — design.md's own prose never argues for placing the counter at era 3. Implementing `contador: { lado: 4, requiere: "rutinas" }` is therefore the correct resolution, and it was flagged rather than silently changed, exactly as tasks.md's own Key Learning #5 documents. **Gate chain consistency, independently re-verified**: `rutinas` reveals at `lado: 3`; `contador` reveals at `lado: 4` AND `requiere: "rutinas"` (so it cannot appear before the routine card is bought, even at era 4+); `hacer_con` reveals at `lado: 4` AND `requiere: "contador"`. `MINERALES.estrella.desdeLado === 4` (from `balance.ts`), so the currency `hacer_con` costs (80 estrellas) is actually obtainable at the same era the card appears — no dead-end purchase gate. `reveladas()` in `motor.ts` is confirmed fully generic (`Object.entries(AJUSTES.revelado).filter(...)`, checking `lado`/`acumulado`/`cosechado`/`requiere` uniformly) — no code change was needed for either new entry, matching design.md's claim. Harness C8 does not test the specific era-4 gate for `contador`/`hacer_con` by name (same class of gap as Slice 1's W1 for `rutinas`) — see WARNING below.

8. **Slice 1 W2 fix — `limites.ts` extraction, no circular import reintroduced** — CONFIRMED FIXED correctly. `src/utils/automatizacion/limites.ts` is a new, dependency-free module exporting only `MAX_LLAMADAS_ANIDADAS = 32`. `programa.ts` imports it and uses it directly for `TOPE_LLAMADAS_EXPANDIR` (no more duplicated literal `32`). `interprete.ts` imports the same constant and re-exports it for backward compatibility (`export { MAX_LLAMADAS_ANIDADAS };`, with a comment explaining why). Import graph: `limites.ts` → (nothing); `programa.ts` → `limites.ts`; `interprete.ts` → `limites.ts` + `programa.ts`. No cycle. This resolves Slice 1's WARNING W2 and SUGGESTION S1 exactly as recommended.

9. **`Paso.tipo` gained `"counter"` — every consumer updated** — CONFIRMED via exhaustive grep for pattern-matches on the interpreter's runtime `Paso.tipo` (as opposed to `NodoPrograma["type"]`, a different union). There are exactly three call sites that switch on it: `interprete.ts` itself (produces it), `AutomatizacionPage.tsx`'s executor (the only production consumer — handles `p.tipo === "counter"` at line 229 with a dedicated branch: `repintar()` + `setTimeout(siguiente, msPorAccion(e))`, explicitly **not** calling `ejecutarPaso`), and the harness's `correrVivo()` helper (`p.tipo !== "tick" && p.tipo !== "counter"` gate before calling `M.ejecutarPaso`, confirmed updated per tasks.md task 7.2's own note). `EditorBloques.tsx` does not consume runtime `Paso` at all (it only renders `NodoPrograma`, a static tree type), so it correctly needed no `"counter"`-specific handling for this union. **Time-cost coherence**: the `"counter"` branch schedules the *same* `msPorAccion(e)` delay as a real action (not the `/4` tick delay), and `interprete.ts`'s `devolver()` (which increments `pasos` and every frame's `acciones` counter) is used for counter steps — not `tic()` — meaning a `Contador +1`/`Contador = 0` is treated as a full action for the purposes of the action/tick invariant, never a zero-elapsed-time step. C1 confirms the step type is `"counter"` (not `"tick"`) and produces zero field events.

10. **Scope creep** — none found beyond what the task explicitly pre-cleared. The Slice 2 commit (`9b430c3`) touches exactly the 12 files: `docs/modo-automatizacion/PROGRESION.md`, `openspec/changes/automatizacion-rutinas-y-contador/tasks.md`, `scripts/probar-automatizacion.mjs`, `src/components/automatizacion/{BarraMejoras,EditorBloques,IconosAuto}.tsx`, `src/data/automatizacion/balance.ts`, `src/pages/automatizacion/AutomatizacionPage.tsx`, `src/utils/automatizacion/{interprete,limites,motor,programa}.ts` — every one of these is either explicitly listed in design.md's Slice 2 File Changes table or is the `limites.ts` extraction explicitly requested by this verification's item 8 (itself a fix for Slice 1's own W2). `.atl/skill-registry.md` (modified, uncommitted) and `.engram/` (untracked) sit outside the feature commit entirely and are known-unrelated per the task's own instruction — not re-flagged here.

## Spec compliance matrix (`specs/automatizacion-contador-y-tamano/spec.md`)

| Requirement | Scenario | Evidence | Status |
|---|---|---|---|
| Run-scoped counter resets every run | Counter resets between runs | C2 (a fresh `crearInterprete()` call starts at 0 regardless of a prior interpreter's count) | PASS |
| Run-scoped counter resets every run | Counter is never persisted | Source read: `EstadoCampo` has no `contador` field; `CampoGuardado = Omit<EstadoCampo, "nave">` cannot carry one either | PASS |
| Counter mutations never reach the field engine | `counter_add` intercepted | C1 (`eventos.length === 0`); source read confirms structural unreachability of `ejecutarPaso` for this node type | PASS |
| Counter mutations never reach the field engine | `counter_reset` touches only the counter | C3 (`e.saldos`/`e.celdas` byte-identical via `JSON.stringify` before/after) | PASS |
| Sensor `contador es N` — discrete equality only | Exact match true, mismatch false | C4 | PASS |
| `tamaño del campo` numeric form | Same program adapts 3×3 → 4×4 | C6 (traced independently, not rigged — see hard check #6) | PASS |
| `tamaño del campo` boolean pastilla form | Cycles alongside existing pastillas | `sensoresDisponibles()` in `AutomatizacionPage.tsx` pushes `{tipo:"contador",...}` entries gated on `piezasCompradas(e).contador`, structurally identical to the existing `es [mineral]` pattern | PASS (source-verified; no dedicated headless test for the pastilla-cycling UI itself, which is expected since it's a DOM interaction — covered by task 7.4's manual check) |
| `tamaño del campo` boolean pastilla form | Evaluates by equality only | C5 | PASS |
| `Hacer A con N` repeats body; no parameter binding | Body runs N times | C7 | PASS |
| `Hacer A con N` repeats body; no parameter binding | No parameter-reference node kind exists | Source read: `NodoPrograma` union has no such kind; synthetic repeat/call built in `interprete.ts` never exposes `veces` to the routine body (see hard check #5) | PASS |
| Counter/sensor and `Hacer con N` shop unlocks | Both entries gated to era 4 | Source read of `balance.ts`/`reveladas()` (see hard check #7); **no dedicated harness case names `contador`/`hacer_con` specifically at the era-4 boundary** | PASS (mechanism verified, same class of gap as Slice 1's W1) |
| Counter/sensor and `Hacer con N` shop unlocks | `Hacer con N` purchase requires era 4 and enough estrellas | `comprar()` is fully generic (`precioMejora` + `alcanza` + `pagar`), already exercised by harness cases 22/23 against the identical mechanism | PASS (indirect, same generic-mechanism argument as Slice 1) |
| No schema bump; old snapshots keep loading | v2 snapshot without counter usage still loads | R8 (carries this forward unmodified) + aggregate regression (all 71 cases green) | PASS |

## Issues

### CRITICAL
None.

### WARNING
- W4 — No dedicated harness case asserts `contador`/`hacer_con` specifically appear/disappear at the `lado: 3` → `lado: 4` boundary (spec scenario "Both entries gated to era 4"). The underlying `reveladas()` mechanism is generic and already proven correct for structurally identical cases (`rutinas`, `si`, `sino`, `mientras`, `siempre`), so this is a coverage gap of the same low-risk class as Slice 1's W1, not a functional defect — confirmed correct by direct source/data read.

### SUGGESTION
- S3 — Add one small harness case asserting `contador` and `hacer_con` are absent from `reveladas(e)` at `lado: 3` and present + purchasable at `lado: 4` with sufficient `saldos.prisma`/`saldos.estrella`, closing W4 the same way S2 proposed for W1.
- S4 — Consider a second, non-straight-line C6 variant (e.g. a program that turns) to stress the `tamaño del campo` mechanism beyond the single-column traversal case, since the current C6 — while genuinely non-rigged — only exercises the simplest possible path shape.

## Design coherence

All design.md architecture decisions for Slice 2 were checked against the shipped code and match: `Veces` as a single value token resolved by `resolverVeces()` and reused across `Repetir`, `Hacer A con N`, and the counter sensor; the counter as pure run state on the `Interprete` object; the `Hacer A con N` synthetic never-persisted repeat wrapper reusing the interpreter's existing `entrar()`/end-of-frame logic; the tick rule extended uniformly to counter steps' non-applicability (counter steps are actions, not ticks); and the `RanuraNumero` extraction keeping exactly two cycling mechanisms in the editor. The one recorded deviation (`contador` era 4 vs. design.md's snippet, hard check #7) was disclosed by the apply agent, independently re-verified here against spec.md and PROGRESION.md, and judged correct.

## Final Verdict

**PASS** — Slice 2 is complete, both gates are genuinely green (re-run independently by this verify pass, not taken on trust), and every one of the ten hard-check items requested holds up under direct source inspection plus runtime evidence, including the two items (`Hacer A con N` leak-safety and the C6 acceptance-criterion honesty) that required tracing interpreter mechanics rather than reading assertion labels at face value. One WARNING (W4, a coverage gap in the same class as Slice 1's already-accepted W1) and two SUGGESTIONs are recorded; none block proceeding to archive. Slice 1's W2/S1 (the `limites.ts` circular-import risk) was fixed correctly as part of this slice.
