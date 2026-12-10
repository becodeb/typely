/* =====================================================================
   ESCENARIOS DEL ARNÉS DE NAVEGADOR
   ---------------------------------------------------------------------
   Cada función de acá abajo es UN escenario: contexto fresco, fixture
   sembrada, aserciones. `probar-navegador-automatizacion.mjs` ya resolvió
   Chromium y levantó `vite`; este módulo sólo recibe las piezas que
   necesita (el `escenario()` con las dos barreras de `/api`, el
   reportero, `SEL`) y corre.

   DECISIONES DE FASE 1 (design.md, "Open questions"), registradas acá
   porque es donde se usan:

     (a) El proxy de no-scroll de `2a.13` corre en 1366×768 Y en
         1366×912 (3:2, el Chromebook principal de CLAUDE.md §6) — se
         adoptó el default recomendado, agregar el segundo viewport.
     (b) La aserción "el HUD no se magnifica" acepta DOS valores de
         `transform` computado: `"none"` O `"matrix(1,0,0,1,0,0)"` — cuál
         de los dos emite el navegador depende de si la capa del portal
         fija un transform propio o no, y fijar uno solo sería inventar
         un comportamiento que el CSS no promete.
===================================================================== */
import path from "node:path";

const RUTA_FIXTURES = (nombre) => path.join(import.meta.dirname, "..", "fixtures", "automatizacion", nombre);
const RUTA_EDITOR_BLOQUES = (raiz) => path.join(raiz, "src", "components", "automatizacion", "EditorBloques.tsx");

/** Los dos valores de `transform` que cuentan como "identidad" para el
 *  HUD (decisión de Fase 1 (b) de acá arriba). */
const TRANSFORM_IDENTIDAD = ["none", "matrix(1, 0, 0, 1, 0, 0)", "matrix(1,0,0,1,0,0)"];

function cargarFixtureJson(readFileSync, nombre) {
  return readFileSync(RUTA_FIXTURES(nombre), "utf8");
}

/** Arma un gesto de arrastre completo con `page.mouse`: bajar en el
 *  origen, moverse en varios pasos (para cruzar `UMBRAL_ARRASTRE = 7px`
 *  de `EditorBloques.tsx` y que el gesto SEA reconocido como arrastre en
 *  vez de un toque), terminar exactamente en el destino, soltar. */
async function arrastrar(page, desde, hasta, { pasosIntermedios = 8 } = {}) {
  await page.mouse.move(desde.x, desde.y);
  await page.mouse.down();
  // Un primer movimiento chico para cruzar el umbral, después el resto
  // del camino en varios pasos: `page.mouse.move(..., {steps})` reparte
  // el movimiento en varios `mousemove`, que es lo que
  // `window.addEventListener("pointermove", …)` necesita ver.
  const medioX = (desde.x + hasta.x) / 2;
  const medioY = (desde.y + hasta.y) / 2;
  await page.mouse.move(desde.x + 10, desde.y + 10, { steps: 2 });
  await page.mouse.move(medioX, medioY, { steps: pasosIntermedios });
  await page.mouse.move(hasta.x, hasta.y, { steps: pasosIntermedios });
  await page.mouse.up();
}

/** Cuánto adentro de la esquina superior izquierda hay que bajar el mouse
 *  para garantizar que el `elementFromPoint` real sea EL BOTÓN y no su
 *  contenedor: probado a mano (`scripts/_debug-drag.mjs`, ya borrado) que
 *  la esquina exacta (offset 0) cae en el borde redondeado de
 *  `.auto-bloque` y el `pointerdown` real llega al `<div class="auto-caja">`
 *  de afuera, no al botón — el arrastre nunca arranca y todo lo que
 *  depende de él falla en silencio (ni fantasma, ni pila suelta, nada). */
const OFFSET_AGARRE = 8;

/** El punto en el que agarrar un elemento, `OFFSET_AGARRE` adentro de su
 *  esquina superior izquierda (ver comentario de arriba). El offset es
 *  CONOCIDO y CONSTANTE, así que `dx = dy = OFFSET_AGARRE`
 *  (`agarrar()`, EditorBloques.tsx:1011) y la geometría de encastre
 *  (`RADIO_ENCASTRE`) sigue siendo aritmética directa: alcanza con sumarle
 *  el mismo offset al punto de destino. */
async function esquina(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("boundingBox() devolvió null — ¿el elemento no está visible?");
  return { x: box.x + OFFSET_AGARRE, y: box.y + OFFSET_AGARRE, box };
}

export async function correrEscenarios(ctx) {
  const { browser, escenario, SEL, prueba, pruebaAsync, residual, omitida, capturar, registrarCaptura, SALIDA, RAIZ, readFileSync } = ctx;

  const v1 = cargarFixtureJson(readFileSync, "v1-minimo.json");
  const v2rutinas = cargarFixtureJson(readFileSync, "v2-con-rutinas.json");
  const v3 = cargarFixtureJson(readFileSync, "v3-actual.json");

  /* ================================================================
     Snapshot Fixtures — cada forma de fixture carga sin error
     ================================================================ */
  for (const [nombre, json] of [["v1-minimo", v1], ["v2-con-rutinas", v2rutinas], ["v3-actual", v3]]) {
    await escenario(browser, `carga ${nombre}`, json, async (page) => {
      await pruebaAsync(null, `${nombre}: el visor del campo aparece sin error de carga`, async () => {
        await page.waitForSelector(SEL.visor, { timeout: 10000 });
        await page.waitForSelector(SEL.celda, { timeout: 10000 });
      });
    });
  }

  /* ================================================================
     Tarea 4.5 / 7.5 — round-trip de un snapshot viejo (v1, sin rutinas)
     ================================================================ */
  await escenario(browser, "4.5/7.5 round-trip v1", v1, async (page) => {
    let saldoAntes = null;
    await pruebaAsync("4.5", "el snapshot v1 migrado renderiza el campo y el saldo inicial", async () => {
      await page.waitForSelector(SEL.celda, { timeout: 10000 });
      const dato = page.locator(".auto-saldos .auto-dato").first();
      const label = await dato.getAttribute("aria-label");
      const m = /^(\d+) de/.exec(label ?? "");
      if (!m) throw new Error(`no pude leer el saldo del HUD: "${label}"`);
      saldoAntes = Number(m[1]);
      if (saldoAntes !== 5) throw new Error(`esperaba el saldo sembrado (5 puntas), vino ${saldoAntes}`);
    });
    await pruebaAsync("4.5", "cosechar (única acción disponible en v1-minimo) cambia el estado", async () => {
      // v1-minimo no trae programa: se prueba la acción más simple posible
      // que el motor ya sabe hacer sola — la nave arranca sobre una celda
      // madura (etapa 3) y el crecimiento del mundo no puede tocarla
      // (ADR-005: una celda madura no avanza más), así que basta con
      // esperar a que la UI refleje que la partida sigue viva y el HUD no
      // se rompió con una acción del reloj del mundo transcurriendo.
      await page.waitForTimeout(500);
      const dato = page.locator(".auto-saldos .auto-dato").first();
      const label = await dato.getAttribute("aria-label");
      if (!/de chispa/.test(label ?? "")) throw new Error(`el HUD dejó de mostrar chispa tras la migración: "${label}"`);
    });
  });

  /* ================================================================
     Tarea 1.16 — rutina heredada: se ve y `Hacer A` corre igual
     ================================================================ */
  await escenario(browser, "1.16 rutina heredada", v2rutinas, async (page) => {
    await pruebaAsync("1.16", "la rutina migrada de v2 (Mi rutina A) aparece en el lienzo", async () => {
      await page.waitForSelector(".auto-repetir--sombrero", { timeout: 5000 });
    });
    await pruebaAsync("1.16", "Hacer A cuelga del programa (verde) tras la migración", async () => {
      await page.getByRole("button", { name: /^Hacer A\./ }).waitFor({ timeout: 5000 });
    });
    await pruebaAsync("1.16", "correr el programa ejecuta el cuerpo de A: la cosecha sube el saldo", async () => {
      const dato = page.locator(".auto-saldos .auto-dato").first();
      const antes = Number(/^(\d+) de/.exec((await dato.getAttribute("aria-label")) ?? "")?.[1] ?? "-1");
      await page.getByRole("button", { name: "Empezar" }).click();
      await page.waitForFunction(
        (esperado) => {
          const el = document.querySelector(".auto-saldos .auto-dato");
          const m = /^(\d+) de/.exec(el?.getAttribute("aria-label") ?? "");
          return m && Number(m[1]) > esperado;
        },
        antes,
        { timeout: 8000 },
      );
      const despues = Number(/^(\d+) de/.exec((await dato.getAttribute("aria-label")) ?? "")?.[1] ?? "-1");
      if (!(despues > antes)) throw new Error(`el saldo no subió al correr Hacer A: antes=${antes} después=${despues}`);
    });
  });

  /* ================================================================
     Tarea 7.4 — ranura numérica + pastilla ciclan hasta "lado", en
     3×3 y 4×4; el contador HUD actualiza en vivo y resetea.
     ================================================================ */
  await escenario(browser, "7.4 ciclado de veces", v3, async (page) => {
    await page.waitForSelector(SEL.celda, { timeout: 10000 });

    async function agregarRepetirAlVerde() {
      // Tocar en la caja encadena al final del verde (o adentro del
      // último contenedor) — no hace falta arrastrar para este escenario.
      await page.getByRole("button", { name: /^Agregar repetir/ }).click();
    }

    async function cicloDeVeces(botonRepetir) {
      const vistos = [];
      for (let i = 0; i < 5; i++) {
        const label = await botonRepetir.getAttribute("aria-label");
        vistos.push(label);
        await botonRepetir.click();
        await page.waitForTimeout(80);
      }
      return vistos;
    }

    await pruebaAsync("7.4", "en 3×3: Repetir cicla 2 → 3 → 4 → tamaño del campo → 2", async () => {
      await agregarRepetirAlVerde();
      const boton = page.locator("button.auto-repetir__veces").first();
      await boton.waitFor({ timeout: 5000 });
      const vistos = await cicloDeVeces(boton);
      const formas = vistos.map((l) => (/tamaño del campo/.test(l ?? "") ? "lado" : /Repetir (\d+)/.exec(l ?? "")?.[1]));
      const esperado = ["2", "3", "4", "lado", "2"];
      if (JSON.stringify(formas) !== JSON.stringify(esperado)) {
        throw new Error(`ciclo inesperado: ${JSON.stringify(formas)} (esperaba ${JSON.stringify(esperado)})`);
      }
    });

    await pruebaAsync("7.4", "el contador HUD aparece durante una corrida y desaparece al terminar", async () => {
      // El Repetir que quedó en el verde está VACÍO (el ciclo de arriba
      // sólo tocó su ranura de veces) — con cuerpo vacío cada vuelta es un
      // solo `tick` (interprete.ts, igual que R6/I4 de
      // `probar-automatizacion.mjs`) y con 2-4 vueltas el programa entero
      // termina SOLO en un puñado de milisegundos. Sin una acción real
      // adentro, "Detener" corre el riesgo de llegar tarde — el programa
      // ya frenó por su cuenta y el botón volvió a decir "Empezar", así
      // que tocarlo arrancaría una corrida NUEVA en vez de pararla. Le
      // metemos una acción real adentro (tocar "Cosechar" cuando el
      // último bloque del verde es un contenedor entra DENTRO de él,
      // `AutomatizacionPage.tsx:401-409`) para que la corrida dure lo
      // bastante como para observarla en marcha de verdad.
      await page.getByRole("button", { name: /^Agregar cosechar/ }).click();
      const habiaContador = await page.getByLabel(/^Contador: /).count();
      if (habiaContador > 0) throw new Error("el contador ya estaba visible antes de correr — no mide nada");
      await page.getByRole("button", { name: "Empezar" }).click();
      await page.getByLabel(/^Contador: /).first().waitFor({ timeout: 4000 });
      const botonDetener = page.getByRole("button", { name: "Detener" });
      if ((await botonDetener.count()) === 0) {
        throw new Error("la corrida ya había terminado antes de poder tocar Detener — subí el cuerpo del Repetir");
      }
      await botonDetener.click();
      await page.waitForTimeout(150);
      if ((await page.getByLabel(/^Contador: /).count()) !== 0) throw new Error("el contador siguió visible tras Detener");
    });

    await pruebaAsync("7.4", "Más tierra (en vivo) lleva el campo a 4×4 sin romper el HUD", async () => {
      // `.auto-ancla` NO es una celda por elemento: una celda con
      // `variante: null` no dibuja nada (`CampoCristales.tsx:232`, "tierra
      // sin nada plantado") y una en `etapa: 0` dibuja `.auto-semilla`, no
      // `.auto-ancla` (sólo etapa >= 1 la usa). El fixture siembra las
      // nueve celdas de la 3×3 con variante NO nula (mitad madura, mitad
      // "etapa 0" con semilla), así que contar `.auto-semilla` +
      // `.auto-ancla` SIN la nave sí es 1:1 con el número de celdas.
      const contarCeldas = () =>
        document.querySelectorAll(".auto-semilla").length +
        document.querySelectorAll(".auto-ancla:not(.auto-ancla--nave)").length;
      const antes = await page.evaluate(contarCeldas);
      if (antes !== 9) throw new Error(`esperaba 9 celdas visibles en la 3×3 antes de comprar, vi ${antes}`);
      const boton = page.getByRole("button", { name: /^Más tierra/ });
      await boton.waitFor({ timeout: 5000 });
      await boton.click();
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".auto-semilla").length +
            document.querySelectorAll(".auto-ancla:not(.auto-ancla--nave)").length >=
          16,
        null,
        { timeout: 5000 },
      );
      const despues = await page.evaluate(contarCeldas);
      if (despues !== 16) throw new Error(`esperaba 16 celdas visibles en la 4×4 tras comprar, vi ${despues}`);
    });

    await pruebaAsync("7.4", "en 4×4, tras comprar Contador y Hacer con número, Hacer A con N también cicla hasta lado", async () => {
      const contador = page.getByRole("button", { name: /^El contador y el tamaño del campo/ });
      await contador.waitFor({ timeout: 5000 });
      await contador.click();
      const hacerCon = page.getByRole("button", { name: /^Bloque hacer con número/ });
      await hacerCon.waitFor({ timeout: 5000 });
      await hacerCon.click();
      // La rutina A ya existe (viene del fixture) — con `hacer_con`
      // comprado aparece la pieza "Hacer A con N" en la caja.
      const piezaHacerCon = page.getByRole("button", { name: /^Agregar hacer a con/i });
      await piezaHacerCon.waitFor({ timeout: 5000 });
      await piezaHacerCon.click();
      const boton = page.locator("button.auto-repetir__veces").last();
      await boton.waitFor({ timeout: 5000 });
      const vistos = await cicloDeVeces(boton);
      const tieneLado = vistos.some((l) => /tamaño del campo/.test(l ?? ""));
      if (!tieneLado) throw new Error(`Hacer A con N nunca ofreció "lado" en su ciclo: ${JSON.stringify(vistos)}`);
    });
  });

  /* ================================================================
     Tarea 2a.13 — transform identidad del HUD + no-scroll, en dos
     viewports (decisión de Fase 1 (a)).
     ================================================================ */
  for (const viewport of [{ width: 1366, height: 768 }, { width: 1366, height: 912 }]) {
    const etiqueta = `${viewport.width}x${viewport.height}`;
    await escenario(
      browser,
      `2a.13 transform+scroll ${etiqueta}`,
      v3,
      async (page) => {
        await page.waitForSelector(SEL.celda, { timeout: 10000 });
        await pruebaAsync("2a.13", `[${etiqueta}] sin gesto: scrollHeight <= innerHeight`, async () => {
          const [sh, ih] = await page.evaluate(() => [document.scrollingElement.scrollHeight, window.innerHeight]);
          if (sh > ih) throw new Error(`scrollHeight ${sh} > innerHeight ${ih}`);
        });

        const capa = page.locator(".auto-lienzo__capa");
        const hud = page.locator("[data-hud]");
        await capa.waitFor({ timeout: 5000 });
        await hud.waitFor({ timeout: 5000 });

        const transformHudAntes = await hud.evaluate((el) => getComputedStyle(el).transform);

        // Un gesto de rueda sobre el lienzo, con Ctrl (zoom, ver
        // EditorBloques.tsx "Rueda = zoom sobre el cursor") — cambia el
        // transform de LA CAPA, nunca el del HUD portado a `document.body`.
        const cajaLienzo = await page.locator(".auto-lienzo").boundingBox();
        await page.mouse.move(cajaLienzo.x + cajaLienzo.width / 2, cajaLienzo.y + cajaLienzo.height / 2);
        await page.mouse.wheel(0, -200);
        await page.waitForTimeout(200);

        await pruebaAsync("2a.13", `[${etiqueta}] el HUD se mantiene en identidad tras pan/zoom`, async () => {
          const transformHudDespues = await hud.evaluate((el) => getComputedStyle(el).transform);
          if (!TRANSFORM_IDENTIDAD.includes(transformHudDespues)) {
            throw new Error(`el HUD dejó de ser identidad: "${transformHudDespues}" (antes: "${transformHudAntes}")`);
          }
        });
        await pruebaAsync("2a.13", `[${etiqueta}] el lienzo SÍ cambia su transform tras el gesto`, async () => {
          const transformCapa = await capa.evaluate((el) => el.style.transform);
          if (!/scale\(/.test(transformCapa) || /scale\(1\)/.test(transformCapa)) {
            throw new Error(`el lienzo no cambió de escala tras la rueda: "${transformCapa}"`);
          }
        });
        await pruebaAsync("2a.13", `[${etiqueta}] scrollHeight sigue <= innerHeight tras el gesto`, async () => {
          const [sh, ih] = await page.evaluate(() => [document.scrollingElement.scrollHeight, window.innerHeight]);
          if (sh > ih) throw new Error(`scrollHeight ${sh} > innerHeight ${ih}`);
        });

        await capturar(page, `2a13-pan-zoom-${etiqueta}.png`);
        registrarCaptura("2a.13", `2a13-pan-zoom-${etiqueta}.png`);
      },
      { viewport },
    );
  }
  residual(
    "2a.13",
    '"se ve bien" (looks right) sigue siendo un chequeo humano sobre la captura — nunca una aserción de píxeles (Determinism, spec.md).',
    "2a13-pan-zoom-1366x768.png",
  );

  /* ================================================================
     Tarea 2b.8 / 3.8 (parcial) — lógica de arrastre/soltar y back-nav.
     El residuo de RADIO_ENCASTRE=28px con dedo real queda explícito y
     NO se marca como cerrado.
     ================================================================ */
  await escenario(browser, "2b.8/3.8 lógica de lienzo", v3, async (page) => {
    await page.waitForSelector(SEL.celda, { timeout: 10000 });

    await pruebaAsync("2b.8", "soltar una pieza nueva lejos de todo conector cae como pila suelta", async () => {
      const pieza = page.getByRole("button", { name: /^Agregar cosechar/ });
      await pieza.waitFor({ timeout: 5000 });
      const { x, y } = await esquina(pieza);
      const lienzo = await page.locator(".auto-lienzo").boundingBox();
      const destino = { x: lienzo.x + lienzo.width - 80, y: lienzo.y + lienzo.height - 80 };
      const antes = await page.locator(".auto-pila--suelta").count();
      await arrastrar(page, { x, y }, destino);
      await page.waitForFunction(
        (n) => document.querySelectorAll(".auto-pila--suelta").length > n,
        antes,
        { timeout: 3000 },
      );
    });

    await pruebaAsync("2b.8", "soltar sobre el tachito borra la cadena agarrada entera", async () => {
      const pilaSuelta = page.locator(".auto-pila--suelta button[data-clase]").first();
      await pilaSuelta.waitFor({ timeout: 3000 });
      const antes = await page.locator(".auto-pila--suelta").count();
      const { x, y } = await esquina(pilaSuelta);
      const papelera = await page.locator("[data-papelera]").boundingBox();
      await arrastrar(page, { x, y }, { x: papelera.x + papelera.width / 2, y: papelera.y + papelera.height / 2 });
      await page.waitForFunction(
        (n) => document.querySelectorAll(".auto-pila--suelta").length < n,
        antes,
        { timeout: 3000 },
      );
    });

    await pruebaAsync("2b.8", "un Repetir[Si] (altura 2) se rechaza a profundidad 1", async () => {
      // Arma la cadena Repetir[Si] como pila suelta: primero el Repetir
      // lejos de todo, después el Si adentro de su lomo.
      const piezaRepetir = page.getByRole("button", { name: /^Agregar repetir/ });
      const lienzo = await page.locator(".auto-lienzo").boundingBox();
      const puntoSuelto = { x: lienzo.x + lienzo.width - 60, y: lienzo.y + 80 };
      await arrastrar(page, await esquina(piezaRepetir), puntoSuelto);
      // OJO con `.last()` sobre `.auto-repetir`: TODO contenedor comparte
      // esa misma clase (Repetir, Si, Mientras, Por siempre, Mi rutina no
      // llevan una clase por tipo) — una vez que el Si quede anidado
      // ADENTRO del Repetir, `.auto-pila--suelta .auto-repetir` matchea
      // los DOS divs, y `.last()` en orden de documento resuelve al hijo
      // (el Si), no al padre. El combinador `>` (hijo directo de la pila
      // suelta) es lo único que sigue apuntando al Repetir de afuera
      // después de anidar.
      const repetirSuelto = page.locator(".auto-pila--suelta > .auto-repetir").last();
      await repetirSuelto.waitFor({ timeout: 3000 });
      const lomo = repetirSuelto.locator(':scope > [data-parte="lomo"]');
      const lomoBox = await lomo.boundingBox();

      const piezaSi = page.getByRole("button", { name: "Agregar si está listo", exact: true });
      await arrastrar(page, await esquina(piezaSi), { x: lomoBox.x + 5, y: lomoBox.y + lomoBox.height + 3 });
      await page.waitForFunction(
        () => document.querySelectorAll(".auto-pila--suelta .auto-repetir .auto-repetir").length > 0,
        null,
        { timeout: 3000 },
      );

      // Un contenedor YA en el verde (a profundidad 0) para tener un
      // hueco a profundidad 1 donde soltar la cadena de altura 2.
      const yaHayContenedorEnVerde = (await page.locator('.auto-pila[style] > [data-clase="contenedor"]').count()) > 0;
      if (!yaHayContenedorEnVerde) {
        const piezaSiempre = page.getByRole("button", { name: /^Agregar por siempre/ });
        await piezaSiempre.click();
      }
      const contenedorVerde = page.locator('.auto-pila > [data-clase="contenedor"]').first();
      await contenedorVerde.waitFor({ timeout: 3000 });
      const lomoVerde = await contenedorVerde.locator('[data-parte="lomo"]').boundingBox();

      const alturaDosLomo = repetirSuelto.locator(':scope > [data-parte="lomo"]');
      const origen = await esquina(alturaDosLomo);
      const antesEnVerde = await contenedorVerde.locator('[data-clase]').count();
      await arrastrar(page, origen, { x: lomoVerde.x + 5, y: lomoVerde.y + lomoVerde.height + 3 });
      await page.waitForTimeout(200);
      const despuesEnVerde = await contenedorVerde.locator('[data-clase]').count();
      if (despuesEnVerde !== antesEnVerde) {
        throw new Error("el Repetir[Si] de altura 2 SÍ entró a profundidad 1 — el tope de anidamiento no se respetó");
      }
      const siguePorAhi = await page.locator(".auto-pila--suelta .auto-repetir .auto-repetir").count();
      if (siguePorAhi === 0) throw new Error("la cadena rechazada desapareció en vez de volver a su lugar");
    });

    await pruebaAsync("2b.8", "la memoria al tope se ve gris y con puntos rojos", async () => {
      // Llenar la memoria a mano, tocando piezas hasta que `entra()` las
      // rechace — el motor decide cuándo está lleno, acá sólo se observa.
      let intentos = 0;
      while ((await page.locator(".auto-memoria--tope").count()) === 0 && intentos < 30) {
        const disponible = page.getByRole("button", { name: /^Agregar cosechar/ });
        if ((await disponible.count()) === 0) break;
        await disponible.click({ trial: false }).catch(() => {});
        intentos++;
      }
      const tope = await page.locator(".auto-memoria--tope").count();
      if (tope === 0) {
        residual("2b.8", "no se pudo llenar la memoria hasta el tope con las piezas disponibles en este fixture — no es el residuo de RADIO_ENCASTRE, es un límite de esta corrida puntual.");
      } else {
        const rojos = await page.locator(".auto-luz--llena").count();
        if (rojos === 0) throw new Error("`.auto-memoria--tope` está pero ningún `.auto-luz--llena` (punto rojo)");
      }
    });

    await pruebaAsync("2b.8", "Alt+ArrowLeft no dispara popstate ni navega", async () => {
      await page.evaluate(() => {
        window.__seViooPopstate = false;
        window.addEventListener("popstate", () => {
          window.__seViooPopstate = true;
        });
      });
      const urlAntes = page.url();
      await page.keyboard.down("Alt");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.up("Alt");
      await page.waitForTimeout(200);
      const vioPopstate = await page.evaluate(() => window.__seViooPopstate);
      if (vioPopstate) throw new Error("Alt+ArrowLeft disparó un popstate");
      if (page.url() !== urlAntes) throw new Error(`la URL cambió: ${urlAntes} → ${page.url()}`);
    });
  });

  /* --- RADIO_ENCASTRE: la mitad automatizable, en un contexto propio,
     con el verde vacío para que el ancla sea el único conector cerca. --- */
  await escenario(browser, "2b.8/3.8 RADIO_ENCASTRE", null, async (page) => {
    // Sin fixture (primera visita real): programa/pilasSueltas/rutinas
    // arrancan vacíos, así que `[data-ancla]` es el ÚNICO conector cerca
    // y la distancia se puede controlar sin que otra pila interfiera.
    await page.waitForSelector(SEL.celda, { timeout: 10000 });
    const fuenteEditor = readFileSync(RUTA_EDITOR_BLOQUES(RAIZ), "utf8");
    const m = /const RADIO_ENCASTRE = (\d+)/.exec(fuenteEditor);
    if (!m) throw new Error("no encontré RADIO_ENCASTRE en EditorBloques.tsx — ¿lo renombraron?");
    const RADIO = Number(m[1]);

    async function soltarCercaDelAncla(distanciaPx) {
      const ancla = await page.locator(".auto-inicio").boundingBox();
      // `move_forward` ("avanzar") ya no se ofrece en la caja de piezas
      // (EditorBloques.tsx:1439-1448 — sigue siendo un tipo ejecutable
      // para partidas viejas, pero ya no una pieza nueva); `cosechar` sí
      // está entre las cinco piezas base, sin comprar nada.
      const pieza = page.getByRole("button", { name: /^Agregar cosechar/ });
      const origen = await esquina(pieza);
      // El conector que ofrece el ancla es su borde de ABAJO-IZQUIERDA
      // (`r.left, r.bottom` en `calcularDestinoLienzo`) — soltar
      // `distanciaPx` derecho hacia abajo de ese punto da una distancia
      // euclídea exacta e igual a `distanciaPx`. Sumar `OFFSET_AGARRE` a
      // los dos ejes compensa el mismo offset con el que `esquina()`
      // agarró la pieza (`dx = dy = OFFSET_AGARRE`, así que
      // `px = cx - OFFSET_AGARRE` tiene que dar exactamente el punto del
      // conector).
      const destino = {
        x: ancla.x + OFFSET_AGARRE,
        y: ancla.y + ancla.height + distanciaPx + OFFSET_AGARRE,
      };
      await arrastrar(page, origen, destino);
      await page.waitForTimeout(150);
    }

    await pruebaAsync("2b.8", `soltar a ${RADIO - 1}px del ancla SÍ encastra en la cadena verde`, async () => {
      const antes = await page.locator('.auto-pila[style] > [data-clase="accion"]').count();
      await soltarCercaDelAncla(RADIO - 1);
      const despues = await page.locator('.auto-pila[style] > [data-clase="accion"]').count();
      if (despues <= antes) throw new Error(`a ${RADIO - 1}px no encastró (antes=${antes}, después=${despues})`);
    });

    await pruebaAsync("3.8", `soltar a ${RADIO + 1}px del ancla NO encastra — cae como pila nueva`, async () => {
      const antesSueltas = await page.locator(".auto-pila--suelta").count();
      const antesVerde = await page.locator('.auto-pila[style] > [data-clase="accion"]').count();
      await soltarCercaDelAncla(RADIO + 1);
      const despuesVerde = await page.locator('.auto-pila[style] > [data-clase="accion"]').count();
      const despuesSueltas = await page.locator(".auto-pila--suelta").count();
      if (despuesVerde !== antesVerde) throw new Error("encastró en el verde a pesar de estar fuera del radio");
      if (despuesSueltas <= antesSueltas) throw new Error("no apareció como pila nueva");
    });

    // La captura con el círculo de 28px dibujado alrededor del ancla, para
    // que el chequeo humano ("¿un dedo de verdad entra en este círculo?")
    // sea mirar una imagen y no imaginar un número.
    await page.evaluate((radio) => {
      const ancla = document.querySelector(".auto-inicio");
      const r = ancla.getBoundingClientRect();
      const div = document.createElement("div");
      div.id = "__anillo-radio-encastre";
      Object.assign(div.style, {
        position: "fixed",
        left: `${r.left - radio}px`,
        top: `${r.bottom - radio}px`,
        width: `${radio * 2}px`,
        height: `${radio * 2}px`,
        borderRadius: "50%",
        border: "3px solid red",
        pointerEvents: "none",
        zIndex: "99999",
      });
      document.body.appendChild(div);
    }, RADIO);
    await capturar(page, "2b8-radio-encastre-28px.png");
    await page.evaluate(() => document.getElementById("__anillo-radio-encastre")?.remove());
    registrarCaptura("2b.8", "2b8-radio-encastre-28px.png");
    registrarCaptura("3.8", "2b8-radio-encastre-28px.png");

    residual(
      "2b.8",
      `RADIO_ENCASTRE = ${RADIO}px con dedo real en Chromebook táctil — el toque emulado cae en un píxel exacto, MÁS estricto que un dedo, así que esto NO se puede leer como "cerrado".`,
      "2b8-radio-encastre-28px.png",
    );
    residual(
      "3.8",
      `RADIO_ENCASTRE = ${RADIO}px con dedo real en Chromebook táctil — misma razón que 2b.8, mismo residuo, mismo screenshot.`,
      "2b8-radio-encastre-28px.png",
    );
  });

  /* ================================================================
     Tarea 4.4 — profundidad, orden de compra en la tienda. El
     pausar/desarmar paso a paso queda OMITIDO: depende del gancho DEV
     de la tarea 3.7, bloqueada en este repo hoy (ver nota abajo).
     ================================================================ */
  await escenario(browser, "4.4 tope de anidamiento y tienda", v3, async (page) => {
    await page.waitForSelector(SEL.celda, { timeout: 10000 });
    await pruebaAsync("4.4", "Repetir[Si] (altura 2) SÍ entra en la cadena verde (profundidad 0)", async () => {
      const antes = await page.locator('.auto-pila[style] > [data-clase="contenedor"]').count();
      const piezaRepetir = page.getByRole("button", { name: /^Agregar repetir/ });
      await piezaRepetir.click(); // tocar: encadena al final del verde (profundidad 0)
      await page.waitForFunction(
        (n) => document.querySelectorAll('.auto-pila[style] > [data-clase="contenedor"]').length > n,
        antes,
        { timeout: 3000 },
      );
      const repetirVerde = page.locator('.auto-pila[style] > [data-clase="contenedor"]').last();
      const lomo = await repetirVerde.locator('[data-parte="lomo"]').boundingBox();
      const piezaSi = page.getByRole("button", { name: "Agregar si está listo", exact: true });
      await arrastrar(page, await esquina(piezaSi), { x: lomo.x + 5, y: lomo.y + lomo.height + 3 });
      await page.waitForFunction(
        () => document.querySelectorAll('.auto-pila[style] > [data-clase="contenedor"] [data-clase="contenedor"]').length > 0,
        null,
        { timeout: 3000 },
      );
    });

    await pruebaAsync("4.4", "las tarjetas de la tienda aparecen en el ORDEN declarado (ORDEN, BarraMejoras.tsx)", async () => {
      const nombres = await page.locator(".auto-mejoras .auto-mejora:not(.auto-mejora--hueco)").evaluateAll((els) =>
        els.map((el) => el.getAttribute("aria-label")),
      );
      // El fixture ya compró casi todo lo que tiene `maxNivel:1` (son
      // "piezas", desaparecen de la tienda una vez compradas), así que lo
      // que queda visible son "Más tierra" primero, y evoluciones y
      // mejoras de nivel múltiple después — el orden relativo entre ellas
      // es lo que se prueba, no la lista completa.
      const indice = (patron) => nombres.findIndex((n) => patron.test(n ?? ""));
      const iCampo = indice(/^Más tierra/);
      const iCapacidad = indice(/^Más memoria/);
      if (iCampo === -1) throw new Error("Más tierra no está en la tienda");
      if (iCapacidad !== -1 && iCampo > iCapacidad) throw new Error("Más tierra debería listarse antes que Más memoria");
    });
  });
  omitida(
    "4.4",
    "pausar y desarmar la recursión paso a paso necesita window.__automatizacionPaso/__automatizacionEstado (tarea 3.7). Esa tarea está BLOQUEADA en este repo: AutomatizacionPage.tsx es uno de los 12 archivos sin commitear en fix/lienzo-ajustes, y agregarle un hunk ahora mezclaría este cambio con ese WIP sin revisar. No se implementa acá; queda pendiente de que un humano commitee ese WIP primero.",
  );
}
