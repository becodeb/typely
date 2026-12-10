/* =====================================================================
   GENERADOR DE `v3-actual.json`
   ---------------------------------------------------------------------
   El truco: `repositorioLocal.guardar` escribe en `localStorage`
   (almacenamiento.ts:340). En Node no hay `localStorage`, así que le
   ponemos uno de mentira y le sacamos lo que escribió. El fixture NO es
   "un JSON parecido a lo que guarda la app": ES lo que guarda la app. Por
   construcción no puede quedarse en un `schemaVersion` viejo.

   Reusa la MISMA técnica de esbuild que `probar-automatizacion.mjs:23-38`
   para compilar el motor real — nunca hay una copia de las reglas acá que
   pueda desviarse de la de `src/`.

     node scripts/fixtures/automatizacion/generar.mjs

   Al final, además de escribir `v3-actual.json`, vuelve a validar los dos
   fixtures HAND-WRITTEN (`v1-minimo.json`, `v2-con-rutinas.json`) contra
   `validarCampo()`: si la migración se rompió alguna vez, esto avisa acá,
   no en medio de una corrida del arnés de navegador.
===================================================================== */
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = path.resolve(import.meta.dirname, "../../..");
const AQUI = path.resolve(import.meta.dirname);
const SALIDA_BUNDLES = path.join(RAIZ, ".preview-automatizacion", "fixtures");
mkdirSync(SALIDA_BUNDLES, { recursive: true });

async function cargar(rel, nombre) {
  const out = path.join(SALIDA_BUNDLES, nombre);
  await build({
    entryPoints: [path.join(RAIZ, ...rel)],
    bundle: true,
    format: "esm",
    outfile: out,
    logLevel: "silent",
  });
  return import(pathToFileURL(out).href);
}

const M = await cargar(["src", "utils", "automatizacion", "motor.ts"], "motor.bundle.mjs");
const A = await cargar(["src", "utils", "automatizacion", "almacenamiento.ts"], "almacenamiento.bundle.mjs");

/** RNG con semilla, idéntico al de `probar-automatizacion.mjs:65` — así
 *  las variantes de cristal no se mueven entre generaciones y el fixture
 *  queda diff-estable en git. */
function rngCon(semilla) {
  let a = semilla >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = rngCon(7);

/* ------------------------------------------------------------------ */
/* localStorage de mentira: sólo lo que `almacenamiento.ts` necesita.   */
/* ------------------------------------------------------------------ */
const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => void memoria.set(k, v),
  removeItem: (k) => void memoria.delete(k),
};

/* ------------------------------------------------------------------ */
/* La mutación guionada — sólo llamadas del motor, nunca asignación     */
/* directa donde el motor ya ofrece una función.                       */
/* ------------------------------------------------------------------ */
const e = M.estadoInicial(azar);

// 1 · `expandirCampo` dos veces: 1×1 → 2×2 → 3×3, la era donde `rutinas`
// se revela (`AJUSTES.revelado.rutinas = { lado: 3, requiere: "mientras" }`).
// Deliberadamente NO es `comprar(e, "campo", azar)`: eso dejaría
// `e.mejoras.campo` en 0 de todos modos si se llamara una sola vez por
// nivel real, pero acá se sigue el texto de design.md ADR-005 al pie de
// la letra — la tierra se otorga, no se compra, porque el fixture no
// necesita fingir que un chico gastó cristales en ella.
M.expandirCampo(e, azar);
M.expandirCampo(e, azar);

// 2 · Saldos de sobra en los cuatro minerales. Generosos a propósito: no
// sólo cubren las compras de abajo, sino también las compras EN VIVO que
// la tarea 7.4 hace dentro del arnés (comprar "Más tierra" una vez más
// para llegar a 4×4, y "Contador"/"Hacer con número" para esa misma
// prueba) — este fixture es el único punto de partida para ese escenario,
// así que necesita cubrir tanto la era 3 (con la que arranca) como el
// salto en vivo a la era 4 que 7.4 ejercita.
e.saldos = { punta: 999, racimo: 500, prisma: 500, estrella: 300 };

// 3 · Desbloqueos por el camino de compra del motor, nunca por asignación
// directa a `e.mejoras` — así el precio y el tope de nivel los decide
// `comprar()`, no este script. `capacidad` se compra SEIS veces, no una:
// el arnés de navegador arma piezas nuevas dentro de varios escenarios
// (un `Repetir`, un `Si`, un `Hacer A con N`…) y el fixture tiene que
// arrancar con margen para eso además de lo que ya trae (rutina + pila
// suelta) — si arrancara justo al tope, "tocar en la caja" sacudiría en
// silencio y ningún escenario podría agregar nada.
for (const clave of ["capacidad", "capacidad", "capacidad", "capacidad", "capacidad", "capacidad", "velocidad", "crecimiento", "repetir", "esperar", "si", "sino", "mientras", "siempre", "rutinas"]) {
  const pudo = M.comprar(e, clave, azar);
  if (!pudo) throw new Error(`generar.mjs: comprar("${clave}") falló — ¿alcanzan los saldos otorgados arriba?`);
}

// 4 · Un programa con `Mi rutina A` + `Hacer A`, para que la tarea 1.16
// ("una rutina heredada se ve y corre igual") tenga algo que probar. No
// hay una función del motor para "crear una rutina": el árbol del
// programa es DATOS, no una invariante económica, así que construirlo a
// mano acá es el único camino — igual que hace `EditorBloques.tsx` al
// arrastrar piezas.
const defA = { id: "fixture-defA", type: "def", rutina: "A", body: [{ id: "fixture-defA-h", type: "harvest" }] };
const callA = { id: "fixture-callA", type: "call", rutina: "A" };
e.rutinas = [defA];
e.programa = [callA];

// 5 · Madurez de celdas SÓLO en los extremos (ADR-005): o ya madura
// (`etapa: 3`, no puede crecer más así que el reloj del mundo no la puede
// tocar durante la corrida) o recién plantada con el `restanteMs` en su
// TOPE — `AJUSTES.msPorEtapa * 12` = 36 000 ms, el mismo clamp que aplica
// `validarCelda` (almacenamiento.ts:100). Nunca a mitad de camino: eso
// dependería del reloj del mundo, que el arnés no controla (ADR-005,
// "Determinismo sin control de reloj").
for (let i = 0; i < e.celdas.length; i++) {
  e.celdas[i] = i % 2 === 0
    ? { etapa: 3, variante: "punta", restanteMs: 0 }
    : { etapa: 0, variante: "racimo", restanteMs: 36_000 };
}

// 6 · Una pila suelta, para que `2b.8` tenga un tablero de arranque (soltar
// sobre el tachito/paleta, arrastrar sobre un `Repetir[Si]`, etc.).
e.pilasSueltas = [
  { id: "fixture-suelta1", x: 420, y: 260, nodos: [{ id: "fixture-suelta1-h", type: "harvest" }] },
];

A.repositorioLocal.guardar("demo", e);
const crudo = memoria.get("typely_automatizacion_v1:demo");
if (!crudo) throw new Error("generar.mjs: repositorioLocal.guardar no escribió nada — ¿cambió la clave de storage?");

const destino = path.join(AQUI, "v3-actual.json");
writeFileSync(destino, crudo + "\n");
console.log(`✓ ${path.relative(RAIZ, destino)} generado (${crudo.length} bytes)`);

/* ------------------------------------------------------------------ */
/* Re-validar los dos fixtures congelados (ADR-005): si la migración se */
/* rompió, esto avisa ACÁ, con una decisión explícita a tomar — nunca en */
/* silencio.                                                            */
/* ------------------------------------------------------------------ */
let rotos = 0;
for (const nombre of ["v1-minimo.json", "v2-con-rutinas.json"]) {
  const ruta = path.join(AQUI, nombre);
  const json = JSON.parse(readFileSync(ruta, "utf8"));
  const validado = A.validarCampo(json);
  if (validado === null) {
    rotos++;
    console.log(
      `✗ el fixture ${nombre} dejó de ser aceptado — o la migración se rompió, o hay que decidir explícitamente dejar de soportar ese schemaVersion`,
    );
  } else {
    console.log(`✓ ${nombre} sigue validando (schemaVersion ${json.schemaVersion} → migra a ${validado.schemaVersion})`);
  }
}

if (rotos > 0) process.exit(1);
