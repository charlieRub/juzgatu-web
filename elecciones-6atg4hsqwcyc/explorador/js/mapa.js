// Motor del mapa: un <canvas> 2D que pinta la «escena» que le da la aplicación (trozos con su color, trazos de límites
// y rótulos) con una cámara continua. No sabe nada de elecciones.
//
// Rendimiento: los trozos son Path2D en coordenadas del mundo, se pinta solo lo que cae en la vista y, si un pintado
// completo cuesta más de ~9 ms, al moverse se arrastra la última imagen nítida (una sola drawImage) y se repinta al parar.
// Así el arrastre y el zoom van a 60 fps aunque haya miles de secciones a la vista.

import { clamp, ease, easeIO, MOV_REDUCIDO, css, mezcla } from "./util.js";
import { proyeccion, mundoALonLat } from "./topo.js";
import { crearCalles, rotularCalles } from "./calles.js";

// Callejero oficial del IGN («Callejero simplificado» de IGN Base: manzanas y calles, sin rótulos; WMTS en Mercator web,
// CC BY 4.0) multiplicado sobre los colores: las manzanas oscurecen un poco cada sección y las calles quedan claras. Cónica y Mercator son conformes: a escala de ciudad, cada tesela encaja
// con un giro y una escala (una transformación afín por sus tres esquinas).
// calle: IGN Base simplificado (manzanas). agua: IGN Base completo, solo para saber dónde hay mar, ría o embalse (no se dibuja tal cual)
// Los nombres de las calles no salen de estas imágenes: van en calles.js, del mapa base vectorial del IGN
const CAPA_IGN = { calle: "IGNBaseSimplificado", agua: "IGNBaseTodo" };
// cobertura de las capas recortadas (GetCapabilities, nivel 17): fuera, el IGN responde 400
const COBERTURA = { calle: [58905, 67335, 47689, 55060] };
const cubre = (capa, z, x, y) => { const c = COBERTURA[capa]; if (!c) return true; const f = 2 ** (17 - z); return x >= Math.floor(c[0] / f) && x <= Math.floor(c[1] / f) && y >= Math.floor(c[2] / f) && y <= Math.floor(c[3] / f); };
const TESELA = (capa, z, x, y) => `https://www.ign.es/wmts/ign-base?layer=${CAPA_IGN[capa]}&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/png&TileMatrix=${z}&TileCol=${x}&TileRow=${y}`;
const teselas = new Map();
const lonT = (x, z) => x / 2 ** z * 360 - 180, latT = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
const tX = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), tY = (lat, z) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);

export function crearMapa(lienzo, canvas, eventos) {
  const ctxPantalla = canvas.getContext("2d", { alpha: false });
  let ctx = ctxPantalla, exportando = false;
  const hit = document.createElement("canvas").getContext("2d");
  const snap = document.createElement("canvas"), sctx = snap.getContext("2d", { alpha: false });
  let W = 0, H = 0, dpr = 1;
  const V = { s: 1e-3, x: 0, y: 0 };           // pantalla = (mundo − x)·s, con y invertida
  // snapV: vista de la copia guardada; lienzoV: vista del último pintado completo que sigue en el lienzo (la copia se
  // hace solo al empezar a moverse, no tras cada pintado)
  let snapV = null, lienzoV = null, coste = 0, ultimoPintado = 0, jsUltimo = 0, previoCompleto = false;
  let esc = { trozos: [], trazos: [], rotulos: [], fondo: null, marcos: [] };
  let colAhora = [], colDe = [], colA = [], colorT0 = 0;
  let morph = 0, morphDe = 0, morphA = 0, morphT0 = 0, morphDur = 1100;
  let barrido = 1, barridoT0 = 0;
  let vuelo = null, sucio = true, moviendo = false, ultimoMov = 0, tPrev = 0;
  let zObj = null;      // rueda: escala a la que se va, con el punto bajo el cursor fijo (se llega en unos fotogramas)
  let inercia = null;   // arrastre soltado con velocidad: sigue deslizándose y frena
  const invalidar = () => { snapV = null; lienzoV = null; sucio = true; };
  let recorteP = null, ignEnImagen = false, sinNombresExp = false;
  let sel = null, hov = null, resalte = null, enfoque = null, punto = null;
  let T = null;                                  // tokens de color del tema
  let rejilla = null;
  let limites = { min: 1e-5, max: 1 };
  let callesCaidas = false;
  let portales = false;
  let callejero = true, nombresCalle = true, callejeroVisible = false, callejeroCaido = false, callesVisibles = false;
  // nombres de calles: aparecen desde este zoom (la escala de 200 m) y los números de portal, muy de cerca
  const Z_CALLES = 15.2, Z_PORTALES = 17.8;
  const calles = crearCalles(() => pedirRepintado(60));
  const caidaCapa = {};
  function tesela(capa, z, x, y) {
    const k = `${capa}/${z}/${x}/${y}`; let im = teselas.get(k);
    if (!im) {
      if (teselas.size > 900) teselas.delete(teselas.keys().next().value);
      im = new Image(); im.crossOrigin = "anonymous"; im.decoding = "async"; im.capa = capa;
      im.onload = () => { im.listo = true; encolar(im); };
      im.onerror = () => { im.fallo = true; };
      im.src = TESELA(capa, z, x, y); teselas.set(k, im);
    }
    im.visto = performance.now();
    if (!im.listo) return null;
    const kp = (T.oscuro ? 1 : 0) + (capa === "agua" ? 2 : 0);
    if (!im.proc?.[kp]) { encolar(im); return null; }
    return im.proc[kp];
  }
  // Procesar una tesela cuesta unos milisegundos: se hace fuera del pintado, por tandas cortas y nunca en pleno
  // movimiento, y el mapa se repinta una vez por tanda (no una vez por tesela).
  const cola = []; let tCola = 0, tRep = 0;
  function encolar(im) {
    const kp = (T?.oscuro ? 1 : 0) + (im.capa === "agua" ? 2 : 0);
    if (im.proc?.[kp] || im.enCola) return;
    im.enCola = true; cola.push(im);
    if (!tCola) tCola = setTimeout(procesarCola, 0);
  }
  function procesarCola() {
    tCola = 0;
    if (!T) { tCola = setTimeout(procesarCola, 100); return; }
    if (moviendo) { tCola = setTimeout(procesarCola, 120); return; }
    const t0 = performance.now(); let hecho = false;
    while (cola.length && performance.now() - t0 < 8) {
      const im = cola.shift(); im.enCola = false;
      if (t0 - (im.visto || 0) > 2500) continue;          // ya no está a la vista
      procesada(im, im.capa); hecho = true;
    }
    if (cola.length) tCola = setTimeout(procesarCola, 0);
    if (hecho) pedirRepintado(cola.length ? 260 : 40);
  }
  function pedirRepintado(ms) { if (!tRep) tRep = setTimeout(() => { tRep = 0; snapV = null; sucio = true; }, ms); }
  /** Cada tesela se procesa una sola vez por tema (pintar no filtra nada):
   *  calle: manzanas en gris, sin los rótulos que la capa trae en algunos niveles (así no se mezclan con los nuestros);
   *  agua: una máscara del color del agua del mapa donde el IGN pinta mar, ría o embalse; el resto, transparente. */
  function procesada(im, capa) {
    const k = (T.oscuro ? 1 : 0) + (capa === "agua" ? 2 : 0); im.proc ||= [];
    if (!im.proc[k]) {
      const cv = document.createElement("canvas"), w = (cv.width = im.naturalWidth || 256), h = (cv.height = im.naturalHeight || 256);
      const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
      try {
        const d = x.getImageData(0, 0, w, h), p = d.data;
        if (capa === "agua") {
          // agua del IGN: rgb(174, 209, 255). Los rótulos y límites sobre el mar dejan agujeros: se rellenan con la mayoría de su entorno
          const n = w * h, es = new Uint8Array(n), ti = new Uint8Array(n), S = new Uint32Array((w + 1) * (h + 1)), ST = new Uint32Array((w + 1) * (h + 1));
          // tierra: píxel claro (la tierra del IGN es blanca o beige; rótulos y límites sobre el mar son oscuros y finos)
          for (let i = 0; i < n; i++) { const q = 4 * i; es[i] = Math.abs(p[q] - 174) + Math.abs(p[q + 1] - 209) + Math.abs(p[q + 2] - 255) < 40 ? 1 : 0; ti[i] = !es[i] && 0.299 * p[q] + 0.587 * p[q + 1] + 0.114 * p[q + 2] >= 205 ? 1 : 0; }
          for (let yy = 0; yy < h; yy++) { let fila = 0, filaT = 0; for (let xx = 0; xx < w; xx++) { fila += es[yy * w + xx]; filaT += ti[yy * w + xx]; S[(yy + 1) * (w + 1) + xx + 1] = S[yy * (w + 1) + xx + 1] + fila; ST[(yy + 1) * (w + 1) + xx + 1] = ST[yy * (w + 1) + xx + 1] + filaT; } }
          const tierraEn = (xx, yy) => { const a0 = Math.max(0, xx - 2), b0 = Math.max(0, yy - 2), a1 = Math.min(w, xx + 3), b1 = Math.min(h, yy + 3); return ST[b1 * (w + 1) + a1] - ST[b0 * (w + 1) + a1] - ST[b1 * (w + 1) + a0] + ST[b0 * (w + 1) + a0]; };
          const [ar, ag, ab] = T.agua, R = 4;   // 9×9: cierra los límites y rótulos que el IGN dibuja sobre el mar
          for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
            const a0 = Math.max(0, xx - R), b0 = Math.max(0, yy - R), a1 = Math.min(w, xx + R + 1), b1 = Math.min(h, yy + R + 1);
            const cnt = S[b1 * (w + 1) + a1] - S[b0 * (w + 1) + a1] - S[b1 * (w + 1) + a0] + S[b0 * (w + 1) + a0], tot = (a1 - a0) * (b1 - b0);
            // el agua de 1 o 2 px (arroyos, canales) no cuenta: dejaría rayas sueltas. Lo que no es agua pasa a agua si la rodea,
            // salvo la tierra de verdad (claro y con más tierra alrededor): así no se tragan islotes como Tabarca o Cabrera
            const i = yy * w + xx, q = 4 * i, agua = es[i] ? cnt > tot * 0.42 : cnt > tot * 0.5 && !(ti[i] && tierraEn(xx, yy) >= 9);
            p[q] = ar; p[q + 1] = ag; p[q + 2] = ab; p[q + 3] = agua ? 255 : 0;
          }
        } else {
          for (let i = 0; i < p.length; i += 4) {
            const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
            if (g < 140) { p[i + 3] = 0; continue; }          // texto negro de la capa: fuera
            const v = T.oscuro ? (255 - g) * 0.3 : Math.min(255, g * 1.42);
            p[i] = p[i + 1] = p[i + 2] = v;
          }
        }
        x.putImageData(d, 0, 0);
      } catch (e) { if (capa !== "calle") x.clearRect(0, 0, w, h); }
      im.proc[k] = cv;
    }
    return im.proc[k];
  }
  /** Dibuja el callejero sobre los colores ya pintados (en píxeles de pantalla). Devuelve si se ha dibujado. */
  function pintarCallejero(c) {
    return pintarTeselas(c, "calle");
  }
  /** Agua encima de los colores: las secciones del INE llegan hasta la línea límite municipal, que en la costa entra en el mar,
   *  los puertos y las rías. El mapa se recorta así por la costa de verdad (como hacen los mapas de referencia). */
  const aguaCv = document.createElement("canvas");
  /** Pinta el agua en una capa aparte y devuelve si hay algo. */
  function pintarAgua() {
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (aguaCv.width !== w || aguaCv.height !== h) { aguaCv.width = w; aguaCv.height = h; }
    const a = aguaCv.getContext("2d"); a.setTransform(1, 0, 0, 1, 0, 0); a.clearRect(0, 0, w, h);
    return pintarTeselas(a, "agua");
  }
  function pintarTeselas(c, capa) {
    if ((capa === "calle" && !callejero) || proyeccion.modo !== "lonlat" || morph > 0.02) return false;
    const centro = mundoALonLat(V.x + W / 2 / V.s, V.y - H / 2 / V.s); if (!centro) return false;
    const mpp = 1 / V.s, z0 = Math.log2(156543.034 * Math.cos(centro[1] * Math.PI / 180) / mpp);
    if (z0 < (capa === "agua" ? 9 : 13.2)) return false;
    const z = capa === "agua" ? clamp(Math.ceil(z0 + (dpr > 1 ? 0.6 : 0)), 9, 17) : clamp(Math.ceil(z0 + (dpr > 1 ? 0.8 : 0)), 15, 17);
    const esq = [[0, 0], [W, 0], [0, H], [W, H]].map(([sx, sy]) => mundoALonLat(V.x + sx / V.s, V.y - sy / V.s));
    const x0 = tX(Math.min(...esq.map((p) => p[0])), z), x1 = tX(Math.max(...esq.map((p) => p[0])), z);
    const y0 = tY(Math.max(...esq.map((p) => p[1])), z), y1 = tY(Math.min(...esq.map((p) => p[1])), z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 220) return false;
    c.save();
    if (capa === "calle") { c.globalCompositeOperation = T.oscuro ? "screen" : "multiply"; c.globalAlpha = T.oscuro ? 0.8 : 0.85; }
    else { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; }
    const P = (lon, lat) => aPantalla(...proyeccion.lonlat(lon, lat));
    // del centro hacia fuera: las primeras peticiones son las que más se ven
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, orden = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) orden.push([x, y, (x - cx) ** 2 + (y - cy) ** 2]);
    orden.sort((a, b) => a[2] - b[2]);
    let pedidas = 0, caidas = 0;
    for (const [x, y] of orden) {
      if (!cubre(capa, z, x, y)) continue;
      const im = tesela(capa, z, x, y); pedidas++; if (teselas.get(`${capa}/${z}/${x}/${y}`)?.fallo) caidas++;
      if (!im) continue;
      const a = P(lonT(x, z), latT(y, z)), b = P(lonT(x + 1, z), latT(y, z)), d = P(lonT(x, z), latT(y + 1, z));
      // medio píxel de solape para que no se vean las juntas
      c.setTransform(dpr * (b[0] - a[0]) / 255.5, dpr * (b[1] - a[1]) / 255.5, dpr * (d[0] - a[0]) / 255.5, dpr * (d[1] - a[1]) / 255.5, dpr * a[0], dpr * a[1]);
      c.drawImage(im, 0, 0);
    }
    c.restore();
    // si el IGN no responde (todas las teselas a la vista fallan), se dice en el pie en vez de dejar el mapa sin calles
    // (sobre el mar el IGN también responde con error: solo cuenta si falla además la capa del agua, que cubre todo)
    caidaCapa[capa] = pedidas > 0 && caidas === pedidas;
    if (capa === "calle") callejeroCaido = caidaCapa.calle && caidaCapa.agua;
    return true;
  }

  // ── tamaño ──
  function medir() {
    const r = lienzo.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    const w0 = W, h0 = H;
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    snap.width = canvas.width; snap.height = canvas.height; snapV = null; lienzoV = null;
    if (w0) { V.x += (w0 - W) / 2 / V.s; V.y -= (h0 - H) / 2 / V.s; }
    sucio = true;
  }
  new ResizeObserver(() => { medir(); eventos.vista?.(); }).observe(lienzo);
  /** Lo que tapa el lienzo (botones, «Mi sección», escala, rótulo de la vista), en píxeles del lienzo: ningún nombre
   *  se pone debajo. Se mide de verdad en cada pantalla (en móvil los botones van arriba; en escritorio, abajo). */
  let tapasCache = [], tTapas = -1e9;
  function tapas() {
    const t = performance.now(); if (t - tTapas < 400) return tapasCache;
    tTapas = t; const r0 = lienzo.getBoundingClientRect();
    tapasCache = [...lienzo.querySelectorAll(".zoom, .ubicar, .escala, .rotulo-vista")].map((el) => {
      if (el.hidden || !el.textContent.trim() && !el.children.length) return null;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null;
      return [r.left - r0.left - 6, r.top - r0.top - 6, r.right - r0.left + 6, r.bottom - r0.top + 6];
    }).filter(Boolean);
    return tapasCache;
  }
  // en la imagen recortada, «tapado» es «fuera de la zona»: ni nombres ni calles fuera de su contorno
  const tapado = (x, y, rx, ry) => exportando ? !!recorteP && !dentroRecorte(x, y) : tapas().some((q) => x + rx > q[0] && x - rx < q[2] && y + ry > q[1] && y - ry < q[3]);

  // ── cámara ──
  const aMundo = (sx, sy) => [V.x + sx / V.s, V.y - sy / V.s];
  const aPantalla = (wx, wy) => [(wx - V.x) * V.s, (V.y - wy) * V.s];
  function encuadre(bb, margen = 0.08, huecos = {}) {
    const { arriba = 0, abajo = 0, izq = 0, der = 0 } = huecos;
    const w = Math.max(bb[2] - bb[0], 200), h = Math.max(bb[3] - bb[1], 200);
    const aw = Math.max(80, W - izq - der), ah = Math.max(80, H - arriba - abajo);
    const s = Math.min(aw / (w * (1 + 2 * margen)), ah / (h * (1 + 2 * margen)));
    const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    return { s, x: cx - (izq + aw / 2) / s, y: cy + (arriba + ah / 2) / s };
  }
  // manual: el usuario ha movido o acercado el mapa desde el último encuadre (un cambio de tamaño no debe deshacerlo)
  let manual = false;
  function ir(dest, dur = 650, { usuario = false } = {}) {
    manual = usuario;
    dest.s = clamp(dest.s, limites.min, limites.max);
    if (MOV_REDUCIDO.matches || !dur) { Object.assign(V, dest); vuelo = null; sucio = true; avisarVista(); return; }
    // vuelo «van Wijk» simplificado: alejarse un poco si el salto es largo, para no perder el sitio
    // mismo destino que el vuelo en curso (p. ej. al llegar la geometría fina): se corrige sin volver a arrancar
    if (vuelo && Math.abs(Math.log(dest.s / vuelo.a.s)) < 0.12) {
      const ca = [vuelo.a.x + W / 2 / vuelo.a.s, vuelo.a.y - H / 2 / vuelo.a.s], cb = [dest.x + W / 2 / dest.s, dest.y - H / 2 / dest.s];
      if (Math.hypot(ca[0] - cb[0], ca[1] - cb[1]) * dest.s < Math.max(W, H) * 0.08) { vuelo.a = dest; return; }
    }
    zObj = null; inercia = null;
    const de = { ...V }, dx = (dest.x + W / 2 / dest.s) - (de.x + W / 2 / de.s), dy = (dest.y - H / 2 / dest.s) - (de.y - H / 2 / de.s);
    const dist = Math.hypot(dx, dy) * Math.min(de.s, dest.s) / Math.max(W, H);
    const arco = clamp(dist * 0.6, 0, 1.6);
    vuelo = { de, a: dest, t0: performance.now(), dur: dur * (1 + Math.min(dist, 2) * 0.25), arco };
  }
  function zoomEn(sx, sy, f, dur = 260) {
    const s = clamp(V.s * f, limites.min, limites.max), [wx, wy] = aMundo(sx, sy);
    ir({ s, x: wx - sx / s, y: wy + sy / s }, dur, { usuario: true });
  }
  let tVista = 0;
  function avisarVista() { clearTimeout(tVista); tVista = setTimeout(() => eventos.vista?.(), 90); }

  // ── bucle ──
  function frame(t) {
    let cambio = false;
    const dt0 = tPrev ? t - tPrev : 16.7, dt = Math.min(64, dt0); tPrev = t;
    // el pintado de verdad (rasterizar miles de polígonos) llega después del JS: se mide por lo que tarda el fotograma
    if (previoCompleto) { coste = coste * 0.6 + Math.max(jsUltimo, dt0 - 12) * 0.4; previoCompleto = false; }
    if (zObj) {
      const [wx, wy] = aMundo(zObj.sx, zObj.sy), r = Math.log(zObj.s / V.s);
      const fin = Math.abs(r) < 0.003, s = fin ? zObj.s : V.s * Math.exp(r * (1 - Math.pow(0.66, dt / 16.7)));
      V.s = s; V.x = wx - zObj.sx / s; V.y = wy + zObj.sy / s; cambio = true;
      if (fin) { zObj = null; avisarVista(); }
    }
    if (inercia) {
      V.x -= inercia.vx * dt / V.s; V.y += inercia.vy * dt / V.s; cambio = true;
      const f = Math.pow(0.9955, dt); inercia.vx *= f; inercia.vy *= f;
      if (Math.hypot(inercia.vx, inercia.vy) < 0.03) { inercia = null; avisarVista(); }
    }
    if (vuelo) {
      const k = clamp((t - vuelo.t0) / vuelo.dur, 0, 1), e = easeIO(k), { de, a } = vuelo;
      const ls = Math.log(de.s) + (Math.log(a.s) - Math.log(de.s)) * e - vuelo.arco * Math.sin(Math.PI * e);
      const s = Math.exp(ls);
      const cx0 = de.x + W / 2 / de.s, cy0 = de.y - H / 2 / de.s, cx1 = a.x + W / 2 / a.s, cy1 = a.y - H / 2 / a.s;
      // el centro avanza según la escala (se mueve deprisa cuando estamos lejos), como un vuelo de cámara
      const cx = cx0 + (cx1 - cx0) * e, cy = cy0 + (cy1 - cy0) * e;
      V.s = s; V.x = cx - W / 2 / s; V.y = cy + H / 2 / s; cambio = true;
      if (k >= 1) { Object.assign(V, a); vuelo = null; avisarVista(); }
    }
    if (morphT0) {
      const k = clamp((t - morphT0) / morphDur, 0, 1); morph = morphDe + (morphA - morphDe) * k; sucio = true;
      if (k >= 1) { morphT0 = 0; avisarVista(); }
    }
    if (colorT0) {
      const k = clamp((t - colorT0) / 380, 0, 1), e = ease(k);
      colAhora = colA.map((c, i) => { const d = colDe[i]; if (!d || !c) return c; return [d[0] + (c[0] - d[0]) * e, d[1] + (c[1] - d[1]) * e, d[2] + (c[2] - d[2]) * e]; });
      sucio = true; if (k >= 1) colorT0 = 0;
    }
    if (barridoT0) { barrido = clamp((t - barridoT0) / 900, 0, 1); sucio = true; if (barrido >= 1) barridoT0 = 0; }
    if (cambio) { moviendo = true; ultimoMov = t; }
    if (moviendo && t - ultimoMov > 110 && !vuelo && !gesto && !zObj && !inercia) { moviendo = false; sucio = true; }
    if (T && (sucio || cambio)) {
      // si pintar todo cuesta, al moverse se arrastra la última imagen; cuando ya está muy estirada o desplazada se
      // repinta entera, dejando al menos un par de fotogramas baratos por cada caro (detalle progresivo sin tirones)
      let rapido = moviendo && coste > 9 && !morphT0 && !colorT0 && !barridoT0 && !!(snapV || lienzoV);
      if (rapido) {
        if (!snapV) guardarImagen();
        const k = V.s / snapV.s, off = Math.max(Math.abs(snapV.x - V.x) * V.s / W, Math.abs(V.y - snapV.y) * V.s / H);
        if ((k > 1.5 || k < 0.7 || off > 0.35) && t - ultimoPintado > coste * 2.5) rapido = false;
      }
      if (rapido) { arrastrarImagen(); lienzoV = null; }
      else {
        const t0 = performance.now();
        pintar(); jsUltimo = performance.now() - t0; previoCompleto = true;
        lienzoV = { ...V }; snapV = null; ultimoPintado = t;
      }
      sucio = false;
    }
    requestAnimationFrame(frame);
  }
  function guardarImagen() { sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.drawImage(canvas, 0, 0); snapV = lienzoV; }
  function arrastrarImagen() {
    const k = V.s / snapV.s, dx = (snapV.x - V.x) * V.s, dy = (V.y - snapV.y) * V.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = css(T.papel); ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(snap, dx * dpr, dy * dpr, snap.width * k, snap.height * k);
  }

  // ── pintado completo ──
  function visible(bb, m = 0) {
    const x0 = V.x - m, x1 = V.x + W / V.s + m, y1 = V.y + m, y0 = V.y - H / V.s - m;
    return bb[2] >= x0 && bb[0] <= x1 && bb[3] >= y0 && bb[1] <= y1;
  }
  function pesoMorph(u) { const D = 0.35; return easeIO(clamp(morph * (1 + D) - D * (u.xo ?? 0.5), 0, 1)); }
  function dentroRecorte(x, y) {
    const c = ctx; c.save(); c.setTransform(V.s * dpr, 0, 0, -V.s * dpr, -V.x * V.s * dpr, V.y * V.s * dpr);
    const ok = recorteP.some((p) => c.isPointInPath(p, x * dpr, y * dpr)); c.restore(); return ok;
  }
  function pintar() {
    const c = ctx, px = 1 / V.s, sinFondo = exportando;   // la imagen: sin mar ni entorno, sobre transparente
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (sinFondo) c.clearRect(0, 0, W, H); else { c.fillStyle = css(T.agua); c.fillRect(0, 0, W, H); }
    c.setTransform(V.s * dpr, 0, 0, -V.s * dpr, -V.x * V.s * dpr, V.y * V.s * dpr);
    c.lineJoin = "round"; c.lineCap = "round";
    // marcos (recuadro de Canarias)
    for (const m of esc.marcos || []) { c.strokeStyle = css(T.linea); c.lineWidth = 1 * px; c.strokeRect(m[0], m[1], m[2] - m[0], m[3] - m[1]); }
    // imagen recortada: solo la zona. Primero su contorno grueso (queda a la vista la mitad de fuera: el borde de la
    // silueta, también si es la unión de varias secciones) y luego todo lo demás, recortado por dentro
    if (recorteP) {
      c.strokeStyle = css(T.tinta); c.lineWidth = 2.6 * px; for (const p of recorteP) c.stroke(p);
      const cl = new Path2D(); for (const p of recorteP) cl.addPath(p); c.save(); c.clip(cl);
    }
    // fondo: el territorio entero en un tono apenas distinto del papel
    if (esc.fondo && !sinFondo) { c.fillStyle = css(mezcla(T.papel, T.suave, 0.9)); for (const f of esc.fondo) if (visible(f.bb)) c.fill(f.path); }
    const barre = barrido < 1;
    if (barre && esc.bb) {
      c.save(); c.beginPath();
      const xb = esc.bb[0] + (esc.bb[2] - esc.bb[0]) * ease(barrido) * 1.02;
      c.rect(esc.bb[0] - 1e7, esc.bb[1] - 1e7, xb - esc.bb[0] + 1e7, esc.bb[3] - esc.bb[1] + 2e7); c.clip();
    }
    const U = esc.trozos, m = morph;
    const vis = new Uint8Array(U.length);
    for (let i = 0; i < U.length; i++) { const u = U[i]; vis[i] = visible(u.bb, 0) || (m > 0 && u.o && visible([u.o[0] - u.r, u.o[1] - u.r, u.o[0] + u.r, u.o[1] + u.r])) ? 1 : 0; }
    // 1. polígonos (por color: menos cambios de estado y el doble de rápido con miles de secciones)
    if (m < 1) {
      if (m === 0 && !resalte) {
        const cubos = new Map();
        for (let i = 0; i < U.length; i++) {
          if (!vis[i]) continue;
          const col = colAhora[i] || T.suave, k = col[0] + "," + col[1] + "," + col[2];
          let l = cubos.get(k); if (!l) cubos.set(k, (l = []));
          l.push(U[i].path);
        }
        for (const [k, l] of cubos) { c.fillStyle = `rgb(${k})`; for (const p of l) c.fill(p); }
      } else {
        for (let i = 0; i < U.length; i++) {
          if (!vis[i]) continue;
          const u = U[i], k = m > 0 ? pesoMorph(u) : 0; if (k >= 1) continue;
          const apagado = resalte && !resalte.has(u.id);
          c.globalAlpha = (1 - k) * (apagado ? 0.2 : 1);
          c.fillStyle = css(colAhora[i] || T.suave); c.fill(u.path);
        }
      }
      c.globalAlpha = 1 - m;
      // bordes entre trozos: solo si se distinguen (un trozo debe medir algunos píxeles)
      // como en la prensa: lindes blancas finas, que separan sin ensuciar el color (de lejos, casi invisibles)
      c.strokeStyle = css(T.papel);
      for (let i = 0; i < U.length; i++) {
        if (!vis[i]) continue; const u = U[i], tam = Math.min(u.bb[2] - u.bb[0], u.bb[3] - u.bb[1]) * V.s;
        if (tam < 6) continue;
        c.lineWidth = (tam > 60 ? 1 : tam > 20 ? 0.7 : 0.4) * px; c.stroke(u.path);
      }
      c.globalAlpha = 1;
    }
    // 2. trazos de contexto (límites de distrito, municipio, provincia, comunidad)
    for (const tr of esc.trazos) {
      if (tr.minS && V.s < tr.minS) continue;
      if (tr.maxS && V.s > tr.maxS) continue;
      c.globalAlpha = (tr.alfa ?? 1) * (tr.siempre ? 1 : 1 - m * 0.7);
      c.strokeStyle = css(tr.color || T.tinta); c.lineWidth = (tr.ancho || 1) * px;
      for (const f of tr.trozos) if (visible(f.bb)) c.stroke(f.borde || f.path);   // sin huecos diminutos: no dejan rayas sueltas
    }
    c.globalAlpha = 1;
    // 2b. agua (mar, rías, dársenas) encima de colores y límites de contexto: las secciones y los términos municipales
    // llegan hasta su límite legal, que entra en el agua; así no quedan rellenos ni rayas rectas por el mar.
    // El contorno de la zona elegida va después, entero. Luego, el callejero.
    if (m === 0) {
      if (pintarAgua()) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(aguaCv, 0, 0); c.restore(); }
      callejeroVisible = pintarCallejero(c);
    } else callejeroVisible = false;
    // 3. círculos (cada trozo, del tamaño de sus votantes)
    if (m > 0) {
      for (let i = 0; i < U.length; i++) {
        const u = U[i]; if (!u.o || !vis[i]) continue; const k = pesoMorph(u); if (k <= 0) continue;
        const x = u.c[0] + (u.o[0] - u.c[0]) * k, y = u.c[1] + (u.o[1] - u.c[1]) * k, r = u.r * Math.sqrt(k);
        if (r * V.s < 0.35) continue;
        c.globalAlpha = resalte && !resalte.has(u.id) ? 0.2 : 1;
        c.beginPath(); c.arc(x, y, r, 0, 6.2832);
        c.fillStyle = css(colAhora[i] || T.suave); c.fill();
        if (r * V.s > 3) { c.lineWidth = Math.min(1.2 * px, r * 0.25); c.strokeStyle = css(T.papel); c.stroke(); }
      }
      c.globalAlpha = 1;
    }
    const celdasVoto = new Map();
    const distancia = (W < 480 ? 21 : 16) * px;
    for (const { u, i } of esc.marcasVoto || []) {
      if (!vis[i] || (resalte && !resalte.has(u.id))) continue;
      const k = m && u.o ? pesoMorph(u) : 0;
      const tam = k > 0.5 ? 2 * u.r * Math.sqrt(k) : Math.min(u.bb[2] - u.bb[0], u.bb[3] - u.bb[1]);
      if (tam * V.s < 13) continue;
      const x = k ? u.c[0] + (u.o[0] - u.c[0]) * k : u.c[0];
      const y = k ? u.c[1] + (u.o[1] - u.c[1]) * k : u.c[1];
      const cx = Math.floor(x / distancia), cy = Math.floor(y / distancia);
      let hueco = true;
      for (let j = -1; j <= 1 && hueco; j++) for (let q = -1; q <= 1 && hueco; q++) {
        const p = celdasVoto.get(`${cx + j},${cy + q}`);
        if (p && ((j === 0 && q === 0) || Math.hypot(p[0] - x, p[1] - y) < distancia)) hueco = false;
      }
      if (!hueco) continue;
      celdasVoto.set(`${cx},${cy}`, [x, y]);
      const r = Math.min(5 * px, tam / 4);
      c.beginPath();
      if (u.marcaVoto.forma === "cuadrado") c.rect(x - r, y - r, 2 * r, 2 * r);
      else if (u.marcaVoto.forma === "triangulo") {
        c.moveTo(x, y + r * 1.25);
        c.lineTo(x - r, y - r * 0.8);
        c.lineTo(x + r, y - r * 0.8);
        c.closePath();
      } else if (u.marcaVoto.forma === "rombo") {
        c.moveTo(x, y + r * 1.25);
        c.lineTo(x - r, y);
        c.lineTo(x, y - r * 1.25);
        c.lineTo(x + r, y);
        c.closePath();
      } else c.arc(x, y, r, 0, 2 * Math.PI);
      c.strokeStyle = "#15191e";
      c.lineWidth = 3.2 * px;
      c.stroke();
      c.strokeStyle = "#fff";
      c.lineWidth = 1.4 * px;
      c.stroke();
      c.fillStyle = css(u.marcaVoto.color);
      c.fill();
    }
    // 3b. flechas de giro: ↗ gana terreno la fuerza A frente a B, ↖ al revés. Largo, puntos de cambio de la diferencia.
    if (m > 0.98 && esc.flechas) {
      const F = esc.flechas;
      for (let i = 0; i < U.length; i++) {
        const u = U[i]; if (u.giro == null || !u.o || !vis[i]) continue;
        if (resalte && !resalte.has(u.id)) continue;
        if (u.r * V.s < (F.minRpx || 0)) continue;
        const L = Math.min(Math.abs(u.giro) * F.pxPorPunto, 34) * px; if (L < 3 * px) continue;
        const sx = u.giro > 0 ? 1 : -1, x = u.o[0], y = u.o[1], dx = sx * L * 0.7071, dy = L * 0.7071, h = Math.min(5 * px, L * 0.45);
        c.strokeStyle = css(T.papel); c.lineWidth = 3.4 * px;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + dy); c.stroke();
        c.strokeStyle = css(u.giro > 0 ? F.colA : F.colB); c.lineWidth = 1.6 * px;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + dy);
        const ang = Math.atan2(dy, dx);
        c.moveTo(x + dx - h * Math.cos(ang - 0.5), y + dy - h * Math.sin(ang - 0.5)); c.lineTo(x + dx, y + dy); c.lineTo(x + dx - h * Math.cos(ang + 0.5), y + dy - h * Math.sin(ang + 0.5));
        c.stroke();
      }
    }
    if (recorteP) c.restore();
    // 4. marcas: enfoque (zona abierta), señalada y elegida
    const marca = (z, ancho, color, halo) => {
      if (!z || (z.maxS && V.s > z.maxS)) return;
      if (m > 0.5 && z.circulo) { c.beginPath(); c.arc(z.circulo.o[0], z.circulo.o[1], z.circulo.r + 2 * px, 0, 6.2832); }
      if (halo) { c.lineWidth = (ancho + 3) * px; c.strokeStyle = css(T.papel); m > 0.5 && z.circulo ? c.stroke() : z.paths.forEach((p) => c.stroke(p)); }
      c.lineWidth = ancho * px; c.strokeStyle = css(color);
      m > 0.5 && z.circulo ? c.stroke() : z.paths.forEach((p) => c.stroke(p));
    };
    if (enfoque && enfoque !== sel) marca(enfoque, 1.6, T.tinta2, true);
    marca(hov, 1.8, T.tinta, false);
    marca(sel, 2.6, T.tinta, true);
    if (barre && esc.bb) c.restore();
    // 4b. el punto buscado (una dirección o tu ubicación): chincheta con halo, siempre del mismo tamaño en pantalla
    if (punto && m < 0.5) {
      const [x, y] = punto, r = 7 * px;
      c.beginPath(); c.arc(x, y, r + 3 * px, 0, 6.2832); c.fillStyle = css(T.papel); c.fill();
      c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = css(T.tinta); c.fill();
      c.beginPath(); c.arc(x, y, r * 0.38, 0, 6.2832); c.fillStyle = css(T.papel); c.fill();
    }
    // 5. rótulos (en píxeles de pantalla, con halo, sin pisarse; primero los de más prioridad)
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ocupados = [];
    if (!morphT0 && esc.rotulos.length && !(exportando && sinNombresExp)) {
      c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
      const puestos = ocupados;
      for (const r of esc.rotulos) {
        if (r.minS && V.s < r.minS) continue;
        if (r.maxS && V.s > r.maxS) continue;
        const pos = m > 0.5 && r.o ? r.o : r.c;
        let [sx, sy] = aPantalla(pos[0], pos[1]);
        // un solo estilo, todo en mayúsculas; la jerarquía la dan el tamaño, el peso, el espaciado y el tono:
        // municipio (oscuro, negrita), distrito (más espaciado, gris), barrio (pequeño), provincia (gris claro)
        const tipo = r.tipo || (r.barrio ? "ba" : "mu");
        // como en los mapas de prensa: pueblos y barrios en letra normal (se leen antes que en mayúsculas);
        // distritos, en versalitas espaciadas y grises; provincias, en gris, para que no compitan con los nombres de lugar
        const ST = { mu: [r.fuerte ? 680 : 600, 0, T.tinta, false, 1.12], di: [640, 0.14, mezcla(T.papel, T.tinta, 0.62), true, 0.9],
                     ba: [540, 0, mezcla(T.papel, T.tinta, 0.82), false, 1], pr: [600, 0.02, mezcla(T.papel, T.tinta, 0.7), false, 1] }[tipo];
        const tam = (r.tam || 11.5) * ST[4], txt = ST[3] ? r.t.toLocaleUpperCase("es") : r.t;
        c.font = `${ST[0]} ${tam}px Inter, sans-serif`;
        if ("letterSpacing" in c) c.letterSpacing = `${ST[1]}em`;
        const w = c.measureText(txt).width, h = tam + 4;
        if (r.fijo && exportando) continue;   // en la imagen, el nombre ya va en el título
        if (r.fijo) { sx = 16 + w / 2; sy = 22; }   // el nombre de la ciudad, siempre a la vista, arriba a la izquierda
        if (r.bbw && r.bbw * V.s < w * 1.1) continue;   // un distrito se rotula solo si en pantalla es más ancho que su nombre
        // dentro del mapa, no debajo de los botones (abajo a la derecha) y sin pisar otro nombre
        // los barrios, con más aire alrededor: pocos y bien repartidos, no una sopa de nombres
        const holg = tipo === "ba" ? [28, 16] : [12, 4];
        const cabe = (x, y) => (r.fijo || (y >= 20 && y <= H - 20)) && x - w / 2 >= 9 && x + w / 2 <= W - 9 && (r.fijo || !tapado(x, y, w / 2, h / 2))
          && !puestos.some((p) => Math.abs(p[0] - x) < (p[2] + w) / 2 + holg[0] && Math.abs(p[1] - y) < (p[3] + h) / 2 + holg[1]);
        if (!cabe(sx, sy)) {
          // segunda posición (la provincia, en su capital) si en la primera no cabe
          if (!r.alt) continue;
          [sx, sy] = aPantalla(r.alt[0], r.alt[1]);
          if (!cabe(sx, sy)) continue;
        }
        puestos.push([sx, sy, w, h]);
        // al acercarse, cada nombre entra con un fundido corto (y sale igual al pasar su escala máxima)
        const op = Math.min(1, r.minS ? (V.s / r.minS - 1) / 0.14 + 0.2 : 1, r.maxS ? (r.maxS / V.s - 1) / 0.14 + 0.2 : 1);
        c.lineWidth = tipo === "mu" ? 4 : 3.4;
        c.strokeStyle = css(T.papel); c.globalAlpha = 0.9 * op;
        c.strokeText(txt, sx, sy); c.globalAlpha = op;
        c.fillStyle = css(ST[2]);
        c.fillText(txt, sx, sy); c.globalAlpha = 1;
      }
      if ("letterSpacing" in c) c.letterSpacing = "0px";
    }
    // 5b. nombres de las calles y números de portal, después de los rótulos del mapa y sin pisarlos
    callesVisibles = false;
    if (nombresCalle && !(exportando && sinNombresExp) && m === 0 && !morphT0 && proyeccion.modo === "lonlat") {
      const cen = mundoALonLat(V.x + W / 2 / V.s, V.y - H / 2 / V.s);
      const z0 = cen ? Math.log2(156543.034 * Math.cos(cen[1] * Math.PI / 180) * V.s) : 0;
      if (z0 >= Z_CALLES) {
        const esq = [[0, 0], [W, 0], [0, H], [W, H]].map(([sx, sy]) => mundoALonLat(V.x + sx / V.s, V.y - sy / V.s));
        if (esq.every(Boolean)) {
          const datos = calles.vista(z0 < 16.5 ? 16 : 17, Math.min(...esq.map((p) => p[0])), Math.min(...esq.map((p) => p[1])), Math.max(...esq.map((p) => p[0])), Math.max(...esq.map((p) => p[1])), (lon, lat) => proyeccion.lonlat(lon, lat));
          if (datos) {
            callesCaidas = datos.caido;
            const zonaBotones = (x, y, r) => tapado(x, y, r, r) || (x - r < 240 && y + r > H - 22);
            rotularCalles(c, datos, { aPantalla, W, H, dpr, ocupados, fuera: zonaBotones, portalesVisibles: portales && z0 >= Z_PORTALES,
              tam: z0 < 16.6 ? 11.5 : z0 < 17.6 ? 12.5 : 13.5, tinta: css(mezcla(T.papel, T.tinta, 0.8)), tintaPortal: css(mezcla(T.papel, T.tinta, 0.62)), papel: css(T.papel) });
            callesVisibles = true;
          }
        }
      }
    }
    // atribución del IGN, obligatoria con CC BY: en una etiqueta pequeña sobre el papel, legible sobre cualquier color
    if (exportando) ignEnImagen ||= callejeroVisible || callesVisibles;   // en la imagen va en las fuentes
    else if (callejeroVisible || callesVisibles) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.font = "500 10px Inter, sans-serif"; c.textAlign = "left"; c.textBaseline = "middle";
      if ("letterSpacing" in c) c.letterSpacing = "0px";
      const caido = callejeroVisible ? callejeroCaido : callesCaidas;
      const t0 = caido ? "Callejero del IGN no disponible ahora" : "Calles y nombres: © IGN, CC BY 4.0";
      const tw = c.measureText(t0).width;
      c.globalAlpha = 0.86; c.fillStyle = css(T.papel); c.beginPath(); c.roundRect ? c.roundRect(4, H - 19, tw + 12, 16, 4) : c.rect(4, H - 19, tw + 12, 16); c.fill();
      c.globalAlpha = 1; c.fillStyle = css(T.tinta2); c.fillText(t0, 10, H - 10.5);
    }
    eventos.pintado?.(V);
  }

  // ── qué hay bajo el puntero ──
  function construirRejilla() {
    const U = esc.trozos; if (!U.length) { rejilla = null; return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const u of U) { x0 = Math.min(x0, u.bb[0]); y0 = Math.min(y0, u.bb[1]); x1 = Math.max(x1, u.bb[2]); y1 = Math.max(y1, u.bb[3]); }
    const n = clamp(Math.round(Math.sqrt(U.length) * 1.5), 8, 160), cw = (x1 - x0) / n || 1, ch = (y1 - y0) / n || 1;
    const celdas = Array.from({ length: n * n }, () => []);
    U.forEach((u, i) => {
      const a = clamp(Math.floor((u.bb[0] - x0) / cw), 0, n - 1), b = clamp(Math.floor((u.bb[2] - x0) / cw), 0, n - 1);
      const cc = clamp(Math.floor((u.bb[1] - y0) / ch), 0, n - 1), d = clamp(Math.floor((u.bb[3] - y0) / ch), 0, n - 1);
      for (let x = a; x <= b; x++) for (let y = cc; y <= d; y++) celdas[y * n + x].push(i);
    });
    rejilla = { x0, y0, cw, ch, n, celdas };
  }
  function bajo(sx, sy) {
    const [wx, wy] = aMundo(sx, sy), U = esc.trozos;
    if (morph > 0.5) {
      let mejor = -1, md = Infinity;
      for (let i = 0; i < U.length; i++) { const u = U[i]; if (!u.o) continue; const d = Math.hypot(u.o[0] - wx, u.o[1] - wy); if (d < Math.max(u.r, 5 / V.s) && d < md) { md = d; mejor = i; } }
      return mejor >= 0 ? U[mejor] : null;
    }
    const R = rejilla; if (!R) return null;
    const gx = Math.floor((wx - R.x0) / R.cw), gy = Math.floor((wy - R.y0) / R.ch);
    if (gx < 0 || gy < 0 || gx >= R.n || gy >= R.n) return null;
    for (const i of R.celdas[gy * R.n + gx]) { const b = U[i].bb; if (wx >= b[0] && wx <= b[2] && wy >= b[1] && wy <= b[3] && hit.isPointInPath(U[i].path, wx, wy)) return U[i]; }
    return null;
  }
  const enPunto = (wx, wy) => {
    const U = esc.trozos;
    for (const u of U) { const b = u.bb; if (wx >= b[0] && wx <= b[2] && wy >= b[1] && wy <= b[3] && hit.isPointInPath(u.path, wx, wy)) return u; }
    return null;
  };

  // ── gestos: arrastrar, pellizcar, rueda (el mapa ocupa la pantalla: la rueda acerca), doble toque ──
  const punteros = new Map(); let gesto = null, movido = false, ultimoToque = 0, huella = [];
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); punteros.set(e.pointerId, [e.offsetX, e.offsetY]); movido = false; vuelo = null; zObj = null; inercia = null; huella = [];
    if (punteros.size === 2) { const [a, b] = [...punteros.values()]; gesto = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: V.s, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v: { ...V } }; }
    else gesto = { x: e.offsetX, y: e.offsetY, v: { ...V } };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (punteros.has(e.pointerId)) {
      punteros.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (punteros.size === 2 && gesto?.d) {
        const [a, b] = [...punteros.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cc = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const s = clamp(gesto.s * (d / gesto.d), limites.min, limites.max), wx = gesto.v.x + gesto.c[0] / gesto.v.s, wy = gesto.v.y - gesto.c[1] / gesto.v.s;
        V.s = s; V.x = wx - cc[0] / s; V.y = wy + cc[1] / s; movido = true; moviendo = true; manual = true; ultimoMov = performance.now(); sucio = true; avisarVista(); return;
      }
      if (gesto && gesto.x != null) {
        const dx = e.offsetX - gesto.x, dy = e.offsetY - gesto.y;
        if (!movido && Math.hypot(dx, dy) > 4) { movido = true; canvas.classList.add("arrastrando"); eventos.senalar?.(null); }
        if (movido) {
          V.x = gesto.v.x - dx / V.s; V.y = gesto.v.y + dy / V.s; moviendo = true; manual = true; ultimoMov = performance.now(); sucio = true; avisarVista();
          huella.push([e.timeStamp, e.offsetX, e.offsetY]); while (huella.length > 2 && e.timeStamp - huella[0][0] > 90) huella.shift();
        }
        return;
      }
    }
    if (e.pointerType === "mouse" && !moviendo) { const u = bajo(e.offsetX, e.offsetY); eventos.senalar?.(u, e.offsetX, e.offsetY); }
  });
  const soltar = (e) => {
    const era = punteros.size; punteros.delete(e.pointerId); canvas.classList.remove("arrastrando");
    // soltar con velocidad: el mapa sigue deslizándose (como un mapa de verdad)
    if (era === 1 && movido && huella.length > 1 && !MOV_REDUCIDO.matches && e.timeStamp - huella[huella.length - 1][0] < 60) {
      const a = huella[0], b = huella[huella.length - 1], d = Math.max(16, b[0] - a[0]);
      const vx = (b[1] - a[1]) / d, vy = (b[2] - a[2]) / d;
      if (Math.hypot(vx, vy) > 0.25) inercia = { vx: clamp(vx, -4, 4), vy: clamp(vy, -4, 4) };
    }
    huella = [];
    if (era === 1 && !movido && e.type === "pointerup") {
      const ahora = performance.now();
      if (e.pointerType !== "mouse" && ahora - ultimoToque < 300) zoomEn(e.offsetX, e.offsetY, 2);
      ultimoToque = ahora;
      eventos.elegir?.(bajo(e.offsetX, e.offsetY), e);
    }
    if (punteros.size === 1) { const [p] = [...punteros.values()]; gesto = { x: p[0], y: p[1], v: { ...V } }; } else if (!punteros.size) gesto = null;
  };
  canvas.addEventListener("pointerup", soltar); canvas.addEventListener("pointercancel", soltar);
  canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") eventos.senalar?.(null); });
  canvas.addEventListener("dblclick", (e) => zoomEn(e.offsetX, e.offsetY, 2.2, 320));
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const f = Math.exp(-clamp(d, -240, 240) * (e.ctrlKey ? 0.01 : 0.0022));
    vuelo = null; inercia = null; manual = true; moviendo = true; ultimoMov = performance.now();
    const s = clamp((zObj ? zObj.s : V.s) * f, limites.min, limites.max);
    if (MOV_REDUCIDO.matches) { const [wx, wy] = aMundo(e.offsetX, e.offsetY); V.s = s; V.x = wx - e.offsetX / s; V.y = wy + e.offsetY / s; sucio = true; avisarVista(); return; }
    zObj = { s, sx: e.offsetX, sy: e.offsetY };
  }, { passive: false });
  lienzo.addEventListener("keydown", (e) => {
    if (e.target !== lienzo) return;
    const paso = 90 / V.s;
    const acc = {
      ArrowLeft: () => ir({ ...V, x: V.x - paso }, 160, { usuario: true }), ArrowRight: () => ir({ ...V, x: V.x + paso }, 160, { usuario: true }),
      ArrowUp: () => ir({ ...V, y: V.y + paso }, 160, { usuario: true }), ArrowDown: () => ir({ ...V, y: V.y - paso }, 160, { usuario: true }),
      "+": () => zoomEn(W / 2, H / 2, 1.6), "=": () => zoomEn(W / 2, H / 2, 1.6), "-": () => zoomEn(W / 2, H / 2, 1 / 1.6),
      Enter: () => eventos.elegir?.(bajo(W / 2, H / 2), e), " ": () => eventos.elegir?.(bajo(W / 2, H / 2), e),
      Escape: () => eventos.escape?.(),
    }[e.key];
    if (acc) { e.preventDefault(); acc(); }
  });

  requestAnimationFrame(frame);
  medir();

  return {
    V, get W() { return W; }, get H() { return H; },
    tokens(t) { T = t; invalidar(); },
    limites(l) { limites = l; },
    escena(nueva, { animarColor = false, barrer = false } = {}) {
      const antes = new Map(esc.trozos.map((u, i) => [u.id, colAhora[i]]));
      esc = nueva;
      colA = esc.trozos.map((u) => u.color);
      if (animarColor && !MOV_REDUCIDO.matches) { colDe = esc.trozos.map((u, i) => antes.get(u.id) || colA[i]); colAhora = colDe.slice(); colorT0 = performance.now(); }
      else { colAhora = colA.slice(); colorT0 = 0; }
      if (barrer && !MOV_REDUCIDO.matches) { barrido = 0; barridoT0 = performance.now(); }
      construirRejilla(); invalidar();
    },
    marcas(m) { if ("sel" in m) sel = m.sel; if ("hov" in m) hov = m.hov; if ("resalte" in m) resalte = m.resalte; if ("enfoque" in m) enfoque = m.enfoque; if ("punto" in m) punto = m.punto; invalidar(); },
    morph(a) {
      morphDe = morph; morphA = a;
      if (MOV_REDUCIDO.matches) { morph = a; morphT0 = 0; sucio = true; return; }
      morphT0 = performance.now();
    },
    get morphValor() { return morph; },
    ir, zoomEn, encuadre, aMundo, aPantalla, enPunto, bajo,
    mas(cy = H / 2) { zoomEn(W / 2, cy, 1.8, 300); }, menos(cy = H / 2) { zoomEn(W / 2, cy, 1 / 1.8, 300); },
    get manual() { return manual; },
    bbVista() { return [V.x, V.y - H / V.s, V.x + W / V.s, V.y]; },
    get enVuelo() { return !!vuelo || !!morphT0; },
    get quieto() { return !vuelo && !zObj && !inercia && !gesto && !moviendo; },
    repintar() { invalidar(); },
    callejero(on) { if (on === undefined) return callejero; callejero = !!on; invalidar(); },
    portales(on) { if (on === undefined) return portales; portales = !!on; invalidar(); },
    /** Si el zoom ya deja ver los números de portal. */
    get cercaParaPortales() { const c = mundoALonLat(V.x + W / 2 / V.s, V.y - H / 2 / V.s); return !!c && proyeccion.modo === "lonlat" && Math.log2(156543.034 * Math.cos(c[1] * Math.PI / 180) * V.s) >= Z_PORTALES; },
    nombresCalle(on) { if (on === undefined) return nombresCalle; nombresCalle = !!on; invalidar(); },
    /** Si el zoom ya deja ver los nombres de las calles (y la zona tiene callejero del IGN). */
    get cercaParaCalles() { const c = mundoALonLat(V.x + W / 2 / V.s, V.y - H / 2 / V.s); return !!c && proyeccion.modo === "lonlat" && Math.log2(156543.034 * Math.cos(c[1] * Math.PI / 180) * V.s) >= Z_CALLES; },
    get callejeroVisible() { return callejeroVisible; },
    get coste() { return coste; },
    /** Pinta la escena actual fuera de la pantalla, encuadrada en bb, para la imagen que se descarga: w×h píxeles de
     *  maqueta a «escala» (2 = nítida en pantallas densas). Cada pasada es síncrona y deja el mapa de la pantalla como
     *  estaba; se repite al llegar las teselas del callejero y las calles. Devuelve el lienzo y la escala (px por metro). */
    async exportar({ w, h, escala = 2, bb, margen = 0.05, recorte = null, nombres = true }) {
      const cv = document.createElement("canvas"); cv.width = Math.round(w * escala); cv.height = Math.round(h * escala);
      const cx = cv.getContext("2d");
      const mio = recorte?.length ? recorte : null; let ign = false;   // por exportación: dos pueden solaparse (horizontal y vertical)
      const W0 = W, H0 = H; W = w; H = h; const vista = bb ? encuadre(bb, margen) : { s: V.s * Math.min(w / W0, h / H0), x: V.x, y: V.y }; W = W0; H = H0;
      const pasada = () => {
        const antes = { ctx, W, H, dpr, V: { ...V }, hov, punto, callejeroVisible, callesVisibles };
        ctx = cx; W = w; H = h; dpr = escala; Object.assign(V, vista); hov = null; exportando = true; recorteP = mio; ignEnImagen = false; sinNombresExp = !nombres;
        try { pintar(); ign ||= ignEnImagen; } finally { recorteP = null; sinNombresExp = false;
          ({ ctx, W, H, dpr, hov, punto, callejeroVisible, callesVisibles } = antes); Object.assign(V, antes.V); exportando = false; sucio = true;
        }
      };
      const espera = (ms) => new Promise((r) => setTimeout(r, ms));
      pasada(); await espera(900); pasada(); await espera(1400); pasada();
      return { lienzo: cv, s: vista.s, ign };
    },
  };
}
