// Modelo de datos del explorador. Todo lo que sabe de los ficheros de `datos/` está en las funciones `adaptar…`:
// si el contrato cambia, solo se tocan ellas. El resto de la aplicación ve un modelo estable:
//
//   zona  = { id, nivel: es|ca|pr|mu|di|se, cod, nombre, padre, hijos[], pob, r: {el: resultado}, demo, pctl, calidad }
//   resultado = { censo, vot, val, bl, nu, v: {familia: votos} }   (val = votos a candidaturas + en blanco, como Interior)
//
// Ids: «es», «ca:CC», «pr:PP», «mu:PPMMM», «di:PPMMMDD», «se:PPMMMDDSSS» (códigos del INE).

import { decodificar, proyeccion, lectorAMundo } from "./topo.js";
import { normal } from "./util.js";

export const NIVELES = ["es", "ca", "pr", "mu", "di", "se"];
export const NOMBRE_NIVEL = { es: "España", ca: "Comunidad autónoma", pr: "Provincia", mu: "Municipio", di: "Distrito", se: "Sección censal" };
export const nivelDe = (id) => id.slice(0, 2);
export const codDe = (id) => (id === "es" ? "" : id.slice(3));

// Familias de candidaturas (armonizadas en datos/apartados/elecciones_29n/scripts/familias.py). El nombre que se enseña sale
// del índice si lo trae; aquí solo el token de color y el artículo para las frases.
export const FAMILIAS = {
  PP: { nombre: "PP", token: "--pp", art: "el PP" },
  PSOE: { nombre: "PSOE", token: "--psoe", art: "el PSOE" },
  VOX: { nombre: "Vox", token: "--vox", art: "Vox" },
  CS: { nombre: "Ciudadanos", token: "--cs", art: "Ciudadanos" },
  PODEMOS_SUMAR: { nombre: "Podemos-IU-Sumar", token: "--sumar", art: "Podemos-IU-Sumar" },
  // En el 29-N no hay Sumar: la coalición se presenta como Frente Amplio y Podemos va en lista propia.
  FRENTE_AMPLIO: { nombre: "Frente Amplio", token: "--frente", art: "el Frente Amplio" },
  PODEMOS: { nombre: "Podemos", token: "--podemos", art: "Podemos" },
  ERC: { nombre: "ERC", token: "--erc", art: "ERC" },
  JUNTS_CIU: { nombre: "Junts-CiU", token: "--junts", art: "Junts-CiU" },
  PNV: { nombre: "PNV", token: "--pnv", art: "el PNV" },
  BILDU: { nombre: "EH Bildu", token: "--bildu", art: "EH Bildu" },
  BNG: { nombre: "BNG", token: "--bng", art: "el BNG" },
  CC: { nombre: "Coalición Canaria", token: "--cc", art: "Coalición Canaria" },
  UPN: { nombre: "UPN", token: "--upn", art: "UPN" },
  OTROS: { nombre: "Otras", token: "--otros-partidos", art: "otras candidaturas" },
};

export const D = {
  Z: new Map(),
  elecciones: [],          // [{id, corto, largo, fecha, provisional, nivel: 'se'|'di'|'mu'}]
  geo: { ca: [], pr: [], mu: [] },
  prov: {},                // pp → { sec:[], mu:[], di:[], cargada, secListo }
  cargas: {},
  secCargas: {},
  meta: {},                // fuentes, años, universos (lo que traiga el índice)
  vars: {},                // variables del barrio disponibles
  busqueda: [],            // [{id, t, n, sub}]
  barriosIgn: {},
  barriosOf: {},           // cmun → rótulos de barrios oficiales (ayuntamientos, Eustat): sustituyen a los del IGN en ese municipio          // pp → barrios con nombre del IGN (puntos): rótulos y barrio más cercano de cada sección
};

export const zona = (id) => D.Z.get(id);
export const padreDe = (id) => D.Z.get(id)?.padre ?? null;
export function cadena(id) { const out = []; let z = D.Z.get(id); while (z) { out.unshift(z); z = z.padre ? D.Z.get(z.padre) : null; } return out; }
export const provDe = (id) => { const n = nivelDe(id); return n === "es" || n === "ca" ? null : codDe(id).slice(0, 2); };
export const munDe = (id) => { const n = nivelDe(id); return n === "mu" || n === "di" || n === "se" ? "mu:" + codDe(id).slice(0, 5) : null; };
export const dentroDe = (id, padre) => { if (padre === "es") return true; let z = D.Z.get(id); while (z) { if (z.id === padre) return true; z = z.padre ? D.Z.get(z.padre) : null; } return false; };

/** Normas de redacción del sitio: sin punto y coma. Los textos que llegan con los datos se parten en frases. */
export function sinPuntoYComa(x) {
  if (typeof x === "string") return x.replace(/;\s+(\S)/g, (m, c) => ". " + c.toUpperCase()).replace(/;/g, ".");
  if (Array.isArray(x)) return x.map(sinPuntoYComa);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, sinPuntoYComa(v)]));
  return x;
}
/** «Roda, La» → «La Roda», «Coruña, A» → «A Coruña», «Balears, Illes» → «Illes Balears» (nombres del INE con el artículo detrás). */
const MENORES = new Set(["de", "del", "la", "las", "los", "el", "y", "i", "e", "en", "a"]);
export function nombreBonito(n) {
  if (!n) return n;
  if (n.length > 3 && n === n.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(n))
    n = n.toLowerCase().replace(/(^|[\s\-\/(])([\p{L}])/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|El|Y|I|E|En|A) /g, (m) => m.toLowerCase());
  return n.split("/").map((t) => { const m = /^(.*), (El|La|Los|Las|L'|Lo|A|O|Os|As|Es|Sa|Ses|Els|Les|Illes|Les Illes|Al|Lu)$/.exec(t.trim()); return m ? (m[2].endsWith("'") ? m[2] + m[1] : `${m[2]} ${m[1]}`) : t; }).join("/");
}
function asegurar(id, nivel, padre, nombre) {
  nombre = nombreBonito(nombre);
  let z = D.Z.get(id);
  if (!z) { z = { id, nivel, cod: codDe(id), nombre: nombre || "", padre, hijos: [], r: {} }; D.Z.set(id, z); if (padre && D.Z.get(padre)) D.Z.get(padre).hijos.push(id); }
  else if (nombre && !z.nombre) z.nombre = nombre;
  return z;
}

// ── resultados: operaciones ─────────────────────────────────────────────────────────────────────────────────────
export const vacio = () => ({ censo: 0, vot: 0, val: 0, bl: 0, nu: 0, v: {} });
export function sumarRes(a, b) {
  if (!b) return a;
  if (b.mesas != null) { a.mesas = (a.mesas || 0) + b.mesas; if (b.mesasEsc != null) a.mesasEsc = (a.mesasEsc || 0) + b.mesasEsc; }
  if (b.cands) { a.cands ||= {}; for (const [f, l] of Object.entries(b.cands)) { const m = (a.cands[f] ||= []); for (const c of l) { const x = m.find((y) => y.siglas === c.siglas); x ? (x.votos += c.votos) : m.push({ ...c }); } } }
  a.censo += b.censo || 0; a.vot += b.vot || 0; a.val += b.val || 0; a.bl += b.bl || 0; a.nu += b.nu || 0; for (const [k, x] of Object.entries(b.v)) a.v[k] = (a.v[k] || 0) + x; return a; }
export const cuota = (r, f) => (r && r.val ? (100 * (r.v[f] || 0)) / r.val : null);
export const partic = (r) => (r && r.censo ? (100 * r.vot) / r.censo : null);
// primera y segunda fuerza de cada resultado, calculadas una vez (se piden miles de veces al colorear y rotular)
const ganadores = new WeakMap();
export function ganador(r) {
  if (!r || !r.val) return null;
  if (ganadores.has(r)) return ganadores.get(r);
  const g = ganador0(r); ganadores.set(r, g); return g;
}
function ganador0(r) {
  const o = Object.entries(r.v).filter(([k]) => k !== "OTROS").sort((a, b) => b[1] - a[1]);
  if (!o.length || !o[0][1]) return null;
  return { id: o[0][0], margen: (100 * (o[0][1] - (o[1]?.[1] || 0))) / r.val, segundo: o[1]?.[0] || null };
}
export const res = (z, el) => (z ? z.r[el] || null : null);
/** Familias que se presentaron (con votos) en una elección, en España. */
export function presentes(el) { const r = res(zona("es"), el); return r ? Object.keys(r.v).filter((k) => r.v[k] > 0) : []; }

// ── carga ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// Los datos bajan en cualquier momento, pero se leen (JSON.parse, varios MB) con el mapa quieto: un vuelo no da tirones.
// La aplicación pone en D.alQuieto una función que espera a que acabe el vuelo en curso.
export const ceder = () => new Promise((r) => setTimeout(r, 0));
const json0 = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.text(); })
  .then(async (t) => { await D.alQuieto?.(); return JSON.parse(t); });
// Cada fichero se pide una sola vez (la precarga y la carga comparten la misma petición); si falla, se puede reintentar
const pedidos = new Map();
const json = (url) => {
  let p = pedidos.get(url);
  if (!p) { p = json0(url); pedidos.set(url, p); p.catch(() => pedidos.delete(url)); }
  return p;
};
/** Pide ya los ficheros de una provincia (mientras llega el índice), sin esperar a nada. */
export function precargarProvincia(pp) {
  if (!/^\d\d$/.test(pp || "")) return;
  for (const u of [`datos/geo/${pp}.topo.json`, `datos/mun/${pp}.json`, `datos/sec/${pp}.json`, `datos/barrios_ign/${pp}.json`]) json(u).catch(() => {});
}
/** Resultados municipales de las elecciones anteriores (indice_hist.json): se piden en segundo plano tras el arranque. */
export function cargarHistorico() {
  if (D.histCarga) return D.histCarga;
  if (!D.meta?.e_aparte?.length) return (D.histCarga = Promise.resolve(false));
  D.histCarga = json("datos/indice_hist.json").then((h) => {
    const E2 = h.municipios?.e || {};
    D.munCods.forEach((m, i) => {
      const z = D.Z.get("mu:" + m); if (!z) return;
      const r = leerBloqueE(E2, i, D.munOtros);
      for (const [el, x] of Object.entries(r)) if (!z.r[el]) z.r[el] = x;   // lo que ya trajo su provincia manda
    });
    return true;
  }).catch((e) => { console.error(e); D.histCarga = null; return false; });
  return D.histCarga;
}

export async function cargarIndice() {
  const [ind, topo, reparto, bof] = await Promise.all([json("datos/indice.json"), json("datos/geo/espana.topo.json"), json("datos_extra/distritos_reparto_29n.json").catch(() => null), json("datos/barrios/indice.json").catch(() => null)]);
  for (const [c, m] of Object.entries(bof?.ciudades || {})) if (m.rotulos) D.barriosOf[c] = { ...m.rotulos, ciudad: m.ciudad, fiable: m.fiable, xy: m.rotulos.ll.map(([lon, lat]) => lectorAMundo(lat, lon)) };
  D.reparto29n = reparto;
  adaptarIndice(ind);
  await ceder();
  const g = decodificar(topo);
  await ceder();
  D.geo.ca = (g.ccaa || []).map((f) => conId(f, "ca"));
  D.geo.pr = (g.provincias || []).map((f) => conId(f, "pr"));
  D.geo.mu = (g.municipios || []).map((f) => conId(f, "mu"));
  for (const f of [...D.geo.ca, ...D.geo.pr, ...D.geo.mu]) { const z = D.Z.get(f.id); if (z) { z.f = f; if (!z.nombre && f.props.nombre) z.nombre = nombreBonito(f.props.nombre); } }
  const es = D.Z.get("es"); es.bb = unirBB(D.geo.pr.map((f) => f.bb));
  for (const z of D.Z.values()) if (!z.bb && z.f) z.bb = z.f.bb;
  for (const id of ["es", ...D.Z.get("es").hijos]) { const z = D.Z.get(id); if (!z.bb) z.bb = unirBB(z.hijos.map((h) => D.Z.get(h)?.bb).filter(Boolean)); }
  await ceder();
  construirBusqueda();
}
const conId = (f, nivel) => { f.id = `${nivel}:${f.id}`; f.nivel = nivel; return f; };
export function unirBB(bbs) { if (!bbs.length) return null; return bbs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]); }

export const cargada = (pp) => !!D.prov[pp]?.cargada;
/**
 * Datos de las secciones de una provincia (4-8 MB): van aparte para que abrir un municipio no espere por ellos.
 * Al llegar se avisa con juzgatu:secciones y la escena se repinta si procede.
 */
export function cargarSecciones(pp) {
  if (D.secCargas[pp]) return D.secCargas[pp];
  D.secCargas[pp] = json(`datos/sec/${pp}.json`).catch(() => null).then(async (sec) => {
    const P = D.prov[pp];
    if (sec && P) { await D.alQuieto?.(); await adaptarSec(pp, sec); P.secListo = true; agregarDistritos(pp); }
    if (typeof dispatchEvent === "function") dispatchEvent(new CustomEvent("juzgatu:secciones", { detail: pp }));
    return P;
  });
  return D.secCargas[pp];
}
/** Agregados de distrito que no vengan en los ficheros: suma de sus secciones (mismas mesas). */
function agregarDistritos(pp) {
  const P = D.prov[pp]; if (!P) return;
  for (const f of P.di) {
    const z = D.Z.get(f.id); if (!z) continue;
    for (const el of D.elecciones) {
      if (z.r[el.id]) continue;
      const hs = z.hijos.map((h) => D.Z.get(h)?.r[el.id]).filter(Boolean);
      if (hs.length && hs.length === z.hijos.length) { z.r[el.id] = hs.reduce(sumarRes, vacio()); z.r[el.id].sumado = true; }
    }
  }
}
export function cargarProvincia(pp) {
  if (D.cargas[pp]) return D.cargas[pp];
  D.cargas[pp] = (async () => {
    // Solo la geometría y los municipios/distritos: los datos de sección (varios MB) llegan después, sin congelar el mapa.
    const [topo, mun, bign] = await Promise.all([json(`datos/geo/${pp}.topo.json`), json(`datos/mun/${pp}.json`).catch(() => null), json(`datos/barrios_ign/${pp}.json`).catch(() => null)]);
    await D.alQuieto?.();
    const g = decodificar(topo);
    await ceder();   // cada paso en su propia tarea: entre uno y otro el mapa sigue respondiendo
    const P = { sec: (g.secciones || []).map((f) => conId(f, "se")), mu: (g.municipios || []).map((f) => conId(f, "mu")), di: (g.distritos || []).map((f) => conId(f, "di")) };
    if (mun) adaptarMun(pp, mun);
    await ceder();
    for (const f of P.mu) { const z = D.Z.get(f.id); if (z) { z.fd = f; z.bb = f.bb; } }
    for (const f of P.di) {
      const m = "mu:" + f.id.slice(3, 8), z = asegurar(f.id, "di", m, "");
      z.fd = f; z.bb = f.bb;
    }
    for (const f of P.sec) {
      const c = f.id.slice(3), di = `di:${c.slice(0, 7)}`;
      if (!D.Z.get(di)) asegurar(di, "di", "mu:" + c.slice(0, 5), "");
      const z = asegurar(f.id, "se", di, ""); z.fd = f; z.bb = f.bb; z.area = f.area;
    }
    // áreas y mediana de tamaño de sección por municipio (decide cuándo se pintan las secciones al acercarse)
    const porMun = {};
    for (const f of P.sec) (porMun[f.id.slice(3, 8)] ||= []).push(f.area);
    for (const [m, as] of Object.entries(porMun)) { const z = D.Z.get("mu:" + m); if (z) { as.sort((a, b) => a - b); z.medSec = as[as.length >> 1]; z.nsec = as.length; } }
    // nombres por defecto
    for (const f of P.di) { const z = D.Z.get(f.id); if (z && !z.nombre) z.nombre = `Distrito ${f.id.slice(8)}`; }
    for (const f of P.sec) { const z = D.Z.get(f.id); if (z && !z.nombre) z.nombre = `Sección ${f.id.slice(10)} del distrito ${f.id.slice(8, 10)}`; }
    await ceder();
    if (bign) {
      // Barrios del IGN: punto y nombre, sin límite. La sección guarda el más cercano de su municipio (orientación, no límite)
      bign.xy = bign.ll.map(([lon, lat]) => lectorAMundo(lat, lon));
      D.barriosIgn[pp] = bign;
      for (const f of P.sec) { const z = D.Z.get(f.id), k = bign.sec[f.id.slice(3)]; if (z && k != null) { z.barrioIgn = bign.nombre[k]; z.barrioDist = bign.dist[f.id.slice(3)]; } }
    }
    // barrio oficial de cada sección (ayuntamiento o Eustat), donde lo hay
    for (const [c, B] of Object.entries(D.barriosOf)) {
      if (!c.startsWith(pp)) continue;
      const div = new Set(B.div || []);
      for (const [cs, k] of Object.entries(B.sec || {})) { const z = D.Z.get("se:" + cs); if (z) { z.barrioOf = B.nombre[k]; z.barrioOfDiv = div.has(cs); z.barrioOfCiudad = c; } }
    }
    D.prov[pp] = { ...P, arcos: g._arcos, cargada: true };
    ampliarBusqueda(pp);
    cargarSecciones(pp);
    return D.prov[pp];
  })();
  D.cargas[pp].catch((e) => { console.error(e); delete D.cargas[pp]; });
  return D.cargas[pp];
}

// ── búsqueda ──────────────────────────────────────────────────────────────────────────────────────────────────────
function entrada(z) {
  const p = z.padre ? D.Z.get(z.padre) : null;
  const pr = provDe(z.id) ? D.Z.get("pr:" + provDe(z.id)) : null;
  const sub = z.nivel === "mu" ? pr?.nombre : z.nivel === "pr" ? p?.nombre || "" : z.nivel === "ca" ? "España" : z.nivel === "di" ? `${D.Z.get(munDe(z.id))?.nombre || ""}` : `${p?.nombre || ""}, ${D.Z.get(munDe(z.id))?.nombre || ""}`;
  return { id: z.id, t: z.nombre, n: normal(z.nombre), sub, cod: z.cod, pob: z.pob || 0 };
}
function construirBusqueda() { D.busqueda = [...D.Z.values()].filter((z) => ["ca", "pr", "mu", "di"].includes(z.nivel)).map(entrada); }
function ampliarBusqueda(pp) {
  const ya = new Set(D.busqueda.map((b) => b.id));
  for (const z of D.Z.values()) if ((z.nivel === "di" || z.nivel === "se") && z.cod.startsWith(pp) && !ya.has(z.id)) D.busqueda.push(entrada(z));
  // barrios del IGN: se buscan por su nombre y llevan a la sección donde está su punto
  const B = D.barriosIgn[pp];
  if (B) B.nombre.forEach((nom, i) => { const id = "se:" + B.cs[i]; if (!D.Z.get(id)) return;
    D.busqueda.push({ id, t: nom, n: normal(nom), sub: `${D.Z.get("mu:" + B.cmun[i])?.nombre || ""}. Abre la sección donde está su punto (IGN)`, tipo: "Barrio", cod: B.cs[i], pob: B.pob[i] }); });
}
export function buscar(q, max = 9) {
  const n = normal(q.trim()); if (!n) return [];
  const num = n.replace(/\D/g, "");
  const out = [];
  for (const b of D.busqueda) {
    let s = 0;
    if (b.n === n) s = 100; else if (b.n.startsWith(n)) s = 80; else if (b.n.includes(" " + n)) s = 60; else if (b.n.includes(n)) s = 40;
    else if (num.length >= 4 && b.cod.startsWith(num)) s = 50; else if (num.length >= 3 && b.cod.endsWith(num)) s = 20;
    if (!s) continue;
    const peso = { ca: 3, pr: 4, mu: 7, di: 9, se: 0 }[nivelDe(b.id)] || 0;
    out.push([s + peso + Math.log10(1 + b.pob) * 2, b]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max).map((x) => x[1]);
}

// ── adaptadores (contrato: datos/apartados/elecciones_29n/scripts/construir_explorador.py y DATOS_EXPLORADOR.md) ──────────
// Ficheros columnares: cada campo es una lista alineada con `cod`/`cusec`. Votos por elección en `e[<id>]` con censo, votantes,
// validos (incluye blancos), blancos y v[familia]. Nulos = votantes − válidos. null = sin dato (nunca cero).
/** Elección en la que Frente Amplio y Podemos van por separado dentro de la familia armonizada PODEMOS_SUMAR. */
export const REPARTO_29N = "202611";
/**
 * El índice armoniza el 29-N con las familias de siempre (PODEMOS_SUMAR). En 2026 no existe Sumar: la coalición es
 * Frente Amplio y Podemos concurre aparte. Se reparte la familia con las candidaturas oficiales que trae `cands`:
 * Podemos es la lista cuya denominación es exactamente PODEMOS, el resto es Frente Amplio (y sus confluencias).
 */
function repartir29N(r, el) {
  if (el !== REPARTO_29N || r.v.PODEMOS_SUMAR == null) return;
  const cs = r.cands?.PODEMOS_SUMAR || [];
  let po = 0;
  for (const c of cs) if ((c.nombre || c.siglas || "").trim().toUpperCase() === "PODEMOS") po += c.votos;
  if (cs.length) { r.v.FRENTE_AMPLIO = r.v.PODEMOS_SUMAR - po; r.v.PODEMOS = po; delete r.v.PODEMOS_SUMAR; return; }
  const rep = D.reparto29n?.[r.cod];
  if (rep) { r.v.FRENTE_AMPLIO = rep[0]; r.v.PODEMOS = rep[1]; delete r.v.PODEMOS_SUMAR; }
}
// Las listas de elecciones y familias de cada bloque se sacan una vez (el índice se lee fila a fila: 8.000 municipios)
const entradasE = new WeakMap();
function bloques(e) {
  let l = entradasE.get(e);
  if (!l) { l = Object.entries(e).map(([el, b]) => [el, b, Object.entries(b.v || {})]); entradasE.set(e, l); }
  return l;
}
function leerBloqueE(e, i, nombres) {
  const out = {};
  if (!e) return out;
  for (const [el, b, fams] of bloques(e)) {
    const vot = b.votantes?.[i], val = b.validos?.[i];
    if (vot == null || val == null) continue;
    const v = {}; for (let j = 0; j < fams.length; j++) { const x = fams[j][1][i]; if (x != null) v[fams[j][0]] = x; }
    const r = { censo: b.censo?.[i] ?? null, vot, val, bl: b.blancos?.[i] ?? 0, nu: vot - val, v };
    if (b.mesas) r.mesas = b.mesas[i];
    if (b.mesas_escrutadas) r.mesasEsc = b.mesas_escrutadas[i];
    // candidaturas oficiales dentro de cada familia (si el contrato las trae): {FAM: [[siglas o índice en nombres, votos], ...]}
    const cs = b.cands?.[i] ?? null;
    if (cs) r.cands = Object.fromEntries(Object.entries(cs).map(([f, l]) => [f, l.map(([sg, n]) => { const c = typeof sg === "number" ? D.catalogo?.[el]?.[sg] : null; return { siglas: c ? c[0] : typeof sg === "number" ? nombres?.[sg] ?? String(sg) : sg, nombre: c?.[1] || "", votos: n }; })]));
    if (b.pct_escrutado) r.escrutado = b.pct_escrutado[i];
    if (b.otros_top && b.otros_top[i] != null) r.otrosTop = { siglas: nombres?.[b.otros_top[i]] ?? null, votos: b.otros_top_v?.[i] ?? null };
    // secciones y distritos del 29-N: votos de Podemos ya calculados (candidaturas con denominación PODEMOS)
    if (el === REPARTO_29N && b.podemos && b.podemos[i] != null && r.v.PODEMOS_SUMAR != null) { r.v.FRENTE_AMPLIO = r.v.PODEMOS_SUMAR - b.podemos[i]; r.v.PODEMOS = b.podemos[i]; delete r.v.PODEMOS_SUMAR; }
    repartir29N(r, el);
    out[el] = r;
  }
  return out;
}
const entradasD = new WeakMap();
function leerDem(dem, i) {
  if (!dem) return null;
  const o = {};
  let ents = entradasD.get(dem); if (!ents) { ents = Object.entries(dem); entradasD.set(dem, ents); }
  for (const [k, xs] of ents) {
    if (k === "edad_g") o.edadG = xs.map((g) => g[i]);
    else if (k === "renta_pp_serie") o.rentaSerie = xs.map((g) => g[i]);
    else if (Array.isArray(xs)) o[k] = xs[i];
  }
  if (o.edadG && o.edadG.every((x) => x == null)) delete o.edadG;
  // derivados para el mapa: jóvenes de 20 a 34 sobre la población de 20 y más (grupos quinquenales del Censo Anual a 1-1-2026)
  if (o.edadG) { const s20 = o.edadG.slice(4).reduce((a, x) => a + (x || 0), 0), j = (o.edadG[4] || 0) + (o.edadG[5] || 0) + (o.edadG[6] || 0); o.pct_jov = s20 > 0 ? 100 * j / s20 : null; }
  return o;
}
const bbLL = (b) => { if (!b) return null; const p = [proyeccion.lonlat(b[0], b[1]), proyeccion.lonlat(b[2], b[1]), proyeccion.lonlat(b[0], b[3]), proyeccion.lonlat(b[2], b[3])]; return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]; };
// Fecha legible en vez de la clave de prensa (20-D, 26-J, 28-A…): «20 dic», «26 jun», «28 abr»
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const etiquetaCorta = (el) => {
  const m = /del (\S+) de (\d{4})/.exec(el.nombre || "");
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(el.fecha || "");
  const dia = f ? `${Number(f[3])} ${MESES[Number(f[2]) - 1]}` : m ? m[1] : "";
  return { corto: m ? m[2] : el.corto, nota: el.estado === "provisional" ? `${dia || el.corto}, provisional` : dia };
};
export function adaptarIndice(ind) {
  if (ind.municipios?.crimen) { D.crimen = ind.municipios.crimen; D.crimenIdx = new Map(ind.municipios.cod.map((c, i) => [c, i])); }
  D.meta = sinPuntoYComa(ind.meta || {});
  D.familiasDatos = Object.fromEntries((ind.familias || []).map((f) => [f.id, f]));
  D.elecciones = (ind.elecciones || []).map((el) => {
    const { corto, nota } = etiquetaCorta(el);
    const fecha = new Date(el.fecha + "T12:00:00");
    return { id: el.id, corto, nota, largo: el.nombre, fecha: el.fecha, fechaTxt: fecha.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }),
             provisional: el.estado === "provisional", escrutado: el.pct_escrutado, nivelMin: el.nivel_min, distritosEn: new Set(el.nivel_distrito_en || []), notaDatos: sinPuntoYComa(el.nota || "") };
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));
  D.catalogo = ind.candidaturas_catalogo || {};
  D.candOficial = ind.provincias?.candidaturas || {};
  D.escanosMeta = {};
  const es = asegurar("es", "es", null, "España");
  const C = ind.ccaa, P = ind.provincias, Mu = ind.municipios, Di = ind.distritos;
  D.munCods = Mu.cod; D.munOtros = Mu.otros_nombres;
  D.provCod = P.cod;
  C.cod.forEach((c, i) => { const z = asegurar(`ca:${c}`, "ca", "es", C.nombre[i]); z.pob = C.poblacion?.[i]; z.bb = bbLL(C.bbox?.[i]); z.r = leerBloqueE(C.e, i); });
  P.cod.forEach((p, i) => {
    const z = asegurar(`pr:${p}`, "pr", `ca:${P.ccaa[i]}`, P.nombre[i]); z.pob = P.poblacion?.[i]; z.bb = bbLL(P.bbox?.[i]); z.r = leerBloqueE(P.e, i);
    if (P.cera) z.cera = leerBloqueE(P.cera, i);
    if (P.escanos) z.escanos = Object.fromEntries(Object.entries(P.escanos).map(([el, b]) => [el, Object.fromEntries(Object.entries(b.familia || {}).map(([f, xs]) => [f, xs[i]]).filter(([, n]) => n))]));
    if (P.escanos) z.escTotal = Object.fromEntries(Object.entries(P.escanos).map(([el, b]) => [el, b.total?.[i]]));
  });
  Mu.cod.forEach((m, i) => { const z = asegurar(`mu:${m}`, "mu", `pr:${Mu.prov[i]}`, Mu.nombre[i]); z.pob = Mu.poblacion?.[i]; z.bb = bbLL(Mu.bbox?.[i]); z.r = leerBloqueE(Mu.e, i, Mu.otros_nombres); z.enMapa = !!Mu.en_seccionado_2023?.[i];
    if (Mu.dem) z.demo = leerDem(Mu.dem, i); });
  Di?.cod.forEach((d, i) => { const z = asegurar(`di:${d}`, "di", `mu:${Di.mun[i]}`, Di.nombre?.[i] || ""); z.bb = bbLL(Di.bbox?.[i]); if (Di.e) Object.assign(z.r, leerBloqueE(Di.e, i, Di.otros_nombres)); });
  // España: suma de sus comunidades (solo mesas, sin voto exterior, como el índice)
  for (const el of D.elecciones) { const rs = es.hijos.map((h) => D.Z.get(h)?.r[el.id]).filter(Boolean); if (rs.length) es.r[el.id] = rs.reduce(sumarRes, vacio()); }
  es.pob = es.hijos.reduce((a, h) => a + (D.Z.get(h)?.pob || 0), 0);
  if (ind.espana?.dem) es.demo = leerDem(ind.espana.dem, 0);
  for (const [el, b] of Object.entries(P.escanos || {})) D.escanosMeta[el] = { estado: b.estado, fuente: sinPuntoYComa(b.fuente || ""), nacional: b.nacional_familia, total: b.total_nacional };
  if (P.dem) P.cod.forEach((p, i) => { D.Z.get(`pr:${p}`).demo = leerDem(P.dem, i); });
  if (C.dem) C.cod.forEach((c, i) => { D.Z.get(`ca:${c}`).demo = leerDem(C.dem, i); });
}
export function adaptarMun(pp, d) {
  const Mu = d.municipios, Di = d.distritos;
  D.metaProv = D.metaProv || {}; D.metaProv[pp] = { ...(D.metaProv[pp] || {}), mun: d.meta };
  Mu.cod.forEach((m, i) => {
    const z = asegurar(`mu:${m}`, "mu", `pr:${pp}`, Mu.nombre[i]);
    const r = leerBloqueE(Mu.e, i, Mu.otros_nombres); for (const [el, x] of Object.entries(r)) z.r[el] = x;
    z.demo = leerDem(Mu.dem, i); z.nsec23 = Mu.n_secciones_2023?.[i];
  });
  Di.cod.forEach((c, i) => {
    const z = asegurar(`di:${c}`, "di", `mu:${Di.mun[i]}`, Di.nombre?.[i] || "");
    const r = leerBloqueE(Di.e, i, Di.otros_nombres); for (const [el, x] of Object.entries(r)) { x.cod = Di.cod[i]; repartir29N(x, el); z.r[el] = x; }
    z.demo = leerDem(Di.dem, i);
  });
}
export async function adaptarSec(pp, d) {
  D.metaProv = D.metaProv || {}; D.metaProv[pp] = { ...(D.metaProv[pp] || {}), sec: d.meta };
  // por tandas: Madrid o Barcelona tienen miles de secciones y leerlas de golpe congela el mapa un momento
  let t0 = performance.now();
  for (let i = 0; i < d.cusec.length; i++) {
    if ((i & 255) === 0 && performance.now() - t0 > 12) { await ceder(); t0 = performance.now(); }
    const c = d.cusec[i];
    const di = `di:${d.dis[i]}`;
    if (!D.Z.get(di)) asegurar(di, "di", `mu:${d.mun[i]}`, "");
    const z = asegurar(`se:${c}`, "se", di, "");
    z.r = leerBloqueE(d.e, i, d.otros_nombres);
    z.demo = leerDem(d.dem, i);
    z.pctl = {}; for (const k of ["pm_renta", "pp_renta", "pm_edad", "pp_edad", "pm_ext", "pp_ext", "decil_renta"]) if (d[k]) z.pctl[k] = d[k][i];
    z.calidad = d.calidad?.[i] ? d.calidad[i].split(",").filter(Boolean) : [];
    z.nMunSec = d.n_mun_secciones?.[i];
    if (d.gemelas?.[i]) { z.gem = d.gemelas[i]; z.gemDist = d.gemelas_dist?.[i] || []; }
  }
  if (d.sin_mapa) D.sinMapa = { ...(D.sinMapa || {}), [pp]: d.sin_mapa.cusec?.length || 0 };
}
export { proyeccion };
