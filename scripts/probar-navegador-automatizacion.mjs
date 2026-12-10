/* =====================================================================
   ARNÉS DE NAVEGADOR — MODO AUTOMATIZACIÓN
   ---------------------------------------------------------------------
   `scripts/probar-automatizacion.mjs` ya prueba que las REGLAS del motor
   son correctas, sin abrir un navegador. Este arnés prueba lo otro: que
   la PANTALLA está bien conectada a esas reglas — que tocar un botón de
   verdad hace lo que el motor dice que tiene que hacer. Nunca reimplementa
   una regla del motor; cuando necesita un número que el motor sabe, se lo
   pide al motor.

   Cierra ocho tareas que quedaron bloqueadas en dos changes de OpenSpec
   por "revisión manual de navegador — no hay navegador disponible":
   1.16, 2a.13, 2b.8, 3.8, 4.4, 4.5, 7.4, 7.5. Cinco cierran del todo, una
   se divide (2a.13) y dos quedan parciales (2b.8, 3.8) con un residuo
   humano nombrado explícitamente — ver el pie de esta corrida.

     node scripts/probar-navegador-automatizacion.mjs            # corrida completa
     node scripts/probar-navegador-automatizacion.mjs --sonda    # sólo probar Chromium
     node scripts/probar-navegador-automatizacion.mjs --cabeza   # con ventana visible

   Variables de entorno:
     TYPELY_CHROMIUM               ruta explícita a un ejecutable de Chromium
     TYPELY_CHROMIUM_NO_SANDBOX    "1" fuerza --no-sandbox, "0" lo prohíbe
                                   (por defecto: encendido en Linux, apagado
                                   en el resto — ver `argumentosDeLanzamiento`)
===================================================================== */
import { chromium } from "playwright-core";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

const RAIZ = path.resolve(import.meta.dirname, "..");
const SALIDA = path.join(RAIZ, ".preview-automatizacion-navegador");
mkdirSync(SALIDA, { recursive: true });

const PUERTO = 5211;
const BASE_URL = `http://127.0.0.1:${PUERTO}`;
const CABEZA = process.argv.includes("--cabeza");
const MODO_SONDA = process.argv.includes("--sonda");

/* ------------------------------------------------------------------ */
/* resolverChromium — ADR-002: primero lo que el usuario mandó, después */
/* el Chromium del sistema (aarch64 nativo, el que instaló apt), y      */
/* recién al final el de Playwright — que puede estar bajado a medias o */
/* para otra arquitectura.                                              */
/* ------------------------------------------------------------------ */

function resolverChromium() {
  const descartados = [];
  const candidatos = [
    { ruta: process.env.TYPELY_CHROMIUM, nombre: "TYPELY_CHROMIUM" },
    { ruta: "/usr/bin/chromium", nombre: "/usr/bin/chromium" },
    { ruta: "/usr/bin/chromium-browser", nombre: "/usr/bin/chromium-browser" },
    { ruta: "/usr/bin/google-chrome", nombre: "/usr/bin/google-chrome" },
  ];
  for (const { ruta, nombre } of candidatos) {
    if (!ruta) {
      descartados.push(`${nombre} (no configurado)`);
      continue;
    }
    try {
      // `accessSync` con X_OK, no `existsSync`: un archivo presente pero
      // no ejecutable es justo la forma de una descarga a medias, y
      // `existsSync` se lo entregaría a `chromium.launch()` para que
      // fallara después y peor explicado.
      accessSync(ruta, constants.X_OK);
      return { ruta, descartados };
    } catch {
      descartados.push(existsSync(ruta) ? `${nombre} (existe, no ejecutable)` : `${nombre} (no existe)`);
    }
  }
  // Paso 4, sólo si los primeros tres no dieron nada: el Chromium que
  // Playwright pudo haber descargado. `executablePath()` tira si el
  // registro está vacío, y una ruta devuelta no es un archivo presente.
  try {
    const rutaPw = chromium.executablePath();
    if (existsSync(rutaPw)) return { ruta: rutaPw, descartados };
    descartados.push(`registro de Playwright (${rutaPw} no existe)`);
  } catch (err) {
    descartados.push(`registro de Playwright vacío (${String(err.message ?? err).split("\n")[0]})`);
  }
  const error = new Error("No se encontró ningún Chromium ejecutable.");
  error.descartados = descartados;
  throw error;
}

/** `--no-sandbox` es la escotilla de ADR-002, pero en ESTA máquina (aarch64,
 *  contenedor sin namespaces de usuario) hace falta para que Chromium
 *  arranque — la sonda del 2026-09-05 lo confirmó de forma empírica. Por
 *  eso el default cambia según la plataforma en vez de estar siempre
 *  apagado: encendido en Linux salvo que se pida lo contrario con
 *  `TYPELY_CHROMIUM_NO_SANDBOX=0`; apagado en cualquier otro sistema salvo
 *  que se pida lo contrario con `=1`. Sigue siendo una escotilla, no un
 *  hardcode: `=0`/`=1` mandan siempre, sea cual sea la plataforma. */
function quiereNoSandbox() {
  const v = process.env.TYPELY_CHROMIUM_NO_SANDBOX;
  if (v !== undefined) return v !== "0";
  return process.platform === "linux";
}

function argumentosDeLanzamiento() {
  // `--disable-gpu`: esta máquina no tiene un driver de GPU accesible
  // dentro del contenedor (`/dev/dri/*` da "Permission denied"). Sin este
  // flag, Chromium igual arranca — la sonda (`--sonda`) lo prueba— pero el
  // proceso de GPU reintenta inicializar EGL/ANGLE en cada navegación y,
  // en una corrida larga con muchos contextos nuevos (un escenario por
  // fixture), termina crasheando el navegador ENTERO a mitad de corrida
  // en vez de sólo esa pestaña. Siempre encendido, no sólo detrás de
  // `TYPELY_CHROMIUM_NO_SANDBOX`: no depende de si el sandbox está
  // activo, depende de si hay GPU, y acá nunca la hay.
  const args = ["--disable-dev-shm-usage", "--disable-gpu"];
  if (quiereNoSandbox()) args.push("--no-sandbox");
  return args;
}

function imprimirFalloResolucion(err) {
  console.log("\n✗ No se pudo resolver ningún Chromium ejecutable.");
  console.log("  Rutas descartadas: " + (err.descartados ?? []).join(", "));
  console.log("\n  Probá esto, en orden:");
  console.log("    1) /usr/bin/chromium --version          ← ¿existe en esta máquina?");
  console.log("    2) sudo apt install chromium");
  console.log("    3) TYPELY_CHROMIUM=/otra/ruta node scripts/probar-navegador-automatizacion.mjs --sonda");
}

function imprimirFalloLanzamiento(ruta, err, descartados) {
  const primeraLinea = String(err?.message ?? err).split("\n")[0];
  console.log("\n✗ No se pudo abrir Chromium.");
  console.log(`    ruta:         ${ruta}`);
  console.log(`    arquitectura: ${process.arch}            (process.arch)`);
  console.log(`    error:        ${primeraLinea}`);
  console.log("\n  Probá esto, en orden:");
  console.log(`    1) ${ruta} --version          ← ¿arranca a mano?`);
  console.log(
    `    2) TYPELY_CHROMIUM_NO_SANDBOX=1 node scripts/probar-navegador-automatizacion.mjs --sonda   (ya está encendido por defecto en Linux)`,
  );
  console.log("    3) sudo apt install chromium");
  console.log("    4) TYPELY_CHROMIUM=/otra/ruta node scripts/probar-navegador-automatizacion.mjs --sonda");
  console.log(`\n  Rutas descartadas: ${descartados.join(", ") || "(ninguna — era la primera candidata)"}`);
}

/** `--sonda`: resolver, lanzar, leer versión, cerrar. Nada más. Si esto
 *  falla, el cambio entero se frena ACÁ, antes de escribir una sola línea
 *  de aserción — es la razón de que sea la primera pieza que se escribe. */
async function sonda() {
  let ruta, descartados;
  try {
    ({ ruta, descartados } = resolverChromium());
  } catch (err) {
    imprimirFalloResolucion(err);
    process.exit(2);
  }
  let browser;
  try {
    browser = await chromium.launch({ executablePath: ruta, headless: !CABEZA, args: argumentosDeLanzamiento() });
  } catch (err) {
    imprimirFalloLanzamiento(ruta, err, descartados);
    process.exit(2);
  }
  const version = browser.version();
  console.log(`✓ Chromium resuelto: ${ruta}`);
  console.log(`  versión: ${version}`);
  console.log(`  arquitectura: ${process.arch}`);
  console.log(`  no-sandbox: ${quiereNoSandbox() ? "sí" : "no"}`);
  await browser.close();
  process.exit(0);
}

if (MODO_SONDA) {
  await sonda();
}

/* ====================================================================
   A partir de acá sólo corre en modo completo (sin --sonda).
   ==================================================================== */

/* ------------------------------------------------------------------ */
/* servidorVite / cerrarServidor — ADR-003                             */
/* ------------------------------------------------------------------ */

let hijo = null;
let cerrado = false;

/** Mata el GRUPO de procesos, no sólo el PID del padre: `vite` levanta
 *  workers de esbuild, y matar sólo el padre los deja huérfanos con el
 *  puerto 5211 todavía tomado — la corrida SIGUIENTE fallaría en
 *  `--strictPort` por una razón que no tiene nada que ver con lo que se
 *  está probando. Idempotente: puede llamarse desde `finally`, `SIGINT`,
 *  `SIGTERM` y `process.on("exit")` sin quejarse la segunda vez. */
function cerrarServidor() {
  if (cerrado || !hijo || hijo.exitCode !== null) return;
  cerrado = true;
  try {
    process.kill(-hijo.pid, "SIGTERM");
  } catch {
    /* ya no está */
  }
  // Gracia de 3 s y después sin preguntar: un vite trabado no puede dejar
  // el puerto tomado para la corrida siguiente. `unref` para que este
  // timer nunca sea la razón de que el proceso no termine.
  const duro = setTimeout(() => {
    try {
      process.kill(-hijo.pid, "SIGKILL");
    } catch {
      /* ya no está */
    }
  }, 3000);
  duro.unref();
}

/** Arranca `vite dev` como hijo propio, en su PROPIO grupo de procesos
 *  (`detached: true`), y espera a que responda por HTTP — nunca a que su
 *  banner de arranque diga que está listo (ADR-003: el banner dice lo que
 *  vite CREE, un 200 dice lo que RESPONDE, y encima es texto ANSI
 *  inestable entre versiones). `--strictPort` es la línea que más importa
 *  de esta función entera: `vite.config.ts:36` fija el puerto 5210 SIN
 *  `strictPort`, así que si el 5211 estuviera ocupado, vite subiría solo
 *  al 5212 y esta función terminaría escuchando un puerto donde no hay
 *  nada — un timeout confuso en el mejor caso, la corrida entera contra
 *  un servidor equivocado en el peor. Con `--strictPort`, un puerto
 *  ocupado hace que vite salga con código distinto de 0 de inmediato. */
function servidorVite() {
  return new Promise((resolve, reject) => {
    const viteBin = path.join(RAIZ, "node_modules", "vite", "bin", "vite.js");
    hijo = spawn(
      process.execPath,
      [viteBin, "--port", String(PUERTO), "--strictPort", "--host", "127.0.0.1"],
      {
        cwd: RAIZ,
        detached: true,
        /* La SEGUNDA barrera de `/api` (ADR de fronteras): el proxy de
           `vite dev` (`vite.config.ts:21`) apunta por defecto a la API DE
           PRODUCCIÓN, `https://typely.becode.com.ar`. Si la barrera de
           Playwright (`context.route`) alguna vez se cae por un cambio
           futuro, esta variable es lo único que evita que una llamada
           perdida golpee el backend real de una escuela real: apunta a
           un puerto local sin nada escuchando, así que el peor caso es
           un `ECONNREFUSED`, nunca una escritura de verdad. */
        env: { ...process.env, TYPELY_API: "http://127.0.0.1:1" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    const colaStderr = [];
    const agregar = (buf) => {
      for (const linea of buf.toString("utf8").split("\n")) {
        if (!linea) continue;
        colaStderr.push(linea);
        if (colaStderr.length > 40) colaStderr.shift();
      }
    };
    hijo.stdout.on("data", agregar);
    hijo.stderr.on("data", agregar);

    let terminado = false;
    const salioTemprano = (code) => {
      if (terminado) return;
      terminado = true;
      reject(new Error(`vite terminó antes de responder (código ${code}).\n` + colaStderr.join("\n")));
    };
    hijo.once("exit", salioTemprano);
    hijo.once("error", (err) => {
      if (terminado) return;
      terminado = true;
      reject(new Error(`no se pudo lanzar vite: ${err.message}\n` + colaStderr.join("\n")));
    });

    const inicio = Date.now();
    let ultimoError = null;
    (async function sondear() {
      while (!terminado && Date.now() - inicio < 20_000) {
        try {
          await fetch(BASE_URL + "/");
          if (terminado) return;
          terminado = true;
          hijo.off("exit", salioTemprano);
          resolve(BASE_URL);
          return;
        } catch (err) {
          ultimoError = err;
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      if (!terminado) {
        terminado = true;
        reject(
          new Error(
            `vite no respondió en 20 s en ${BASE_URL} (${ultimoError?.message ?? "sin detalle"}).\n` +
              colaStderr.join("\n"),
          ),
        );
      }
    })();
  });
}

/* ------------------------------------------------------------------ */
/* SEL — ADR-006: selectores tier 3, en un solo lugar                  */
/* ------------------------------------------------------------------ */

const SEL = {
  celda: ".auto-ancla",
  nave: ".auto-ancla--nave",
  volando: ".auto-ancla--volando",
  visor: ".auto-visor",
  escena: ".auto-escena",
};

/* ------------------------------------------------------------------ */
/* Reporte — ADR-007: prueba/residual, nunca un puntaje                */
/* ------------------------------------------------------------------ */

let ok = 0;
let fallos = 0;
const residuales = []; // NO afectan el código de salida
/** `tareas[id] = { estado: "cerrada"|"parcial"|"omitida", comprobaciones: {ok,fallos}, residuales: [], capturas: [] }` */
const tareas = {};

function tarea(id) {
  if (!tareas[id]) tareas[id] = { estado: "cerrada", comprobaciones: { ok: 0, fallos: 0 }, residuales: [], capturas: [] };
  return tareas[id];
}

function prueba(id, nombre, fn) {
  const t = id ? tarea(id) : null;
  try {
    fn();
    ok++;
    t && t.comprobaciones.ok++;
    console.log(`  \x1b[32m✓\x1b[0m ${id ? `[${id}] ` : ""}${nombre}`);
  } catch (err) {
    fallos++;
    t && t.comprobaciones.fallos++;
    if (t) t.estado = "parcial";
    console.log(`  \x1b[31m✗\x1b[0m ${id ? `[${id}] ` : ""}${nombre}`);
    console.log("      " + (err?.message ?? err));
  }
}

async function pruebaAsync(id, nombre, fn) {
  const t = id ? tarea(id) : null;
  try {
    await fn();
    ok++;
    t && t.comprobaciones.ok++;
    console.log(`  \x1b[32m✓\x1b[0m ${id ? `[${id}] ` : ""}${nombre}`);
  } catch (err) {
    fallos++;
    t && t.comprobaciones.fallos++;
    if (t) t.estado = "parcial";
    console.log(`  \x1b[31m✗\x1b[0m ${id ? `[${id}] ` : ""}${nombre}`);
    console.log("      " + (err?.message ?? err));
  }
}

/** Lo que ESTA corrida no probó, y no puede probar. Amarillo, siempre
 *  impreso —incluso en una corrida totalmente verde—, nunca cambia el
 *  código de salida y no hay forma de apagarlo desde la CLI (ADR-008): es
 *  una decisión humana sobre chicos y un dispositivo físico, no algo que
 *  un flag pueda aceptar en silencio. */
function residual(id, texto, captura) {
  const r = { tarea: id, texto, captura: captura ?? null };
  residuales.push(r);
  const t = tarea(id);
  t.estado = t.comprobaciones.fallos > 0 ? "parcial" : t.estado === "cerrada" ? "parcial" : t.estado;
  t.residuales.push(r);
  console.log(`  \x1b[33m⚠\x1b[0m [${id}] residual: ${texto}`);
}

/** Marca explícitamente una tarea (o una sub-parte) como no ejecutada en
 *  esta corrida, con la razón — nunca un `prueba()` que hace `return`
 *  en silencio, que dejaría un "cerrado" mentiroso o un "fallo" que no
 *  es tal cosa. Distinto de `residual()`: esto no es "no se puede probar
 *  con software", es "está bloqueado en este repo, hoy, por otra razón". */
function omitida(id, texto) {
  const t = tarea(id);
  if (t.estado === "cerrada") t.estado = "parcial";
  t.residuales.push({ tarea: id, texto, captura: null, omitida: true });
  console.log(`  \x1b[33m○\x1b[0m [${id}] omitida: ${texto}`);
}

function registrarCaptura(id, archivo) {
  tarea(id).capturas.push(archivo);
}

async function capturar(page, nombreArchivo) {
  await page.screenshot({ path: path.join(SALIDA, nombreArchivo) });
}

function imprimirCierre(chromiumInfo) {
  console.log("\nTAREAS BLOQUEADAS — estado tras esta corrida");
  let cerradas = 0;
  let parciales = 0;
  let omitidasN = 0;
  for (const [id, t] of Object.entries(tareas)) {
    const marcador = t.estado === "cerrada" ? "CERRADA" : t.estado === "omitida" ? "OMITIDA" : "PARCIAL";
    if (t.estado === "cerrada") cerradas++;
    else if (t.residuales.some((r) => r.omitida) && t.comprobaciones.ok === 0 && t.comprobaciones.fallos === 0) omitidasN++;
    else parciales++;
    const n = `${t.comprobaciones.ok}/${t.comprobaciones.ok + t.comprobaciones.fallos}`;
    console.log(`  ${id.padEnd(6)} ${marcador.padEnd(8)} ${n} automáticas`);
    for (const r of t.residuales) {
      console.log(`         residual: "${r.texto}"${r.captura ? ` → ${r.captura}` : ""}`);
    }
    for (const c of t.capturas) console.log(`         captura: ${c}`);
  }
  console.log("  " + "─".repeat(68));
  console.log(
    `  ${cerradas} cerradas · ${parciales} parciales · ${fallos} fallas · ${residuales.length} residuales humanos${
      omitidasN ? ` · ${omitidasN} omitidas` : ""
    }`,
  );
  console.log('\n  Salir con 0 significa "todo lo automatizable se cumple".');
  console.log('  NO significa "las 8 tareas están cerradas". Hay comprobaciones humanas pendientes.');

  const reporte = {
    corridaIso: new Date().toISOString(),
    chromium: chromiumInfo,
    tareas,
  };
  writeFileSync(path.join(SALIDA, "reporte.json"), JSON.stringify(reporte, null, 2));
}

/* ------------------------------------------------------------------ */
/* escenario() — ADR-002 (contexto) + Boundary (barrera de /api)       */
/* ------------------------------------------------------------------ */

const PRESUPUESTO_MADUREZ_MS = 30_000;

/** Contexto fresco por escenario, con la SEGUNDA barrera de `/api`
 *  (Playwright-level, independiente de la de `servidorVite`): cualquier
 *  request a `/api/**` se aborta Y se registra; si algo quedó registrado
 *  al final, el escenario entero falla con la URL en el mensaje — una
 *  llamada perdida a `/api` es el peor resultado posible de este cambio
 *  (Boundary statement, design.md) y no puede pasar en silencio. */
async function escenario(browser, nombre, fixture, fn, { viewport, hasTouch = true } = {}) {
  const context = await browser.newContext({
    viewport: viewport ?? { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    hasTouch,
    isMobile: false,
    reducedMotion: "reduce",
  });
  const llamadasApi = [];
  await context.route("**/api/**", (route) => {
    llamadasApi.push(route.request().url());
    route.abort();
  });
  const page = await context.newPage();
  /* `addInitScript` corre ANTES que cualquier script de la página — hace
     falta sembrar `localStorage` antes de que `useAuth` lo lea en su
     efecto de arranque. El modo demo se siembra SIEMPRE, incluso con
     `fixture === null` (primera visita real, campo vacío de fábrica):
     sin `edutic_demo_mode`, `ProtectedRoute` nunca deja pasar a
     `/automatizacion` y cualquier escenario terminaría mirando la
     pantalla de login, no el campo. La clave del campo sólo se siembra
     si HAY fixture. OJO: `localStorage` está deshabilitado dentro de una
     `data:` URL (`SecurityError`) — probado a mano en la sonda del
     entorno — así que esto SÓLO funciona porque `page.goto` navega
     primero al origen real `http://127.0.0.1:5211` y recién ahí corre el
     init script; nunca se puede sembrar contra una `data:` URL como
     atajo rápido. */
  await context.addInitScript(
    ([demoKey, campoKey, campoJson]) => {
      window.localStorage.setItem(demoKey, "true");
      if (campoJson !== null) window.localStorage.setItem(campoKey, campoJson);
    },
    ["edutic_demo_mode", "typely_automatizacion_v1:demo", fixture],
  );
  const inicio = Date.now();
  try {
    await page.goto(BASE_URL + "/automatizacion", { waitUntil: "domcontentloaded" });
    await fn(page, context);
    if (Date.now() - inicio > PRESUPUESTO_MADUREZ_MS) {
      throw new Error("la corrida excedió el presupuesto de madurez (30 s)");
    }
  } finally {
    await context.close();
  }
  if (llamadasApi.length > 0) {
    throw new Error(`el escenario "${nombre}" llamó a /api: ${llamadasApi.join(", ")}`);
  }
}

/* ------------------------------------------------------------------ */
/* Wiring de las cinco salidas — ADR-003: todas llaman al mismo cierre  */
/* idempotente. Se registran ACÁ, antes de que el flujo principal       */
/* pueda llamar a `process.exit()`, porque un handler registrado        */
/* DESPUÉS de ese `exit()` nunca llega a existir. */
/* ------------------------------------------------------------------ */

process.on("SIGINT", () => {
  cerrarServidor();
  process.exit(130);
});
process.on("SIGTERM", () => {
  cerrarServidor();
});
process.on("exit", () => {
  // Último recurso, SÍNCRONO: nada de timers acá, `exit` no espera a nadie.
  if (!cerrado && hijo && hijo.exitCode === null) {
    cerrado = true;
    try {
      process.kill(-hijo.pid, "SIGKILL");
    } catch {
      /* ya no está */
    }
  }
});
process.on("unhandledRejection", (err) => {
  // Un bug asíncrono reporta como corrida fallida, no como salida muda.
  console.log("\n✗ unhandledRejection: " + (err?.message ?? err));
  cerrarServidor();
  process.exit(2);
});

/* ==================================================================== */
console.log("\nARNÉS DE NAVEGADOR — arrancando Chromium y vite");

let ruta, descartados;
try {
  ({ ruta, descartados } = resolverChromium());
} catch (err) {
  imprimirFalloResolucion(err);
  process.exit(2);
}

let browser;
try {
  browser = await chromium.launch({ executablePath: ruta, headless: !CABEZA, args: argumentosDeLanzamiento() });
} catch (err) {
  imprimirFalloLanzamiento(ruta, err, descartados);
  process.exit(2);
}

let codigoSalida = 0;
try {
  await servidorVite();
  console.log(`  vite listo en ${BASE_URL}`);
  const version = browser.version();
  console.log(`  Chromium ${version} (${ruta}, ${process.arch})\n`);

  /* Precalentar `/automatizacion` antes del primer escenario: `vite dev`
     transforma cada módulo ESM la PRIMERA vez que algo lo pide, y en esta
     máquina (Raspberry Pi, sin GPU) esa primera transformación de toda la
     página puede tardar más que el `waitForSelector` de 5 s del primer
     escenario — no es un bug del escenario, es que nadie pidió esta ruta
     todavía. Un `fetch` simple (sin browser) la fuerza a compilarse una
     vez, así que el primer contexto de Playwright ya la encuentra tibia. */
  try {
    await fetch(BASE_URL + "/automatizacion");
  } catch {
    /* si esto falla, el primer escenario real lo va a reportar mejor */
  }

  // El resto de los escenarios vive en un módulo separado para que este
  // archivo, que ya es el "runtime" (probe + servidor + reportero), no
  // crezca sin límite: `escenarios.mjs` sólo importa las piezas de arriba.
  const { correrEscenarios } = await import("./automatizacion-navegador/escenarios.mjs");
  await correrEscenarios({
    browser,
    escenario,
    SEL,
    prueba,
    pruebaAsync,
    residual,
    omitida,
    capturar,
    registrarCaptura,
    SALIDA,
    RAIZ,
    readFileSync,
  });

  imprimirCierre({ ruta, version, arch: process.arch });
  codigoSalida = fallos > 0 ? 1 : 0;
} catch (err) {
  console.log("\n✗ Fallo de entorno (no es una aserción): " + (err?.message ?? err));
  codigoSalida = 2;
} finally {
  cerrarServidor();
  await browser.close().catch(() => {});
}

process.exit(codigoSalida);
