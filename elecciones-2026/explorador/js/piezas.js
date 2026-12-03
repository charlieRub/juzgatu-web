// «Otras miradas»: seis piezas de IDEAS_ORIGINALES_ELECCIONES.md dentro del explorador, cada una en una lámina sobre el mapa.
// 01 La cremallera del barrio · 09 La cantera de las elecciones · 02 El acta con doblez · 07 El telar de los ingresos
// 05 El mareógrafo de la participación · 17 El asiento de quita y pon.
// Reglas de siempre: secciones y municipios, nunca personas. Votos y porcentaje juntos. Tabla con las mismas cifras.
// Sin punto y coma en el texto. Movimiento reducido: estado fijo.

import { $, esc, clamp, css, mezcla, pct, pctEnt, pts, miles, dec1, cap, enumerar, normal, MOV_REDUCIDO } from "./util.js";
import { D, zona, res, cuota, partic, ganador, munDe, provDe, nivelDe, presentes, sumarRes, vacio, dentroDe, cargada } from "./datos.js";
import { nombreFam, artFam, colorFam, frase } from "./ficha.js";
import { decodificar } from "./topo.js";
import { analisis, movilizacion, cambio, edadrenta, curiosos, alrededor, inmigracion, barrios, cruce } from "./analisis.js";

let C = null;
const elDe = (id) => D.elecciones.find((e) => e.id === id);
const corto = (id) => { const e = elDe(id); return e ? (e.corto === "2019" ? `${e.corto} (${e.nota})` : e.corto) : ""; };
const conSec = (id) => elDe(id)?.nivelMin === "seccion"; // 2011-2023 y, desde que hay datos por sección, el 29-N
const nomSec = (z) => `Sección ${z.cod.slice(7)}, distrito ${z.cod.slice(5, 7)}`;
const nomCorto = (z) => (z.nivel === "se" ? `Secc. ${z.cod.slice(7)} (dist. ${z.cod.slice(5, 7)})` : z.nombre);
const fmtPct2 = (v) => (v == null ? "–" : `${(Math.round(v * 100) / 100).toFixed(2).replace(".", ",")} %`);

export const PIEZAS = {
  analisis: { t: "Análisis", q: "Todas las miradas que se abren desde esta zona, de la más directa a la más de autor.", intro: "Cada mirada usa las mismas secciones o municipios que el mapa y cambia solo la pregunta. Todas dicen con qué datos están hechas y qué no se puede concluir de ellas.", niveles: ["es", "ca", "pr", "mu", "di", "se"], hub: true },
  movilizacion: { t: "Movilización", q: "¿Dónde subió la participación y qué fuerzas sumaron votos allí?", intro: "Compara cada sección o municipio consigo mismo entre dos elecciones: cuántos votantes ganó o perdió y cómo cambió el saldo de votos de cada fuerza. Son cuentas, no transferencias de voto.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
  cambio: { t: "Cambio entre fuerzas", q: "¿Dónde ganó o perdió votos cada fuerza y cuánto se movió el reparto?", intro: "Calcula el saldo de votos de una fuerza y la volatilidad (cuánto cambió el reparto entero) en cada unidad, y señala dónde cambió la más votada o el bloque.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
  inmigracion: { t: "Nacionalidad extranjera", q: "¿Qué pasa en las secciones con más residentes de nacionalidad extranjera, y frente a las que las rodean?", intro: "Reparte las secciones de la ciudad en diez tramos con el mismo número de secciones según su porcentaje de residentes con nacionalidad extranjera, y compara el voto y la participación de cada tramo.", niveles: ["mu", "di", "se"] },
  edadrenta: { t: "Edad y renta", q: "¿Cómo cambia el voto de las secciones según su renta, su edad media o su peso de mayores?", intro: "Ordena las unidades por renta, edad media o peso de 65 y más, las parte en diez grupos iguales y dibuja el voto de cada fuerza en cada grupo.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
  cruce: { t: "Cruce con el Censo", q: "¿Cómo votan las secciones con más o menos paro, ocupación, estudios, pensiones o edad?", intro: "Cruza una variable del Censo o del Atlas con el voto de cada unidad: por décimos y punto a punto, con el mapa del mismo dato al lado.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
  alrededor: { t: "Esta zona frente a su alrededor", q: "¿En qué se diferencia esta sección de las que la rodean?", intro: "Suma o pondera las secciones que comparten al menos un tramo de límite con esta (también de otros municipios) y compara voto, participación y perfil.", niveles: ["se"] },
  barrios: { t: "Barrios", q: "¿Cómo votan y quién vive en cada barrio con nombre de la ciudad?", intro: "Usa los barrios oficiales del ayuntamiento: voto, participación y perfil de cada uno, con el mapa y la tabla de todos.", niveles: ["mu", "di", "se"] },
  marea: { t: "El mareógrafo de la participación", q: "¿Cuántas secciones, y qué parte del censo, quedan por encima del nivel de participación que elijas?", intro: "Pinta cada sección según si supera un nivel de participación que tú mueves, y cuenta cuánta gente y cuánto censo quedan a cada lado.", niveles: ["se", "di", "mu", "pr"] },
  acta: { t: "El acta con doblez", q: "¿Dónde sacó una fuerza más votos aunque bajara su porcentaje, y dónde pasó lo contrario?", intro: "Cruza el cambio de votos con el cambio de porcentaje en cuatro cuadrantes: sube el porcentaje con menos votos, con más votos, etc.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
  cremallera: { t: "La cremallera del barrio", q: "¿Qué diferencia electoral hay entre esta sección y las que comparten con ella un tramo de límite?", intro: "Recorre el contorno de la sección y compara, tramo a tramo, el voto de esta con el de la sección que hay al otro lado.", niveles: ["se"] },
  telar: { t: "El telar de los ingresos", q: "¿Qué parte de la renta de dos zonas viene del salario, la pensión, el paro y otras fuentes?", intro: "Descompone la renta publicada de dos zonas por fuente y la pone junto a su voto, sin cruzarlas.", niveles: ["se", "di", "mu"] },
  cantera: { t: "La cantera de las elecciones", q: "¿Qué patrón de voto vuelve a aparecer en el mismo sitio cuando se miran varias elecciones?", intro: "Aplana la planta del municipio, una lámina por elección, para ver si el mismo patrón de voto se repite en el mismo sitio.", niveles: ["mu", "di", "se"] },
  curiosos: { t: "Datos curiosos", q: "La que más se parece a España, las decididas por un puñado de votos, las de más cambio y más.", intro: "Listas cortas y comprobables: la unidad más parecida a España, las decididas por menos de cinco votos, las de más cambio.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
  ciudades: { t: "Las 20 ciudades", q: "¿Cómo se reparte el voto por secciones dentro de las 20 ciudades con más población?", intro: "Compara el reparto interno de las veinte ciudades mayores: brecha entre la sección más y menos favorable a cada fuerza.", niveles: ["es"] },
  asiento: { t: "El asiento de quita y pon", q: "Si una provincia tuviera un escaño más y otra uno menos, con los mismos votos, ¿qué reparto saldría en las dos?", intro: "Quita un escaño a una provincia y dáselo a otra para ver cuánto cambia el reparto con los mismos votos.", niveles: ["es", "ca", "pr", "mu", "di", "se"] },
};
/** Orden de interés: primero lo que más se busca (participación, cambio, inmigración), al final las piezas de autor. */
const ORDEN = ["movilizacion", "cambio", "inmigracion", "edadrenta", "cruce", "alrededor", "barrios", "marea", "acta", "cremallera", "telar", "cantera", "curiosos", "ciudades", "asiento"];
/** Piezas que se pueden abrir desde una zona, de la más directa a la más de autor. */
export function piezasPara(z) { return z ? Object.entries(PIEZAS).filter(([, p]) => p.niveles.includes(z.nivel) && (!p.ciudad || CIUDADES.includes(z.cod?.slice(0, 5)))).map(([k]) => k).sort((a, b) => (a === "analisis" ? -1 : b === "analisis" ? 1 : (ORDEN.indexOf(a) + 1 || 99) - (ORDEN.indexOf(b) + 1 || 99))) : []; }

// ── la lámina ──────────────────────────────────────────────────────────────────────────────────────────────────────
export function pintarPieza(box, ctx) {
  C = ctx;
  const { E } = C, z = zona(E.z), k = E.pieza;
  if (!k || !PIEZAS[k] || !piezasPara(z).includes(k)) { if (!box.hidden) C.resaltar(null); box.hidden = true; box.innerHTML = ""; document.body.removeAttribute("data-lamina"); return false; }
  const P = PIEZAS[k], nueva = box.dataset.pieza !== k || box.dataset.z !== E.z;
  box.hidden = false; box.dataset.pieza = k; box.dataset.z = E.z; document.body.setAttribute("data-lamina", "");
  const tabla = !!E.lamTabla;
  const otras = piezasPara(z).filter((x) => x !== "analisis");
  // Las seis más directas siempre a la vista y «Todas» para el resto: nunca hay que adivinar qué más existe.
  const cortas = otras.slice(0, 6).concat(otras.includes(k) ? [] : [k]);
  const rail = k === "analisis" ? "" : `<nav class="lam-miradas" aria-label="Cambiar de mirada"><button type="button" class="lam-volver" data-pieza="analisis">Todas (${otras.length})</button>${[...new Set(cortas)].map((x) => `<button type="button" class="lam-mirada" data-pieza="${x}" aria-pressed="${x === k}">${esc(PIEZAS[x].t)}</button>`).join("")}</nav>`;
  box.innerHTML = `<div class="lam-hoja">
    <header class="lam-cab">
      <p class="tipo"><span>${k === "analisis" ? "Modo análisis" : "Otra mirada"}</span><span>${esc(frase(z) ? cap(frase(z)) : "")}</span></p>
      <h1>${esc(P.t)}</h1>
      <p class="pregunta">${esc(P.q)}</p>
      ${k === "analisis" ? "" : `<p class="lam-intro"><b>En qué consiste</b> ${esc(P.intro)}</p>`}
      ${k === "analisis" ? "" : `<div class="lam-acc"><div class="alternar" role="group" aria-label="Forma"><button type="button" data-tabla="0" aria-pressed="${!tabla}">Gráfico</button><button type="button" data-tabla="1" aria-pressed="${tabla}">Tabla</button></div></div>`}
    </header>
    ${rail}
    <div class="lam-cuerpo" id="lam-cuerpo"><p class="que">Cargando…</p></div>
  </div>`;
  box.querySelectorAll("[data-pieza]").forEach((b) => (b.onclick = () => C.alCambiar({ pieza: b.dataset.pieza, lamFam: null, lamVar: null, lamModo: null }, { mapa: false })));
  if (nueva && !MOV_REDUCIDO.matches) { box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra"); }
  box.querySelectorAll("[data-tabla]").forEach((b) => (b.onclick = () => C.alCambiar({ lamTabla: b.dataset.tabla === "1" }, { mapa: false })));
  const cuerpo = box.querySelector("#lam-cuerpo");
  const pp = provDe(E.z);
  // Las miradas que bajan a sección necesitan sus datos, que llegan después de la geometría.
  // cargarProvincia es idempotente: si ya está todo, resuelve al instante.
  const listo = pp ? C.cargarProvincia(pp) : Promise.resolve();
  Promise.resolve(listo).then(() => {
    if (box.dataset.pieza !== k || box.dataset.z !== E.z) return;
    try { ({ cremallera, cantera, acta, telar, marea, asiento, ciudades, analisis, movilizacion, cambio, cruce, edadrenta, inmigracion, alrededor, barrios, curiosos })[k](cuerpo, z, tabla); }
    catch (e) { console.error(e); cuerpo.innerHTML = `<p class="aviso">No se pudo dibujar esta mirada para esta zona.</p>`; }
  });
  return nueva;
}

// ── utilidades comunes ─────────────────────────────────────────────────────────────────────────────────────────────
function famInicial(z, el, lista) {
  const { E } = C;
  if (E.partido && E.partido !== "PART" && (!lista || lista.includes(E.partido))) return E.partido;
  const g = ganador(res(z, el))?.id;
  return g && (!lista || lista.includes(g)) ? g : lista?.[0] || g;
}
function chipsFam(lista, actual, clave = "lamFam") {
  return `<div class="chips lam-chips" role="radiogroup" aria-label="Fuerza">${lista.map((f) => `<button type="button" class="chip" role="radio" data-fam="${f}" data-clave="${clave}" aria-checked="${f === actual}" aria-pressed="${f === actual}" style="--c:${colorFam(f)}"><i></i>${esc(nombreFam(f))}</button>`).join("")}</div>`;
}
function engancharChips(box) {
  box.querySelectorAll("[data-fam]").forEach((b) => (b.onclick = () => C.alCambiar({ [b.dataset.clave]: b.dataset.fam }, { mapa: false })));
}
function selEleccion(id, actual, opciones, etiqueta) {
  return `<label class="sel-et">${esc(etiqueta)} <select class="sel-peq" data-sel="${id}">${opciones.map((e) => `<option value="${e.id}" ${e.id === actual ? "selected" : ""}>${esc(corto(e.id))}</option>`).join("")}</select></label>`;
}
function engancharSel(box) { box.querySelectorAll("select[data-sel]").forEach((s) => (s.onchange = () => C.alCambiar({ [s.dataset.sel]: s.value }, { mapa: s.dataset.sel === "el" }))); }
const papeleta = (titulo, sub, filas, pie = "") => `<div class="papeleta"><div class="pap-cab"><b>${titulo}</b>${sub ? `<small>${sub}</small>` : ""}</div>${filas}${pie ? `<p class="pap-pie">${pie}</p>` : ""}</div>`;
function filaFam(r, f, ref = null) {
  if (!r) return `<div class="pap-fila vacia">Sin resultado</div>`;
  const v = r.v[f] || 0, c = cuota(r, f);
  return `<div class="pap-fila" style="--c:${colorFam(f)}"><span class="n"><i></i>${esc(nombreFam(f))}</span><span class="cif"><b>${pct(c)}</b><small>${miles(v)} votos</small></span>${ref != null ? `<span class="ref">${ref}</span>` : ""}</div>`;
}
function ringPts(refs, arcos) {
  const pts0 = [];
  for (const r of refs) {
    const a = arcos[r < 0 ? ~r : r], k = a.length / 2;
    if (r >= 0) for (let i = pts0.length ? 1 : 0; i < k; i++) pts0.push(a[2 * i], a[2 * i + 1]);
    else for (let i = pts0.length ? k - 2 : k - 1; i >= 0; i--) pts0.push(a[2 * i], a[2 * i + 1]);
  }
  return pts0;
}
/** Polígono del mundo a «d» de SVG, con el encuadre dado (y hacia abajo) y sin puntos de menos de medio píxel. */
function dPoli(polis, arcos, X, Y) {
  let d = "";
  for (const poli of polis) for (const ring of poli) {
    const p = ringPts(ring, arcos); let lx = 1e9, ly = 1e9;
    for (let i = 0; i < p.length; i += 2) {
      const x = X(p[i]), y = Y(p[i + 1]);
      if (i && Math.abs(x - lx) + Math.abs(y - ly) < 0.6 && i < p.length - 2) continue;
      d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; lx = x; ly = y;
    }
    d += "Z";
  }
  return d;
}
const tabla = (cab, filas, nota = "") => `<div class="lam-tabla-env"><table class="lam-tabla"><thead><tr>${cab.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${filas.join("")}</tbody></table></div>${nota ? `<p class="nota">${nota}</p>` : ""}`;

// ══ 01. La cremallera del barrio ══════════════════════════════════════════════════════════════════════════════════
function vecinasDe(z) {
  const pp = z.cod.slice(0, 2), P = D.prov[pp]; if (!P?.arcos) return null;
  const f = P.sec.find((s) => s.id === z.id); if (!f?.polis) return null;
  // arcos del contorno, en orden de recorrido
  const orden = new Map(); let i = 0;
  for (const poli of f.polis) for (const ring of poli) for (const r of ring) { const a = r < 0 ? ~r : r; if (!orden.has(a)) orden.set(a, i++); }
  const largo = (a) => { const p = P.arcos[a]; let L = 0; for (let j = 2; j < p.length; j += 2) L += Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]); return L; };
  const perim = [...orden.keys()].reduce((s, a) => s + largo(a), 0);
  const cerca = (b) => b[0] <= f.bb[2] + 50 && b[2] >= f.bb[0] - 50 && b[1] <= f.bb[3] + 50 && b[3] >= f.bb[1] - 50;
  const out = [];
  for (const g of P.sec) {
    if (g.id === z.id || !cerca(g.bb) || !g.polis) continue;
    const comp = [];
    for (const poli of g.polis) for (const ring of poli) for (const r of ring) { const a = r < 0 ? ~r : r; if (orden.has(a)) comp.push(a); }
    if (!comp.length) continue;
    const L = [...new Set(comp)].reduce((s, a) => s + largo(a), 0);
    if (L <= 0) continue; // un contacto de esquina no es un tramo
    out.push({ f: g, z: zona(g.id), arcos: [...new Set(comp)], L, pos: Math.min(...comp.map((a) => orden.get(a))) });
  }
  out.sort((a, b) => a.pos - b.pos);
  const compartido = out.reduce((s, v) => s + v.L, 0);
  return { f, P, vecinas: out, perim, libre: Math.max(0, perim - compartido) };
}
function cremallera(box, z, enTabla) {
  const { E, T } = C, el = E.el;
  const V = vecinasDe(z);
  if (!V) { box.innerHTML = `<p class="que">Falta la geometría de esta sección.</p>`; return; }
  const r0 = res(z, el);
  const fams = Object.keys(r0?.v || {}).filter((f) => f !== "OTROS" && r0.v[f] > 0).sort((a, b) => r0.v[b] - r0.v[a]);
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : famInicial(z, el, fams);
  const n = V.vecinas.length;
  let k = clamp(+E.lamTramo || 0, 0, Math.max(0, n - 1));
  const mun = zona(munDe(z.id)), rm = res(mun, el), a = E.desde && E.desde !== el && conSec(E.desde) ? E.desde : D.elecciones.filter((e) => conSec(e.id) && e.id < el).at(-1)?.id;
  const cambio = (zz) => { const x = res(zz, el), y = res(zz, a); return x && y ? cuota(x, F) - cuota(y, F) : null; };
  const filasTabla = V.vecinas.map((v, i) => {
    const r = res(v.z, el), d = r && r0 ? cuota(r, F) - cuota(r0, F) : null;
    return `<tr><td>${i + 1}</td><th scope="row"><button type="button" class="enlace" data-ir="${v.z.id}">${esc(nomCorto(v.z))}</button>${v.z.cod.slice(0, 5) !== z.cod.slice(0, 5) ? `<small> ${esc(zona(munDe(v.z.id))?.nombre)}</small>` : ""}</th>
      <td class="num">${r ? miles(r.vot) : "–"}</td><td class="num">${r ? `${pct(cuota(r, F))} <small>(${miles(r.v[F] || 0)})</small>` : "–"}</td><td class="num">${d == null ? "–" : pts(d)}</td><td class="num">${cambio(v.z) == null ? "–" : pts(cambio(v.z))}</td></tr>`;
  });
  const cabT = ["Tramo", "Sección vecina", "Votantes", `${esc(nombreFam(F))} (votos)`, "Frente a esta, en puntos", `Cambio desde ${esc(corto(a))}`];
  const pieMun = rm ? `<p class="lam-ref"><b>${esc(mun.nombre)} entero:</b> ${esc(nombreFam(F))} ${pct(cuota(rm, F))} (${miles(rm.v[F] || 0)} votos de ${miles(rm.val)} válidos)${cambio(mun) != null ? `, ${pts(cambio(mun))} puntos desde ${esc(corto(a))}` : ""}. Esta sección: ${pct(cuota(r0, F))}${cambio(z) != null ? `, ${pts(cambio(z))} puntos desde ${esc(corto(a))}` : ""}.</p>` : "";
  const notas = `<p class="nota">Límite censal: puede cruzar una manzana o seguir una calle. Solo cuentan los tramos con longitud, no los contactos de esquina. Las vecinas van en el orden en que aparecen al recorrer el contorno. La longitud del tramo solo sirve para moverse. Cambio con la misma sección por código, sin comprobación de límites entre elecciones.${V.libre > 20 ? " Parte del contorno no toca ninguna sección de esta provincia (borde exterior o de otra provincia)." : ""} Votos de ${esc(corto(el))}, solo mesas.</p>`;
  if (!n) { box.innerHTML = `${chipsFam(fams, F)}<p class="que">Esta sección no comparte ningún tramo de límite con otra sección de la provincia.</p>${pieMun}${notas}`; engancharChips(box); return; }
  if (enTabla) { box.innerHTML = `${chipsFam(fams, F)}${tabla(cabT, filasTabla)}${pieMun}${notas}`; engancharChips(box); engancharIr(box); return; }
  // plano: la sección y sus vecinas, en un recuadro neutro
  const bb = V.vecinas.reduce((b, v) => [Math.min(b[0], v.f.bb[0]), Math.min(b[1], v.f.bb[1]), Math.max(b[2], v.f.bb[2]), Math.max(b[3], v.f.bb[3])], V.f.bb.slice());
  const fb = V.f.bb, pad = Math.max(fb[2] - fb[0], fb[3] - fb[1]) * 0.6;
  const cb = [Math.max(bb[0], fb[0] - pad), Math.max(bb[1], fb[1] - pad), Math.min(bb[2], fb[2] + pad), Math.min(bb[3], fb[3] + pad)];
  const W = 640, H = Math.round(W * clamp((cb[3] - cb[1]) / (cb[2] - cb[0]), 0.55, 1.1)), s = Math.min((W - 24) / (cb[2] - cb[0]), (H - 24) / (cb[3] - cb[1]));
  const ox = (W - s * (cb[2] - cb[0])) / 2, oy = (H - s * (cb[3] - cb[1])) / 2;
  const X = (x) => ox + (x - cb[0]) * s, Y = (y) => oy + (cb[3] - y) * s;
  const tramo = (v) => v.arcos.map((a) => { const p = V.P.arcos[a]; let d = ""; for (let j = 0; j < p.length; j += 2) d += `${j ? "L" : "M"}${X(p[j]).toFixed(1)} ${Y(p[j + 1]).toFixed(1)}`; return d; }).join("");
  const mitad = (v) => { const a = V.P.arcos[v.arcos[0]], j = 2 * Math.floor(a.length / 4); return [X(a[j]), Y(a[j + 1])]; };
  const cuotas = [r0, ...V.vecinas.map((v) => res(v.z, el))].filter(Boolean).map((r) => cuota(r, F));
  const vmx = Math.max(10, ...cuotas), relleno = (r) => (r ? css(mezcla(T.papel, C.colP(F), 0.12 + 0.78 * clamp(cuota(r, F) / vmx, 0, 1))) : "var(--suave)");
  const ordenV = V.vecinas.map((v, i) => [v, i]).sort((p, q) => (p[1] === k) - (q[1] === k));
  const vec = ordenV.map(([v, i]) => `<path class="cr-vecina ${i === k ? "on" : ""}" data-k="${i}" style="fill:${relleno(res(v.z, el))}" d="${dPoli(v.f.polis, V.P.arcos, X, Y)}"><title>${esc(nomCorto(v.z))}</title></path>`).join("");
  const yo = `<path class="cr-yo" style="fill:${relleno(r0)}" d="${dPoli(V.f.polis, V.P.arcos, X, Y)}"/>`;
  const costuras = V.vecinas.map((v, i) => `<path class="cr-costura ${i === k ? "on" : ""}" data-k="${i}" d="${tramo(v)}"/>`).join("");
  const marcas = V.vecinas.map((v, i) => { const [x, y] = mitad(v); return `<g class="cr-num ${i === k ? "on" : ""}" data-k="${i}" tabindex="0" role="button" aria-label="Tramo ${i + 1}: ${esc(nomCorto(v.z))}"><circle cx="${x}" cy="${y}" r="9"/><text x="${x}" y="${y + 3.6}" text-anchor="middle">${i + 1}</text></g>`; }).join("");
  const v = V.vecinas[k], r1 = res(v.z, el);
  const lado = (zz, r, titulo) => papeleta(esc(titulo), r ? `${miles(r.vot)} votantes, ${miles(r.val)} válidos` : "", filaFam(r, F) + (r ? fams.filter((f) => f !== F).slice(0, 2).map((f) => filaFam(r, f)).join("") : ""), cambio(zz) != null ? `${esc(nombreFam(F))}: ${pts(cambio(zz))} puntos desde ${esc(corto(a))}` : "");
  const dif = r1 && r0 ? cuota(r1, F) - cuota(r0, F) : null;
  box.innerHTML = `${chipsFam(fams, F)}
    <div class="cr-rejilla">
      <figure class="cr-plano"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Plano de la sección y sus ${n} vecinas, con los tramos de límite numerados">${vec}${yo}${costuras}${marcas}</svg>
        <figcaption>Color: % de ${esc(nombreFam(F))} en cada sección (más intenso, más alto, hasta ${pctEnt(vmx)}). La de trazo grueso es esta. ${n} vecinas con tramo compartido. Toca un número o una vecina.</figcaption></figure>
      <div class="cr-lados">
        <div class="cr-nav"><button type="button" class="btn peq" data-tramo="${(k - 1 + n) % n}" aria-label="Tramo anterior">‹</button><span>Tramo ${k + 1} de ${n}</span><button type="button" class="btn peq" data-tramo="${(k + 1) % n}" aria-label="Tramo siguiente">›</button><button type="button" class="btn peq" data-recorrer>${E.lamRecorre ? "Parar" : "Recorrer todos"}</button></div>
        <div class="cr-frente">${lado(z, r0, "Esta sección")}<div class="cr-cremallera" aria-hidden="true"><i></i></div>${lado(v.z, r1, nomCorto(v.z))}</div>
        <p class="titular-peq">${dif == null ? "Una de las dos no tiene resultado en esta elección." : Math.abs(dif) < 0.05 ? `Al otro lado del tramo ${k + 1}, ${esc(nombreFam(F))} saca prácticamente el mismo porcentaje (${pct(cuota(r1, F))} frente a ${pct(cuota(r0, F))}).` : `Al otro lado del tramo ${k + 1}, ${esc(nombreFam(F))} saca el ${pct(cuota(r1, F))} (${miles(r1.v[F] || 0)} votos), ${pts(dif)} puntos frente a esta sección (${pct(cuota(r0, F))}, ${miles(r0.v[F] || 0)} votos).`}</p>
        <button type="button" class="btn peq" data-ir="${v.z.id}">Abrir ${esc(nomCorto(v.z))}</button>
      </div>
    </div>
    <h2 class="lam-h2">Todas las vecinas, en el orden del contorno</h2>
    ${tabla(cabT, filasTabla)}${pieMun}${notas}`;
  engancharChips(box); engancharIr(box);
  const ir = (i) => C.alCambiar({ lamTramo: String(i) }, { mapa: false });
  box.querySelectorAll("[data-k]").forEach((g) => { g.onclick = () => ir(+g.dataset.k); g.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(+g.dataset.k); } }; });
  box.querySelectorAll("[data-tramo]").forEach((b) => (b.onclick = () => { E.lamRecorre = false; ir(+b.dataset.tramo); }));
  box.querySelector("[data-recorrer]").onclick = () => { E.lamRecorre = !E.lamRecorre; if (E.lamRecorre) ir((k + 1) % n); else ir(k); };
  C.resaltar([z.id, v.z.id]);
  clearTimeout(cremallera.t);
  if (E.lamRecorre && !MOV_REDUCIDO.matches) cremallera.t = setTimeout(() => { if (E.lamRecorre && E.pieza === "cremallera") ir((k + 1) % n); }, 2600);
}
function engancharIr(box) { box.querySelectorAll("[data-ir]").forEach((b) => (b.onclick = () => C.abrir(b.dataset.ir))); }

// ══ 09. La cantera de las elecciones ═════════════════════════════════════════════════════════════════════════════
function cantera(box, z, enTabla) {
  const { E, T } = C;
  const mun = z.nivel === "mu" ? z : zona(munDe(z.id));
  const PG = D.prov[mun.cod.slice(0, 2)];
  if (PG) for (const f of [...PG.sec, ...PG.mu]) { const zz = zona(f.id); if (zz && !zz.fd) Object.defineProperty(zz, "fd", { value: f, configurable: true }); }
  const secs = C.secsDe(mun.cod).filter((s) => s.fd);
  if (secs.length < 2) { box.innerHTML = `<p class="que">Este municipio tiene una sola sección: la cantera necesita varias para dibujar un patrón.</p>`; return; }
  const els = D.elecciones.filter((e) => res(mun, e.id));
  const fams = [...new Set(els.flatMap((e) => Object.keys(res(mun, e.id).v)))].filter((f) => f !== "OTROS" && els.filter((e) => (res(mun, e.id).v[f] || 0) > 0).length >= 2)
    .sort((a, b) => (res(mun, els.at(-1).id).v[b] || 0) - (res(mun, els.at(-1).id).v[a] || 0));
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : famInicial(mun, els.at(-1).id, fams);
  const sondaId = (E.lamSonda && zona(E.lamSonda)?.nivel === "se" && dentroDe(E.lamSonda, mun.id)) ? E.lamSonda : z.nivel === "se" ? z.id : null;
  // correspondencia: mismo CUSEC y censo parecido al de 2023 (±30 %)
  const ref23 = (s) => { for (const e of [...D.elecciones].reverse()) if (conSec(e.id) && res(s, e.id)) return res(s, e.id).censo; return null; };
  const corresponde = (s, el) => { const r = res(s, el); if (!r) return "sin"; const c0 = ref23(s); if (!c0 || !r.censo) return "ok"; return Math.abs(r.censo / c0 - 1) <= 0.3 ? "ok" : "censo"; };
  const vals = []; for (const e of els) if (conSec(e.id)) for (const s of secs) { const r = res(s, e.id); if (r && corresponde(s, e.id) === "ok") vals.push(cuota(r, F)); }
  vals.sort((a, b) => a - b);
  const vmax = Math.max(5, Math.ceil((vals[Math.floor(vals.length * 0.98)] ?? 20) / 5) * 5);
  const color = (v) => mezcla(T.papel, C.colP(F), 0.1 + 0.9 * clamp(v / vmax, 0, 1));
  const sonda = sondaId ? zona(sondaId) : null;
  const lectura = (e) => {
    const rm = res(mun, e.id);
    if (!sonda) return { e, rm };
    if (!conSec(e.id)) return { e, rm, estado: "nivel" };
    const st = corresponde(sonda, e.id), r = res(sonda, e.id);
    return { e, rm, r: st === "ok" ? r : null, estado: st };
  };
  const filas = els.map(lectura);
  const leyenda = `<div class="ca-leyenda"><span>${esc(nombreFam(F))}, % de los votos en cada sección</span><span class="rampa" style="background:linear-gradient(90deg, ${css(color(0))}, ${css(color(vmax))})"></span><span class="num">0 %</span><span class="num">${vmax} % o más</span><span class="rayado"></span><span>sin dato o sin equivalencia comprobada</span></div>`;
  const txtFila = (x, i) => {
    const prev = filas.slice(0, i).reverse().find((y) => y.r);
    if (!sonda) return x.rm ? `${esc(mun.nombre)}: ${pct(cuota(x.rm, F))} (${miles(x.rm.v[F] || 0)} votos)` : "";
    if (x.estado === "nivel") return `Sin secciones (provisional). ${esc(mun.nombre)}: ${pct(cuota(x.rm, F))}`;
    if (x.estado === "sin") return "Sin dato con este código";
    if (x.estado === "censo") return "Sin equivalencia comprobada (el censo cambia más del 30 %)";
    return `${pct(cuota(x.r, F))}, ${miles(x.r.v[F] || 0)} votos de ${miles(x.r.vot)} votantes${prev ? `, ${pts(cuota(x.r, F) - cuota(prev.r, F))} desde ${esc(corto(prev.e.id))}` : ""}. Municipio ${pct(cuota(x.rm, F))}`;
  };
  const opcionesSonda = secs.slice().sort((a, b) => a.cod.localeCompare(b.cod)).map((s) => `<option value="${s.id}" ${s.id === sondaId ? "selected" : ""}>${esc(nomCorto(s))}</option>`).join("");
  const cab = `${chipsFam(fams, F)}<div class="mandos-graf"><label class="sel-et">Sonda <select class="sel-peq" data-sonda><option value="">Ninguna</option>${opcionesSonda}</select></label>
    <div class="alternar" role="group" aria-label="Vista"><button type="button" data-vista="oblicua" aria-pressed="${E.lamVista !== "planta"}">Oblicua</button><button type="button" data-vista="planta" aria-pressed="${E.lamVista === "planta"}">En planta, dos láminas</button></div></div>`;
  const notas = `<p class="nota">Cada lámina es la misma planta del municipio con las secciones de 2023. La separación entre láminas sigue los días entre elecciones, con un mínimo para que se vean. El grosor y el volumen no miden nada. Correspondencia: mismo código de sección y censo a menos de un 30 % del más reciente. ${conSec("202611") ? "El 29-N, provisional, también va por sección." : "Las secciones llegan hasta 2023. El 29-N provisional solo da el municipio entero."}</p>`;
  const tablaHtml = tabla(["Elección", `${esc(mun.nombre)}`, sonda ? esc(nomCorto(sonda)) : "Sonda"], filas.map((x, i) => `<tr><th scope="row">${esc(corto(x.e.id))}</th><td class="num">${x.rm ? `${pct(cuota(x.rm, F))} <small>(${miles(x.rm.v[F] || 0)})</small>` : "–"}</td><td>${sonda ? txtFila(x, i) : "Elige una sección"}</td></tr>`));
  if (enTabla) { box.innerHTML = cab + tablaHtml + notas; enganchar(); return; }
  box.innerHTML = `${cab}<div class="ca-escena"><canvas class="ca-lienzo" role="img" aria-label="Láminas de ${els.length} elecciones de ${esc(mun.nombre)}, ${esc(nombreFam(F))}"></canvas><ol class="ca-lecturas"></ol></div>${leyenda}
    <p class="que">${sonda ? `Sonda en ${esc(nomCorto(sonda))}. Toca otra sección en cualquier lámina para moverla.` : "Toca una sección en cualquier lámina para clavar la sonda."}</p>${notas}`;
  enganchar();
  function enganchar() {
    engancharChips(box);
    box.querySelector("[data-sonda]").onchange = (e) => C.alCambiar({ lamSonda: e.target.value || null }, { mapa: false });
    box.querySelectorAll("[data-vista]").forEach((b) => (b.onclick = () => C.alCambiar({ lamVista: b.dataset.vista }, { mapa: false })));
  }
  // ── dibujo ──
  const cv = box.querySelector(".ca-lienzo"), lect = box.querySelector(".ca-lecturas");
  const dpr = Math.min(2, devicePixelRatio || 1), Wc = cv.clientWidth || 640, movil = Wc < 560;
  const planta = E.lamVista === "planta";
  const bb = secs.reduce((b, s) => [Math.min(b[0], s.fd.bb[0]), Math.min(b[1], s.fd.bb[1]), Math.max(b[2], s.fd.bb[2]), Math.max(b[3], s.fd.bb[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const asp = (bb[3] - bb[1]) / (bb[2] - bb[0]);
  const capas = planta ? [els.find((e) => e.id === (conSec(E.desde) ? E.desde : els.filter((x) => conSec(x.id)).at(-2)?.id)) || els[0], els.filter((x) => conSec(x.id)).at(-1)] : els;
  let Hc, trans;
  if (planta) {
    const w = (Wc - 30) / 2, s = Math.min(w / (bb[2] - bb[0]), 360 / (bb[3] - bb[1]));
    Hc = Math.round(s * (bb[3] - bb[1]) + 40);
    trans = capas.map((_, i) => ({ a: s, c: 0, d: -s, e: 10 + i * (w + 10) - bb[0] * s, f: 28 + bb[3] * s, top: 28 }));
  } else {
    const ancho = (Wc - 104) * 0.72, sx = ancho / (bb[2] - bb[0]), prof = clamp(ancho * asp * 0.3, 44, 96), shear = (Wc - 104) * 0.22, gapMin = prof * 0.62;
    const t0 = new Date(els[0].fecha || "2011-11-20"), t1 = new Date(els.at(-1).fecha || "2026-11-29");
    const dias = els.map((e) => (new Date(e.fecha) - t0) / 864e5), total = (t1 - t0) / 864e5 || 1;
    const alto = Math.max(movil ? 240 : 320, (els.length - 1) * gapMin * 1.35), ys = []; let ultimo = Infinity;
    dias.forEach((d, i) => { let y = 20 + prof + alto * (1 - d / total); if (y > ultimo - gapMin && i) y = ultimo - gapMin; ys.push(y); ultimo = y; });
    const desplaz = Math.max(0, 20 + prof - Math.min(...ys)); ys.forEach((_, i) => (ys[i] += desplaz));
    Hc = Math.round(Math.max(...ys) + 30);
    // x' = x0 + sx·(x−bx0) + shear·v ;  y' = yL − prof·v, con v = (y−by0)/(by1−by0)
    trans = ys.map((yL) => { const k = 1 / (bb[3] - bb[1]); return { a: sx, c: shear * k, d: -prof * k, e: 96 - sx * bb[0] - shear * k * bb[1], f: yL + prof * k * bb[1], top: yL - prof }; });
  }
  cv.style.height = Hc + "px"; cv.width = Wc * dpr; cv.height = Hc * dpr;
  const g = cv.getContext("2d");
  const rayado = (() => { const p = document.createElement("canvas"); p.width = p.height = 8; const q = p.getContext("2d"); q.fillStyle = css(mezcla(T.papel, T.gris, 0.12)); q.fillRect(0, 0, 8, 8); q.strokeStyle = css(mezcla(T.papel, T.gris, 0.55)); q.lineWidth = 1; q.beginPath(); q.moveTo(0, 8); q.lineTo(8, 0); q.stroke(); return g.createPattern(p, "repeat"); })();
  const capaDe = (i) => capas[i].id;
  function dibujar() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wc, Hc);
    capas.forEach((e, i) => {
      const t = trans[i], el = e.id;
      g.setTransform(dpr * t.a, 0, dpr * t.c, dpr * t.d, dpr * t.e, dpr * t.f);
      const lw = 1 / Math.abs(t.a);
      // sombra de la lámina
      for (const s of secs) {
        const st = conSec(el) ? corresponde(s, el) : "nivel";
        const r = res(s, el);
        g.fillStyle = st === "ok" ? css(color(cuota(r, F))) : rayado;
        if (st === "nivel") g.fillStyle = css(mezcla(T.papel, color(cuota(res(mun, el), F)), 0.75));
        g.fill(s.fd.path);
      }
      if (!conSec(el)) { g.fillStyle = rayado; g.globalAlpha = 0.55; for (const s of secs) g.fill(s.fd.path); g.globalAlpha = 1; }
      g.lineWidth = lw * 0.6; g.strokeStyle = css(T.papel); for (const s of secs) g.stroke(s.fd.path);
      g.lineWidth = lw * 1.4; g.strokeStyle = css(mezcla(T.papel, T.tinta, 0.55)); if (mun.fd) g.stroke(mun.fd.path);
      if (sonda?.fd) { g.lineWidth = lw * 2.4; g.strokeStyle = css(T.tinta); g.stroke(sonda.fd.path); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.font = "600 11.5px Inter, sans-serif"; g.fillStyle = css(T.tinta2); g.textBaseline = "middle";
      const yl = planta ? 14 : t.f + t.d * bb[3] + (t.d * (bb[1] - bb[3])) * 0.0;
      if (planta) { g.textAlign = "left"; g.fillText(corto(el), t.e + t.a * bb[0], 14); }

    });
    if (!planta) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = "600 11.5px Inter, sans-serif"; g.textAlign = "right"; g.textBaseline = "middle";
      capas.forEach((e, i) => { const t = trans[i], x = t.e + t.a * bb[0] + t.c * bb[1], y = t.f + t.d * bb[1];
        g.lineWidth = 3; g.strokeStyle = css(T.papel); g.strokeText(corto(e.id), x - 8, y); g.fillStyle = css(T.tinta2); g.fillText(corto(e.id), x - 8, y); }); }
    // sonda: raya vertical por el centro de la sección en todas las láminas
    if (sonda?.fd && !planta) {
      const [cx, cy] = sonda.fd.c; const P = trans.map((t) => [t.a * cx + t.c * cy + t.e, t.d * cy + t.f]);
      g.strokeStyle = css(T.tinta); g.lineWidth = 1.4; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.lineTo(P.at(-1)[0], P.at(-1)[1] - 18); g.stroke(); g.setLineDash([]);
      P.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, 3.4, 0, 6.3); g.fillStyle = filas[i].r ? css(T.tinta) : css(T.papel); g.fill(); g.strokeStyle = css(T.tinta); g.lineWidth = 1.4; g.stroke(); });
    }
  }
  dibujar();
  // lecturas al lado de cada lámina
  lect.innerHTML = capas.slice().reverse().map((e) => { const i = capas.indexOf(e); const x = filas[els.indexOf(e)]; const t = trans[i]; const y = planta ? null : t.f + t.d * (bb[1] + bb[3]) / 2;
    return `<li style="${y != null && !movil ? `top:${y}px` : ""}" class="${x.r ? "" : sonda ? "hueco" : ""}"><b>${esc(corto(e.id))}</b><span>${txtFila(x, els.indexOf(e))}</span></li>`; }).join("");
  lect.classList.add("en-lista");
  // tocar una sección en cualquier lámina
  cv.onclick = (ev) => {
    const rc = cv.getBoundingClientRect(), mx = ev.clientX - rc.left, my = ev.clientY - rc.top;
    for (let i = capas.length - 1; i >= 0; i--) {
      const t = trans[i], det = t.a * t.d; // inversa de la afín (b = 0)
      const y = (my - t.f) / t.d, x = (mx - t.e - t.c * y) / t.a;
      if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue;
      const hit = secs.find((s) => x >= s.fd.bb[0] && x <= s.fd.bb[2] && y >= s.fd.bb[1] && y <= s.fd.bb[3] && g.isPointInPath(s.fd.path, x, y));
      void det;
      if (hit) { C.alCambiar({ lamSonda: hit.id }, { mapa: false }); return; }
    }
  };
  if (!MOV_REDUCIDO.matches && box.closest(".lamina")?.classList.contains("entra")) cv.classList.add("sube");
}

// ══ 02. El acta con doblez ════════════════════════════════════════════════════════════════════════════════════════
function acta(box, z, enTabla) {
  const { E, T } = C;
  const cont = z.nivel === "es" || z.nivel === "ca" || z.nivel === "pr" ? z : zona("pr:" + provDe(z.id));
  const marcado = z.nivel === "mu" ? z.id : z.nivel === "di" || z.nivel === "se" ? munDe(z.id) : null;
  const muns = [...D.Z.values()].filter((m) => m.nivel === "mu" && (cont.id === "es" || dentroDe(m.id, cont.id)));
  const B = E.el, opA = D.elecciones.filter((e) => e.id !== B);
  const A = E.lamDesde && E.lamDesde !== B ? E.lamDesde : (E.desde && E.desde !== B ? E.desde : opA.at(-1).id);
  const comp = (() => { const a = new Set(presentes(A)), b = new Set(presentes(B)); return [...a].filter((f) => f !== "OTROS" && b.has(f)); })().sort((x, y) => (res(zona("es"), B).v[y] || 0) - (res(zona("es"), B).v[x] || 0));
  const F = E.lamFam && comp.includes(E.lamFam) ? E.lamFam : famInicial(cont, B, comp);
  const fuera = [], dentro = [];
  for (const m of muns) {
    const ra = res(m, A), rb = res(m, B);
    if (!ra || !rb || !ra.val || !rb.val) { fuera.push({ m, por: "sin" }); continue; }
    if (rb.mesas != null && rb.mesasEsc != null && rb.mesasEsc < rb.mesas) { fuera.push({ m, por: "pendiente", vot: rb.vot }); continue; }
    const dv = (rb.v[F] || 0) - (ra.v[F] || 0), dp = cuota(rb, F) - cuota(ra, F);
    dentro.push({ m, ra, rb, dv, dp, vot: rb.vot });
  }
  const Q = { "sube-menos": [], "sube-mas": [], "baja-menos": [], "baja-mas": [], pliegue: [] };
  for (const u of dentro) Q[u.dv === 0 || u.dp === 0 ? "pliegue" : `${u.dp > 0 ? "sube" : "baja"}-${u.dv > 0 ? "mas" : "menos"}`].push(u);
  const totVot = dentro.reduce((s, u) => s + u.vot, 0) || 1;
  const resumen = (k) => { const l = Q[k], v = l.reduce((s, u) => s + u.vot, 0); return { n: l.length, v, p: (100 * v) / totVot }; };
  const ETQ = { "sube-menos": ["Sube el %", "menos votos"], "sube-mas": ["Sube el %", "más votos"], "baja-menos": ["Baja el %", "menos votos"], "baja-mas": ["Baja el %", "más votos"] };
  const pend = fuera.filter((x) => x.por === "pendiente");
  const cab = `${chipsFam(comp, F)}<div class="mandos-graf">${selEleccion("lamDesde", A, opA, "De")}<span class="sel-et">a <b>${esc(corto(B))}</b> <small>(la de la línea de arriba)</small></span>
    <label class="sel-et buscar-acta">Buscar <input type="search" class="sel-peq" data-buscar-acta placeholder="Municipio" value="${esc(E.lamBuscar || "")}" list="acta-lista" autocomplete="off"></label><datalist id="acta-lista">${dentro.slice().sort((a, b) => b.vot - a.vot).slice(0, 400).map((u) => `<option value="${esc(u.m.nombre)}">`).join("")}</datalist></div>`;
  const nota = `<p class="nota">Cuenta, no causa: los votos y el porcentaje van atados (porcentaje = votos de ${esc(nombreFam(F))} / votos válidos), así que se cruzan como un saldo contable. Válidos de las dos fechas en el lomo. Mismo municipio por código, familia armonizada entre elecciones. ${miles(dentro.length)} municipios comparables de ${miles(muns.length)}.${pend.length ? ` Fuera ${miles(pend.length)} con mesas pendientes de escrutar en ${esc(corto(B))} (${miles(pend.reduce((s, x) => s + (x.vot || 0), 0))} votantes).` : ""}${fuera.length - pend.length ? ` Fuera ${miles(fuera.length - pend.length)} sin resultado en una de las dos.` : ""} El tamaño de cada punto, sus votantes en ${esc(corto(B))}.</p>`;
  const sel = (E.lamBuscar && dentro.find((u) => normal(u.m.nombre) === normal(E.lamBuscar))) || (marcado && dentro.find((u) => u.m.id === marcado)) || null;
  const lomo = (u) => !u ? "" : `<div class="lomo"><div class="lomo-cab"><b>${esc(u.m.nombre)}</b><small>${esc(zona(u.m.padre)?.nombre || "")}</small><button type="button" class="btn peq" data-ir="${u.m.id}">Abrir en el mapa</button></div>
    <div class="lomo-dos">${[[A, u.ra], [B, u.rb]].map(([e, r]) => `<div><small>${esc(corto(e))}</small><b>${pct(cuota(r, F))}</b><span>${miles(r.v[F] || 0)} votos de ${miles(r.val)} válidos</span></div>`).join("")}
    <div class="lomo-d"><small>Cambio</small><b>${pts(u.dp)} puntos</b><span>${u.dv >= 0 ? "+" : "−"}${miles(Math.abs(u.dv))} votos</span></div></div></div>`;
  const filasT = (l) => l.slice().sort((a, b) => b.vot - a.vot).map((u) => `<tr><th scope="row"><button type="button" class="enlace" data-ir="${u.m.id}">${esc(u.m.nombre)}</button></th><td class="num">${pct(cuota(u.ra, F))}</td><td class="num">${pct(cuota(u.rb, F))}</td><td class="num">${pts(u.dp)}</td><td class="num">${u.dv >= 0 ? "+" : "−"}${miles(Math.abs(u.dv))}</td><td class="num">${miles(u.ra.val)} → ${miles(u.rb.val)}</td></tr>`);
  const cabT = ["Municipio", `% ${esc(corto(A))}`, `% ${esc(corto(B))}`, "Puntos", "Votos", "Válidos"];
  const abierto = E.lamCuad && Q[E.lamCuad] ? E.lamCuad : null;
  const resumenTabla = tabla(["Cuadrante", "Municipios", "Votantes", "Del conjunto"], [...Object.keys(ETQ), "pliegue"].map((k) => { const s = resumen(k); return `<tr><th scope="row"><button type="button" class="enlace" data-cuad="${k}">${k === "pliegue" ? "Sobre el pliegue (cambio cero)" : `${ETQ[k][0]}, ${ETQ[k][1]}`}</button></th><td class="num">${miles(s.n)}</td><td class="num">${miles(s.v)}</td><td class="num">${pct(s.p)}</td></tr>`; }));
  const lista = abierto ? `<h2 class="lam-h2">${abierto === "pliegue" ? "Sobre el pliegue" : `${ETQ[abierto][0]}, ${ETQ[abierto][1]}`}: ${miles(Q[abierto].length)} municipios</h2>${tabla(cabT, filasT(Q[abierto]).slice(0, 300), Q[abierto].length > 300 ? "Los 300 con más votantes. Busca uno para ver su lomo." : "")}` : "";
  if (enTabla) { box.innerHTML = cab + resumenTabla + lomo(sel) + lista + nota; engancharActa(); return; }
  const s = (k) => resumen(k);
  const cuad = (k, pos) => { const r = s(k); return `<button type="button" class="ac-cuad ${pos} ${abierto === k ? "on" : ""}" data-cuad="${k}"><span class="ac-q">${ETQ[k][0]}<br><b>${ETQ[k][1]}</b></span><span class="ac-n"><b>${miles(r.n)}</b> municipios</span><span class="ac-v">${miles(r.v)} votantes, ${pct(r.p)} del conjunto</span></button>`; };
  const pl = s("pliegue");
  box.innerHTML = `${cab}<div class="ac-hoja"><canvas class="ac-lienzo" aria-hidden="true"></canvas>
      ${cuad("sube-menos", "no")}${cuad("sube-mas", "ne")}${cuad("baja-menos", "so")}${cuad("baja-mas", "se")}
      <span class="ac-eje ac-arriba">Sube el %</span><span class="ac-eje ac-abajo">Baja el %</span><span class="ac-eje ac-izq">Menos votos</span><span class="ac-eje ac-der">Más votos</span>
      <div class="ac-punta" hidden></div></div>
    <p class="ac-pliegue"><button type="button" class="enlace" data-cuad="pliegue">Sobre el pliegue: ${miles(pl.n)} municipios con cambio cero en votos o en porcentaje (${miles(pl.v)} votantes)</button></p>
    ${lomo(sel)}${lista}${nota}`;
  engancharActa();
  // puntos: x = cambio relativo de votos (escala simétrica de raíz), y = cambio en puntos (raíz)
  const hoja = box.querySelector(".ac-hoja"), cv = box.querySelector(".ac-lienzo"), punta = box.querySelector(".ac-punta");
  const W = hoja.clientWidth, H = hoja.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const rel = (u) => (u.ra.v[F] ? u.dv / u.ra.v[F] : u.dv > 0 ? 1 : 0);
  const mxR = Math.max(0.05, ...dentro.map((u) => Math.abs(rel(u))).sort((a, b) => a - b).slice(Math.floor(dentro.length * 0.97), Math.floor(dentro.length * 0.97) + 1));
  const mxP = Math.max(1, ...dentro.map((u) => Math.abs(u.dp)).sort((a, b) => a - b).slice(Math.floor(dentro.length * 0.97), Math.floor(dentro.length * 0.97) + 1));
  const sq = (v, m) => Math.sign(v) * Math.sqrt(clamp(Math.abs(v) / m, 0, 1));
  const vmx = Math.max(...dentro.map((u) => u.vot), 1);
  const P = dentro.map((u) => ({ u, x: W / 2 + sq(rel(u), mxR) * (W / 2 - 14), y: H / 2 - sq(u.dp, mxP) * (H / 2 - 14), r: 1.3 + 9 * Math.sqrt(u.vot / vmx) }));
  // papel doblado: sombras suaves en los pliegues
  const [tr, tg, tb] = T.tinta, pli = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(${tr},${tg},${tb},${T.oscuro ? 0.1 : 0.05})`); gr.addColorStop(1, `rgba(${tr},${tg},${tb},0)`); return gr; };
  g.fillStyle = pli(W / 2, 0, W / 2 + 28, 0); g.fillRect(W / 2, 0, 28, H); g.fillStyle = pli(0, H / 2, 0, H / 2 + 22); g.fillRect(0, H / 2, W, 22);
  g.strokeStyle = css(mezcla(T.papel, T.tinta, 0.35)); g.setLineDash([5, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke(); g.setLineDash([]);
  const col = C.colP(F);
  for (const p of P.sort((a, b) => b.r - a.r)) { g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.2832); g.fillStyle = css(mezcla(T.papel, col, 0.55)); g.globalAlpha = 0.8; g.fill(); g.globalAlpha = 1; if (p.r > 3) { g.lineWidth = 0.8; g.strokeStyle = css(T.papel); g.stroke(); } }
  if (sel) { const p = P.find((q) => q.u === sel); if (p) { g.beginPath(); g.arc(p.x, p.y, p.r + 3, 0, 6.2832); g.lineWidth = 2; g.strokeStyle = css(T.tinta); g.stroke(); g.font = "650 12px Inter, sans-serif"; g.fillStyle = css(T.tinta); g.textAlign = p.x > W / 2 ? "right" : "left"; g.lineWidth = 3.5; g.strokeStyle = css(T.papel); const tx = p.x + (p.x > W / 2 ? -p.r - 6 : p.r + 6); g.strokeText(sel.m.nombre, tx, p.y + 4); g.fillText(sel.m.nombre, tx, p.y + 4); } }
  const cerca = (mx, my) => { let b = null, d = 1e9; for (const p of P) { const e = Math.hypot(p.x - mx, p.y - my) - p.r; if (e < d) { d = e; b = p; } } return d < 6 ? b : null; };
  hoja.onpointermove = (ev) => { const rc = hoja.getBoundingClientRect(), p = cerca(ev.clientX - rc.left, ev.clientY - rc.top); if (!p) { punta.hidden = true; return; } punta.hidden = false; punta.style.left = `${clamp(p.x, 80, W - 80)}px`; punta.style.top = `${p.y - p.r - 8}px`; punta.innerHTML = `<b>${esc(p.u.m.nombre)}</b> ${pct(cuota(p.u.ra, F))} → ${pct(cuota(p.u.rb, F))}, ${p.u.dv >= 0 ? "+" : "−"}${miles(Math.abs(p.u.dv))} votos`; };
  hoja.onpointerleave = () => (punta.hidden = true);
  cv.onclick = (ev) => { const rc = hoja.getBoundingClientRect(), p = cerca(ev.clientX - rc.left, ev.clientY - rc.top); if (p) C.alCambiar({ lamBuscar: p.u.m.nombre }, { mapa: false }); };
  function engancharActa() {
    engancharChips(box); engancharSel(box); engancharIr(box);
    box.querySelectorAll("[data-cuad]").forEach((b) => (b.onclick = (e) => { if (e.target.closest("canvas")) return; C.alCambiar({ lamCuad: E.lamCuad === b.dataset.cuad ? null : b.dataset.cuad }, { mapa: false }); }));
    const inp = box.querySelector("[data-buscar-acta]");
    inp.onchange = () => C.alCambiar({ lamBuscar: inp.value || null }, { mapa: false });
  }
}

// ══ 07. El telar de los ingresos ═════════════════════════════════════════════════════════════════════════════════
const FUENTES = [["f_salario", "Salarios"], ["f_pensiones", "Pensiones"], ["f_desempleo", "Prestaciones por desempleo"], ["f_otras_prest", "Otras prestaciones"], ["f_otros", "Otros ingresos"]];
function telar(box, z, enTabla) {
  const { E, T } = C;
  const mun = z.nivel === "mu" ? null : zona(munDe(z.id));
  const opciones = [];
  if (mun?.demo) opciones.push(mun);
  if (z.nivel === "se") { const ds = C.secsDe(z.cod.slice(0, 5)).filter((s) => s.id !== z.id && s.demo?.renta_pp != null && !s.calidad?.includes("renta_heredada")); ds.sort((a, b) => Math.abs(a.demo.renta_pp - z.demo.renta_pp) - Math.abs(b.demo.renta_pp - z.demo.renta_pp)); opciones.push(...ds.slice(-3).reverse(), ...ds.slice(0, 2)); }
  if (z.nivel === "mu") { const ms = [...D.Z.values()].filter((m) => m.nivel === "mu" && m.id !== z.id && m.demo?.renta_pp != null && m.cod.startsWith(z.cod.slice(0, 2))).sort((a, b) => (b.pob || 0) - (a.pob || 0)); opciones.push(...ms.slice(0, 6)); }
  const cmp = E.cmp && zona(E.cmp)?.demo ? zona(E.cmp) : null; if (cmp && !opciones.includes(cmp)) opciones.unshift(cmp);
  const b = (E.lamOtra && zona(E.lamOtra)?.demo ? zona(E.lamOtra) : null) || opciones[0];
  if (!z.demo) { box.innerHTML = `<p class="que">Sin datos de renta para esta zona.</p>`; return; }
  const tiras = [z, b].filter(Boolean);
  const modo = E.lamTelar === "euros" ? "euros" : "comp";
  const heredada = (x) => x.calidad?.includes("renta_heredada");
  const tono = [0.92, 0.72, 0.52, 0.36, 0.2].map((t) => mezcla(T.papel, T.sepia, t));
  const fam = famInicial(z, E.el, null);
  const desde = E.desde && E.desde !== E.el ? E.desde : null;
  const nom = (x) => (x.nivel === "se" ? nomCorto(x) : x.nombre);
  const cab = `<div class="mandos-graf"><label class="sel-et">Junto a <select class="sel-peq" data-otra>${opciones.map((o) => `<option value="${o.id}" ${o === b ? "selected" : ""}>${esc(nom(o))}${o === mun ? " (municipio entero)" : ""}</option>`).join("")}</select></label>
    <div class="alternar" role="group" aria-label="Escala"><button type="button" data-telar="comp" aria-pressed="${modo === "comp"}">Composición (misma anchura)</button><button type="button" data-telar="euros" aria-pressed="${modo === "euros"}">Euros por persona (escala común)</button></div></div>`;
  const notas = `<p class="nota">Atlas de Distribución de Renta de los Hogares 2024 (INE), residentes. Las cuotas por fuente son de la renta bruta y la renta por persona es neta: no se multiplican para dar euros por fuente, por eso la tira en euros va lisa. Cada cuota es la publicada, redondeada. Si no suman 100 se deja el hueco a la vista y no se inventa un resto. Las zonas con renta heredada (menos de 100 habitantes) no entran.${tiras.some(heredada) ? " Una de las dos tiene renta heredada: se enseña, marcada, pero no se compara." : ""} El voto va aparte: ninguna franja corresponde a una fuerza política.</p>`;
  const filasT = tiras.map((x) => `<tr><th scope="row">${esc(nom(x))}</th>${FUENTES.map(([k]) => `<td class="num">${x.demo[k] == null ? "sin dato" : pct(x.demo[k])}</td>`).join("")}<td class="num">${x.demo.renta_pp == null ? "–" : `${miles(x.demo.renta_pp)} €`}</td></tr>`);
  const tablaH = tabla(["", ...FUENTES.map(([, t]) => t), "Renta neta por persona"], filasT);
  const votos = `<h2 class="lam-h2">Su voto, aparte</h2><div class="te-votos">${tiras.map((x) => { const r = res(x, E.el), a = desde ? res(x, desde) : null; const fs = r ? Object.keys(r.v).filter((f) => f !== "OTROS").sort((p, q) => r.v[q] - r.v[p]).slice(0, 3) : [];
    return papeleta(esc(nom(x)), r ? `${esc(corto(E.el))}: ${miles(r.vot)} votantes` : "", fs.map((f) => filaFam(r, f, a ? `${pts(cuota(r, f) - cuota(a, f))} desde ${esc(corto(desde))}` : null)).join("") || `<div class="pap-fila vacia">Sin resultado de ${esc(corto(E.el))}</div>`); }).join("")}</div>`;
  if (enTabla) { box.innerHTML = cab + tablaH + votos + notas; enganchar(); return; }
  const W = 640, alto = 46, gap = 64;
  const maxE = Math.max(...tiras.map((x) => x.demo.renta_pp || 0), 1);
  const defs = `<defs><pattern id="hilo" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 1.5h6M0 4.5h6" stroke="${css(T.papel)}" stroke-opacity=".28" stroke-width=".8"/><path d="M1.5 0v6" stroke="${css(T.tinta)}" stroke-opacity=".06" stroke-width=".8"/></pattern>
    <pattern id="raya" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${css(mezcla(T.papel, T.gris, 0.1))}"/><path d="M0 0v6" stroke="${css(mezcla(T.papel, T.gris, 0.5))}" stroke-width="1.2"/></pattern></defs>`;
  const svgTiras = tiras.map((x, i) => {
    const y = 26 + i * (alto + gap), d = x.demo;
    if (modo === "euros") {
      const w = d.renta_pp ? ((W - 150) * d.renta_pp) / maxE : 0;
      return `<text class="fuerte" x="0" y="${y - 8}">${esc(nom(x))}${heredada(x) ? " (renta heredada)" : ""}</text><rect x="0" y="${y}" width="${w}" height="${alto}" rx="3" fill="${css(tono[1])}"/><rect x="0" y="${y}" width="${w}" height="${alto}" rx="3" fill="url(#hilo)"/>
        <text class="medio" x="${w + 8}" y="${y + alto / 2 + 4}">${d.renta_pp ? `${miles(d.renta_pp)} € por persona` : "sin dato"}</text>`;
    }
    let x0 = 0; const suma = FUENTES.reduce((s, [k]) => s + (d[k] ?? 0), 0), esc100 = suma > 100 ? 100 / suma : 1;
    const bandas = FUENTES.map(([k, t], j) => {
      const v = d[k]; if (v == null) return "";
      const w = ((W - 4) * v * esc100) / 100, xx = x0; x0 += w;
      const dentro = w > 70, txt = `${t.replace("Prestaciones por desempleo", "Paro")} ${pctEnt(v)}`;
      return `<rect x="${xx}" y="${y}" width="${Math.max(0, w - 1.5)}" height="${alto}" fill="${css(tono[j])}"/><rect x="${xx}" y="${y}" width="${Math.max(0, w - 1.5)}" height="${alto}" fill="url(#hilo)"/>
        ${dentro ? `<text x="${xx + 7}" y="${y + 18}" class="te-b" fill="${j < 2 ? css(T.papel) : css(T.tinta)}">${esc(t.replace("Prestaciones por desempleo", "Paro"))}</text><text x="${xx + 7}" y="${y + 34}" class="te-b" fill="${j < 2 ? css(T.papel) : css(T.tinta)}">${pct(v)}</text>` : `<title>${esc(txt)}</title>`}`;
    }).join("");
    const hueco = x0 < W - 6 ? `<rect x="${x0}" y="${y}" width="${W - 4 - x0}" height="${alto}" fill="url(#raya)"><title>Hueco: las cuotas publicadas suman ${pct(suma)}</title></rect>` : "";
    return `<text class="fuerte" x="0" y="${y - 8}">${esc(nom(x))}${heredada(x) ? " (renta heredada, no se compara)" : ""}</text>${bandas}${hueco}<text x="${W - 4}" y="${y - 8}" text-anchor="end">suma publicada ${pct(suma)}</text>`;
  }).join("");
  const pequenas = modo === "comp" ? `<div class="percentiles">${FUENTES.map(([, t], j) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${css(tono[j])};margin-right:5px"></i>${esc(t)}</span>`).join("")}</div>` : "";
  const leer = (() => {
    if (tiras.length < 2 || modo !== "comp") return "";
    const [p, q] = tiras, dif = FUENTES.map(([k, t]) => [t, (p.demo[k] ?? 0) - (q.demo[k] ?? 0)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    const eur = p.demo.renta_pp && q.demo.renta_pp ? ` En euros por persona, ${miles(p.demo.renta_pp)} frente a ${miles(q.demo.renta_pp)}.` : "";
    return `<p class="titular-peq">La mayor diferencia de composición está en ${esc(dif[0].toLowerCase())}: ${pts(dif[1])} puntos de la renta bruta en ${esc(nom(p))} frente a ${esc(nom(q))}.${eur}</p>`;
  })();
  box.innerHTML = `${cab}${leer}<figure class="te-fig"><svg viewBox="-2 0 ${W + 6} ${26 + tiras.length * (alto + gap) - gap + 18}" role="img" aria-label="Tiras de renta de ${tiras.map((x) => esc(nom(x))).join(" y ")}">${defs}${svgTiras}</svg></figure>${pequenas}${votos}${notas}`;
  enganchar();
  function enganchar() {
    box.querySelector("[data-otra]").onchange = (e) => C.alCambiar({ lamOtra: e.target.value }, { mapa: false });
    box.querySelectorAll("[data-telar]").forEach((x) => (x.onclick = () => C.alCambiar({ lamTelar: x.dataset.telar }, { mapa: false })));
  }
  void fam;
}

// ══ 05. El mareógrafo de la participación ═══════════════════════════════════════════════════════════════════════
function marea(box, z, enTabla) {
  const { E, T } = C;
  const cont = z.nivel === "pr" ? z : z.nivel === "mu" ? z : zona(munDe(z.id));
  const opc = D.elecciones;
  let A = E.el, B = E.lamDesde && E.lamDesde !== A ? E.lamDesde : (E.desde && E.desde !== A ? E.desde : opc.filter((e) => e.id !== A).at(-1).id);
  // nivel común: secciones si las dos elecciones las tienen; si no, municipios de la provincia
  let nivel = conSec(A) && conSec(B) ? "se" : "mu";
  let base = nivel === "se" ? [...D.Z.values()].filter((s) => s.nivel === "se" && (cont.nivel === "pr" ? s.cod.startsWith(cont.cod) : s.cod.startsWith(cont.cod.slice(0, 5)))) : [...D.Z.values()].filter((m) => m.nivel === "mu" && m.cod.startsWith((cont.cod || "").slice(0, 2)));
  if (nivel === "se" && base.length < 8) { nivel = "mu"; base = [...D.Z.values()].filter((m) => m.nivel === "mu" && m.cod.startsWith(cont.cod.slice(0, 2))); }
  const ambito = nivel === "se" ? (cont.nivel === "pr" ? `la provincia de ${cont.nombre}` : cont.nombre) : `la provincia de ${zona("pr:" + cont.cod.slice(0, 2)).nombre}`;
  const unidad = nivel === "se" ? "secciones" : "municipios";
  const pendiente = (r) => r?.mesas != null && r.mesasEsc != null && r.mesasEsc < r.mesas;
  const us = [], fuera = [];
  for (const u of base) { const ra = res(u, A), rb = res(u, B); if (ra?.censo && rb?.censo && !pendiente(ra) && !pendiente(rb)) us.push({ u, a: ra, b: rb }); else fuera.push({ u, c: (ra || rb)?.censo || 0 }); }
  if (us.length < 3) { box.innerHTML = `<p class="que">No hay suficientes ${unidad} con las dos elecciones.</p>`; return; }
  const agA = us.reduce((s, x) => sumarRes(s, x.a), vacio());
  const nivel0 = E.lamNivel != null && E.lamNivel !== "" ? +E.lamNivel : Math.round(partic(agA) * 10) / 10;
  const L = clamp(nivel0, 0, 100);
  const yo = z.nivel === "se" && nivel === "se" ? us.find((x) => x.u.id === z.id) : z.nivel === "mu" && nivel === "mu" ? us.find((x) => x.u.id === z.id) : null;
  const lado = (k) => {
    const arr = us.map((x) => x[k]), N = arr.length, C0 = arr.reduce((s, r) => s + r.censo, 0), V0 = arr.reduce((s, r) => s + r.vot, 0);
    const enc = arr.filter((r) => (100 * r.vot) / r.censo >= L);
    const c = enc.reduce((s, r) => s + r.censo, 0), v = enc.reduce((s, r) => s + r.vot, 0);
    return { n: enc.length, N, c, C: C0, v, V: V0 };
  };
  const sa = lado("a"), sb = lado("b");
  const cab = `<div class="mandos-graf">${selEleccion("lamDesde", B, opc.filter((e) => e.id !== A), "Frente a")}<span class="sel-et">y <b>${esc(corto(A))}</b> <small>(la de la línea de arriba)</small></span>
    <label class="sel-et">Nivel <input type="number" class="sel-peq" data-nivel min="0" max="100" step="0.5" value="${dec1(L).replace(",", ".")}" style="width:5.5em"> %</label>
    <button type="button" class="btn peq" data-nivel-ref>Volver a la referencia (${pct(partic(agA))})</button></div>`;
  const pctN = (a, b) => (b ? (100 * a) / b : 0);
  const lect = (s, e) => `<div class="mr-lect"><h3>${esc(corto(e))}</h3><p class="arriba"><b>${miles(s.n)}</b> de ${miles(s.N)} ${unidad} <small>a ${dec1(L)} % o más</small></p><p><b>${miles(s.c)}</b> de ${miles(s.C)} en el censo <small>(${pct(pctN(s.c, s.C))})</small></p><p><b>${miles(s.v)}</b> votantes <small>de ${miles(s.V)}</small></p>
    <p class="abajo">Por debajo: ${miles(s.N - s.n)} ${unidad}, ${miles(s.C - s.c)} en el censo</p></div>`;
  const placa = yo ? `<div class="mr-placa"><b>${esc(nomCorto(yo.u))}</b><span>${esc(corto(B))}: ${pct(partic(yo.b))} (${miles(yo.b.vot)} de ${miles(yo.b.censo)})</span><span>${esc(corto(A))}: ${pct(partic(yo.a))} (${miles(yo.a.vot)} de ${miles(yo.a.censo)})</span><span>Cambio: ${pts(partic(yo.a) - partic(yo.b))} puntos, ${yo.a.vot >= yo.b.vot ? "+" : "−"}${miles(Math.abs(yo.a.vot - yo.b.vot))} votantes</span></div>` : "";
  const nota = `<p class="nota">Las mismas ${miles(us.length)} ${unidad} de ${esc(ambito)} en las dos elecciones (por código).${fuera.length ? ` Fuera ${miles(fuera.length)} sin dato en una de las dos o con mesas pendientes (${miles(fuera.reduce((s, x) => s + x.c, 0))} en el censo).` : ""} El umbral incluye el valor exacto y no se redondea. Nivel inicial: la participación de todas ellas en ${esc(corto(A))}, solo como referencia. Una ${unidad === "secciones" ? "sección pequeña cuenta como una sección" : "unidad pequeña cuenta como una"}: el censo dice cuánto pesa. Solo mesas, sin voto exterior.${nivel === "mu" && z.nivel !== "pr" ? " El 29-N no llega a sección: se comparan municipios." : ""}</p>`;
  if (enTabla) {
    const filas = us.slice().sort((p, q) => partic(q.a) - partic(p.a)).slice(0, 400).map((x) => `<tr class="${partic(x.a) >= L ? "" : "bajo"}"><th scope="row">${x.u.nivel === "se" ? `<button type="button" class="enlace" data-ir="${x.u.id}">${esc(nomCorto(x.u))}</button>` : esc(x.u.nombre)}</th><td class="num">${pct(partic(x.b))}</td><td class="num">${pct(partic(x.a))}</td><td class="num">${miles(x.a.censo)}</td></tr>`);
    box.innerHTML = `${cab}<div class="mr-dos">${lect(sb, B)}${lect(sa, A)}</div>${placa}${tabla(["", esc(corto(B)), esc(corto(A)), `Censo ${esc(corto(A))}`], filas, us.length > 400 ? "Las 400 con más participación." : "")}${nota}`;
    engancharMarea(); engancharIr(box); return;
  }
  const W = 620, H = 380, mt = 16, mb = 18, ml = 46;
  const todos = us.flatMap((x) => [partic(x.a), partic(x.b)]).sort((p, q) => p - q);
  const lo = Math.max(0, Math.floor((todos[Math.floor(todos.length * 0.01)] - 4) / 5) * 5), hi = Math.min(100, Math.ceil((todos[Math.ceil(todos.length * 0.99) - 1] + 4) / 5) * 5);
  const Y = (v) => mt + (H - mt - mb) * (1 - (clamp(v, lo, hi) - lo) / (hi - lo));
  const cols = [[B, "b", ml + 40], [A, "a", ml + 40 + (W - ml - 80) / 2 + 20]], cw = (W - ml - 80) / 2 - 20;
  const vmx = Math.max(...us.map((x) => x.a.censo));
  const puntos = cols.map(([e, k, x0]) => us.map((x, i) => { const r = x[k], p = partic(r), on = p >= L; const jx = x0 + ((i * 0.6180339) % 1) * cw, rr = 1.2 + 3.4 * Math.sqrt(r.censo / vmx);
    return `<circle cx="${jx.toFixed(1)}" cy="${Y(p).toFixed(1)}" r="${rr.toFixed(1)}" class="${on ? "mr-on" : "mr-off"}"/>`; }).join("")).join("");
  const yoPts = yo ? cols.map(([e, k, x0]) => { const i = us.indexOf(yo), jx = x0 + ((i * 0.6180339) % 1) * cw; return [jx, Y(partic(yo[k]))]; }) : null;
  const yoSvg = yoPts ? `<path d="M${yoPts[0][0]} ${yoPts[0][1]}L${yoPts[1][0]} ${yoPts[1][1]}" stroke="${css(T.tinta)}" stroke-width="1.2" stroke-dasharray="3 3" fill="none"/>${yoPts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${css(T.tinta)}" stroke="${css(T.papel)}" stroke-width="2"/>`).join("")}<text class="fuerte" x="${yoPts[1][0] + 9}" y="${yoPts[1][1] + 4}">${esc(z.nivel === "se" ? "Esta" : z.nombre)}</text>` : "";
  const ticks = [];
  for (let v = Math.ceil(lo / 10) * 10; v <= hi; v += 10) ticks.push(`<line x1="${ml}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="mr-tick"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end">${v} %</text>`);
  const cabCol = cols.map(([e, , x0]) => `<text class="fuerte" x="${x0 + cw / 2}" y="${H + 14}" text-anchor="middle">${esc(corto(e))}</text>`).join("");
  box.innerHTML = `${cab}<div class="mr-rejilla"><div class="mr-dos">${lect(sb, B)}${lect(sa, A)}</div>
    <figure class="mr-fig"><svg viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="Participación de ${us.length} ${unidad} en dos elecciones con la línea de nivel en ${dec1(L)} %">
      <rect class="mr-agua" x="${ml}" y="${Y(L)}" width="${W - ml}" height="${H - mb - Y(L)}"/>${ticks.join("")}${puntos}${yoSvg}${cabCol}
      <g class="mr-raya" tabindex="0" role="slider" aria-label="Nivel de participación" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${L}" aria-valuetext="${dec1(L)} %">
        <line x1="${ml - 4}" x2="${W}" y1="${Y(L)}" y2="${Y(L)}"/><rect x="${W - 74}" y="${Y(L) - 13}" width="74" height="26" rx="13"/><text x="${W - 37}" y="${Y(L) + 4.5}" text-anchor="middle">${dec1(L)} %</text><rect class="mr-asa" x="${ml}" y="${Y(L) - 12}" width="${W - ml}" height="24"/></g>
    </svg><figcaption>Arrastra la raya o usa las flechas. El área de cada punto, su censo. Arriba de la raya, ${unidad} a ese nivel o más.</figcaption></figure></div>${placa}${nota}`;
  engancharMarea(); engancharIr(box);
  // arrastre de la raya
  const svg = box.querySelector(".mr-fig svg"), raya = box.querySelector(".mr-raya");
  const aNivel = (cy) => { const rc = svg.getBoundingClientRect(), y = ((cy - rc.top) / rc.height) * (H + 22); return Math.round((lo + ((H - mb - y) / (H - mt - mb)) * (hi - lo)) * 2) / 2; };
  let arr = false, ult = 0;
  raya.onpointerdown = (e) => { arr = true; raya.setPointerCapture(e.pointerId); };
  raya.onpointermove = (e) => { if (!arr) return; const v = clamp(aNivel(e.clientY), lo, hi), now = performance.now(); if (v !== L && now - ult > 40) { ult = now; C.alCambiar({ lamNivel: String(v) }, { mapa: false }); box.querySelector(".mr-raya")?.focus({ preventScroll: true }); } };
  raya.onpointerup = () => (arr = false);
  svg.onclick = (e) => { if (e.target.closest(".mr-raya")) return; C.alCambiar({ lamNivel: String(clamp(aNivel(e.clientY), lo, hi)) }, { mapa: false }); };
  raya.onkeydown = (e) => { const d = { ArrowUp: 0.5, ArrowDown: -0.5, PageUp: 5, PageDown: -5 }[e.key]; if (d) { e.preventDefault(); C.alCambiar({ lamNivel: String(clamp(L + d, 0, 100)) }, { mapa: false }); box.querySelector(".mr-raya")?.focus({ preventScroll: true }); } };
  function engancharMarea() {
    engancharSel(box);
    const n = box.querySelector("[data-nivel]"); n.onchange = () => C.alCambiar({ lamNivel: n.value }, { mapa: false });
    box.querySelector("[data-nivel-ref]").onclick = () => C.alCambiar({ lamNivel: null }, { mapa: false });
  }
}

// ══ 17. El asiento de quita y pon ════════════════════════════════════════════════════════════════════════════════
let ESC = null;
const famDeSiglas = (s) => {
  const t = s.toUpperCase();
  if (/PODEMOS|\bPODEM\b|SUMAR|EN COM[ÚU]|COMUNS|\bIU\b|IU-|-IU|FRENTE AMPLI|FRONT AMPLI|FRONTE AMPLA|FRONTE ZABALA|^FA$|COMPROM/.test(t)) return "PODEMOS_SUMAR";
  if (/^UPN-PP$|^PP$|PARTIDO POPULAR/.test(t)) return "PP";
  if (/PSOE|^PSC/.test(t)) return "PSOE";
  if (/^VOX/.test(t)) return "VOX";
  if (/^ERC/.test(t)) return "ERC";
  if (/JXCAT|JUNTS/.test(t)) return "JUNTS_CIU";
  if (/PNV/.test(t)) return "PNV";
  if (/BILDU/.test(t)) return "BILDU";
  if (/B\.?N\.?G/.test(t)) return "BNG";
  if (/CCA|COALICI[ÓO]N CANARIA/.test(t)) return "CC";
  return "OTROS";
};
function reparto(cands, n, validos) {
  const eleg = cands.filter((c) => c.votos >= 0.03 * validos);
  const qs = eleg.flatMap((c) => Array.from({ length: n + 1 }, (_, d) => ({ q: c.votos / (d + 1), v: c.votos, id: c.id }))).sort((a, b) => b.q - a.q || b.v - a.v);
  const out = {}; for (const q of qs.slice(0, n)) out[q.id] = (out[q.id] || 0) + 1;
  const empate = n > 0 && qs[n] && qs[n].q === qs[n - 1].q && qs[n].v === qs[n - 1].v ? { a: qs[n - 1].id, b: qs[n].id } : null;
  return { out, empate };
}
/** Votos y escaños oficiales por candidatura y provincia del índice (provincias.candidaturas[el]), con la misma forma que escanos_29n.json. */
function escanosOficiales(el) {
  const Cd = D.candOficial?.[el]; if (!Cd?.prov) return null;
  const P = [...D.Z.values()].filter((x) => x.nivel === "pr").sort((a, b) => a.cod.localeCompare(b.cod));
  const op = Cd.oficial_prov || {}, idxCod = (cod) => D.provCod.indexOf(cod);
  const provs = P.map((x) => {
    const L = Cd.prov[x.cod]; if (!L) return null; const j = idxCod(x.cod);
    const validos = (op.votos_candidaturas?.[j] ?? 0) + (op.blancos?.[j] ?? 0);
    return { cod: x.cod, nombre: x.nombre, validos, escanos: L.reduce((s, c) => s + c[2], 0),
      candidaturas: L.map(([k, votos, esc2]) => ({ id: String(k), siglas: Cd.cat[k][0], nombre: Cd.cat[k][1], fam: Cd.cat[k][2], votos, esc: esc2 })) };
  }).filter(Boolean);
  const m = D.escanosMeta?.[el] || {};
  const prov = m.estado === "provisional";
  return { provincias: provs, oficial: true, provisional: prov,
    txtDatos: prov ? `Datos: ${m.fuente || "difusión provisional de Interior"}.` : "Datos: resultados definitivos de Interior por circunscripción, con voto exterior.",
    txtFuente: `${m.fuente || "Ministerio del Interior"}, candidaturas oficiales del índice del explorador` };
}
function asiento(box, z, enTabla) {
  const { E, T } = C;
  let ESC1 = escanosOficiales(E.el);
  if (!ESC1 && E.el === "202611") {
    if (!ESC) { box.innerHTML = `<p class="que">Cargando los escaños de la noche del 29-N…</p>`; fetch("datos_extra/escanos_29n.json").then((r) => r.json()).then((d) => { ESC = d; if (E.pieza === "asiento") asiento(box, z, enTabla); }).catch(() => (box.innerHTML = `<p class="aviso">No se pudieron cargar los escaños.</p>`)); return; }
    ESC1 = { provincias: ESC.provincias.map((p) => ({ ...p, candidaturas: p.candidaturas.map((c) => ({ ...c, fam: famDeSiglas(c.siglas) })) })), provisional: true,
      txtDatos: `Datos: noche del 29-N, ${miles(ESC.meta.mesas)} de ${miles(ESC.meta.mesas_total)} mesas, sin voto exterior.`, txtFuente: `${ESC.meta.fuente}, ${ESC.meta.archivo} (huella SHA-256 ${ESC.meta.sha256.slice(0, 12)}…)` };
  }
  if (!ESC1) { box.innerHTML = `<p class="que">No hay votos por candidatura y provincia para ${esc(corto(E.el))}.</p>`; return; }
  const ESCx = ESC1;
  // comprobación del motor: reproduce los escaños observados
  const fallos = ESCx.provincias.filter((p) => { const { out } = reparto(p.candidaturas, p.escanos, p.validos); return p.candidaturas.some((c) => (out[c.id] || 0) !== c.esc); });
  const total = ESCx.provincias.reduce((s, p) => s + p.escanos, 0);
  const elegibles = ESCx.provincias.filter((p) => p.cod !== "51" && p.cod !== "52").sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const ppZ = provDe(z.id) || (z.nivel === "ca" ? zona(z.hijos[0])?.cod : null);
  const codA = E.lamA && elegibles.some((p) => p.cod === E.lamA) ? E.lamA : elegibles.some((p) => p.cod === ppZ) ? ppZ : "28";
  let codB = E.lamB && E.lamB !== codA && elegibles.some((p) => p.cod === E.lamB) ? E.lamB : codA === "44" ? "42" : "44";
  const PA = ESCx.provincias.find((p) => p.cod === codA), PB = ESCx.provincias.find((p) => p.cod === codB);
  const MIN = 2, bloqueado = PB.escanos - 1 < MIN;
  const nomP = (p) => zona("pr:" + p.cod)?.nombre || p.nombre;
  const rA = reparto(PA.candidaturas, PA.escanos + 1, PA.validos), rB = bloqueado ? { out: {} } : reparto(PB.candidaturas, PB.escanos - 1, PB.validos);
  const sel = (k, cod, otro) => `<label class="sel-et">${k === "lamA" ? "Gana un escaño" : "Pierde un escaño"} <select class="sel-peq" data-sel="${k}">${elegibles.filter((p) => p.cod !== otro).map((p) => `<option value="${p.cod}" ${p.cod === cod ? "selected" : ""}>${esc(nomP(p))} (${p.escanos})</option>`).join("")}</select></label>`;
  const cab = `<p class="sello-motor ${fallos.length ? "mal" : ""}">${fallos.length ? `El motor no reproduce el reparto observado en ${fallos.length} provincias: el supuesto queda desactivado.` : `Motor comprobado: D'Hondt con la barrera del 3 % de los válidos de cada provincia reproduce los ${total} escaños observados en las ${ESCx.provincias.length} provincias de ${esc(corto(E.el))}.`} ${esc(ESCx.txtDatos)}</p>
    <div class="mandos-graf">${sel("lamA", codA, codB)}<button type="button" class="btn peq" data-cambiar aria-label="Intercambiar las dos provincias">⇄</button>${sel("lamB", codB, codA)}</div>`;
  const notas = `<p class="nota">Borrador aritmético con los mismos votos: no dice qué votaría nadie con otro reparto ni atribuye el cambio a ninguna reforma. Se conservan los ${total} escaños. Ceuta y Melilla eligen un solo escaño por mayoría y quedan fuera. Ninguna provincia baja de ${MIN} escaños en el ejercicio. Si hubiera empate exacto en el último cociente, se enseñan las dos salidas. Fuente: ${esc(ESCx.txtFuente)}.</p>`;
  if (fallos.length || bloqueado) { box.innerHTML = cab + `<p class="aviso">${bloqueado ? `${esc(nomP(PB))} tiene ${PB.escanos} escaños y no puede bajar de ${MIN} en este ejercicio. Elige otra provincia.` : ""}</p>` + notas; engancharSel(box); return; }
  const filas = (P, r, signo) => P.candidaturas.filter((c) => c.esc || r.out[c.id] || c.votos >= 0.03 * P.validos).sort((a, b) => b.votos - a.votos).map((c) => ({ c, obs: c.esc, bor: r.out[c.id] || 0, pct: (100 * c.votos) / P.validos, fam: c.fam || famDeSiglas(c.siglas) }));
  const fA = filas(PA, rA, 1), fB = filas(PB, rB, -1);
  const cambio = (fs) => fs.filter((x) => x.bor !== x.obs);
  const cA = cambio(fA), cB = cambio(fB);
  const frase1 = `Con un escaño más en ${nomP(PA)} (${PA.escanos + 1}) y uno menos en ${nomP(PB)} (${PB.escanos - 1}), y los mismos votos, ${cA.length ? `el escaño de más sería de ${enumerar(cA.map((x) => x.c.siglas))} en ${nomP(PA)}` : `${nomP(PA)} no cambiaría de dueño ningún escaño`}${cB.length ? ` y ${enumerar(cB.map((x) => x.c.siglas))} tendría uno menos en ${nomP(PB)}` : ""}.`;
  const neto = {}; for (const x of [...cA, ...cB]) neto[x.c.siglas] = (neto[x.c.siglas] || 0) + (x.bor - x.obs);
  const frase2 = Object.entries(neto).filter(([, v]) => v).length ? `En el total: ${Object.entries(neto).filter(([, v]) => v).map(([s, v]) => `${s} ${v > 0 ? "+" : "−"}${Math.abs(v)}`).join(", ")}. Siguen siendo ${total}.` : `En el total no cambiaría nada. Siguen siendo ${total}.`;
  const tablaP = (P, fs, r) => tabla(["Candidatura", "Votos", "% válidos", "Observado", "Borrador", "Cambio"], fs.map((x) => `<tr class="${x.bor !== x.obs ? "cambia" : ""}"><th scope="row"><i class="pt" style="--c:${colorFam(x.fam)}"></i>${esc(x.c.siglas)}</th><td class="num">${miles(x.c.votos)}</td><td class="num">${pct(x.pct)}</td><td class="num">${x.obs}</td><td class="num">${x.bor}</td><td class="num">${x.bor === x.obs ? "" : (x.bor > x.obs ? "+" : "−") + Math.abs(x.bor - x.obs)}</td></tr>`), r.empate ? `Empate exacto en el último cociente entre ${esc(r.empate.a)} y ${esc(r.empate.b)}: el escaño se sortearía.` : "");
  if (enTabla) { box.innerHTML = `${cab}<p class="titular-peq">${esc(frase1)} ${esc(frase2)}</p><h2 class="lam-h2">${esc(nomP(PA))}: de ${PA.escanos} a ${PA.escanos + 1}</h2>${tablaP(PA, fA, rA)}<h2 class="lam-h2">${esc(nomP(PB))}: de ${PB.escanos} a ${PB.escanos - 1}</h2>${tablaP(PB, fB, rB)}${notas}`; engancharAs(); return; }
  const grada = (fs, n, cual, cambiaId) => {
    // gradas en semicírculo, escaños ordenados por candidatura (de más a menos votos)
    const asientos = []; for (const x of fs) for (let i = 0; i < x[cual]; i++) asientos.push(x);
    const filasG = Math.max(1, Math.ceil(Math.sqrt(n / 3.2))), paso = 15, R0 = filasG === 1 ? Math.max(6, (n * 14) / Math.PI - 7.5) : 30, W = 2 * (R0 + filasG * paso) + 20, H = R0 + filasG * paso + 24;
    const pos = []; let tot = 0; const capac = []; for (let f = 0; f < filasG; f++) { const r = R0 + (f + 0.5) * paso; capac.push(Math.PI * r); tot += Math.PI * r; }
    let quedan = n; const porFila = capac.map((c, i) => { const k = i === filasG - 1 ? quedan : Math.round((n * c) / tot); quedan -= k; return k; });
    porFila.forEach((k, f) => { const r = R0 + (f + 0.5) * paso; for (let j = 0; j < k; j++) { const a = Math.PI * (1 - (k === 1 ? 0.5 : j / (k - 1))); pos.push({ a, x: W / 2 + r * Math.cos(a), y: H - 14 - r * Math.sin(a) }); } });
    pos.sort((p, q) => q.a - p.a);
    const ult = cambiaId ? asientos.map((x, i) => (x.c.id === cambiaId ? i : -1)).filter((i) => i >= 0).at(-1) : -1;
    return `<svg viewBox="0 0 ${W} ${H}" class="grada" style="max-width:${Math.round(W * 1.5)}px" role="img" aria-label="${n} escaños">${pos.map((p, i) => { const x = asientos[i]; return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.6" fill="${x ? colorFam(x.fam) : css(T.suave)}" class="${i === ult ? "cambia" : ""}"><title>${x ? esc(x.c.siglas) : ""}</title></circle>`; }).join("")}<text class="fuerte" x="${W / 2}" y="${H - 2}" text-anchor="middle">${n}</text></svg>`;
  };
  const marcoP = (P, fs, n0, n1, signo) => {
    const ganaId = fs.find((x) => x.bor > x.obs)?.c.id, pierdeId = fs.find((x) => x.bor < x.obs)?.c.id;
    const leyenda = fs.filter((x) => x.obs || x.bor).map((x) => `<li class="${x.bor !== x.obs ? "cambia" : ""}"><i style="--c:${colorFam(x.fam)}"></i><b>${esc(x.c.siglas)}</b><span>${x.obs}${x.bor !== x.obs ? ` → ${x.bor}` : ""}</span><small>${miles(x.c.votos)} votos, ${pct(x.pct)}</small></li>`).join("");
    return `<section class="as-prov"><h3>${esc(nomP(P))}</h3><div class="as-gradas"><figure><figcaption>Reparto observado</figcaption>${grada(fs, n0, "obs", pierdeId)}</figure><figure class="borrador"><figcaption>Borrador, ${signo > 0 ? "un escaño más" : "un escaño menos"}</figcaption>${grada(fs, n1, "bor", ganaId)}</figure></div><ul class="as-ley">${leyenda}</ul></section>`;
  };
  box.innerHTML = `${cab}<p class="titular-peq">${esc(frase1)} ${esc(frase2)}</p><div class="as-hoja">${marcoP(PA, fA, PA.escanos, PA.escanos + 1, 1)}<div class="as-ficha" aria-hidden="true"><span>1</span><small>escaño</small></div>${marcoP(PB, fB, PB.escanos, PB.escanos - 1, -1)}</div>
    <p class="as-cuenta"><b>${total}</b> escaños antes y <b>${total}</b> después.</p>${rA.empate || rB.empate ? `<p class="aviso">Empate exacto en un último cociente: el escaño se sortearía y caben dos salidas.</p>` : ""}${notas}`;
  engancharAs();
  function engancharAs() {
    engancharSel(box);
    const b = box.querySelector("[data-cambiar]"); if (b) b.onclick = () => C.alCambiar({ lamA: codB, lamB: codA }, { mapa: false });
  }
}

// ══ 07 de INSPIRACION. Las 20 ciudades, en pequeños múltiplos ═════════════════════════════════════════════════════
const CIUDADES = ["28079", "08019", "46250", "41091", "50297", "29067", "30030", "07040", "35016", "48020", "03014", "14021", "47186", "36057", "08101", "33024", "01059", "15030", "18087", "03065"];
const CACHE_C = new Map();
function cargarCiudad(cod) {
  if (!CACHE_C.has(cod)) CACHE_C.set(cod, Promise.all([fetch(`datos/ciudades/${cod}.json`).then((r) => r.json()), fetch(`datos/ciudades/${cod}.topo.json`).then((r) => r.json())])
    .then(([d, t]) => { const g = decodificar(t); const porId = new Map(g.secciones.map((f) => [f.id, f])); return { d, secs: d.cusec.map((c, i) => ({ c, i, f: porId.get(c) })).filter((x) => x.f), bb: g.secciones.reduce((b, f) => [Math.min(b[0], f.bb[0]), Math.min(b[1], f.bb[1]), Math.max(b[2], f.bb[2]), Math.max(b[3], f.bb[3])], [Infinity, Infinity, -Infinity, -Infinity]) }; }));
  return CACHE_C.get(cod);
}
function resCiudad(d, el, i) {
  const b = d.e[el]; if (!b) return null;
  const sum = (xs) => (i == null ? xs.reduce((a, x) => a + (x || 0), 0) : xs[i]);
  const v = {}; for (const [f, xs] of Object.entries(b.v)) v[f] = sum(xs);
  const val = sum(b.validos), vot = sum(b.votantes);
  if (!val) return null;
  return { censo: sum(b.censo), vot, val, v, bl: val - Object.values(v).reduce((a, x) => a + x, 0) };
}
function ciudades(box, z, enTabla) {
  const { E, T } = C;
  const els = D.elecciones.filter((e) => conSec(e.id));
  const el = conSec(E.el) ? E.el : els.at(-1).id;
  const modo = ["fuerza", "brecha", "distritos"].includes(E.lamTelar) ? E.lamTelar : "gana";
  box.innerHTML = `<p class="que">Cargando las 20 ciudades…</p>`;
  Promise.all(CIUDADES.map(cargarCiudad)).then((cs) => {
    if (E.pieza !== "ciudades") return;
    const fams = presentes(el).filter((f) => f !== "OTROS");
    const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : ganador(res(zona("es"), el))?.id;
    const cab = `<div class="mandos-graf">${selEleccion("el", el, els, "Elección")}<div class="alternar" role="group" aria-label="Qué se pinta"><button type="button" data-modo="gana" aria-pressed="${modo === "gana"}">Quién gana en cada sección</button><button type="button" data-modo="fuerza" aria-pressed="${modo === "fuerza"}">% de una fuerza</button><button type="button" data-modo="brecha" aria-pressed="${modo === "brecha"}">Qué ciudad está más dividida</button><button type="button" data-modo="distritos" aria-pressed="${modo === "distritos"}">Distritos: 2023 frente al 29-N</button></div></div>${modo !== "gana" ? chipsFam(fams, F) : ""}`;
    if (modo === "brecha") return ciudadesBrecha(box, cs, el, F, cab, enTabla, enganchar);
    if (modo === "distritos") return ciudadesDistritos(box, cs, F, cab, enTabla, enganchar);
    const notas = `<p class="nota">Las 20 ciudades con más población (Censo Anual 2026), por sección censal (seccionado de 2023). Cada ciudad va a su propio tamaño para que quepa: la escala de cada una va debajo. Votos de mesa, sin voto exterior. ${E.el !== el ? `El 29-N no llega a sección, así que se enseña ${esc(corto(el))}. ` : ""}Quién gana: color de la fuerza más votada, más pálido cuanto menor es la ventaja (menos de 5 puntos, de 5 a 15, 15 o más). Una sección pequeña pesa en el mapa igual que una grande.</p>`;
    const filas = cs.map(({ d, secs }) => {
      const r = resCiudad(d, el), g = ganador(r);
      const qs = secs.map((x) => resCiudad(d, el, x.i)).filter(Boolean).map((rr) => cuota(rr, F)).sort((a, b) => a - b);
      const q = (p) => qs[Math.min(qs.length - 1, Math.floor(p * qs.length))];
      return { d, r, g, n: secs.length, p10: q(0.1), p90: q(0.9) };
    });
    const tablaH = tabla(["Ciudad", "Más votada", `${esc(nombreFam(F))}`, "Votantes", "Secciones", `${esc(nombreFam(F))} en sus secciones (décima parte más baja y más alta)`],
      filas.map((x) => `<tr><th scope="row"><button type="button" class="enlace" data-ir="mu:${x.d.cod}">${esc(x.d.nombre)}</button></th><td>${x.g ? `${esc(nombreFam(x.g.id))} ${pct(cuota(x.r, x.g.id))}` : "–"}</td><td class="num">${x.r ? `${pct(cuota(x.r, F))} <small>(${miles(x.r.v[F] || 0)})</small>` : "–"}</td><td class="num">${x.r ? miles(x.r.vot) : "–"}</td><td class="num">${miles(x.n)}</td><td class="num">${x.p10 == null ? "–" : `${pct(x.p10)} a ${pct(x.p90)}`}</td></tr>`));
    if (enTabla) { box.innerHTML = cab + tablaH + notas; enganchar(); return; }
    const vmx = Math.max(10, ...filas.map((x) => x.p90 || 0));
    box.innerHTML = `${cab}<div class="ci-rejilla">${filas.map((x, k) => `<button type="button" class="ci-tesela" data-ir="mu:${x.d.cod}"><canvas data-k="${k}" aria-hidden="true"></canvas><span class="ci-nom">${esc(x.d.nombre)}</span>
      <span class="ci-dato">${modo === "gana" ? (x.g ? `<i style="--c:${colorFam(x.g.id)}"></i>${esc(nombreFam(x.g.id))} ${pct(cuota(x.r, x.g.id))}` : "") : `${pct(cuota(x.r, F))}, ${miles(x.r?.v[F] || 0)} votos`}</span><span class="ci-esc" data-esc="${k}"></span></button>`).join("")}</div>
      ${modo === "fuerza" ? `<div class="ca-leyenda"><span>${esc(nombreFam(F))}, % en cada sección</span><span class="rampa" style="background:linear-gradient(90deg, ${css(mezcla(T.papel, C.colP(F), 0.1))}, ${css(C.colP(F))})"></span><span class="num">0 %</span><span class="num">${pctEnt(vmx)} o más</span></div>` : ""}${notas}`;
    enganchar();
    box.querySelectorAll(".ci-tesela canvas").forEach((cv) => {
      const { d, secs, bb } = cs[+cv.dataset.k];
      const W = cv.clientWidth || 200, H = cv.clientHeight || 200, dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d");
      const s = Math.min((W - 8) / (bb[2] - bb[0]), (H - 8) / (bb[3] - bb[1])), ox = (W - s * (bb[2] - bb[0])) / 2, oy = (H - s * (bb[3] - bb[1])) / 2;
      g.setTransform(dpr * s, 0, 0, -dpr * s, dpr * (ox - s * bb[0]), dpr * (oy + s * bb[3]));
      for (const x of secs) {
        const r = resCiudad(d, el, x.i); let col = T.suave;
        if (r) { if (modo === "gana") { const or = Object.entries(r.v).sort((a, b) => b[1] - a[1]), m = (100 * (or[0][1] - (or[1]?.[1] || 0))) / r.val; col = mezcla(T.papel, C.colP(or[0][0]), m < 5 ? 0.42 : m < 15 ? 0.7 : 1); }
          else col = mezcla(T.papel, C.colP(F), 0.1 + 0.9 * clamp(cuota(r, F) / vmx, 0, 1)); }
        g.fillStyle = css(col); g.fill(x.f.path);
      }
      g.lineWidth = 0.5 / s; g.strokeStyle = css(T.papel); for (const x of secs) g.stroke(x.f.path);
      const km = (bb[2] - bb[0]) / 1000, pasoKm = km > 20 ? 5 : km > 8 ? 2 : 1, px = (pasoKm * 1000 * s) | 0;
      const e = box.querySelector(`[data-esc="${cv.dataset.k}"]`); if (e) e.innerHTML = `<i style="width:${px}px"></i>${pasoKm} km`;
    });
  });
  function enganchar() {
    engancharIr(box); engancharSel(box); engancharChips(box);
    box.querySelectorAll("[data-modo]").forEach((b) => (b.onclick = () => C.alCambiar({ lamTelar: b.dataset.modo === "gana" ? null : b.dataset.modo }, { mapa: false })));
  }
}
function pintarCiudad(cv, { d, secs, bb }, colorDe) {
  const T = C.T, W = cv.clientWidth || 120, H = cv.clientHeight || 120, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d");
  const s = Math.min((W - 4) / (bb[2] - bb[0]), (H - 4) / (bb[3] - bb[1])), ox = (W - s * (bb[2] - bb[0])) / 2, oy = (H - s * (bb[3] - bb[1])) / 2;
  g.setTransform(dpr * s, 0, 0, -dpr * s, dpr * (ox - s * bb[0]), dpr * (oy + s * bb[3]));
  for (const x of secs) { const c = colorDe(x.i); g.fillStyle = css(c || T.suave); g.fill(x.f.path); }
  void d;
}
/** Ranking: diferencia entre las secciones de más y de menos renta de cada ciudad, y rango entre sus distritos. */
function ciudadesBrecha(box, cs, el, F, cab, enTabla, enganchar) {
  const T = C.T;
  const filas = cs.map((c) => {
    const { d } = c, idx = d.cusec.map((_, i) => i).filter((i) => d.dem.renta_pp?.[i] != null && !(d.calidad?.[i] || "").includes("renta_heredada") && resCiudad(d, el, i));
    idx.sort((a, b) => d.dem.renta_pp[a] - d.dem.renta_pp[b]);
    const n10 = Math.max(1, Math.floor(idx.length / 10)), agg = (l) => l.map((i) => resCiudad(d, el, i)).reduce(sumarRes, vacio());
    const d1 = cuota(agg(idx.slice(0, n10)), F), d10 = cuota(agg(idx.slice(-n10)), F);
    const porDis = new Map(); d.cusec.forEach((_, i) => { const r = resCiudad(d, el, i); if (r) porDis.set(d.dis[i], sumarRes(porDis.get(d.dis[i]) || vacio(), r)); });
    const ds = [...porDis.values()].map((r) => cuota(r, F)).filter((v) => v != null);
    return { c, d1, d10, brecha: d10 - d1, dmin: Math.min(...ds), dmax: Math.max(...ds), nDis: ds.length, n: idx.length, total: cuota(resCiudad(d, el), F), r10: [d.dem.renta_pp[idx[0]], d.dem.renta_pp[idx.at(-1)]] };
  }).filter((x) => x.d1 != null && x.d10 != null).sort((a, b) => Math.abs(b.brecha) - Math.abs(a.brecha));
  const vmx = Math.max(10, ...filas.map((x) => Math.max(x.d10, x.d1, x.dmax)));
  const tit = filas.length ? `Con ${esc(nombreFam(F))} en ${esc(corto(el))}, la ciudad más dividida por renta es ${esc(filas[0].c.d.nombre)}: ${pct(filas[0].d10)} en el décimo de secciones de más renta y ${pct(filas[0].d1)} en el de menos (${pts(filas[0].brecha)} puntos). La menos, ${esc(filas.at(-1).c.d.nombre)} (${pts(filas.at(-1).brecha)}).` : "";
  const notas = `<p class="nota">En cada ciudad, sus secciones se ordenan por renta neta por persona (Atlas de Renta 2024, sin las de menos de 100 habitantes con renta heredada) y se comparan el décimo de más renta (D10) y el de menos (D1), sumando sus votos. Distritos: el de más y el de menos % de ${esc(nombreFam(F))} entre los distritos municipales. Votos de mesa de ${esc(corto(el))}. Describe secciones, no personas, y no dice por qué.</p>`;
  const X = (v) => (100 * clamp(v, 0, vmx)) / vmx;
  if (enTabla) {
    box.innerHTML = cab + `<p class="titular-peq">${tit}</p>` + tabla(["Ciudad", "Toda la ciudad", "D1 (menos renta)", "D10 (más renta)", "D10 − D1", "Distritos (mín. a máx.)"], filas.map((x) => `<tr><th scope="row"><button type="button" class="enlace" data-ir="mu:${x.c.d.cod}">${esc(x.c.d.nombre)}</button></th><td class="num">${pct(x.total)}</td><td class="num">${pct(x.d1)}</td><td class="num">${pct(x.d10)}</td><td class="num">${pts(x.brecha)}</td><td class="num">${pct(x.dmin)} a ${pct(x.dmax)} <small>(${x.nDis})</small></td></tr>`)) + notas;
    enganchar(); return;
  }
  box.innerHTML = `${cab}<p class="titular-peq">${tit}</p><div class="cb-lista">${filas.map((x, k) => `<button type="button" class="cb-fila" data-ir="mu:${x.c.d.cod}"><canvas data-k="${k}" aria-hidden="true"></canvas>
    <span class="cb-nom"><b>${esc(x.c.d.nombre)}</b><small>${pts(x.brecha)} puntos entre D1 y D10. Distritos de ${pctEnt(x.dmin)} a ${pctEnt(x.dmax)}</small></span>
    <span class="cb-pista"><i class="cb-rango" style="left:${X(x.dmin)}%;width:${X(x.dmax) - X(x.dmin)}%"></i><i class="cb-linea" style="left:${X(Math.min(x.d1, x.d10))}%;width:${Math.abs(X(x.d10) - X(x.d1))}%;background:${colorFam(F)}"></i>
    <i class="cb-p d1" style="left:${X(x.d1)}%;border-color:${colorFam(F)}" title="D1 ${pct(x.d1)}"></i><i class="cb-p d10" style="left:${X(x.d10)}%;background:${colorFam(F)}" title="D10 ${pct(x.d10)}"></i><i class="cb-tot" style="left:${X(x.total)}%"></i></span></button>`).join("")}</div>
    <div class="cb-leyenda"><span><i class="cb-p d1" style="border-color:${colorFam(F)}"></i> D1, menos renta</span><span><i class="cb-p d10" style="background:${colorFam(F)}"></i> D10, más renta</span><span><i class="cb-tot"></i> toda la ciudad</span><span><i class="cb-rango"></i> de su distrito con menos al de más</span><span class="num">Escala de 0 a ${pctEnt(vmx)}</span></div>${notas}`;
  enganchar();
  box.querySelectorAll(".cb-fila canvas").forEach((cv) => { const x = filas[+cv.dataset.k], { d } = x.c; const mx = Math.max(x.dmax, x.d10, x.d1) * 1.1;
    pintarCiudad(cv, x.c, (i) => { const r = resCiudad(d, el, i); return r ? mezcla(T.papel, C.colP(F), 0.08 + 0.92 * clamp(cuota(r, F) / mx, 0, 1)) : null; }); });
}
/** Distritos municipales de las 20 ciudades: % de una fuerza en 2023 y el 29-N (escrutinio por distrito). */
function ciudadesDistritos(box, cs, F, cab, enTabla, enganchar) {
  const rD = (D2, el, k) => { const b = D2.e[el]; if (!b || !b.validos[k]) return null; const v = {}; for (const [f, xs] of Object.entries(b.v)) v[f] = xs[k] || 0; return { censo: b.censo[k], vot: b.votantes[k], val: b.validos[k], v }; };
  const cx = cs.filter(({ d }) => d.distritos?.e?.["202611"]).map(({ d }) => { const D2 = d.distritos;
    const ds = D2.cod.map((c, k) => ({ nom: D2.nombre[k] ? cap(D2.nombre[k].toLowerCase()) : `Distrito ${c.slice(-2)}`, a: rD(D2, "202307", k), b: rD(D2, "202611", k) })).filter((x) => x.a && x.b).map((x) => ({ ...x, pa: cuota(x.a, F), pb: cuota(x.b, F), qa: partic(x.a), qb: partic(x.b) }));
    return { d, ds }; }).filter((x) => x.ds.length);
  const todos = cx.flatMap((x) => x.ds), vmx = Math.max(10, ...todos.map((x) => Math.max(x.pa, x.pb)));
  const subeN = todos.filter((x) => x.pb > x.pa).length;
  const tit = `${esc(nombreFam(F))} sube del 23 de julio de 2023 al 29 de noviembre de 2026 en ${miles(subeN)} de los ${miles(todos.length)} distritos municipales de ${miles(cx.length)} ciudades, y baja en ${miles(todos.length - subeN)}.`;
  const notas = `<p class="nota">Distritos municipales de cada ayuntamiento, con el escrutinio de las mesas (sin voto exterior) de 2023 y del 29-N, provisional. Cambio en puntos del % de los votos válidos. Describe distritos, no personas.</p>`;
  const X = (v) => (100 * clamp(v, 0, vmx)) / vmx;
  if (enTabla) {
    box.innerHTML = cab + `<p class="titular-peq">${tit}</p>` + tabla(["Ciudad", "Distrito", "2023", "29-N", "Cambio", "Participación 2023", "Participación 29-N"], cx.flatMap(({ d, ds }) => ds.map((x) => `<tr><th scope="row">${esc(d.nombre)}</th><td>${esc(x.nom)}</td><td class="num">${pct(x.pa)}</td><td class="num">${pct(x.pb)}</td><td class="num">${pts(x.pb - x.pa)}</td><td class="num">${pct(x.qa)}</td><td class="num">${pct(x.qb)}</td></tr>`))) + notas;
    enganchar(); return;
  }
  box.innerHTML = `${cab}<p class="titular-peq">${tit}</p><div class="cd-rejilla">${cx.map(({ d, ds }) => `<section class="cd-ciudad"><h3><button type="button" class="enlace" data-ir="mu:${d.cod}">${esc(d.nombre)}</button></h3>${ds.sort((p, q) => q.pb - q.pa - (p.pb - p.pa)).map((x) => `<div class="cd-fila"><span>${esc(x.nom)}</span><span class="cb-pista"><i class="cb-linea" style="left:${X(Math.min(x.pa, x.pb))}%;width:${Math.abs(X(x.pb) - X(x.pa))}%;background:${colorFam(F)}"></i><i class="cb-p d1" style="left:${X(x.pa)}%;border-color:${colorFam(F)}"></i><i class="cb-p d10" style="left:${X(x.pb)}%;background:${colorFam(F)}"></i></span><b>${pts(x.pb - x.pa)}</b></div>`).join("")}</section>`).join("")}</div>
    <div class="cb-leyenda"><span><i class="cb-p d1" style="border-color:${colorFam(F)}"></i> 2023</span><span><i class="cb-p d10" style="background:${colorFam(F)}"></i> 29-N</span><span class="num">Escala de 0 a ${pctEnt(vmx)}, igual en todas</span></div>${notas}`;
  enganchar();
}

/** Ayudas compartidas con analisis.js. */
export const AY = { get C() { return C; }, PIEZAS, piezasPara, elDe, corto, conSec, nomCorto, famInicial, chipsFam, engancharChips, selEleccion, engancharSel, engancharIr, papeleta, filaFam, tabla, vecinasDe, cargarCiudad, resCiudad, CIUDADES };
