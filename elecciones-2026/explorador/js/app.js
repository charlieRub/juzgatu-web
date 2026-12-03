// Explorador electoral: España → comunidad → provincia → municipio → distrito → sección en un mismo lienzo.
// Este módulo junta el estado (y la URL), la escena del mapa, los mandos, la leyenda, la punta, el buscador y la hoja móvil.
// La ficha de la zona vive en ficha.js; el motor del lienzo en mapa.js; el modelo de datos en datos.js.

import { $, $$, html, esc, clamp, css, mezcla, hexRgb, oklab, cuantiles, pct, pctEnt, pts, miles, euros, MOV_REDUCIDO, debounce, cap, nombreMapa } from "./util.js";
import { D, FAMILIAS, NOMBRE_NIVEL, zona, cadena, nivelDe, codDe, provDe, munDe, dentroDe, cargarIndice, cargarProvincia, precargarProvincia, cargarHistorico, cargada, res, cuota, partic, ganador, presentes, buscar, unirBB } from "./datos.js";
import { crearMapa } from "./mapa.js";
import { componer, FORMATOS } from "./imagen.js";
import { proyeccion, lectorAMundo } from "./topo.js";
import { pintarPieza, piezasPara, PIEZAS } from "./piezas.js";
import { pintarFicha, pintarCargando, VARIABLES, nombreFam, artFam, colorFam } from "./ficha.js";

// ── estado ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const INICIAL = { z: "es", el: null, desde: null, capa: "gana", partido: null, variable: "renta_pp", superponer: null, intensidad: null, foco: null, nombres: null, vista: "territorio", solo: null, pest: null, cmp: null, frente: null, pieza: null, lamTabla: null, lamFam: null, lamTramo: null, lamSonda: null, lamVista: null, lamDesde: null, lamBuscar: null, lamCuad: null, lamOtra: null, lamTelar: null, lamNivel: null, lamA: null, lamB: null, lamVar: null, lamModo: null };
export const E = { ...INICIAL };
const CLAVES = { z: "z", el: "el", desde: "desde", capa: "capa", partido: "p", variable: "v", superponer: "ganador", intensidad: "int", foco: "foco", nombres: "nom", vista: "vista", cmp: "cmp", pest: "pest", frente: "frente", pieza: "pieza", lamTabla: "tabla", lamFam: "lf", lamTramo: "tramo", lamSonda: "sonda", lamVista: "lv", lamDesde: "ld", lamBuscar: "lb", lamCuad: "cuad", lamOtra: "otra", lamTelar: "telar", lamNivel: "nivel", lamA: "pa", lamB: "pb", lamVar: "var", lamModo: "modo" };
function leerURL() {
  const q = new URLSearchParams(location.hash.slice(1));
  Object.assign(E, INICIAL);
  E.superponer = ["1", "tono", "foco"].includes(q.get("ganador")) ? q.get("ganador") : null;
  for (const [k, c] of Object.entries(CLAVES)) if (k !== "superponer" && q.get(c)) E[k] = q.get(c);
  if (E.nombres !== "no") E.nombres = null;
  try { if (!q.get("nom") && localStorage.getItem("juzgatu-nombres") === "no") E.nombres = "no"; } catch (e) {}
  $("#nombres")?.setAttribute("aria-pressed", String(E.nombres !== "no"));
}
function escribirURL() {
  const q = new URLSearchParams();
  for (const [k, c] of Object.entries(CLAVES)) if (E[k] && !(k === "z" && E.z === "es")) q.set(c, E[k]);
  if (E.capa !== "partido" && E.capa !== "cambio" && E.capa !== "barrio") q.delete("p");
  if (E.capa !== "barrio") { q.delete("v"); q.delete("ganador"); }
  if (E.capa !== "cambio") q.delete("desde");
  if (!E.pieza) for (const k of Object.keys(CLAVES)) if (k.startsWith("lam")) q.delete(CLAVES[k]);
  const h = "#" + q.toString();
  if (location.hash === h) return;
  // cambiar de zona es un paso que «Atrás» deshace (como en cualquier mapa); el resto de ajustes no llena el historial
  const zAntes = new URLSearchParams(location.hash.slice(1)).get("z") || "es";
  if (zAntes !== E.z) history.pushState(null, "", h); else history.replaceState(null, "", h);
}

// ── tokens ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export let T = {};
function leerTokens() {
  const cs = getComputedStyle(document.documentElement), g = (n) => hexRgb(cs.getPropertyValue(n) || "#888");
  T = { papel: g("--papel"), cal: g("--cal"), tinta: g("--tinta"), tinta2: g("--tinta-2"), gris: g("--gris"), linea: g("--linea"), suave: g("--suave"), agua: g("--mapa-agua"), sinDato: g("--mapa-sin-dato"), sepia: g("--sepia"),
        sep: [1, 2, 3, 4, 5].map((i) => g(`--sep-${i}`)), gr: [1, 2, 3, 4, 5].map((i) => g(`--gr-${i}`)), dat: [1, 2, 3, 4, 5].map((i) => g(`--dat-${i}`)), p: {} };
  T.oscuro = oklab(T.papel)[0] < 0.5;
  for (const [id, f] of Object.entries(FAMILIAS)) T.p[id] = g(f.token);
}
const colP = (id) => T.p[id] || T.p.OTROS;
/** Escala de un color como en los mapas de prensa: de un tinte muy claro al color pleno (t ≈ 0,8) y, en el último
 *  tramo, más hondo que el color de marca, así el tramo más alto se distingue del anterior sin perder el tono. */
export function tono(col, t) {
  const pleno = 0.8;
  // en oscuro el tramo más bajo arranca más lejos del fondo: si no, se funde con él
  const base = T.oscuro ? 0.24 : 0.08;
  if (t <= pleno) return mezcla(T.papel, col, base + (1 - base) * t / pleno);
  const hondo = T.oscuro ? mezcla(col, [255, 255, 255], 0.4) : mezcla(col, [8, 12, 32], 0.28);
  return mezcla(col, hondo, (t - pleno) / (1 - pleno));
}
const rampaP = (id) => [0.14, 0.34, 0.56, 0.8, 1].map((t) => tono(colP(id), t));

// ── mapa ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const lienzo = $("#lienzo");
let M = null, resaltePendiente = null;
const S_MUN = 0.0032;        // px por metro: a partir de aquí se ven los municipios (100 km ≈ 320 px)
const S_CARGA = 0.0045;      // y se cargan las secciones de las provincias a la vista
const PX_SECCION = 7;        // una sección típica del municipio debe medir al menos esto para pintarlas
let escenaAct = null, hov = null;
const munPorProv = {};       // pp → municipios del mapa nacional
const secPorMun = {}, disPorMun = {};

/** Huecos del lienzo tapados por la hoja de la ficha (móvil), según el estado al que va la hoja, no a la animación. */
function huecos(estado = ficha.dataset.hoja || "peek") {
  const movil = innerWidth <= 820;
  if (!movil) return { arriba: 20, abajo: 20, izq: 20, der: 56 };
  const L = $("#lienzo").getBoundingClientRect(), fh = ficha.offsetHeight || innerHeight;
  const peek = parseFloat(getComputedStyle(ficha).getPropertyValue("--peek")) || 128;
  const mediaY = parseFloat(getComputedStyle(ficha).getPropertyValue("--media-y")) || 0.46;
  let visible = estado === "llena" ? fh : estado === "media" ? fh * (1 - mediaY) : peek;
  // la ficha quieta en ese estado: lo que tapa de verdad (el «peek» real puede ser más alto que la variable)
  if (estado === (ficha.dataset.hoja || "peek")) visible = Math.max(visible, innerHeight - ficha.getBoundingClientRect().top);
  const tapa = clamp(L.bottom - (innerHeight - visible), 0, L.height - 120);
  // En el teléfono el mapa llega casi al borde: los botones de zoom flotan encima, como en las apps de mapas
  // sin nada debajo de los botones: la columna de la derecha y «Mi sección» abajo a la izquierda
  return { arriba: 50, abajo: tapa + 54, izq: 8, der: 52 };
}
function bbZona(id) {
  const z = zona(id); let bb = z?.bb;
  if (E.vista === "votantes" && escenaAct) {
    const us = escenaAct.trozos.filter((u) => u.o && (u.id === id || dentroDe(u.id, id)));
    if (us.length) bb = unirBB(us.map((u) => [u.o[0] - u.r, u.o[1] - u.r, u.o[0] + u.r, u.o[1] + u.r]));
  }
  for (let p = z?.padre; !bb && p; p = zona(p)?.padre) bb = zona(p)?.bb;
  return bb || zona("es").bb;
}
/** La imagen dibuja solo la zona, recortada por su contorno (sin el entorno). Devuelve el encuadre y la silueta:
 *  la zona misma; una sección, dentro de su distrito (o de su ciudad); y un municipio o distrito con secciones cuyo
 *  término lo dejaría diminuto (Albacete, Lorca), su casco: las secciones más pequeñas que reúnen el 92 % del censo. */
function recorteImagen(id, siempreCasco = false) {
  const n = nivelDe(id);
  if (E.vista === "votantes" || id === "es") return { bb: bbZona(id), paths: null };
  if (n === "se") {
    const di = "di:" + zona(id).cod.slice(0, 7);
    // la sección, en el casco de su distrito (sin sus secciones de campo, que la dejarían diminuta)
    return recorteImagen(zona(di) && (disPorMun[zona(munDe(id))?.cod]?.length || 0) > 1 ? di : munDe(id), true);
  }
  const propio = { bb: bbZona(id), paths: marcaDe(id)?.paths || null };
  if (n !== "mu" && n !== "di") return propio;
  const fs = (secPorMun[zona(munDe(id))?.cod] || []).filter((f) => zona(f.id)?.bb && (n === "mu" || dentroDe(f.id, id)));
  if (fs.length < 8) return propio;
  const area = (b) => (b[2] - b[0]) * (b[3] - b[1]), censo = (f) => res(zona(f.id), E.el)?.censo || 0;
  const tot = fs.reduce((t, f) => t + censo(f), 0); if (!tot) return propio;
  let acc = 0; const casco = [];
  for (const f of fs.slice().sort((a, b) => area(zona(a.id).bb) - area(zona(b.id).bb))) { casco.push(f); acc += censo(f); if (acc >= tot * 0.92) break; }
  // fuera también las secciones desmesuradas (campo, polígonos): más de 8 veces la mediana del casco
  const med = casco.map((f) => area(zona(f.id).bb)).sort((a, b) => a - b)[casco.length >> 1];
  // (solo alrededor de una sección: en una ciudad, quitarlas la dejaría con huecos e islas sueltas)
  if (siempreCasco && casco.length >= 8) {
    for (let i = casco.length - 1; i >= 0; i--) if (area(zona(casco[i].id).bb) > med * 8 && casco[i].id !== E.z) casco.splice(i, 1);
    // y las que quedan sueltas, lejos del grupo (más de 2,5 veces la distancia típica al centro)
    const cen = (f) => { const b = zona(f.id).bb; return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
    const cs = casco.map(cen), mx = cs.map((c) => c[0]).sort((a, b) => a - b)[cs.length >> 1], my = cs.map((c) => c[1]).sort((a, b) => a - b)[cs.length >> 1];
    const ds = cs.map((c) => Math.hypot(c[0] - mx, c[1] - my)), dm = ds.slice().sort((a, b) => a - b)[ds.length >> 1] || 1;
    for (let i = casco.length - 1; i >= 0; i--) if (ds[i] > dm * 2.5 && casco[i].id !== E.z) casco.splice(i, 1);
  }
  const bc = unirBB(casco.map((f) => zona(f.id).bb));
  return siempreCasco || area(bc) < area(propio.bb) * 0.25 ? { bb: bc, paths: casco.map((f) => f.borde || f.path).filter(Boolean) } : propio;
}
function encuadreZona(id, estadoHoja) {
  const z = zona(id); let bb = z?.bb;
  if (E.vista === "votantes" && escenaAct) {
    const us = escenaAct.trozos.filter((u) => u.o && (u.id === id || dentroDe(u.id, id)));
    if (us.length) bb = unirBB(us.map((u) => [u.o[0] - u.r, u.o[1] - u.r, u.o[0] + u.r, u.o[1] + u.r]));
  }
  // sin límites propios (municipios desaparecidos por fusión, como Cerdedo): el de la zona que lo contiene
  for (let p = z?.padre; !bb && p; p = zona(p)?.padre) bb = zona(p)?.bb;
  if (!bb) bb = zona("es").bb;
  return M.encuadre(bb, nivelDe(id) === "se" ? 0.9 : 0.06, huecos(estadoHoja));
}

function intersecta(a, b) { return a[2] >= b[0] && a[0] <= b[2] && a[3] >= b[1] && a[1] <= b[3]; }
function bbVistaAmplia() { const b = M.bbVista(), w = b[2] - b[0], h = b[3] - b[1]; return [b[0] - w * 0.25, b[1] - h * 0.25, b[2] + w * 0.25, b[3] + h * 0.25]; }

/** Qué se pinta: la unidad más fina con dato para la elección, según el zoom y la zona abierta. */
function pintables() {
  const foco = E.z, nf = nivelDe(foco), vis = bbVistaAmplia(), s = M.V.s, out = [];
  const porDentro = (f) => nf !== "es" && (dentroDe(foco, f.id) || dentroDe(f.id, foco));
  const tieneDato = (z) => !!z && (!!z.r[E.el] && (E.capa !== "cambio" || !!z.r[E.desde]));
  for (const fp of D.geo.pr) {
    const pp = fp.id.slice(3), visP = intersecta(fp.bb, vis);
    const verMun = (visP && s > S_MUN) || porDentro(fp);
    if (!verMun) { out.push(fp); continue; }
    if (visP && (s > S_CARGA || porDentro(fp)) && !cargada(pp)) pedirProvincia(pp);
    const P = D.prov[pp];
    for (const fm of P?.cargada ? P.mu : munPorProv[pp] || []) {
      const zm = zona(fm.id);
      const abrir = P?.cargada && intersecta(fm.bb, vis) && (dentroDe(foco, fm.id) || (zm?.medSec && Math.sqrt(zm.medSec) * s > PX_SECCION));
      if (!abrir) { out.push(fm); continue; }
      const m = fm.id.slice(3), secs = secPorMun[m] || [], dis = disPorMun[m] || [];
      // secciones si casi todas tienen dato (las que no, «sin dato»): unas pocas secciones nuevas o renumeradas no deben
      // dejar una ciudad entera por distritos (el 29-N le faltan 7 de 2.450 a Madrid)
      const conDato = secs.filter((f) => tieneDato(zona(f.id))).length;
      if (secs.length && (conDato >= secs.length * 0.9 || (conDato && E.capa === "barrio"))) out.push(...secs);
      else if (dis.length > 1 && dis.every((f) => tieneDato(zona(f.id)))) out.push(...dis);
      else out.push(fm);
    }
  }
  return out;
}
const pendientes = new Set();
function pedirProvincia(pp) {
  if (pendientes.has(pp)) return;
  pendientes.add(pp); cargandoAviso();
  cargarProvincia(pp).then(() => { indexarProvincia(pp); pendientes.delete(pp); cargandoAviso(); refrescarEscena(); if (provDe(E.z) === pp) { pintarTodo(); } })
    .catch(() => { pendientes.delete(pp); cargandoAviso(); refrescarEscena(); avisar("No se pudieron cargar los datos de esta provincia"); });
}
function cargandoAviso() { $("#cargando").hidden = !pendientes.size; }
function indexarProvincia(pp) {
  const P = D.prov[pp];
  for (const f of P.sec) (secPorMun[f.id.slice(3, 8)] ||= []).push(f);
  for (const f of P.di) (disPorMun[f.id.slice(3, 8)] ||= []).push(f);
}

// ── valores y color de cada capa ──
export function valorCapa(z, capa = E.capa) {
  const r = res(z, E.el); if (!z) return null;
  switch (capa) {
    case "gana": return primeraFuerza(r);
    case "partido": return cuota(r, E.partido);
    case "part": return partic(r);
    case "cambio": {
      const a = res(z, E.desde); if (!r || !a) return null;
      return E.partido === "PART" ? partic(r) - partic(a) : cuota(r, E.partido) - cuota(a, E.partido);
    }
    case "barrio": { const v = VARIABLES[E.variable]; return v ? v.f(z) : null; }
  }
}
let K = [], PAL = null, ambitoCortes = null;
const tramo = (v) => { let i = 0; while (i < K.length && v >= K[i]) i++; return i; };
/** Unidades que fijan los cortes: los hijos de la zona abierta (o los de su padre si son menos de 5). */
function unidadesAmbito() {
  let base = zona(E.z);
  while (base) {
    let hs = base.hijos.map(zona).filter(Boolean);
    if (base.nivel === "mu") { const secs = (secPorMun[base.cod] || []).map((f) => zona(f.id)); if (secs.length && secs.some((z) => z.r[E.el])) hs = secs; else if ((disPorMun[base.cod] || []).length > 1) hs = disPorMun[base.cod].map((f) => zona(f.id)); }
    if (base.nivel === "ca" || base.nivel === "es") hs = base.nivel === "es" ? D.geo.pr.map((f) => zona(f.id)) : hs;
    hs = hs.filter((z) => valorCapa(z) != null);
    if (hs.length >= 5) return { base, hs };
    base = base.padre ? zona(base.padre) : null;
  }
  return { base: zona("es"), hs: D.geo.pr.map((f) => zona(f.id)) };
}
function calcularCortes() {
  if (E.capa === "gana") { K = []; PAL = null; ambitoCortes = null; return; }
  if (E.capa === "cambio") { K = [-8, -4, -1, 1, 4, 8]; ambitoCortes = null; }
  else {
    const { base, hs } = unidadesAmbito(); ambitoCortes = { base, n: hs.length, nivel: hs[0]?.nivel };
    const paso = E.capa === "barrio" ? VARIABLES[E.variable]?.paso || 1 : 1;
    const q = cuantiles(hs.map((z) => valorCapa(z)), [0.2, 0.4, 0.6, 0.8]).map((x) => Math.round((x ?? 0) / paso) * paso);
    for (let i = 1; i < q.length; i++) if (q[i] <= q[i - 1]) q[i] = q[i - 1] + paso;
    K = q;
  }
  if (E.capa === "partido") PAL = rampaP(E.partido);
  else if (E.capa === "part") PAL = T.sep;
  else if (E.capa === "barrio") PAL = T.dat;
  else if (E.capa === "cambio") {
    const sube = E.partido === "PART" ? T.sep[3] : colP(E.partido), baja = T.gr[4];
    PAL = [mezcla(T.papel, baja, 1), mezcla(T.papel, baja, 0.62), mezcla(T.papel, baja, 0.3), T.suave, tono(sube, 0.3), tono(sube, 0.62), tono(sube, 0.92)];
  }
}
// «Quién gana» con intensidad: el color del ganador, más vivo cuanto mayor es su porcentaje (menos de 30, 30 a 40, 40 a 50, 50 o más)
export const CORTES_GANA = [30, 40, 50], INT_GANA = [0.3, 0.55, 0.8, 1];
const INT_DATO = [0.14, 0.34, 0.56, 0.8, 1];
export const tramoGana = (p) => { let i = 0; while (i < CORTES_GANA.length && p >= CORTES_GANA[i]) i++; return i; };
const combina = () => E.capa === "barrio" && (E.superponer === "tono" || E.superponer === "foco");
const focoDe = () => (E.foco == null ? K.length : clamp(+E.foco, 0, K.length));
export function colorDe(z) {
  const v = valorCapa(z);
  if (v == null) return T.sinDato;
  if (E.capa === "gana") {
    if (E.solo && v.id !== E.solo) return mezcla(T.papel, T.gris, 0.16);
    if (E.intensidad === "plano") return tono(colP(v.id), 0.88);
    return tono(colP(v.id), INT_GANA[tramoGana(cuota(res(z, E.el), v.id))]);
  }
  if (combina()) {
    // dato y ganador a la vez: el tono dice quién gana; la intensidad, el tramo del dato (o solo el tramo elegido)
    const g = primeraFuerza(res(z, E.el)), t = tramo(v);
    if (E.superponer === "foco") return t !== focoDe() ? mezcla(T.papel, T.gris, 0.1) : g ? tono(colP(g.id), 0.92) : mezcla(T.papel, T.gris, 0.45);
    return g ? tono(colP(g.id), INT_DATO[t]) : mezcla(T.papel, T.gris, 0.12 + 0.1 * t);
  }
  return PAL[tramo(v)];
}

// ── «Sus votantes»: círculos de área proporcional a los votantes, sin solaparse, cerca de su sitio (Dorling) ──
const cacheDorling = new Map();
/**
 * Círculos de votantes. Escala por provincia (para comparar dentro de ella), con cobertura del 30 % de su superficie, y
 * una sola relajación para toda la escena, así no se pisan ni entre provincias ni entre niveles distintos.
 */
let ultimoDorling = new Map();
function dorling(trozos) {
  const clave = `${E.el}|${trozos.length}|${trozos[0]?.id}|${trozos.at(-1)?.id}|${trozos[trozos.length >> 1]?.id}`;
  let pos = cacheDorling.get(clave);
  if (!pos) {
    const grupos = {};
    for (const u of trozos) (grupos[u.nivel === "pr" ? "es" : u.id.slice(3, 5)] ||= []).push(u);
    const kDe = new Map();
    for (const [g, us] of Object.entries(grupos)) {
      const area = us.reduce((a, u) => a + u.area, 0), tot = us.reduce((a, u) => a + (u.vot || 0), 0) || 1;
      kDe.set(g, Math.sqrt((0.3 * area) / (Math.PI * tot)));
    }
    const P = trozos.map((u) => ({ x: u.c[0], y: u.c[1], r: Math.max(kDe.get(u.nivel === "pr" ? "es" : u.id.slice(3, 5)) * Math.sqrt(u.vot || 0), 1), x0: u.c[0], y0: u.c[1] }));
    // mientras llegan provincias, no se recoloca todo en cada llegada: los ya colocados mantienen su sitio y el reparto
    // completo se hace una vez, al terminar (antes se repetía hasta 16 veces, unos 10 s en la provincia de Madrid)
    if (pendientes.size) {
      P.forEach((p, i) => { const q = ultimoDorling.get(trozos[i].id); if (q) { p.x = q[0]; p.y = q[1]; } });
      const out = P.map((p) => [p.x, p.y, p.r]);
      trozos.forEach((u, i) => { u.o = [out[i][0], out[i][1]]; u.r = out[i][2]; });
      return;
    }
    relajar(P);
    pos = P.map((p) => [p.x, p.y, p.r]); cacheDorling.set(clave, pos);
    ultimoDorling = new Map(trozos.map((u, i) => [u.id, pos[i]]));
  }
  trozos.forEach((u, i) => { u.o = [pos[i][0], pos[i][1]]; u.r = pos[i][2]; });
}
function relajar(P) {
  const n = P.length; if (n < 2) return;
  // rejilla del tamaño de un círculo típico (no del mayor: un municipio grande junto a secciones la volvía cuadrática);
  // cada círculo entra en todas las celdas que toca, así los grandes encuentran a los pequeños y al revés
  const rs = P.map((p) => p.r).sort((a, b) => a - b), rTip = rs[Math.floor(rs.length * 0.9)] || rs.at(-1);
  const cel = 2 * rTip, its = n > 3000 ? 90 : n > 800 ? 150 : 240, visto = new Int32Array(n).fill(-1);
  for (let it = 0; it < its; it++) {
    const rej = new Map();
    P.forEach((p, i) => {
      const x0 = Math.floor((p.x - p.r) / cel), x1 = Math.floor((p.x + p.r) / cel), y0 = Math.floor((p.y - p.r) / cel), y1 = Math.floor((p.y + p.r) / cel);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = (x + 1e6) * 4e6 + (y + 1e6); (rej.get(k) || rej.set(k, []).get(k)).push(i); }
    });
    for (let i = 0; i < n; i++) {
      const a = P[i], x0 = Math.floor((a.x - a.r) / cel) - 1, x1 = Math.floor((a.x + a.r) / cel) + 1, y0 = Math.floor((a.y - a.r) / cel) - 1, y1 = Math.floor((a.y + a.r) / cel) + 1;
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
        const l = rej.get((cx + 1e6) * 4e6 + (cy + 1e6)); if (!l) continue;
        for (const j of l) {
          if (j <= i || visto[j] === i) continue; visto[j] = i;
          const b = P[j], ex = b.x - a.x, ey = b.y - a.y, d = Math.hypot(ex, ey) || 0.01, s = a.r + b.r + Math.min(a.r, b.r) * 0.08 - d;
          if (s > 0) { const ux = ex / d, uy = ey / d, wa = b.r / (a.r + b.r), wb = 1 - wa; a.x -= ux * s * wa; a.y -= uy * s * wa; b.x += ux * s * wb; b.y += uy * s * wb; }
        }
      }
    }
    visto.fill(-1);
    const tir = it < its * 0.6 ? 0.02 : it < its * 0.9 ? 0.004 : 0;
    for (const p of P) { p.x += (p.x0 - p.x) * tir; p.y += (p.y0 - p.y) * tir; }
  }
}

// ── escena ──
function primeraFuerza(r) {
  const g = ganador(r);
  return g && g.margen > 0 && (r.v.OTROS || 0) < r.v[g.id] ? g : null;
}

// Mantiene los colores electorales y añade una forma para las fuerzas principales.
const formaVoto = (id) => ({ PP: "cuadrado", PSOE: "circulo", VOX: "triangulo", FRENTE_AMPLIO: "rombo", PODEMOS_SUMAR: "rombo", PODEMOS: "rombo" }[id] || "circulo");

/** Nombre para el mapa: el artículo delante («Campello, El» → «El Campello», «Vila Joiosa, la/Villajoyosa» → «La Vila Joiosa/Villajoyosa»)
 *  y sin abreviaturas de distrito («Barr.» → «Barrios rurales», «Pobl.» → «Poblats»). */
// capital de provincia: el municipio que se llama como ella, salvo las diez que no (códigos INE)
const CAPITALES_OTRO_NOMBRE = new Set(["01059", "07040", "12040", "20069", "26089", "31201", "33044", "35016", "39075", "48020"]);
const sinTildes = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, "").trim();
function esCapital(z) {
  if (CAPITALES_OTRO_NOMBRE.has(z.cod)) return true;
  const pr = zona("pr:" + z.cod.slice(0, 2)); if (!pr) return false;
  const a = new Set(pr.nombre.split("/").map(sinTildes));
  return z.nombre.split("/").some((x) => a.has(sinTildes(x)));
}
const marcasDe = (trozos, superponer) => superponer ? trozos.map((u, i) => ({ u, i })).filter(({ u }) => u.marcaVoto)
  .sort((a, b) => Number(b.u.id === E.z) - Number(a.u.id === E.z) || b.u.vot - a.u.vot) : [];
/** Fuera de la zona abierta: el mismo color, más apagado y más claro (se sigue leyendo, pero no compite). */
function atenuar(col) {
  if (!col) return col;
  const l = 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2], gris = [l, l, l];
  return mezcla(T.papel, mezcla(col, gris, 0.75), 0.2);   // casi papel, con un susurro del color: el foco, en lo abierto
}
function construirEscena(fs = pintables()) {
  const superponer = E.capa === "barrio" && E.superponer === "1";
  // la atención en lo elegido: lo de fuera de la ciudad (o provincia, o comunidad) abierta pierde color, discretamente
  const nz = nivelDe(E.z), focoZ = E.z === "es" ? null : nz === "ca" || nz === "pr" ? E.z : munDe(E.z);
  const trozos = fs.map((f) => {
    const z = zona(f.id), r = res(z, E.el);
    const lider = superponer ? primeraFuerza(r) : null;
    const col = colorDe(z), fuera = focoZ && f.id !== focoZ && !dentroDe(f.id, focoZ);
    return { marcaVoto: lider && !fuera ? { color: colP(lider.id), forma: formaVoto(lider.id) } : null, id: f.id, nivel: f.nivel, path: f.borde || f.path, bb: f.bb, c: f.c, area: f.area, vot: r?.vot || 0, fuera: !!fuera, color: fuera ? atenuar(col) : col };
  });
  const bb = zona("es").bb;
  for (const u of trozos) u.xo = (u.c[0] - bb[0]) / (bb[2] - bb[0]);
  if (E.vista === "votantes") dorling(trozos);
  // flechas de giro: diferencia entre dos fuerzas (A − B) de una elección a otra, sobre los círculos
  let flechas = null;
  if (E.vista === "votantes" && E.capa === "cambio" && E.partido !== "PART" && E.frente && E.frente !== E.partido) {
    const A = E.partido, B = E.frente;
    const dentro = trozos.filter((u) => E.z === "es" || u.id === E.z || dentroDe(u.id, E.z));
    const orden = ["se", "di", "mu", "pr"], fino = orden.find((n) => dentro.some((u) => u.nivel === n));
    const candidatos = dentro.filter((u) => u.nivel === fino).sort((a, b) => b.vot - a.vot).slice(0, 320);
    for (const u of candidatos) {
      const z = zona(u.id), r = res(z, E.el), a = res(z, E.desde);
      if (!r || !a || r.vot < 300 || a.vot < 300) continue;
      u.giro = (cuota(r, A) - cuota(r, B)) - (cuota(a, A) - cuota(a, B));
    }
    flechas = { colA: colP(A), colB: colP(B), pxPorPunto: 1.6, minRpx: 6 };
  }
  // trazos de contexto
  const trazos = [];
  const niveles = new Set(trozos.map((u) => u.nivel));
  if (niveles.has("se") || niveles.has("di")) {
    const mus = Object.values(D.prov).flatMap((P) => P.mu || []);
    trazos.push({ trozos: mus, ancho: 0.9, color: mezcla(T.agua, T.tinta, 0.37), minS: S_MUN });
    const m = munDe(E.z);
    if (m && disPorMun[m.slice(3)]?.length > 1 && niveles.has("se")) trazos.push({ trozos: disPorMun[m.slice(3)], ancho: 1.9, color: mezcla(T.papel, T.tinta, 0.72) });
  }
  // provincias y comunidades vienen simplificadas a 1 km (para ver España entera): de cerca harían tramos rectos que no siguen
  // el límite real. A partir de ahí se ven por los límites municipales detallados.
  // entre provincias pintadas ya separan las lindes blancas: el trazo de provincia solo cuando se ven municipios
  if (niveles.has("mu")) trazos.push({ trozos: D.geo.pr, ancho: 1.1, color: mezcla(T.papel, T.tinta, 0.55), maxS: S_MUN * 1.6 });
  trazos.push({ trozos: D.geo.ca, ancho: 1.2, color: mezcla(T.papel, T.tinta, 0.62), maxS: S_MUN * 1.6 });
  // rótulos
  const rot = [];
  const conO = new Map(trozos.map((u) => [u.id, u]));
  // nombres bilingües largos: en el mapa, la primera forma (la ficha lleva el nombre oficial completo)
  const corto = (s) => (s.length > 24 && s.includes("/") ? s.split("/")[0] : s);
  const ponRot = (z, f, extra = {}) => { if (!z || !f) return; rot.push({ t: corto(nombreMapa(z.nombre)), c: f.c, o: conO.get(f.id)?.o, tipo: "mu", ...extra }); };
  // «Sin nombres»: solo el de la ciudad (o la zona) abierta
  if (E.nombres === "no") {
    const zf = zona(focoZ || "");
    if (zf) { const f = zf.fd || zf.f; if (f) rot.push({ t: nombreMapa(zf.nombre), c: f.c, o: conO.get(f.id)?.o, tipo: "mu", tam: 15, fuerte: true, fijo: true }); }
    return { trozos, trazos, rotulos: rot, fondo: D.geo.pr, fondoMaxS: S_MUN * 1.6, bb, marcos: enCanarias() ? [] : [proyeccion.marcoCanarias()], flechas, marcasVoto: marcasDe(trozos, superponer) };
  }
  if (niveles.has("se") || niveles.has("di")) {
    const m = munDe(E.z);
    // los distritos se rotulan de lejos; al acercarse los sustituyen los barrios (nunca los dos a la vez)
    if (m) for (const f of disPorMun[m.slice(3)] || []) { const z = zona(f.id); if (z?.nombre && !/^Distrito \d+$/.test(z.nombre)) rot.push({ t: nombreMapa(z.nombre), c: f.c, o: conO.get(f.id)?.o, tipo: "di", tam: 12, bbw: f.bb[2] - f.bb[0], maxS: S_MUN * 7 }); }
  }
  // Los topónimos identifican puntos. Los límites de barrio se muestran en la ficha municipal.
  // rótulos de barrio: los oficiales donde hay capa del ayuntamiento o de Eustat; en el resto, los topónimos del IGN
  const barrios = [
    ...Object.values(D.barriosIgn).flatMap(B => B.nombre.map((t, i) => ({ t, c: B.xy[i], pob: B.pob[i], m: B.cmun[i] }))).filter(b => !D.barriosOf[b.m]),
    ...Object.entries(D.barriosOf).filter(([c]) => D.prov[c.slice(0, 2)]).flatMap(([m, B]) => B.nombre.map((t, i) => ({ t, c: B.xy[i], pob: B.pob[i] || 1500, m }))),
  ];
  // un nombre por municipio (el más poblado), y nunca el del propio municipio
  const normaliza = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();
  const vistos = new Set(), puestos = new Map();   // mismo nombre a menos de 8 km: uno solo, aunque sean municipios distintos
  for (const b of barrios) b.k = normaliza(b.t);
  // con una ciudad abierta, solo sus barrios (los de las vecinas se ven al abrirlas)
  const munFoco = nivelDe(focoZ || "") === "mu" ? codDe(focoZ) : null;
  for (const { t, c, pob, m, k } of barrios.filter(b => b.pob > 0 && (!munFoco || String(b.m) === munFoco)).sort((a, b) => b.pob - a.pob)) {
    const clave = `${m}|${k}`, ya = puestos.get(k) || [];
    if (vistos.has(clave) || ya.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 8000) || (m && normaliza(zona("mu:" + m)?.nombre || "") === k)) continue;
    vistos.add(clave); ya.push(c); puestos.set(k, ya);
    const minS = S_MUN * (pob > 15000 ? 8 : pob > 6000 ? 15 : pob > 2000 ? 28 : 46);
    rot.push({ t, c, minS, tam: pob > 6000 ? 10.5 : 10, barrio: true, tipo: "ba" });
  }
  const mus = D.geo.mu.map((f) => zona(f.id)).filter((z) => z?.pob).sort((a, b) => b.pob - a.pob);
  const tamMu = (z) => ({ tam: z.pob > 300000 ? 14 : z.pob > 50000 ? 12.5 : 11.5, fuerte: z.pob > 50000 });
  // Provincia o comunidad abierta: los nombres aparecen por escalones de zoom, contados desde el encuadre de la zona
  // (s0, la escala a la que se abre). Comunidad: primero solo sus provincias; al acercarse, capitales y ciudades grandes,
  // y luego cada vez más pueblos. Provincia: primero la capital y las mayores; al acercarse, las demás por tamaño.
  // Una comunidad de una sola provincia (Madrid, Asturias…) se rotula como su provincia.
  let region = nivelDe(E.z) === "pr" || nivelDe(E.z) === "ca" ? E.z : null;
  if (region && nivelDe(region) === "ca" && zona(region).hijos.length === 1) region = zona(region).hijos[0];
  if (region) {
    const s0 = encuadreZona(E.z).s, esCA = nivelDe(region) === "ca";
    const dentro = mus.filter((z) => dentroDe(z.id, region));
    const caps = dentro.filter(esCapital);
    const resto = dentro.filter((z) => !caps.includes(z));
    // escalón de cada municipio según su puesto en la zona (y, en los pueblos pequeños, su población)
    const escalon = (rango, pob) => esCA
      ? (rango < 6 || pob >= 100000 ? 1.6 : rango < 20 ? 2.2 : rango < 50 ? 3 : pob >= 5000 ? 4 : pob >= 1000 ? 6 : 9)
      : (rango < 2 ? 1 : rango < 8 ? 1.5 : rango < 20 ? 2.3 : rango < 50 ? 3.5 : pob >= 1000 ? 5 : 8);
    if (esCA) {
      // de entrada, solo las provincias (en su centro); al acercarse dejan paso a las ciudades
      // si el centro de la provincia cae fuera de ella (Las Palmas: en el mar entre islas), el nombre va en su capital
      // si su centro no cabe (bajo los botones, o pisando otro nombre), el de la provincia va en su capital
      for (const f of D.geo.pr) if (dentroDe(f.id, region)) {
        const cap = caps.find((z) => provDe(z.id) === f.id.slice(3)), fc = cap && (cap.fd || cap.f);
        ponRot(zona(f.id), f, { maxS: s0 * 1.6, tam: 13, fuerte: true, tipo: "mu", ...(fc ? { alt: fc.c } : {}) });
      }
      for (const z of caps) ponRot(z, z.fd || z.f, { minS: s0 * 1.6, ...tamMu(z), fuerte: true });
    } else for (const z of caps) ponRot(z, z.fd || z.f, { ...tamMu(z), fuerte: true });
    // el primer escalón se ve ya al abrir (sin umbral: un umbral justo en la escala de entrada lo dejaría a medio fundido)
    resto.forEach((z, r) => { const k = escalon(r, z.pob); ponRot(z, z.fd || z.f, { ...(k > 1 ? { minS: s0 * k } : {}), ...tamMu(z) }); });
    // de fuera de la zona, solo las ciudades muy grandes y ya de cerca
    for (const z of mus.slice(0, 260)) if (!dentroDe(z.id, region) && z.pob >= 300000) ponRot(z, z.fd || z.f, { minS: Math.max(s0 * 2, S_MUN * 2.5), ...tamMu(z) });
  } else {
    for (const z of mus.slice(0, 260)) {
      const minS = z.pob > 300000 ? S_MUN * 0.7 : z.pob > 50000 ? S_MUN * 1.3 : S_MUN * 3;
      // la ciudad abierta no se rotula de cerca (ya se sabe dónde se está): sus barrios ocupan ese sitio
      ponRot(z, z.fd || z.f, { minS, ...(z.id === focoZ ? { maxS: S_MUN * 6 } : {}), ...tamMu(z) });
    }
  }
  // provincias de fuera de la zona abierta: solo de lejos (las de dentro ya se han puesto arriba)
  for (const f of D.geo.pr) { const z = zona(f.id); if (region && (f.id === region || dentroDe(f.id, region) || f.id === E.z || dentroDe(f.id, E.z))) continue; ponRot(z, f, { maxS: S_MUN * 1.2, tam: 11, tipo: "pr" }); }
  return { trozos, trazos, rotulos: rot, fondo: D.geo.pr, fondoMaxS: S_MUN * 1.6, bb, marcos: enCanarias() ? [] : [proyeccion.marcoCanarias()], flechas, marcasVoto: marcasDe(trozos, superponer) };
}
let firmaEscena = "";
function refrescarEscena({ animarColor = false, barrer = false, forzar = false } = {}) {
  if (!M || !D.geo.pr.length) return;
  // la firma sale de qué se pinta, antes de calcular colores: al mover el mapa casi nunca cambia y no se rehace nada
  const fs = pintables();
  const firma = `${E.el}|${E.desde}|${E.capa}|${E.partido}|${E.variable}|${E.superponer}|${E.intensidad}|${E.foco}|${E.nombres}|${E.solo}|${E.vista}|${E.frente}|${E.z}|${fs.length}|${fs[0]?.id}|${fs.at(-1)?.id}|${Object.keys(D.prov).length}|${T.oscuro}`;
  if (!forzar && firma === firmaEscena) return;
  firmaEscena = firma;
  calcularCortes();
  const esc0 = construirEscena(fs);
  escenaAct = esc0;
  M.escena(esc0, { animarColor, barrer });
  marcas();
  leyenda();
  rotuloVista();
}
/** Dentro de Canarias no se dibuja el recuadro del inserto (solo tiene sentido viendo España entera). */
const enCanarias = () => E.z !== "es" && (E.z === "ca:05" || ["35", "38"].includes(provDe(E.z)));
function marcaDe(id) {
  if (!id) return null;
  const z = zona(id); if (!z) return null;
  // provincia o comunidad de un solo municipio (Ceuta, Melilla): su contorno es el municipal, detallado
  if ((z.nivel === "ca" || z.nivel === "pr") && !escenaAct?.trozos.some((t) => t.id === id)) {
    const mus = z.nivel === "pr" ? z.hijos : z.hijos.flatMap((p) => zona(p)?.hijos || []);
    if (mus.length === 1) { const g = zona(mus[0]); const fm = g?.fd || g?.f; if (fm) return { paths: [fm.borde || fm.path], circulo: null }; }
  }
  const u = escenaAct?.trozos.find((t) => t.id === id);
  const f = u || z.fd || z.f;
  const paths = f ? [f.borde || f.path] : z.hijos.map((h) => { const g = zona(h)?.fd; return g?.borde || g?.path; }).filter(Boolean);
  // los contornos de provincia y comunidad van simplificados a 1 km: de cerca no se dibujan (los dan los municipales)
  return { paths, circulo: u?.o ? { o: u.o, r: u.r } : null, maxS: z.nivel === "ca" || z.nivel === "pr" ? S_MUN * 1.6 : null };
}
function marcas() {
  if (!M) return;
  M.marcas({ sel: E.z === "es" ? null : marcaDe(E.z), hov: hov ? marcaDe(hov) : null, enfoque: E.cmp ? marcaDe(E.cmp) : null, resalte: E.pieza && resaltePendiente ? new Set(resaltePendiente) : null });
}

// ── navegación ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Un clic baja un escalón desde la zona abierta: España → comunidad → provincia → municipio → distrito → sección. */
/** Un clic abre lo que se ve bajo el cursor a ese zoom: provincia de lejos, municipio al acercarse, distrito o sección
 *  dentro de la ciudad. Lo de arriba queda a un clic en las migas y en el botón de subir de la ficha. */
function destinoClic(id) {
  let dest = id;
  const z = zona(dest);
  if (z?.nivel === "ca" && z.hijos.length === 1) dest = z.hijos[0];                                   // comunidades de una provincia
  if (zona(dest)?.nivel === "di" && zona(zona(dest).padre)?.hijos.length === 1) dest = zona(dest).padre; // municipios de un solo distrito
  return dest;
}
export async function abrir(id, { volar = true, pest = null } = {}) {
  if (!zona(id)) return;
  E.z = id; E.solo = null; if (pest) E.pest = pest;
  cerrarAviso();
  if (puntoZona && id !== puntoZona) { puntoZona = null; M.marcas({ punto: null }); }
  const pp = provDe(id);
  const hoja = innerWidth <= 820 ? "peek" : null;
  const pedido = id;
  // El mapa responde en el acto: vuela ya hacia la zona (su recuadro viene en el índice) mientras llegan sus datos;
  // al llegar, el vuelo se corrige sin volver a arrancar.
  const falta = pp && (!cargada(pp) || (["se", "di"].includes(nivelDe(id)) && !D.prov[pp]?.secListo));
  if (falta) {
    if (volar) M.ir(encuadreZona(id, hoja || undefined), 720);
    pintarCargando($("#ficha-dentro"), zona(id)); migas(); hojaA(hoja);
    if (!cargada(pp)) { pedirProvincia(pp); await D.cargas[pp]?.catch(() => {}); }
    // Abrir una sección o un distrito necesita los datos de sección, que llegan aparte.
    if (["se", "di"].includes(nivelDe(id))) { await D.secCargas[pp]?.catch?.(() => {}); }
    if (E.z !== pedido) return;   // entretanto se ha abierto otra zona
  }
  eleccionDisponible(true);
  refrescarEscena({ animarColor: true });
  if (volar) M.ir(encuadreZona(id, hoja || undefined), 720);
  // El mapa responde primero: la ficha, los mandos y la lámina se pintan en el fotograma siguiente.
  requestAnimationFrame(() => { pintarTodo(); anunciar(zona(id).nombre); });
  hojaA(hoja);
}
function subir() { const z = zona(E.z); if (z?.padre) { let p = z.padre; if (zona(p)?.nivel === "di" && zona(zona(p).padre)?.hijos.length === 1) p = zona(p).padre; if (zona(p)?.nivel === "ca" && zona(p).hijos.length === 1) p = zona(p).padre; abrir(p); } }

function migas() {
  const nav = $("#migas"), c0 = cadena(E.z);
  // sin nombres repetidos: una comunidad que se llama como su provincia (Madrid, Ceuta…) no se repite, y una provincia
  // que se llama como su capital se distingue («Provincia de Sevilla › Sevilla»)
  const c = c0.filter((z, i) => !(z.nivel === "ca" && c0[i + 1] && (z.hijos.length === 1 || sinTildes(c0[i + 1].nombre) === sinTildes(z.nombre))));
  const rotulo = (z, i) => z.nivel === "pr" && c[i + 1] && sinTildes(c[i + 1].nombre.split("/")[0]) === sinTildes(z.nombre.split("/")[0]) ? `Provincia de ${z.nombre}` : z.nombre || NOMBRE_NIVEL[z.nivel];
  nav.replaceChildren(...c.flatMap((z, i) => {
    const b = html(`<button type="button" data-id="${z.id}" ${i === c.length - 1 ? 'aria-current="location"' : ""}>${esc(rotulo(z, i))}</button>`);
    b.onclick = () => abrir(z.id);
    return i ? [html(`<span class="sep" aria-hidden="true">›</span>`), b] : [b];
  }));
  nav.scrollLeft = nav.scrollWidth;
}

// ── mandos ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function via() {
  const box = $("#via");
  const vecesAño = {}; for (const el of D.elecciones) vecesAño[el.corto] = (vecesAño[el.corto] || 0) + 1;
  box.replaceChildren(...D.elecciones.map((el) => {
    const hay = disponibleEn(el.id, E.z);
    // Dos elecciones el mismo año (abril y noviembre de 2019): en móvil, donde no cabe la fecha, se ve el mes
    const mes = vecesAño[el.corto] > 1 ? (el.nota || "").split(" ")[1] || "" : "";
    const b = html(`<button type="button" class="estacion" role="radio" data-v="${el.id}" aria-checked="${E.el === el.id}" ${el.provisional ? "data-provisional" : ""} ${hay ? "" : "disabled"}
      ${E.capa === "cambio" && E.desde === el.id ? 'data-desde="true"' : ""} title="${esc(el.largo)}${hay ? "" : ": sin dato a este nivel"}">
      <i></i><b>${esc(el.corto)}</b>${mes ? `<em class="mes">${esc(mes)}</em>` : ""}<small>${esc(el.nota || "")}</small></button>`);
    b.onclick = () => { if (E.el === el.id) return; E.el = el.id; validar(); refrescarEscena({ animarColor: true }); pintarTodo(); };
    return b;
  }));
}
/** Si la zona abierta no tiene la elección elegida (el 29-N no llega a sección), pasa a la más reciente que sí tiene. */
function eleccionDisponible(avisarCambio) {
  const z = zona(E.z); if (!z || z.r[E.el]) return;
  const ult = [...D.elecciones].reverse().find((e) => z.r[e.id]);
  if (!ult) return;
  const antes = D.elecciones.find((e) => e.id === E.el);
  E.el = ult.id; validar();
  if (avisarCambio) avisar(`${antes.corto} no tiene resultados a este nivel. Ves ${ult.corto} (${ult.nota}).`);
}
/** ¿Hay dato de esa elección para la zona (o sus hijos)? */
function disponibleEn(el, id) { const z = zona(id); return !!z?.r[el]; }
function segmentos() {
  for (const [sel, clave] of [["#capa", "capa"], ["#vista", "vista"]]) for (const b of $$(`${sel} button`)) b.setAttribute("aria-checked", String(b.dataset.v === E[clave]));
  for (const b of $$("#capa button")) b.disabled = b.dataset.v === "barrio" && !hayBarrio();
  $("#votantes-btn")?.setAttribute("aria-pressed", String(E.vista === "votantes"));
}
const hayBarrio = () => Object.keys(VARIABLES).length > 0;
function chips() {
  const box = $("#chips"); box.replaceChildren();
  const pres = presentes(E.el).filter((f) => f !== "OTROS").sort((a, b) => (res(zona("es"), E.el).v[b] || 0) - (res(zona("es"), E.el).v[a] || 0));
  const chip = (id, on, nombre = nombreFam(id), color = id === "PART" ? "var(--sepia)" : `var(${FAMILIAS[id]?.token || "--otros-partidos"})`) =>
    html(`<button type="button" class="chip" data-v="${id}" aria-pressed="${on}" style="--c:${color}"><i></i>${esc(nombre)}</button>`);
  if (E.capa === "gana") {
    const b = html(`<button type="button" class="chip" data-intensidad aria-pressed="${E.intensidad !== "plano"}">Más intenso cuanto más gana</button>`);
    b.onclick = () => { E.intensidad = E.intensidad === "plano" ? null : "plano"; refrescarEscena({ animarColor: true }); pintarTodo(); $("[data-intensidad]")?.focus({ preventScroll: true }); };
    box.append(b);
  } else if (E.capa === "partido") {
    const lista = pres.slice(0, 10);
    // Podemos va aparte en el 29-N aunque saque poco: se puede comparar con el resto sin buscarlo.
    if (E.el === "202611" && pres.includes("PODEMOS") && !lista.includes("PODEMOS")) lista.push("PODEMOS");
    box.append(html(`<span>Partido</span>`), ...lista.map((id) => chip(id, E.partido === id)));
    box.onclick = (e) => { const b = e.target.closest("button[data-v]"); if (!b) return; E.partido = b.dataset.v; refrescarEscena({ animarColor: true }); pintarTodo(); };
  } else if (E.capa === "cambio") {
    const comp = comparables(E.el, E.desde);
    const sel = html(`<select aria-label="Elección de partida"></select>`);
    for (const el of D.elecciones) if (el.id !== E.el) sel.append(html(`<option value="${el.id}" ${el.id === E.desde ? "selected" : ""}>${esc(el.corto)}</option>`));
    sel.onchange = () => { E.desde = sel.value; validar(); refrescarEscena({ animarColor: true }); pintarTodo(); };
    box.append(html(`<span>Desde</span>`), sel, html(`<span style="margin-left:6px">Cambio de</span>`), ...[...comp, "PART"].map((id) => chip(id, E.partido === id, id === "PART" ? "Participación" : nombreFam(id))));
    if (E.vista === "votantes" && E.partido !== "PART") {
      if (!E.frente || E.frente === E.partido || !comp.includes(E.frente)) E.frente = comp.find((f) => f !== E.partido) || null;
      const fr = html(`<select aria-label="Fuerza con la que se compara en las flechas"></select>`);
      for (const f of comp) if (f !== E.partido) fr.append(html(`<option value="${f}" ${f === E.frente ? "selected" : ""}>${esc(nombreFam(f))}</option>`));
      fr.onchange = () => { E.frente = fr.value; refrescarEscena({ animarColor: true }); pintarTodo(); };
      box.prepend(html(`<span>Flechas: ${esc(nombreFam(E.partido))} frente a</span>`), fr, html(`<span style="margin-right:6px">·</span>`));
    }
    box.onclick = (e) => { const b = e.target.closest("button[data-v]"); if (!b) return; E.partido = b.dataset.v; refrescarEscena({ animarColor: true }); pintarTodo(); };
  } else if (E.capa === "barrio") {
    const orden = ["renta_pp", "pct_ext", "pct_nac_fuera", "edad_media", "pct_jov", "pct_65_c26", "pct_pensionistas", "pct_sup", "pct_ocupados", "pct_ocu_alta", "pct_propia", "pct_paro"];
    const vars = Object.entries(VARIABLES).filter(([, v]) => v.mapa !== false)
      .sort((a, b) => (orden.indexOf(a[0]) < 0 ? 99 : orden.indexOf(a[0])) - (orden.indexOf(b[0]) < 0 ? 99 : orden.indexOf(b[0])));
    const sel = html(`<select aria-label="Dato del barrio">${vars.map(([k, v]) => `<option value="${k}"${E.variable === k ? " selected" : ""}>${esc(v.n)}</option>`).join("")}</select>`);
    const etiqueta = html('<label class="dato-mapa"><span>Dato del barrio</span></label>');
    etiqueta.append(sel);
    const MODOS = [[null, "Solo el dato"], ["tono", "Color del ganador"], ["foco", "Ganador en un tramo"], ["1", "Símbolos"]];
    const superponer = html(`<div class="combina" role="group" aria-label="Ver también quién gana"><span>Con quién gana</span>${MODOS.map(([k, n]) =>
      `<button type="button" class="chip" data-combina="${k ?? ""}" aria-pressed="${(E.superponer ?? null) === k}">${esc(n)}</button>`).join("")}</div>`);
    box.append(etiqueta, superponer);
    sel.onchange = () => {
      E.variable = sel.value;
      refrescarEscena({ animarColor: true });
      pintarTodo();
      box.querySelector("select")?.focus({ preventScroll: true });
    };
    superponer.onclick = (e) => {
      const b = e.target.closest("[data-combina]"); if (!b) return;
      E.superponer = b.dataset.combina || null;
      refrescarEscena({ animarColor: true });
      pintarTodo();
      box.querySelector(`[data-combina="${b.dataset.combina}"]`)?.focus({ preventScroll: true });
    };
  }
}
/** Familias comparables entre dos elecciones: con votos en España en las dos. */
export function comparables(a, b) { const A = new Set(presentes(a)), B = new Set(presentes(b)); return [...A].filter((f) => f !== "OTROS" && B.has(f)).sort((x, y) => (res(zona("es"), a).v[y] || 0) - (res(zona("es"), a).v[x] || 0)); }
function validar() {
  if (!D.elecciones.some((e) => e.id === E.el)) E.el = D.elecciones.at(-1).id;
  const i = D.elecciones.findIndex((e) => e.id === E.el);
  if (!E.desde || E.desde === E.el || !D.elecciones.some((e) => e.id === E.desde)) E.desde = D.elecciones[Math.max(0, i - 1)]?.id === E.el ? D.elecciones[i + 1]?.id : D.elecciones[Math.max(0, i - 1)].id;
  const pres = presentes(E.el).filter((f) => f !== "OTROS");
  if (E.capa === "cambio") { const ok = [...comparables(E.el, E.desde), "PART"]; if (!ok.includes(E.partido)) E.partido = ok[0]; }
  else if (!pres.includes(E.partido)) E.partido = ganador(res(zona("es"), E.el))?.id || pres[0];
  if (E.capa === "barrio" && !hayBarrio()) E.capa = "gana";
  if (!VARIABLES[E.variable]) E.variable = Object.keys(VARIABLES)[0];
}
$("#capa").addEventListener("click", (e) => { const b = e.target.closest("button[data-v]"); if (!b || b.disabled || b.dataset.v === E.capa) return; E.capa = b.dataset.v; E.solo = null; validar(); refrescarEscena({ animarColor: true }); pintarTodo(); });
$("#vista").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-v]"); if (!b || b.dataset.v === E.vista) return; E.vista = b.dataset.v;
  refrescarEscena({ forzar: true });
  M.morph(E.vista === "votantes" ? 1 : 0);
  // se queda el mismo encuadre: los círculos crecen desde donde está cada zona. Solo si la zona abierta acabaría fuera
  // de la vista, el mapa va hacia ella
  const us = (escenaAct?.trozos || []).filter((u) => u.id === E.z || dentroDe(u.id, E.z));
  const bbz = unirBB(us.map((u) => (E.vista === "votantes" && u.o ? [u.o[0] - u.r, u.o[1] - u.r, u.o[0] + u.r, u.o[1] + u.r] : u.bb)));
  if (bbz && !intersecta(bbz, M.bbVista())) M.ir(encuadreZona(E.z), MOV_REDUCIDO.matches ? 0 : 1100);
  segmentos(); rotuloVista(); escribirURL();
});

$("#votantes-btn").onclick = () => $(`#vista button[data-v="${E.vista === "votantes" ? "territorio" : "votantes"}"]`).click();
$("#ver-mapa").onclick = () => hojaA("peek");
if (innerWidth <= 820) $("#buscar").placeholder = "Pueblo o calle y nº";
function rotuloVista() {
  const t = $("#rotulo-vista"), niv = new Set(escenaAct?.trozos.map((u) => u.nivel));
  const z = zona(E.z), el = D.elecciones.find((e) => e.id === E.el);
  if (z && (z.nivel === "mu" || z.nivel === "pr") && escenaAct?.trozos.some((u) => u.id === E.z) && (secPorMun[z.cod] || []).length > 1) {
    t.textContent = `${el.corto} solo llega aquí al municipio entero. Elige otra elección para ver sus secciones.`; return;
  }
  // dentro de la zona abierta, su unidad (sección, distrito o municipio); alrededor, zonas enteras en la misma escala de votantes
  const dentro = new Set((escenaAct?.trozos || []).filter((u) => !u.fuera).map((u) => u.nivel)), hayFuera = escenaAct?.trozos.some((u) => u.fuera);
  const nombre = dentro.has("se") ? "una sección" : dentro.has("di") ? "un distrito" : dentro.has("mu") ? "un municipio" : niv.has("mu") ? "un municipio" : "una provincia";
  t.textContent = E.vista === "votantes" ? `Cada círculo, ${nombre}${hayFuera ? "; alrededor, zonas enteras" : ""}. Su área, sus votantes (se compara dentro de cada provincia).` : "";
}

/** Histograma de los trozos a la vista: cuántos hay en cada valor, con los colores y los cortes del mapa. */
function histograma(U, fmt, nombreUnidad) {
  const vals = U.map((u) => valorCapa(zona(u.id))).filter((v) => v != null && isFinite(v));
  if (!vals.length) return "";
      const ancho = 300, [lo, hi] = cuantiles(vals, [0.01, 0.99]);
  const a = E.capa === "cambio" ? Math.min(lo, -9) : lo, b = E.capa === "cambio" ? Math.max(hi, 9) : hi;
  const nb = 30, paso = (b - a) / nb || 1, cuenta = new Array(nb).fill(0);
  for (const v of vals) cuenta[clamp(Math.floor((v - a) / paso), 0, nb - 1)]++;
  const base = 46, mx = Math.max(...cuenta, 1), bw = ancho / nb, xs = (v) => clamp(((v - a) / ((b - a) || 1)) * ancho, 0, ancho);   // con un solo valor (a = b), sin dividir por cero
  const rects = cuenta.map((n, j) => { const h = (40 * n) / mx; return `<rect x="${j * bw + 0.5}" y="${base - h}" width="${Math.max(bw - 1, 0.6)}" height="${h}" rx="1" fill="${css(PAL[tramo(a + (j + 0.5) * paso)])}"/>`; }).join("");
  const ocup = [22, ancho - 22];
  const marcas0 = K.filter((k) => k > a && k < b).map((k) => { const x = xs(k), libre = ocup.every((o) => Math.abs(o - x) > 50); if (libre) ocup.push(x); return `<line x1="${x}" x2="${x}" y1="2" y2="${base + 3}" stroke="${css(T.gris)}" stroke-dasharray="2 2"/>${libre ? `<text x="${x}" y="${base + 14}" text-anchor="middle">${fmt(k)}</text>` : ""}`; }).join("");
  let ref = "";
  const rz = res(zona(E.z), E.el);
  const vz = valorCapa(zona(E.z));
  if (vz != null && E.z !== "es" && isFinite(vz)) ref = `<line x1="${xs(vz)}" x2="${xs(vz)}" y1="-4" y2="${base}" stroke="${css(T.tinta)}" stroke-width="1.6"/><text class="fuerte" x="${clamp(xs(vz), 50, ancho - 50)}" y="-7" text-anchor="middle">${esc(zona(E.z).nombre)}: ${fmt(vz)}</text>`;
  const n0 = new Set(U.map((u) => u.nivel)); const nn = n0.size === 1 ? nombreUnidad([...n0][0], true) : "trozos";
  const amb = ambitoCortes ? ` Tramos: quintiles de ${ambitoCortes.n} ${nombreUnidad(ambitoCortes.nivel, true)} de ${ambitoCortes.base.id === "es" ? "España" : ambitoCortes.base.nombre}.` : E.capa === "cambio" ? " Tramos fijos: ±1, ±4 y ±8 puntos." : "";
  return `<p class="que">Barras: ${nn} de la zona abierta con cada valor.${amb}</p>
    <svg viewBox="0 -16 ${ancho} ${base + 34}" role="img" aria-label="Histograma de los trozos a la vista con los tramos de color">${rects}${marcas0}${ref}
    <line x1="0" x2="${ancho}" y1="${base}" y2="${base}" stroke="${css(T.linea)}"/><text x="0" y="${base + 14}">${fmt(a)}</text><text x="${ancho}" y="${base + 14}" text-anchor="end">${fmt(b)}</text></svg>`;
}
// ── leyenda ────────────────────────────────────────────────────────────────────────────────────────────────────────
function leyenda() {
  const box = $("#leyenda"), abierto = box.querySelector("details")?.open ?? innerWidth > 820;
  const els = D.elecciones.find((e) => e.id === E.el);
  // la leyenda cuenta solo lo que está en foco (lo atenuado de alrededor es contexto, no parte de la zona abierta)
  const U = (escenaAct?.trozos || []).filter((u) => !u.fuera);
  const nombreUnidad = (n, pl) => ({ pr: pl ? "provincias" : "provincia", mu: pl ? "municipios" : "municipio", di: pl ? "distritos" : "distrito", se: pl ? "secciones" : "sección" }[n] || "");
  let cuerpo = "", titulo = "";
  if (E.capa === "gana") {
    titulo = `Más votada, ${els.corto}`;
    const cuenta = {};
    for (const u of U) {
      const g = primeraFuerza(res(zona(u.id), E.el));
      if (g) cuenta[g.id] = (cuenta[g.id] || 0) + 1;
    }
    const filas = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).map(([p, n]) =>
      `<button type="button" class="gan" data-v="${p}" aria-pressed="${E.solo === p}" style="--c:${css(tono(colP(p), 0.88))}"><span class="n"><i></i>${esc(nombreFam(p))}</span><span class="t">${miles(n)}</span>${E.intensidad === "plano" ? "" : `<span class="tramos" aria-hidden="true">${INT_GANA.map((t) => `<b style="background:${css(tono(colP(p), t))}"></b>`).join("")}</span>`}</button>`).join("");
    const top = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p]) => p);
    // cada fuerza lleva sus cuatro intensidades: de pálido (< 30 % de los votos) a hondo (50 % o más)
    const rampa = E.intensidad === "plano" ? "" : `<p class="rampa-nota">Cuanto más ${T.oscuro ? "claro" : "intenso"}, más votos saca la primera fuerza: <span>&lt; 30 %</span><span>30 a 40</span><span>40 a 50</span><span>≥ 50 %</span></p>`;
    cuerpo = `<div class="leyenda-partidos" role="group" aria-label="Mostrar primera fuerza">${filas}</div>${rampa}
      <p class="que">Cada color indica la primera fuerza. Las cifras cuentan las zonas ${E.z === "es" ? "de España" : `de ${esc(nombreMapa(zona(nivelDe(E.z) === "ca" || nivelDe(E.z) === "pr" ? E.z : munDe(E.z))?.nombre || ""))}`}. ${Object.values(cuenta).reduce((a, n) => a + n, 0) < U.length ? '<span class="muestra-sin-dato"><i></i> Sin primera fuerza identificable</span>' : ""}</p>`;
  } else if (E.capa === "barrio") {
    const v = VARIABLES[E.variable];
    titulo = `${v.n} (${v.anio})`;
    const fmt = v.fmtCorto || v.fmt;
    const celdas = PAL.map((color, i) => {
      const rango = i === 0 ? `< ${fmt(K[0])}` : i === K.length ? `≥ ${fmt(K[i - 1])}` : `${fmt(K[i - 1])} a < ${fmt(K[i])}`;
      return `<li><i style="background:${css(color)}"></i><span>${esc(rango)}</span></li>`;
    }).join("");
    const nombre = ambitoCortes?.base.nombre || "España";
    const hayDatos = U.some(u => valorCapa(zona(u.id)) != null);
    const sinDatos = U.some(u => valorCapa(zona(u.id)) == null);
    cuerpo = hayDatos ? `<div class="escala-dato"><ol aria-label="Tramos del dato, de menor a mayor">${celdas}</ol>
      <p class="que">Tramos según ${esc(nombre)}.${sinDatos ? ' <span class="muestra-sin-dato"><i></i> Sin dato</span>' : ""}</p></div>` :
      '<p class="que">Sin datos a esta escala. Acércate para ver las secciones.</p>';
    if (hayDatos && !combina() && innerWidth > 820) cuerpo = `<div class="dato-dos">${cuerpo}<div class="dato-hist">${histograma(U, fmt, nombreUnidad)}</div></div>`;
    const rangoDe = (i) => i === 0 ? `< ${fmt(K[0])}` : i === K.length ? `≥ ${fmt(K[i - 1])}` : `${fmt(K[i - 1])} a < ${fmt(K[i])}`;
    if (hayDatos && combina()) {
      // cuántas zonas gana cada fuerza en cada tramo del dato (las que están a la vista)
      const cnt = {}, tot = Array(K.length + 1).fill(0);
      for (const u of U) { const zz = zona(u.id), vv = valorCapa(zz), g = primeraFuerza(res(zz, E.el)); if (vv == null || !g) continue; const i = tramo(vv); (cnt[g.id] ||= Array(K.length + 1).fill(0))[i]++; tot[i]++; }
      const ids = Object.keys(cnt).sort((a, b) => cnt[b].reduce((x, y) => x + y, 0) - cnt[a].reduce((x, y) => x + y, 0)).slice(0, 5);
      cuerpo = filasVotoTramo(U, rangoDe, v);
    }
    if (E.superponer === "1") {
      const ids = [...new Set(U.map(u => primeraFuerza(res(zona(u.id), E.el))?.id).filter(Boolean))];
      // las filas de voto ya son la clave de los tramos (su muestra es el color del mapa): no se repite la lista
      const simb = `<div class="escala-voto"><p class="que"><strong>Símbolo de quien gana</strong> (en las zonas con sitio):</p>
        <div class="leyenda-voto">${ids.map(id => `<span><i data-forma="${formaVoto(id)}" style="--partido:${css(colP(id))}"></i>${esc(nombreFam(id))}</span>`).join("")}</div></div>`;
      cuerpo = hayDatos ? filasVotoTramo(U, rangoDe, v) + simb : cuerpo + simb;
    }
  } else {
    const fmt = E.capa === "cambio" ? pts : (v) => pctEnt(v);
    titulo = { partido: `${nombreFam(E.partido)}, % de los votos`, part: "Participación", cambio: `${E.partido === "PART" ? "Participación" : nombreFam(E.partido)}, puntos desde ${D.elecciones.find((e) => e.id === E.desde)?.corto}`, barrio: `${VARIABLES[E.variable].n} (${VARIABLES[E.variable].anio})` }[E.capa];
    // histograma: cuántos trozos a la vista hay en cada valor, con los colores y cortes del mapa
    const vals = U.map((u) => valorCapa(zona(u.id))).filter((v) => v != null && isFinite(v));
    if (vals.length) {
      cuerpo = histograma(U, fmt, nombreUnidad);
      if (escenaAct?.flechas) {
        const A = nombreFam(E.partido), B = nombreFam(E.frente), desde = D.elecciones.find((e) => e.id === E.desde)?.corto, hasta = D.elecciones.find((e) => e.id === E.el)?.corto;
        const todos = escenaAct.trozos.filter((u) => u.giro != null), dentro = todos, n = todos, nA = n.filter((u) => u.giro > 0).length;
        const nivs = new Set(n.map((u) => u.nivel)), unidad = nivs.size === 1 ? nombreUnidad([...nivs][0], true) : "zonas";
        cuerpo += `<div class="flechas-ley"><svg viewBox="0 0 64 26" aria-hidden="true"><path d="M8 22l12-12M20 10h-5M20 10v5" stroke="${css(colP(E.partido))}" stroke-width="2" fill="none"/><path d="M56 22L44 10M44 10h5M44 10v5" stroke="${css(colP(E.frente))}" stroke-width="2" fill="none"/></svg>
          <p class="que">Flechas: la diferencia ${esc(A)} − ${esc(B)} de ${esc(desde)} a ${esc(hasta)}. Hacia la derecha, gana terreno ${esc(A)}. Hacia la izquierda, ${esc(B)}. Largo: puntos de cambio (la más larga, 21 o más). Solo dos fuerzas, no bloques. Flechas solo en ${esc(unidad)} del nivel más fino a la vista, las de más votantes primero. Gira a favor de ${esc(A)} en ${miles(nA)} de ${miles(n.length)} ${unidad}${n === dentro && E.z !== "es" ? ` de ${esc(zona(E.z).nombre)}` : ""} con 300 votantes o más.</p></div>`;
      }
    } else cuerpo = `<p class="que">Sin datos para este dato a este nivel. Acércate para ver las secciones.</p>`;
  }
  // En escritorio la leyenda es una banda fija bajo el mapa (sin desplegable ni nada encima del mapa).
  // En el móvil sigue siendo un panel plegable que flota sobre el lienzo.
  box.innerHTML = innerWidth > 820
    ? `<div class="leyenda-cuerpo"><h3 class="leyenda-titulo">${esc(titulo)}</h3>${cuerpo}</div>`
    : `<details ${abierto ? "open" : ""}><summary><h3>${esc(titulo)}</h3></summary><div class="leyenda-cuerpo">${cuerpo}</div></details>`;
  box.querySelectorAll(".gan").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.v;
      E.solo = E.solo === id ? null : id;
      refrescarEscena({ animarColor: true });
      box.querySelector(`.gan[data-v="${id}"]`)?.focus({ preventScroll: true });
    };
  });
  box.querySelectorAll("[data-foco]").forEach(b => {
    b.onclick = () => { if (E.superponer === "foco" && E.foco === b.dataset.foco) { E.superponer = "tono"; } else { E.superponer = "foco"; E.foco = b.dataset.foco; } escribirURL(); refrescarEscena({ animarColor: true }); pintarTodo(); $(`[data-foco="${b.dataset.foco}"]`)?.focus({ preventScroll: true }); };
  });
  box.dataset.capa = E.capa;
  box.dataset.forma = innerWidth > 820 ? "banda" : "panel";
}

// ── punta (lo que hay bajo el puntero) ───────────────────────────────────────────────────────────────────────────────
let tPrecarga = 0;
function punta(u, x, y) {
  const p = $("#punta");
  const id = u?.id || null;
  if (id !== hov) {
    hov = id; marcas();
    // el puntero se para sobre un municipio: sus datos empiezan a bajar antes del clic
    clearTimeout(tPrecarga);
    const pp = id && provDe(id);
    if (pp && !cargada(pp)) tPrecarga = setTimeout(() => precargarProvincia(pp), 250);
  }
  if (!u) { p.hidden = true; return; }
  const z = zona(u.id), r = res(z, E.el), g = primeraFuerza(r);
  let linea = "";
  if (E.capa === "gana" && g) linea = `<span class="pv" style="--c:var(${FAMILIAS[g.id].token})"><i></i>${esc(nombreFam(g.id))}, ${pct(cuota(r, g.id))} (${pts(g.margen)} sobre ${esc(nombreFam(g.segundo) || "la segunda")})</span>`;
  else if (E.capa === "gana") linea = `<span class="pv">Sin primera fuerza identificable</span>`;
  else if (E.capa === "partido") linea = `<span class="pv" style="--c:var(${FAMILIAS[E.partido]?.token})"><i></i>${esc(nombreFam(E.partido))}: ${pct(cuota(r, E.partido))}, ${miles(r?.v[E.partido])} votos</span>`;
  else if (E.capa === "part") linea = `<span class="pv">Participación: ${pct(partic(r))}, ${miles(r?.vot)} de ${miles(r?.censo)}</span>`;
  else if (E.capa === "cambio") { const v = valorCapa(z); linea = `<span class="pv">${v == null ? "Sin comparación" : `${pts(v)} puntos desde ${esc(D.elecciones.find((e) => e.id === E.desde).corto)}`}</span>`; }
  else if (E.capa === "barrio") { const v = valorCapa(z); linea = `<span class="pv">${esc(VARIABLES[E.variable].n)}: ${v == null ? "sin dato" : VARIABLES[E.variable].fmt(v)}</span>`; 
    if (E.superponer) {
      const lider = primeraFuerza(r);
      linea += `<span class="pv">${lider ? `${esc(nombreFam(lider.id))}, ${pct(cuota(r, lider.id))} de los votos válidos` : "Sin primera fuerza identificable"}</span>`;
    }
  }
  const pocos = r && r.vot < 300 && z.nivel === "se" ? `<small>Pocos votantes (${miles(r.vot)})</small>` : "";
  p.innerHTML = `<b>${esc(z.nombre)}</b><small>${esc(contextoCorto(z))}</small>${linea}${pocos}`;
  p.hidden = false;
  const w = p.offsetWidth, h = p.offsetHeight, W = lienzo.clientWidth, H = lienzo.clientHeight;
  p.style.left = `${Math.min(x, W - w - 24)}px`; p.style.top = `${Math.min(y, H - h - 24)}px`;
}
export function contextoCorto(z) {
  if (z.nivel === "se") return `${zona(z.padre)?.nombre || ""}, ${zona(munDe(z.id))?.nombre || ""}`;
  if (z.nivel === "di") return zona(z.padre)?.nombre || "";
  if (z.nivel === "mu") return zona(z.padre)?.nombre || "";
  if (z.nivel === "pr") return zona(z.padre)?.nombre || "";
  return NOMBRE_NIVEL[z.nivel];
}

// ── ficha ──────────────────────────────────────────────────────────────────────────────────────────────────────────
let fichaPrevia = "";
function pintarTodo() {
  validar(); via(); segmentos(); chips(); migas(); escribirURL();
  const clave = `${E.z}|${E.cmp}`, mismaZona = clave === fichaPrevia;
  // Cambiar de partido, de capa o de elección no devuelve arriba: la ficha, la lámina abierta y la página se quedan
  // donde las tenía el lector (solo al cambiar de lugar la ficha empieza por arriba)
  const fichaEl = $(".ficha"), lam = $("#lamina"), yFicha = fichaEl?.scrollTop ?? 0, yLam = lam?.scrollTop ?? 0, yPag = scrollY, piezaAntes = pintarTodo.pieza;
  pintarFicha($("#ficha-dentro"), ctx(), !mismaZona);
  fichaPrevia = clave;
  // una mirada que no existe a este nivel (p. ej. «La cremallera», solo de sección, al subir al municipio):
  // se abre la lista de miradas de esta zona en vez de dejar el panel en blanco
  if (E.pieza && PIEZAS[E.pieza] && zona(E.z) && !piezasPara(zona(E.z)).includes(E.pieza)) { E.pieza = "analisis"; escribirURL(); }
  pintarPieza($("#lamina"), ctx());
  pintarTodo.pieza = E.pieza;
  const volver = () => {
    if (mismaZona && fichaEl && Math.abs(fichaEl.scrollTop - yFicha) > 1) fichaEl.scrollTop = yFicha;
    if (lam && piezaAntes === E.pieza && Math.abs(lam.scrollTop - yLam) > 1) lam.scrollTop = yLam;
    if (Math.abs(scrollY - yPag) > 1) scrollTo({ top: yPag, behavior: "instant" });
  };
  volver(); requestAnimationFrame(volver);
  $("#btn-analisis").setAttribute("aria-pressed", String(!!E.pieza));
  // Cualquier mirada abre el panel al lado del mapa en escritorio: el mapa nunca desaparece.
  $("#app").toggleAttribute("data-ancho", !!E.pieza && innerWidth > 820);
  $("#btn-analisis").querySelector("span").textContent = E.pieza ? (innerWidth <= 820 ? "Mapa" : "Volver al mapa") : "Análisis";
  $("#app").toggleAttribute("data-comparando", !!E.cmp && innerWidth > 820);
  document.title = `${zona(E.z)?.nombre || "España"}, explorador electoral`;
}
function ctx() {
  return {
    E, T, colP, abrir, valorCapa, comparables, contextoCorto, hojaA, imagen: () => abrirImagen(),
    alCambiar: (cambios, { mapa = true } = {}) => { Object.assign(E, cambios); validar(); if (mapa) refrescarEscena({ animarColor: true }); pintarTodo(); },
    resaltar: (ids) => { resaltePendiente = ids; M?.marcas({ resalte: ids ? new Set(ids) : null }); },
    acercar: () => M.ir(encuadreZona(E.z), 700),
    comparar: (id) => { E.cmp = id; if (id) { const pp = provDe(id); if (pp && !cargada(pp)) pedirProvincia(pp); } marcas(); pintarTodo(); if (id) D.cargas[provDe(id)]?.then(() => pintarTodo()); },
    cargarProvincia: (pp) => {
      if (!cargada(pp)) pedirProvincia(pp);
      // primero la provincia, y después sus secciones (que empiezan a cargarse al tenerla)
      return Promise.resolve(D.cargas[pp]).then(() => D.secCargas[pp] || Promise.resolve());
    },
    secsDe: (m) => (secPorMun[m] || []).map((f) => zona(f.id)),
    avisar,
  };
}

// ── buscador ───────────────────────────────────────────────────────────────────────────────────────────────────────
const inp = $("#buscar"), sug = $("#sugerencias");
let opciones = [], activa = -1;
// Direcciones: CartoCiudad (IGN y Ministerio de Transportes), el buscador oficial de portales. Solo se le envía lo que se
// escribe, y solo cuando parece una dirección (lleva número, coma o tipo de vía) o no hay ningún sitio con ese nombre.
const VIA = /^(c\/|cl\.?|calle|avda?\.?|avenida|plaza|pl\.?|paseo|pº|camino|carretera|ctra\.?|ronda|travesía|travesia|glorieta|rambla|vía|via|urbanización|urb\.?|carrer|rúa|rua|kalea|passeig|avinguda|plaça|placa)\s/i;
const pareceDireccion = (q, locales) => VIA.test(q) || /\d/.test(q) && /[a-záéíóúñ]{3}/i.test(q) || q.includes(",") || (!locales && q.length >= 5);
let tDir = 0, pedidoDir = 0, direcciones = [], buscandoDir = false;
function pintarSugerencias() {
  const q = inp.value.trim();
  if (!q) { sug.hidden = true; inp.setAttribute("aria-expanded", "false"); return; }
  const loc = buscar(q).slice(0, direcciones.length ? 6 : 9);
  opciones = [...loc, ...direcciones];
  const fila = (o, i) => o.dir
    ? `<li role="option" id="op${i}" aria-selected="false" class="dir"><b>${esc(o.t)}</b><small>${esc(o.sub)}</small><em>Dirección</em></li>`
    : `<li role="option" id="op${i}" aria-selected="false"><b>${esc(o.t)}</b><small>${esc(o.sub || "")}</small><em>${esc(o.tipo || NOMBRE_NIVEL[nivelDe(o.id)])}</em></li>`;
  const filas = opciones.map(fila);
  if (direcciones.length) filas.splice(loc.length, 0, `<li class="grupo" aria-hidden="true">Direcciones (CartoCiudad, IGN): te lleva a su sección</li>`);
  if (buscandoDir) filas.push(`<li class="vacio" role="option" aria-disabled="true">Buscando la dirección…</li>`);
  else if (!opciones.length) filas.push(`<li class="vacio" role="option" aria-disabled="true">Sin resultados. Revisa cómo se escribe, o prueba con un municipio, un barrio o una dirección con su número (por ejemplo, «Calle Mayor 5, Soria»).</li>`);
  sug.innerHTML = filas.join("");
  sug.hidden = false; inp.setAttribute("aria-expanded", "true");
  sug.querySelectorAll("li[id]").forEach((li) => (li.onpointerdown = (e) => { e.preventDefault(); elegir(Number(li.id.slice(2))); }));
}
inp.addEventListener("input", () => {
  activa = -1; direcciones = []; clearTimeout(tDir);
  const q = inp.value.trim();
  buscandoDir = q.length >= 4 && pareceDireccion(q, buscar(q).length > 0);
  pintarSugerencias();
  if (!buscandoDir) return;
  const n = ++pedidoDir;
  tDir = setTimeout(async () => {
    try {
      const r = await fetch(`https://www.cartociudad.es/geocoder/api/geocoder/candidates?limit=5&q=${encodeURIComponent(q)}`);
      const l = r.ok ? await r.json() : [];
      if (n !== pedidoDir) return;
      // las calles sin número llegan sin coordenadas (lat 0): se piden al elegirlas. Primero las de la provincia que se mira
      const pp = provDe(E.z);
      direcciones = (Array.isArray(l) ? l : []).filter((c) => c.countryCode === "011" && (c.lat || c.id))
        .map((c, i) => ({ dir: true, lat: c.lat || null, lng: c.lng || null, cid: c.id, tipo: c.type, via: c.tip_via, t: c.address || q,
          sub: [c.postalCode, c.muni !== c.poblacion ? c.poblacion : "", c.muni, c.province].filter(Boolean).join(", ") + (c.lat ? "" : ". Calle entera: añade el número para tu portal"),
          orden: (pp && c.provinceCode === pp ? 0 : 10) + i }))
        .sort((a, b) => a.orden - b.orden);
    } catch (e) { if (n !== pedidoDir) return; direcciones = []; }
    buscandoDir = false; pintarSugerencias();
  }, 320);
});
inp.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault(); if (!opciones.length) return;
    activa = (activa + (e.key === "ArrowDown" ? 1 : -1) + opciones.length) % opciones.length;
    sug.querySelectorAll("li[id]").forEach((li) => li.setAttribute("aria-selected", String(li.id === `op${activa}`)));
    inp.setAttribute("aria-activedescendant", `op${activa}`);
    sug.querySelector(`#op${activa}`)?.scrollIntoView({ block: "nearest" });
  }
  if (e.key === "Enter" && opciones.length) { e.preventDefault(); elegir(Math.max(0, activa)); }
  if (e.key === "Escape") { sug.hidden = true; inp.setAttribute("aria-expanded", "false"); if (!inp.value) inp.blur(); inp.value = ""; }
});
inp.addEventListener("blur", () => setTimeout(() => { sug.hidden = true; inp.setAttribute("aria-expanded", "false"); }, 150));
function elegir(i) {
  const o = opciones[i]; if (!o) return;
  sug.hidden = true; inp.value = ""; inp.blur(); inp.setAttribute("aria-expanded", "false"); direcciones = [];
  if (o.dir && o.lat) irAPunto(o.lat, o.lng, o.t); else if (o.dir) irACalle(o); else abrir(o.id);
}
addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== inp && !/input|select|textarea/i.test(document.activeElement?.tagName)) { e.preventDefault(); inp.focus(); }
  if (e.key === "Escape" && document.activeElement === document.body && E.z !== "es") subir();
});

// ── mi sección (la posición no sale del navegador) ──────────────────────────────────────────────────────────────────
/** Abre la sección donde cae un punto (tu ubicación o una dirección) y lo marca en el mapa. */
let puntoZona = null;
async function irAPunto(lat, lon, que, callado = false) {
  const [wx, wy] = lectorAMundo(lat, lon);
  const dentro = (f) => wx >= f.bb[0] && wx <= f.bb[2] && wy >= f.bb[1] && wy <= f.bb[3] && hitCtx.isPointInPath(f.path, wx, wy);
  // por la geometría municipal si ya está (más fina que la provincial, simplificada a 1 km), si no por la provincial
  let prov = D.geo.pr.find(dentro);
  if (!prov) { const m = D.geo.mu.find(dentro); if (m) prov = { id: "pr:" + m.id.slice(3, 5) }; }
  if (!prov) return callado ? null : avisar(que ? `${que} no está en ningún municipio del mapa` : "Tu ubicación no está en España", 4500);
  const pp = prov.id.slice(3);
  pedirProvincia(pp); await D.cargas[pp];
  const s = D.prov[pp].sec.find(dentro);
  if (!s) return callado ? null : avisar(que ? `No se encontró la sección de ${que}` : "No se encontró tu sección", 4500);
  puntoZona = s.id; M.marcas({ punto: [wx, wy] });
  await abrir(s.id);
  if (callado) return s;
  avisar(que ? `${que}: sección ${s.id.slice(10)} del distrito ${s.id.slice(8, 10)}` : `Estás en la sección ${s.id.slice(10)} del distrito ${s.id.slice(8, 10)}`, 4500);
}
/** Calle sin número: CartoCiudad da su trazado. Se abre la sección del punto medio y se dice cuántas cruza. */
async function irACalle(o) {
  avisar(`Buscando ${o.t}…`);
  try {
    const u = `https://www.cartociudad.es/geocoder/api/geocoder/find?q=${encodeURIComponent(o.t)}&type=${encodeURIComponent(o.tipo || "callejero")}&tip_via=${encodeURIComponent(o.via || "")}&id=${encodeURIComponent(o.cid)}`;
    const c = await (await fetch(u)).json();
    const pts = [...String(c.geom || "").matchAll(/(-?\d+\.\d+) (-?\d+\.\d+)/g)].map((m) => [Number(m[2]), Number(m[1])]);
    if (!c.lat && !pts.length) return avisar(`No se encontró dónde está ${o.t}. Prueba con el número del portal.`, 5000);
    const [lat, lon] = c.lat ? [c.lat, c.lng] : pts[Math.floor(pts.length / 2)];
    const s = await irAPunto(lat, lon, null, true);
    if (!s) return avisar(`${o.t} no está en ningún municipio del mapa`, 4500);
    // secciones que cruza la calle (por sus vértices y puntos intermedios)
    const P = D.prov[s.id.slice(3, 5)], vistas = new Set();
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1] || pts[i]];
      for (let k = 0; k < 4; k++) {
        const [wx, wy] = lectorAMundo(a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4);
        const sx = P.sec.find((f) => wx >= f.bb[0] && wx <= f.bb[2] && wy >= f.bb[1] && wy <= f.bb[3] && hitCtx.isPointInPath(f.path, wx, wy));
        if (sx) vistas.add(sx.id);
      }
    }
    const n = vistas.size;
    avisar(n > 1 ? `${o.t} pasa por ${n} secciones. Ves la del centro de la calle (la ${s.id.slice(10)}); añade el número para la de tu portal.`
      : `${o.t}: sección ${s.id.slice(10)} del distrito ${s.id.slice(8, 10)}`, 6500);
  } catch (e) { avisar("No se pudo consultar el callejero de CartoCiudad. Prueba de nuevo en un momento.", 5000); }
}
$("#ubicar").onclick = () => {
  if (!navigator.geolocation) return avisar("Este navegador no da la ubicación. Escribe tu calle y número en el buscador.", 5000);
  avisar("Buscando tu ubicación. No sale de tu navegador.");
  navigator.geolocation.getCurrentPosition((p) => irAPunto(p.coords.latitude, p.coords.longitude, null),
    (e) => avisar(e.code === 1 ? "Sin permiso para ver tu ubicación. Puedes darlo en el navegador o escribir tu calle y número en el buscador."
      : "No se pudo saber tu ubicación. Escribe tu calle y número en el buscador.", 6000), { maximumAge: 60000, timeout: 9000 });
};
const hitCtx = document.createElement("canvas").getContext("2d");

// ── avisos y anuncios ──────────────────────────────────────────────────────────────────────────────────────────────
let avisoT = 0;
let avisoDesde = 0;
function cerrarAviso() { if (performance.now() - avisoDesde > 400) { clearTimeout(avisoT); $("#aviso").hidden = true; } }
export function avisar(t, ms = 2200) { const a = $("#aviso"); a.textContent = t; a.hidden = false; avisoDesde = performance.now(); clearTimeout(avisoT); avisoT = setTimeout(() => (a.hidden = true), Math.max(ms, 1500 + t.length * 45)); }
function anunciar(t) { $("#vivo").textContent = t; }

// ── hoja deslizable (móvil) ─────────────────────────────────────────────────────────────────────────────────────────
const ficha = $("#ficha");
function hojaA(estado) { if (innerWidth > 820) { delete ficha.dataset.hoja; return; } if (estado === "peek" || !estado) delete ficha.dataset.hoja; else ficha.dataset.hoja = estado; ajustarTapa(); }
/** En el teléfono, cuánto tapa la ficha el mapa: «Mi sección» se coloca justo encima (la ficha cambia de alto según su estado). */
function ajustarTapa() {
  const mapa = $("#mapa"), raiz = document.documentElement; if (!mapa) return;
  if (innerWidth > 820) { raiz.style.removeProperty("--tapa"); return; }
  const tapa = Math.max(0, mapa.getBoundingClientRect().bottom - ficha.getBoundingClientRect().top);
  raiz.style.setProperty("--tapa", `${Math.round(tapa)}px`);
}
ficha.addEventListener("transitionend", ajustarTapa); addEventListener("resize", ajustarTapa);
new ResizeObserver(ajustarTapa).observe(ficha);
(() => {
  const asa = $("#asa"); let y0 = 0, t0 = 0, base = 0, h = 0, act = false;
  const pos = () => { const tr = getComputedStyle(ficha).transform; return tr === "none" ? 0 : new DOMMatrix(tr).m42; };
  asa.addEventListener("pointerdown", (e) => { act = true; asa.setPointerCapture(e.pointerId); y0 = e.clientY; t0 = performance.now(); base = pos(); h = ficha.offsetHeight; ficha.classList.add("arrastrando"); });
  asa.addEventListener("pointermove", (e) => { if (!act) return; const peek = 128; const y = clamp(base + e.clientY - y0, 0, h - peek); ficha.style.transform = `translateY(${y}px)`; ajustarTapa(); });
  const fin = (e) => {
    if (!act) return; act = false; ficha.classList.remove("arrastrando");
    const dy = e.clientY - y0, v = dy / Math.max(1, performance.now() - t0), y = base + dy; ficha.style.transform = "";
    if (Math.abs(dy) < 6) { hojaA(ficha.dataset.hoja === "llena" ? "media" : ficha.dataset.hoja === "media" ? "llena" : "media"); return; }
    const frac = y / h;
    if (v < -0.5) hojaA(frac < 0.5 ? "llena" : "media"); else if (v > 0.5) hojaA(frac > 0.4 ? "peek" : "media");
    else hojaA(frac < 0.25 ? "llena" : frac < 0.7 ? "media" : "peek");
  };
  asa.addEventListener("pointerup", fin); asa.addEventListener("pointercancel", fin);
})();

// ── tema ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const esOscuro = () => document.documentElement.dataset.tema ? document.documentElement.dataset.tema === "oscuro" : matchMedia("(prefers-color-scheme: dark)").matches;
function aplicarTema() { leerTokens(); M?.tokens(T); refrescarEscena({ forzar: true }); pintarFicha($("#ficha-dentro"), ctx(), false); $("#tema").setAttribute("aria-label", esOscuro() ? "Cambiar a modo claro" : "Cambiar a modo oscuro"); }
$("#tema").onclick = () => { const t = esOscuro() ? "claro" : "oscuro"; document.documentElement.dataset.tema = t; try { localStorage.setItem("juzgatu-tema", t); } catch (e) {} aplicarTema(); };
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!document.documentElement.dataset.tema) aplicarTema(); });
$("#btn-analisis").onclick = () => { E.pieza = E.pieza ? null : "analisis"; pintarTodo(); };
$(".marca").onclick = (e) => { e.preventDefault(); abrir("es"); };

// ── arranque ───────────────────────────────────────────────────────────────────────────────────────────────────────
async function iniciar() {
  leerURL(); leerTokens();
  $("#cargando").hidden = false;
  // si el enlace abre una provincia, municipio, distrito o sección, sus ficheros se piden ya, a la vez que el índice
  { const cod = (E.z || "").split(":")[1]; if (cod && !E.z.startsWith("ca:")) precargarProvincia(cod.slice(0, 2)); }
  await Promise.all([cargarIndice(), fetch("datos_extra/ipc_anual.json").then((r) => r.json()).then((d) => (D.ipc = d)).catch(() => {})]);
  $("#cargando").hidden = true;
  for (const f of D.geo.mu) (munPorProv[f.id.slice(3, 5)] ||= []).push(f);
  if (!zona(E.z)) { const pp = provDe(E.z); if (pp) { pedirProvincia(pp); await D.cargas[pp]?.catch(() => {}); } if (!zona(E.z)) E.z = "es"; }
  if (E.cmp && provDe(E.cmp)) { pedirProvincia(provDe(E.cmp)); await D.cargas[provDe(E.cmp)]?.catch(() => {}); }
  validar(); eleccionDisponible(false);
  M = crearMapa(lienzo, $("#mapa"), {
    senalar: punta,
    // clic en la zona ya abierta (pintada entera a este zoom): el mapa se acerca ahí para ver lo que tiene dentro
    elegir: (u, e) => { if (!u) return; const d = destinoClic(u.id); if (d && d !== E.z) abrir(d); else if (e?.offsetX != null) M.zoomEn(e.offsetX, e.offsetY, 2.2, 380); },
    escape: subir,
    vista: debounce(() => { refrescarEscena(); escala(); }, 60),
    pintado: () => escala(),
  });
  M.tokens(T);
  // los datos que llegan en pleno vuelo se leen al aterrizar (como mucho, 1,6 s de espera)
  D.alQuieto = () => new Promise((listo) => { const t0 = performance.now(); const mira = () => (M.enVuelo && performance.now() - t0 < 1600 ? requestAnimationFrame(mira) : listo()); mira(); });
  // las elecciones anteriores de los municipios llegan después, sin frenar el primer pintado
  setTimeout(() => cargarHistorico().then((ok) => { if (ok) { refrescarEscena({ forzar: true }); pintarTodo(); } }), 400);
  // Al cambiar el ancho del lienzo (panel de análisis, ventana) la cámara vuelve a encuadrar la zona abierta:
  // si no, el mapa se queda recortado como una foto estirada.
  let tAjuste = 0;
  new ResizeObserver(() => {
    clearTimeout(tAjuste);
    tAjuste = setTimeout(() => {
      if (!M || !lienzo.clientWidth) return;
      // si el usuario ha movido o acercado el mapa, un cambio de tamaño (leyenda, ventana) no lo devuelve al encuadre
      if (!M.enVuelo && !M.manual) M.ir(encuadreZona(E.z), 260);
      else M.repintar();
    }, 200);
  }).observe(lienzo);
  const es = zona("es").bb;
  M.limites({ min: M.encuadre(es, 0.1).s * 0.6, max: 2.5 });
  Object.assign(M.V, M.encuadre(es, 0.04, huecos()));
  refrescarEscena({ barrer: true, forzar: true });
  if (E.vista === "votantes") M.morph(1);
  if (E.z !== "es") { M.ir(encuadreZona(E.z, innerWidth <= 820 ? "peek" : undefined), 0); refrescarEscena({ forzar: true }); }
  pintarTodo();
  hojaA(null);
  // Los datos de sección llegan después de la primera pintura: se repinta lo que los use.
  addEventListener("juzgatu:secciones", (e) => {
    if (!M) return;
    const pp = e.detail;
    if (provDe(E.z) === pp || M.V.s > S_MUN) { refrescarEscena({ forzar: true }); if (provDe(E.z) === pp) pintarTodo(); }
  });
  // enlace pegado o cambiado a mano: si la zona es de una provincia aún sin cargar, primero se cargan sus datos
  addEventListener("hashchange", async () => {
    const antes = { ...E }; leerURL();
    if (!zona(E.z)) { const pp = provDe(E.z); if (pp) { $("#cargando").hidden = false; pedirProvincia(pp); await D.cargas[pp]?.catch(() => {}); $("#cargando").hidden = true; } }
    validar(); if (!zona(E.z)) E.z = antes.z;
    if (E.z !== antes.z) abrir(E.z); else if (JSON.stringify(antes) !== JSON.stringify(E)) { validar(); refrescarEscena({ animarColor: true }); pintarTodo(); }
  });
  addEventListener("resize", debounce(() => { pintarTodo(); leyenda(); segmentos(); }, 200));
  document.documentElement.dataset.listo = "1";
}
// ── imagen para compartir ──────────────────────────────────────────────────────────────────────────────────────────
/** La leyenda del mapa como datos (los mismos cortes, colores y cuentas que la de la web), para pintarla en la imagen. */
// el dato del barrio dicho en un titular («La renta y el voto en Sevilla», «según el paro»)
const TEMA = { renta_pp: "la renta", edad_media: "la edad media", pct_65_c26: "los mayores de 65 años", pct_ext: "la población extranjera",
  pct_nac_fuera: "los nacidos fuera de España", pct_jov: "los jóvenes", pct_pensionistas: "los pensionistas", pct_sup: "los estudios superiores",
  pct_paro: "el paro", pct_ocupados: "los ocupados", pct_ocu_alta: "los directivos y profesionales", pct_propia: "el trabajo por cuenta propia",
  gini: "la desigualdad de la renta", renta_pp_var: "el cambio de la renta", renta_pp_var_real: "el cambio de la renta", pct_unipersonal: "los hogares de una persona" };
const temaDe = (id) => TEMA[id] || (VARIABLES[id]?.n || "").toLowerCase();
/** Leyenda de las superposiciones: una fila por tramo del dato, con la barra del voto sumado en sus zonas y quién
 *  saca más. Las dos cosas a la vez, sin mezclarlas en un solo color. Tocar una fila deja a la vista solo ese tramo. */
function filasVotoTramo(U, rangoDe, v) {
  const VT = votoPorTramo(U), f = E.superponer === "foco" ? focoDe() : null;
  const top = (() => { const s = {}; for (const t of VT) for (const id of t.orden.slice(0, 4)) s[id] = (s[id] || 0) + t.v[id]; return Object.keys(s).sort((a, b) => s[b] - s[a]).slice(0, 5); })();
  const muestra = (i) => E.superponer === "tono" ? tono(T.gris, INT_DATO[i]) : PAL[i];
  const filas = VT.map((t, i) => {
    if (!t.val) return "";
    const partes = top.map((id) => ({ id, p: 100 * (t.v[id] || 0) / t.val })), resto = Math.max(0, 100 - partes.reduce((a, b) => a + b.p, 0)), g = t.orden[0];
    return `<li><button type="button" data-foco="${i}" aria-pressed="${f === i}" title="${esc(`Zonas con ${v.n.toLowerCase()} ${rangoDe(i)}: ${miles(t.n)} zonas`)}">
      <span class="vt-et"><i style="background:${css(muestra(i))}"></i>${esc(rangoDe(i))}</span>
      <span class="vt-barra">${partes.map((q) => `<i style="width:${q.p.toFixed(2)}%;background:${css(colP(q.id))}"></i>`).join("")}<i style="width:${resto.toFixed(2)}%" class="vt-resto"></i></span>
      <span class="vt-gana" style="--c:${css(colP(g))}"><i></i>${esc(nombreFam(g))} <b>${pctEnt(100 * t.v[g] / t.val)}</b></span></button></li>`;
  }).join("");
  const clave = `<p class="vt-clave">${top.map((id) => `<span><i style="background:${css(colP(id))}"></i>${esc(nombreFam(id))}</span>`).join("")}</p>`;
  return `<div class="voto-tramo"><p class="vt-tit">Cómo votan las zonas según ${esc(temaDe(E.variable))}</p>${clave}<ol>${filas}</ol>
    <p class="que">Votos válidos sumados de las zonas de ${esc(nombreMapa(zona(E.z)?.nombre || "") || "España")} en cada tramo de ${esc(v.n.toLowerCase())}. Son zonas, no personas: no dice cómo vota cada grupo. Toca un tramo para verlo en el mapa.</p></div>`;
}
/** El voto sumado en las zonas de cada tramo del dato del barrio: lo que votaron, en conjunto, las zonas con menos
 *  renta, con más extranjeros… (son zonas, no personas). Devuelve, por tramo, los votos de cada fuerza y los válidos. */
function votoPorTramo(U) {
  const T5 = Array.from({ length: K.length + 1 }, () => ({ v: {}, val: 0, n: 0 }));
  for (const u of U) {
    const zz = zona(u.id), vv = valorCapa(zz), r = res(zz, E.el); if (vv == null || !r?.val) continue;
    const t = T5[tramo(vv)]; t.val += r.val; t.n++;
    for (const [id, n] of Object.entries(r.v)) t.v[id] = (t.v[id] || 0) + n;
  }
  return T5.map((t) => ({ ...t, orden: Object.keys(t.v).filter((id) => t.v[id] > 0).sort((a, b) => t.v[b] - t.v[a]) }));
}
/** Para los datos del barrio: cuántas zonas de cada tramo gana cada fuerza (lo que cuentan las superposiciones). */
function ganaPorTramo(U) {
  const cnt = {}, tot = Array(K.length + 1).fill(0);
  for (const u of U) { const zz = zona(u.id), vv = valorCapa(zz), g = primeraFuerza(res(zz, E.el)); if (vv == null || !g) continue; const i = tramo(vv); (cnt[g.id] ||= Array(K.length + 1).fill(0))[i]++; tot[i]++; }
  return { cnt, tot };
}
function leyendaImagen() {
  const U = (escenaAct?.trozos || []).filter((u) => !u.fuera), els = D.elecciones.find((e) => e.id === E.el);
  const unidad = (() => { const n = new Set(U.map((u) => u.nivel)); return n.size === 1 ? { pr: "provincias", mu: "municipios", di: "distritos", se: "secciones" }[[...n][0]] || "zonas" : "zonas"; })();
  const votantes = E.vista === "votantes" ? ` Cada círculo es ${unidad === "secciones" ? "una sección" : unidad === "municipios" ? "un municipio" : unidad === "provincias" ? "una provincia" : "una zona"} y su área, sus votantes.` : "";
  if (E.capa === "gana") {
    const cuenta = {};
    for (const u of U) { const g = primeraFuerza(res(zona(u.id), E.el)); if (g) cuenta[g.id] = (cuenta[g.id] || 0) + 1; }
    const orden = Object.entries(cuenta).sort((a, b) => b[1] - a[1]), top = orden.slice(0, 4).map(([p]) => p);
    const donde = E.z === "es" ? "" : ` de ${nombreMapa(zona(nivelDe(E.z) === "se" || nivelDe(E.z) === "di" ? munDe(E.z) : E.z)?.nombre || "")}`;
    return { tipo: "gana", titulo: `Más votada en cada una de las ${miles(U.length)} ${unidad}${donde}`,
      filas: orden.map(([p, n]) => ({ nombre: nombreFam(p), color: css(colP(p)), n: miles(n), pasos: INT_GANA.map((t) => css(tono(colP(p), t))) })),
      unidad, pasosEt: ["< 30 %", "30 a 40", "40 a 50", "≥ 50 %"], plano: E.intensidad === "plano",
      notaInt: `Arriba, el porcentaje de la más votada: cuanto más ${T.oscuro ? "claro" : "intenso"}, más alto.`,
      rampa: E.intensidad === "plano" ? null : { titulo: "Su %", pasos: ["< 30", "30 a 40", "40 a 50", "50 o más"].map((et, i) => ({ et, colores: top.map((p) => css(tono(colP(p), INT_GANA[i]))) })) },
      nota: `Más intenso cuanto mayor es el porcentaje de la más votada.${votantes}` };
  }
  const v = VARIABLES[E.variable], base = ambitoCortes?.base.nombre || "España";
  const fmt = E.capa === "barrio" ? (v.fmtCorto || v.fmt) : E.capa === "cambio" ? pts : (x) => pctEnt(x);
  // «13 a 17 mil €» en vez de «13 mil € a < 17 mil €»: la unidad, una vez
  const rangoDe = (i) => {
    if (i === 0) return `< ${fmt(K[0])}`; if (i === K.length) return `≥ ${fmt(K[i - 1])}`;
    const a = fmt(K[i - 1]), b = fmt(K[i]), u = b.match(/(\s(?:mil\s)?\S+)$/)?.[1];
    return u && a.endsWith(u) && /\d/.test(a.slice(0, -u.length)) ? `${a.slice(0, -u.length)} a ${b}` : `${a} a ${b}`;
  };
  const titulo = { partido: `${nombreFam(E.partido)}, % de los votos válidos`, part: "Participación, % del censo", cambio: `${E.partido === "PART" ? "Participación" : nombreFam(E.partido)}, puntos de cambio desde ${D.elecciones.find((e) => e.id === E.desde)?.corto}`, barrio: `${v.n} (${v.anio})` }[E.capa];
  const notaTramos = E.capa === "cambio" ? "Tramos fijos." : `Tramos de cinco partes iguales de las zonas de ${base}.`;
  if (E.capa === "barrio" && combina()) {
    const cnt = {}, tot = Array(K.length + 1).fill(0);
    for (const u of U) { const zz = zona(u.id), vv = valorCapa(zz), g = primeraFuerza(res(zz, E.el)); if (vv == null || !g) continue; const i = tramo(vv); (cnt[g.id] ||= Array(K.length + 1).fill(0))[i]++; tot[i]++; }
    const ids = Object.keys(cnt).sort((a, b) => cnt[b].reduce((x, y) => x + y, 0) - cnt[a].reduce((x, y) => x + y, 0)).slice(0, 5);
    if (E.superponer === "tono") return { tipo: "gana", rangos: PAL.map((_, i) => rangoDe(i)), titulo: `Color: quién gana en cada zona. Intensidad: ${temaDe(E.variable)}`,
      filas: ids.map((id) => ({ nombre: nombreFam(id), color: css(colP(id)), n: miles(cnt[id].reduce((a, b) => a + b, 0)) })),
      rampa: { titulo: "Tramo", pasos: PAL.map((_, i) => ({ et: rangoDe(i), colores: ids.slice(0, 3).map((id) => css(tono(colP(id), INT_DATO[i]))) })) },
      nota: `Cifras: zonas que gana cada fuerza. ${notaTramos}${votantes}` };
    if (E.superponer === "matriz-antigua") return { tipo: "matriz", rangos: PAL.map((_, i) => rangoDe(i)), titulo: `Quién gana según ${v.n.toLowerCase()} (${v.anio})`, columnas: PAL.map((_, i) => rangoDe(i)),
      filas: ids.map((id) => ({ nombre: nombreFam(id), color: css(colP(id)), celdas: PAL.map((_, i) => { const c = tono(colP(id), INT_DATO[i]); return { color: css(c), t: `${tot[i] ? Math.round(100 * cnt[id][i] / tot[i]) : 0} %`, claro: !T.oscuro && oklab(c)[0] < 0.62 }; }) })),
      nota: `Color: quién gana. Intensidad: el tramo, de menos (pálido) a más (vivo). Cifras: % de las zonas de cada tramo que gana esa fuerza. ${notaTramos}${votantes}` };
    const f = focoDe();
    return { tipo: "tramos", rangos: PAL.map((_, i) => rangoDe(i)), titulo: `${v.n} (${v.anio}): solo ${rangoDe(f)}, con el color de quien gana`, foco: f, tramos: PAL.map((c, i) => ({ color: css(c), et: rangoDe(i) })),
      ganan: ids.filter((id) => cnt[id][f]).sort((a, b) => cnt[b][f] - cnt[a][f]).map((id) => ({ nombre: nombreFam(id), color: css(colP(id)), n: miles(cnt[id][f]) })),
      nota: `Zonas de ese tramo que gana cada fuerza. ${notaTramos}${votantes}` };
  }
  const simbolos = E.capa === "barrio" && E.superponer === "1" ? (() => {
    const { cnt } = ganaPorTramo(U);
    return Object.keys(cnt).sort((a, b) => cnt[b].reduce((x, y) => x + y, 0) - cnt[a].reduce((x, y) => x + y, 0)).slice(0, 5)
      .map((id) => ({ nombre: nombreFam(id), color: css(colP(id)), forma: formaVoto(id) }));
  })() : null;
  return { tipo: "tramos", titulo, tramos: PAL.map((c, i) => ({ color: css(c), et: rangoDe(i) })), simbolos, rangos: PAL.map((_, i) => rangoDe(i)),
    nota: `${notaTramos}${E.capa === "barrio" && E.superponer === "1" ? " Los símbolos marcan la primera fuerza." : ""}${votantes}` };
}
/** Todo lo que lleva la imagen: título, contexto, frase del ganador, cifras, barras, leyenda y fuentes. */
function datosImagen() {
  const z = zona(E.z), r = res(z, E.el), el = D.elecciones.find((e) => e.id === E.el), v = VARIABLES[E.variable];
  const mun = z.nivel === "se" || z.nivel === "di" ? zona(munDe(z.id)) : null;
  const titulo = z.nivel === "se" ? `Sección ${z.cod.slice(7)} del distrito ${z.cod.slice(5, 7)}` : z.nivel === "pr" ? `Provincia de ${nombreMapa(z.nombre)}` : nombreMapa(z.nombre);
  const contexto = z.nivel === "se" ? [mun?.nombre, z.barrioOf ? `barrio ${z.barrioOf}` : ""].filter(Boolean).join(", ")
    : z.nivel === "di" ? mun?.nombre : z.nivel === "mu" ? `Provincia de ${zona(z.padre)?.nombre || ""}` : z.nivel === "pr" ? zona(z.padre)?.nombre : z.nivel === "ca" ? "España" : "";
  const L = leyendaImagen();
  const g = ganador(r), fraseEl = $("#ficha-dentro .gana span");
  const partidos = r ? Object.entries(r.v).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => ({ nombre: nombreFam(id), color: css(colP(id)), pct: cuota(r, id), pctT: pct(cuota(r, id)) })) : [];
  const fuente = [`Resultados: Ministerio del Interior${el?.provisional ? " (escrutinio provisional, sin voto exterior)" : ""}`,
    E.capa === "barrio" ? `${v.n}: ${v.fuente}, INE (${v.anio})` : "", "Límites: INE e IGN", "Elaboración: JuzgaTú"].filter(Boolean).join(". ") + ".";
  // titular de periódico: el hallazgo, no el nombre del sitio («El PP gana en Albacete con el 43,1 %»), y una entradilla
  const frase = fraseEl?.textContent || "", lugar = z.nivel === "es" ? "España" : z.nivel === "se" ? `la sección ${z.cod.slice(7)} del distrito ${z.cod.slice(5, 7)}${mun ? ` de ${nombreMapa(mun.nombre)}` : ""}`
    : z.nivel === "pr" ? `la provincia de ${nombreMapa(z.nombre)}` : z.nivel === "di" ? `el distrito ${nombreMapa(z.nombre)}${mun && !z.nombre.includes(mun.nombre) ? ` de ${nombreMapa(mun.nombre)}` : ""}` : nombreMapa(z.nombre);
  let titular = "", entradilla = "";
  if (g && !/^Empate/.test(frase)) {
    titular = `${cap(artFam(g.id))} gana en ${lugar} con el ${pct(cuota(r, g.id))} de los votos`;
    const d = frase.match(/\(([+−-])([\d.,]+) puntos frente a ([^)]+)\)/), otra = frase.match(/En [^.]+ ganó [^.]+/);
    const seg = partidos[1];
    entradilla = [d ? `${d[1] === "+" ? "Sube" : "Baja"} ${d[2]} puntos frente a ${d[3]}` : "", otra ? otra[0] : "",
      seg ? `Le sigue ${artFam(Object.entries(r.v).sort((a, b) => b[1] - a[1])[1][0])}, con el ${seg.pctT}` : ""].filter(Boolean).join(". ") + ".";
  } else titular = frase.replace(/\.$/, "");
  // el titular cuenta lo que pinta el mapa: con un dato del barrio o un partido, ese dato (y su cruce con el voto)
  const U = (escenaAct?.trozos || []).filter((u) => !u.fuera), donde = z.nivel === "es" ? "España" : lugar;
  const rg = L?.rangos;
  if (E.capa === "barrio" && rg) {
    titular = `${cap(temaDe(E.variable))} y el voto en ${donde}`;
    const { cnt, tot } = ganaPorTramo(U), ult = rg.length - 1;
    const lider = (i) => { const ids = Object.keys(cnt).filter((id) => cnt[id][i]); if (!ids.length || !tot[i]) return null; const id = ids.sort((a, b) => cnt[b][i] - cnt[a][i])[0]; return { id, p: Math.round(100 * cnt[id][i] / tot[i]) }; };
    if (E.superponer === "foco") {
      const f = clamp(+E.foco || 0, 0, ult), a = lider(f);
      entradilla = a ? `En las zonas con ${rg[f]} gana ${artFam(a.id)} en el ${a.p} % (${miles(cnt[a.id][f])} de ${miles(tot[f])}). Son zonas, no personas.` : "";
    } else if (E.superponer) {
      // el voto sumado de las zonas del tramo más alto y del más bajo (más claro que contar quién gana cada zona)
      const VT = votoPorTramo(U), alto = VT[ult], bajo = VT[0], pc = (t, id) => pctEnt(100 * (t.v[id] || 0) / t.val);
      if (alto?.val && bajo?.val) {
        const ga = alto.orden[0], gb = bajo.orden[0];
        entradilla = ga === gb
          ? `${cap(artFam(ga))} saca el ${pc(alto, ga)} en las zonas del tramo más alto (${rg[ult]}) y el ${pc(bajo, gb)} en las del más bajo (${rg[0]}). Son zonas, no personas.`
          : `En las zonas del tramo más alto (${rg[ult]}) saca más ${artFam(ga)}, con el ${pc(alto, ga)} de los votos; en las del más bajo (${rg[0]}), ${artFam(gb)}, con el ${pc(bajo, gb)}. Son zonas, no personas.`;
      }
    } else if (false) {
      const a = lider(ult), b = lider(0);
      entradilla = a && b ? `En las zonas del tramo más alto (${rg[ult]}) gana ${artFam(a.id)} en el ${a.p} %; en las del más bajo (${rg[0]}), ${a.id === b.id ? "también " : ""}${artFam(b.id)}, en el ${b.p} %. Son zonas, no personas.` : "";
    } else {
      titular = `${v.n} en ${donde}`;
      entradilla = `Una de cada cinco zonas está en ${rg[0]} y otra en ${rg[ult]}.`;
    }
  } else if (E.capa === "partido" && r && rg) {
    titular = `${cap(artFam(E.partido))} saca el ${pct(cuota(r, E.partido))} de los votos en ${donde}`;
    entradilla = `Por zonas, una de cada cinco está en ${rg[0]} y otra en ${rg.at(-1)}.`;
  } else if (E.capa === "part" && r && rg) {
    titular = `Participación del ${pct(partic(r))} en ${donde}`;
    entradilla = `Por zonas, una de cada cinco está en ${rg[0]} y otra en ${rg.at(-1)}.`;
  } else if (E.capa === "cambio" && r) {
    const rd = res(z, E.desde), ed = D.elecciones.find((e) => e.id === E.desde)?.corto || "";
    const dv = rd ? (E.partido === "PART" ? partic(r) - partic(rd) : cuota(r, E.partido) - cuota(rd, E.partido)) : null;
    if (dv != null && isFinite(dv)) {
      const quien = E.partido === "PART" ? "La participación" : cap(artFam(E.partido)), n = pts(Math.abs(dv)).replace(/^[+−]/, "");
      titular = Math.abs(dv) < 0.05 ? `${quien} queda igual en ${donde} desde ${ed}` : `${quien} ${dv > 0 ? "sube" : "baja"} ${n} puntos en ${donde} desde ${ed}`;
    }
  }
  // con superposición, el resultado de la imagen es el voto de cada tramo (lo mismo que la leyenda del mapa)
  let tramosVoto = null;
  if (E.capa === "barrio" && E.superponer && rg) {
    const VT = votoPorTramo(U), top = (() => { const s = {}; for (const t of VT) for (const id of t.orden.slice(0, 4)) s[id] = (s[id] || 0) + t.v[id]; return Object.keys(s).sort((a, b) => s[b] - s[a]).slice(0, 5); })();
    const vv = VARIABLES[E.variable];
    tramosVoto = { dato: `${vv.n} (${vv.anio})`, modo: E.superponer, simbolos: L?.simbolos || null, nota: (L?.nota || "").replace(/^Cifras: zonas que gana cada fuerza\. |^Zonas de ese tramo que gana cada fuerza\. |Los símbolos marcan la primera fuerza\.?/g, "").trim(),
      sub: E.superponer === "tono" ? `Color: quién gana cada zona, más ${T.oscuro ? "claro" : "intenso"} cuanto más alto el tramo. Barras: voto sumado de las zonas de cada tramo.`
        : E.superponer === "foco" ? `En el mapa, solo las zonas de ${rg[focoDe()]}, con el color de quien gana. Barras: voto sumado de las zonas de cada tramo.`
        : E.superponer === "1" ? "Color: el tramo de cada zona. Símbolo: quién gana. Barras: voto sumado de las zonas de cada tramo."
        : "Color: el tramo de cada zona. Barras: voto sumado de las zonas de cada tramo.",
      titulo: `Cómo votan las zonas según ${temaDe(E.variable)}`, claves: top.map((id) => ({ nombre: nombreFam(id), color: css(colP(id)) })),
      filas: VT.map((t, i) => t.val ? { et: rg[i], muestra: css(E.superponer === "tono" ? tono(T.gris, INT_DATO[i]) : PAL[i]), muestras: E.superponer === "tono" && L?.rampa ? L.rampa.pasos[i].colores : [css(PAL[i])], foco: E.superponer === "foco" && focoDe() === i,
        partes: top.map((id) => ({ color: css(colP(id)), p: 100 * (t.v[id] || 0) / t.val })), lider: { nombre: nombreFam(t.orden[0]), color: css(colP(t.orden[0])), pct: pctEnt(100 * t.v[t.orden[0]] / t.val) } } : null).filter(Boolean) };
  }
  const sitio = [titulo, contexto].filter(Boolean).join(", ");
  return { tramosVoto, titular, entradilla, sitio, titulo, contexto, antetitulo: `${/^elecciones/i.test(el?.largo || "") ? el.largo : `Elecciones generales, ${el?.largo || el?.corto || ""}`}${el?.provisional ? ", provisional" : ""}`,
    quePinta: L?.titulo || "", leyenda: L, frase: fraseEl?.textContent || "", fraseColor: g ? css(colP(g.id)) : css(T.gris),
    cifras: r ? [[miles(r.censo), "en el censo electoral"], [miles(r.vot), "votantes"], [pct(partic(r)), "participación"]] : [],
    partidos, barrasTitulo: "% de los votos válidos", fuente };
}
let imagenDlg = null;
async function abrirImagen() {
  if (!imagenDlg) {
    imagenDlg = html(`<dialog class="dlg-imagen" aria-labelledby="dlg-imagen-t"><div class="dlg-cab"><h2 id="dlg-imagen-t">Imagen para compartir</h2><button type="button" class="dlg-cerrar" aria-label="Cerrar">×</button></div>
      <div class="alternar" role="group" aria-label="Formato">${Object.entries(FORMATOS).map(([k, f]) => `<button type="button" data-formato="${k}" aria-pressed="${k === "horizontal"}">${f.nombre} <small>${f.uso}</small></button>`).join("")}</div>
      <label class="dlg-op"><input type="checkbox" data-op="nombres" checked> Nombres en el mapa</label>
      <div class="dlg-vista"><p class="que">Preparando la imagen…</p></div>
      <div class="dlg-acc"><button type="button" class="btn" data-acc="descargar" disabled>Descargar PNG</button><button type="button" class="btn" data-acc="compartir" hidden disabled>Compartir</button></div>
      <p class="nota">El mapa de la zona abierta, con lo que ahora pinta el mapa, su leyenda y las fuentes.</p></dialog>`);
    document.body.append(imagenDlg);
    imagenDlg.querySelector(".dlg-cerrar").onclick = () => imagenDlg.close();
    // sin nombres: solo el mapa y sus colores (el titular y la leyenda siguen diciendo qué es)
    imagenDlg.querySelector('[data-op="nombres"]').onchange = () => generar(imagenDlg.querySelector('[data-formato][aria-pressed="true"]')?.dataset.formato || "horizontal");
    imagenDlg.addEventListener("click", (e) => { if (e.target === imagenDlg) imagenDlg.close(); });
    imagenDlg.querySelectorAll("[data-formato]").forEach((b) => (b.onclick = () => { imagenDlg.querySelectorAll("[data-formato]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); generar(b.dataset.formato); }));
  }
  let actual = null, turno = 0;
  const vista = imagenDlg.querySelector(".dlg-vista"), bDesc = imagenDlg.querySelector('[data-acc="descargar"]'), bComp = imagenDlg.querySelector('[data-acc="compartir"]');
  const nombre = () => `juzgatu-${normalSlug(zona(E.z)?.nombre || E.z)}-${E.capa}-${E.el}.png`;
  async function generar(formato) {
    const mio = ++turno; bDesc.disabled = bComp.disabled = true; vista.innerHTML = `<p class="que">Preparando la imagen…</p>`;
    try {
      const rec = recorteImagen(E.z), d = datosImagen(), col = { papel: css(T.papel), tinta: css(T.tinta), tinta2: css(T.tinta2), linea: css(T.linea), suave: css(T.suave), acento: css(T.sepiaTexto || T.sepia || T.tinta2), sombra: T.oscuro ? "rgba(0,0,0,0.55)" : "rgba(21,23,27,0.16)" };
      const cv = await componer(formato, d, col, (w, h) => M.exportar({ w, h, bb: rec.bb, margen: 0.04, recorte: rec.paths, nombres: imagenDlg.querySelector('[data-op="nombres"]')?.checked !== false }));
      const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
      if (mio !== turno) return;
      actual = blob; const url = URL.createObjectURL(blob);
      vista.innerHTML = ""; const img = new Image(); img.alt = `${d.titulo}: ${d.quePinta}`; img.src = url; vista.append(img);
      bDesc.disabled = false;
      const f = new File([blob], nombre(), { type: "image/png" });
      bComp.hidden = !(navigator.canShare && navigator.canShare({ files: [f] })); bComp.disabled = false;
      bDesc.onclick = () => { const a = document.createElement("a"); a.href = url; a.download = nombre(); a.click(); };
      bComp.onclick = () => navigator.share({ files: [f], title: d.titulo, text: `${d.titulo}: ${d.quePinta}. juzgatu.com` }).catch(() => {});
    } catch (e) { console.error(e); if (mio === turno) vista.innerHTML = `<p class="que">No se pudo preparar la imagen.</p>`; }
  }
  imagenDlg.showModal();
  generar(imagenDlg.querySelector('[data-formato][aria-pressed="true"]')?.dataset.formato || "horizontal");
}
const normalSlug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function escala() {
  if (!M) return;
  const metros = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000].find((m) => m * M.V.s >= 60) || 200000;
  $("#escala-barra").style.width = `${metros * M.V.s}px`;
  $("#escala-txt").textContent = metros >= 1000 ? `${metros / 1000} km` : `${metros} m`;
  // el botón de los números de portal solo aparece muy de cerca y con los nombres de las calles puestos
  const verPortales = M.nombresCalle() && M.cercaParaPortales; if ($("#portales").hidden === verPortales) $("#portales").hidden = !verPortales;
}
$("#nombres").onclick = () => {
  E.nombres = E.nombres === "no" ? null : "no";
  $("#nombres").setAttribute("aria-pressed", String(E.nombres !== "no"));
  try { localStorage.setItem("juzgatu-nombres", E.nombres || ""); } catch (e) {}
  escribirURL(); refrescarEscena({ forzar: true }); pintarTodo();
};
$("#calles").onclick = () => { const on = !M.callejero(); M.callejero(on); $("#calles").setAttribute("aria-pressed", String(on)); try { localStorage.setItem("juzgatu-calles", on ? "1" : "0"); } catch (e) {} };
$("#nomcalles").onclick = () => {
  const on = !M.nombresCalle(); M.nombresCalle(on); $("#nomcalles").setAttribute("aria-pressed", String(on));
  try { localStorage.setItem("juzgatu-nomcalles", on ? "1" : "0"); } catch (e) {}
  if (on && !M.cercaParaCalles) avisar("Los nombres de las calles salen al acercarte, con la escala en 200 m o menos.", 3500);
};
$("#portales").onclick = () => {
  const on = !M.portales(); M.portales(on); $("#portales").setAttribute("aria-pressed", String(on));
  try { localStorage.setItem("juzgatu-portales", on ? "1" : "0"); } catch (e) {}
};
try { if (localStorage.getItem("juzgatu-portales") === "1") { M.portales(true); $("#portales").setAttribute("aria-pressed", "true"); } } catch (e) {}
try { if (localStorage.getItem("juzgatu-nomcalles") === "0") { M.nombresCalle(false); $("#nomcalles").setAttribute("aria-pressed", "false"); } } catch (e) {}
try { if (localStorage.getItem("juzgatu-calles") === "0") { M.callejero(false); $("#calles").setAttribute("aria-pressed", "false"); } } catch (e) {}
// en el teléfono, acercar hacia el centro de lo que se ve (la ficha tapa la parte de abajo)
const centroVisible = () => { const h = huecos(), L = $("#lienzo").getBoundingClientRect(); return (h.arriba + L.height - h.abajo) / 2; };
$("#mas").onclick = () => M.mas(centroVisible()); $("#menos").onclick = () => M.menos(centroVisible()); $("#encuadre").onclick = () => M.ir(encuadreZona(E.z), 600);

iniciar().catch((e) => { console.error(e); $("#ficha-dentro").innerHTML = `<p class="aviso">No se pudo cargar el explorador (${esc(e.message)}). Ábrelo con un servidor local.</p>`; $("#cargando").hidden = true; });
