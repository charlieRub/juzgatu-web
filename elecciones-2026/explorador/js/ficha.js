// Ficha de la zona: lo que se ve al abrir cualquier sitio, de España a una sección. Todo se calcula con los datos:
// titulares, posiciones, escalones, parecidas y rankings. Se habla de secciones y municipios, nunca de personas.

import { $, $$, html, esc, clamp, css, mezcla, pct, pctEnt, pts, miles, euros, dec1, cap, cuantiles, enumerar, normal, nombreMapa } from "./util.js";
import { D, FAMILIAS, NOMBRE_NIVEL, zona, cadena, nivelDe, provDe, munDe, res, cuota, partic, ganador, presentes, buscar, cargada, dentroDe, sumarRes, vacio } from "./datos.js";
import { multiplesEvolucion, hemiciclo, escalera, nube, lineaRenta, edades, cienPuntos, brecha, flujoGanadores, enjambre } from "./graficos.js";
import { PIEZAS, piezasPara } from "./piezas.js";

// ── familias y frases ────────────────────────────────────────────────────────────────────────────────────────────
export const nombreFam = (id) => (id === "PART" ? "Participación" : FAMILIAS[id]?.nombre || D.familiasDatos?.[id]?.nombre || id || "");
export const artFam = (id) => (id === "PART" ? "la participación" : FAMILIAS[id]?.art || nombreFam(id));
export const colorFam = (id) => (id === "PART" ? "var(--sepia)" : `var(${FAMILIAS[id]?.token || "--otros-partidos"})`);
const pctPlano = (v) => (v == null ? "–" : `${dec1(v)} %`);

/** Variables del barrio. Cada una con su año, su fuente y su universo (población residente, nunca censo electoral). */
const ipcF = () => { const a = D.ipc?.anual; return a?.["2015"] && a?.["2024"] ? a["2024"] / a["2015"] : null; };
/** Variación en euros de 2024 a partir de la variación nominal 2015–2024 y el IPC general nacional. */
const realVar = (v) => { const f = ipcF(); return v == null || !f ? null : 100 * ((1 + v / 100) / f - 1); };
export const VARIABLES = {
  renta_pp: { n: "Renta neta por persona", corto: "Renta", f: (z) => z?.demo?.renta_pp, fmt: euros, fmtCorto: (v) => `${miles(v / 1000)} mil €`, paso: 1000, anio: "2024", fuente: "Atlas de Renta",
    universo: "Renta neta media por persona de los residentes, Atlas de Distribución de Renta de los Hogares 2024 (INE)", mas: "más renta por persona", menos: "menos renta por persona", adrh: true, pctl: "renta" },
  edad_media: { n: "Edad media", corto: "Edad media", f: (z) => z?.demo?.edad_media, fmt: (v) => `${dec1(v)} años`, fmtCorto: (v) => `${miles(v)} años`, paso: 1, anio: "2024", fuente: "Atlas de Renta",
    universo: "Edad media de toda la población residente, también la que no vota (Atlas de Renta 2024)", mas: "edad media más alta", menos: "edad media más baja", adrh: true, pctl: "edad" },
  pct_65_c26: { n: "De 65 y más años", corto: "65 y más", f: (z) => z?.demo?.pct_65_c26, fmt: pct, paso: 1, anio: "1-1-2026", fuente: "Censo Anual",
    universo: "Porcentaje de la población residente con 65 y más años (Censo Anual de Población a 1-1-2026)", mas: "más población de 65 y más años", menos: "menos población de 65 y más años" },
  pct_ext: { n: "Nacionalidad extranjera", corto: "Extranjera", f: (z) => z?.demo?.pct_ext, fmt: pct, paso: 1, anio: "1-1-2026", fuente: "Censo Anual",
    universo: "Porcentaje de residentes con nacionalidad extranjera (Censo Anual a 1-1-2026). En las generales no votan", mas: "más población extranjera", menos: "menos población extranjera", pctl: "ext" },
  pct_nac_fuera: { n: "Nacidos fuera de España", corto: "Nacidos fuera", f: (z) => z?.demo?.pct_nac_fuera, fmt: pct, paso: 1, anio: "1-1-2026", fuente: "Censo Anual",
    universo: "Porcentaje de residentes nacidos en el extranjero, tengan o no la nacionalidad española (Censo Anual a 1-1-2026)", mas: "más población nacida fuera", menos: "menos población nacida fuera" },
  pct_jov: { n: "Jóvenes de 20 a 34 años", corto: "Jóvenes 20–34", f: (z) => z?.demo?.pct_jov, fmt: pct, paso: 1, anio: "1-1-2026", fuente: "Censo Anual",
    universo: "Porcentaje de residentes de 20 a 34 años sobre los de 20 y más (Censo Anual a 1-1-2026), con extranjeros", mas: "más jóvenes", menos: "menos jóvenes" },
  pct_pensionistas: { n: "Pensionistas", corto: "Pensionistas", f: (z) => z?.demo?.pct_pensionistas, fmt: pct, paso: 1, anio: "1-1-2024", fuente: "Censo Anual",
    universo: "Perceptores de pensión de jubilación, incapacidad o prejubilación sobre los residentes de 16 y más años (Censo Anual a 1-1-2024)", mas: "más pensionistas", menos: "menos pensionistas" },
  pct_sup: { n: "Con estudios superiores", corto: "Estudios superiores", f: (z) => z?.demo?.pct_sup, fmt: pct, paso: 1, anio: "1-1-2024", fuente: "Censo Anual",
    universo: "Porcentaje de residentes de 15 y más años con educación superior (Censo Anual a 1-1-2024)", mas: "más población con estudios superiores", menos: "menos población con estudios superiores" },
  pct_paro: { n: "En paro", corto: "Paro", f: (z) => z?.demo?.pct_paro, fmt: pct, paso: 1, anio: "1-1-2024", fuente: "Censo Anual",
    universo: "Parados sobre activos de 16 y más años según el Censo Anual a 1-1-2024. No es el paro registrado ni el de la EPA", mas: "más paro", menos: "menos paro" },
  pct_ocupados: { n: "Ocupados", corto: "Ocupados", f: (z) => z?.demo?.pct_ocupados, fmt: pct, paso: 1, anio: "1-1-2024", fuente: "Censo Anual",
    universo: "Porcentaje de ocupados entre los residentes de 16 y más años (Censo Anual a 1-1-2024)", mas: "más ocupados", menos: "menos ocupados" },
  pct_ocu_alta: { n: "Directivos, profesionales y técnicos", corto: "Ocupación alta", f: (z) => z?.demo?.pct_ocu_alta, fmt: pct, paso: 1, anio: "1-1-2024", fuente: "Censo Anual",
    universo: "Porcentaje de los ocupados con ocupaciones de dirección, profesionales y técnicas (Censo Anual a 1-1-2024)", mas: "más ocupación alta", menos: "menos ocupación alta" },
  pct_propia: { n: "Trabajan por cuenta propia", corto: "Cuenta propia", f: (z) => z?.demo?.pct_propia, fmt: pct, paso: 1, anio: "1-1-2024", fuente: "Censo Anual",
    universo: "Porcentaje de los ocupados que trabajan por cuenta propia (Censo Anual a 1-1-2024)", mas: "más cuenta propia", menos: "menos cuenta propia" },
  gini: { n: "Desigualdad de la renta (Gini)", corto: "Gini", f: (z) => z?.demo?.gini, fmt: dec1, paso: 1, anio: "2024", fuente: "Atlas de Renta", mapa: false, adrh: true,
    universo: "Índice de Gini de la renta por unidad de consumo (0 si todos tienen lo mismo, 100 si uno lo tiene todo). Atlas de Renta 2024", mas: "más desigualdad", menos: "menos desigualdad" },
  renta_pp_var: { n: "Cambio de la renta desde 2015, en euros de cada año", corto: "Renta 2015–2024", f: (z) => z?.demo?.renta_pp_var, fmt: (v) => `${pts(v)} %`, paso: 1, anio: "2015–2024", fuente: "Atlas de Renta", mapa: false, adrh: true,
    universo: "Variación de la renta neta por persona entre 2015 y 2024, en euros de cada año (sin descontar la inflación)", mas: "más subida de la renta", menos: "menos subida de la renta" },
  renta_pp_var_real: { n: "Cambio de la renta desde 2015, en euros de 2024", corto: "Renta real 2015–2024", f: (z) => realVar(z?.demo?.renta_pp_var), fmt: (v) => `${pts(v)} %`, paso: 1, anio: "2015–2024", fuente: "Atlas de Renta e IPC", mapa: false, adrh: true,
    universo: "La misma variación descontando la inflación con el IPC general nacional del INE (media anual de 2015 y de 2024). Es un IPC de toda España, no el de cada sitio", mas: "más subida de la renta en euros de 2024", menos: "menos subida de la renta en euros de 2024" },
  pct_unipersonal: { n: "Hogares de una persona", corto: "Unipersonales", f: (z) => z?.demo?.pct_unipersonal, fmt: pct, paso: 1, anio: "2024", fuente: "Atlas de Renta", mapa: false, adrh: true,
    universo: "Porcentaje de hogares de una sola persona (Atlas de Renta 2024)", mas: "más hogares de una persona", menos: "menos hogares de una persona" },
};
const PERFIL = ["renta_pp", "renta_pp_var", "renta_pp_var_real", "gini", "edad_media", "pct_jov", "pct_65_c26", "pct_pensionistas", "pct_ext", "pct_nac_fuera", "pct_sup", "pct_ocupados", "pct_paro", "pct_ocu_alta", "pct_propia", "pct_unipersonal"];
const FUENTES_INGRESO = [["f_salario", "Salarios"], ["f_pensiones", "Pensiones"], ["f_desempleo", "Paro"], ["f_otras_prest", "Otras prestaciones"], ["f_otros", "Otros"]];
const MARCAS_CALIDAD_DEMO = ["renta_heredada", "sin_adrh", "sin_censo26", "sin_censo24", "censo24_parcial", "pob<100", "limites_cambian_2025", "limites_cambian_2026", "adrh_sin_gini"];

/** Cómo nombrar una zona dentro de una frase. */
export function frase(z) {
  if (!z) return "";
  if (z.nivel === "es") return "España";
  if (z.nivel === "pr") return `la provincia de ${z.nombre}`;
  if (z.nivel === "mu") return z.nombre;
  if (z.nivel === "di") return `${/^Distrito \d+$/.test(z.nombre) ? "el " + z.nombre.toLowerCase() : z.nombre} (${zona(z.padre)?.nombre})`;
  if (z.nivel === "se") return `la sección ${z.cod.slice(7)} del distrito ${z.cod.slice(5, 7)} de ${zona(munDe(z.id))?.nombre}`;
  return z.nombre;
}
/** Zona de referencia para comparar (la marca de las barras y la línea gris de la evolución). */
export function referencia(z) {
  if (!z) return null;
  if (z.nivel === "se" || z.nivel === "di") return zona(munDe(z.id));
  if (z.nivel === "mu") return zona(z.padre);
  if (z.nivel === "pr" || z.nivel === "ca") return zona("es");
  return null;
}
const elDe = (id) => D.elecciones.find((e) => e.id === id);
const fechaEl = (id) => elDe(id)?.fechaTxt || "";
const cortoEl = (id) => elDe(id)?.corto + (elDe(id)?.nota && !elDe(id).provisional ? ` (${elDe(id).nota})` : "");

// ── percentiles calculados con las unidades hermanas ─────────────────────────────────────────────────────────────
function posicion(v, vals) {
  if (v == null) return null;
  let menos = 0, igual = 0, n = 0;
  for (const x of vals) { if (x == null) continue; n++; if (x < v) menos++; else if (x === v) igual++; }
  return n >= 2 ? { p: (100 * (menos + igual / 2)) / n, n } : null;
}
function excluida(z, k) { return VARIABLES[k]?.adrh && z.calidad?.includes("renta_heredada"); }
function seccionesDe(filtro) { return [...D.Z.values()].filter((z) => z.nivel === "se" && z.demo && filtro(z)); }
const cacheHermanas = new Map();
function hermanas(z) {
  // secciones del municipio y de la provincia (para una sección), o municipios de la provincia (para un municipio)
  const k = `${z.id}|${Object.keys(D.prov).length}`;
  if (cacheHermanas.has(k)) return cacheHermanas.get(k);
  let out = null;
  if (z.nivel === "se") {
    const pp = z.cod.slice(0, 2), mm = z.cod.slice(0, 5);
    const prov = seccionesDe((s) => s.cod.startsWith(pp));
    out = { mun: prov.filter((s) => s.cod.startsWith(mm)), prov, nombreMun: "secciones de su municipio", nombreProv: "secciones de su provincia", unidad: "secciones" };
  } else if (z.nivel === "di") {
    const pp = z.cod.slice(0, 2), mm = z.cod.slice(0, 5);
    const ds = [...D.Z.values()].filter((d) => d.nivel === "di" && d.demo && d.cod.startsWith(mm));
    out = { mun: ds, prov: null, nombreMun: "distritos de su municipio", unidad: "distritos" };
  } else if (z.nivel === "mu") {
    const pp = z.cod.slice(0, 2);
    const ms = [...D.Z.values()].filter((m) => m.nivel === "mu" && m.demo && m.cod.startsWith(pp));
    out = { mun: null, prov: ms, nombreProv: "municipios de su provincia", unidad: "municipios" };
  }
  cacheHermanas.set(k, out);
  return out;
}

// ── pintado ──────────────────────────────────────────────────────────────────────────────────────────────────────
let C = null; // contexto de la aplicación
export function pintarFicha(box, ctx, entra) {
  C = ctx;
  const { E } = C, z = zona(E.z);
  if (!z) return;
  if (E.cmp && zona(E.cmp) !== undefined) return pintarComparar(box, z, zona(E.cmp), entra);
  if (E.cmp === "") return pintarComparar(box, z, null, entra);
  const tabs = pestanasDe(z);
  if (!tabs.some((t) => t[0] === E.pest)) E.pest = tabs[0][0];
  const r = res(z, E.el), el = elDe(E.el);
  // Primero lo que se ve (cifras y gráfico), después la frase que lo resume y las miradas para seguir
  box.innerHTML = `${cabecera(z)}
    ${cifras(z)}
    <div class="pestanas" role="tablist" aria-label="Apartados de la ficha">${tabs.map(([k, t]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="panel" aria-selected="${k === E.pest}" tabindex="${k === E.pest ? 0 : -1}" data-p="${k}">${t}</button>`).join("")}</div>
    <div class="panel" id="panel" role="tabpanel" aria-labelledby="tab-${E.pest}">${panel(z)}</div>
    <p class="titular lectura" id="titular">${titular(z).map((t) => `<span>${t}</span>`).join("")}</p>
    ${miradas(z)}
    ${origen(z)}`;
  if (entra) { box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra"); }
  const sel = box.querySelector('.pestanas [aria-selected="true"]'), barra = sel?.parentElement;
  if (sel && (sel.offsetLeft + sel.offsetWidth > barra.scrollLeft + barra.clientWidth || sel.offsetLeft < barra.scrollLeft)) barra.scrollLeft = sel.offsetLeft - 16;
  enganchar(box, z);
}
function pestanasDe(z) {
  const t = [["resultado", "Resultado"], ["evolucion", "Evolución"]];
  const hayDemo = z.demo || (z.nivel !== "es" && z.nivel !== "ca" && z.nivel !== "pr");
  if (hayDemo) t.push(["barrio", z.nivel === "se" || z.nivel === "di" ? "El barrio" : "Población"]);
  t.push(["dentro", z.nivel === "se" || z.nivel === "di" ? "Municipio" : "Por dentro"]);
  t.push(["records", "Récords"]);
  return t;
}
function miradas(z) {
  const ks = piezasPara(z).filter((k) => k !== "analisis"); if (!ks.length) return "";
  const prim = ["cruce", "movilizacion", "cambio", "edadrenta", "inmigracion", "alrededor", "barrios", "asiento"].filter((k) => ks.includes(k)).slice(0, 4);
  return `<nav class="miradas" aria-label="Otras miradas"><span>Más análisis</span><button type="button" class="mirada analisis" data-mirada="analisis" ${C.E.pieza === "analisis" ? 'aria-current="true"' : ""}>Todas las miradas (${ks.length})</button>${prim.map((k) => `<button type="button" class="mirada" data-mirada="${k}" ${C.E.pieza === k ? 'aria-current="true"' : ""}>${esc(PIEZAS[k].t)}</button>`).join("")}</nav>`;
}
function cabecera(z) {
  const el = elDe(C.E.el), c = cadena(z.id);
  const tipo = { es: "España", ca: "Comunidad autónoma", pr: `Provincia ${z.cod}`, mu: `Municipio ${z.cod}`, di: `Distrito ${z.cod}`, se: `Sección censal ${z.cod}` }[z.nivel];
  const ctxt = z.nivel === "se" ? `${zona(z.padre)?.nombre}, ${zona(munDe(z.id))?.nombre}, ${zona("pr:" + z.cod.slice(0, 2))?.nombre}` : c.slice(1, -1).map((x) => x.nombre).reverse().join(", ");
  const pob = z.pob ?? z.demo?.pob;
  return `<header class="zcab">
    <p class="tipo"><span>${esc(tipo)}</span>${el?.provisional ? `<span class="sello" title="${esc(el.notaDatos)}">Provisional, sin voto exterior</span>` : ""}</p>
    <h1>${esc(z.nivel === "se" ? `Sección ${z.cod.slice(7)}` : z.nombre)}</h1>
    ${lineaGana(z)}
    ${ctxt || pob ? `<p class="contexto">${esc(ctxt)}${pob ? `${ctxt ? ". " : ""}${miles(pob)} habitantes (Censo Anual a 1-1-2026)` : ""}</p>` : ""}
    ${z.nivel === "se" && z.barrioOf ? `<p class="contexto barrio-ign" title="Barrio oficial del ayuntamiento (o de Eustat en el País Vasco). La sección se asigna al barrio con el que comparte más superficie.">Barrio: <b>${esc(z.barrioOf)}</b>${z.barrioOfDiv ? " (la sección cruza el límite con otro barrio)" : ""}</p>` : ""}
    ${z.nivel === "se" && !z.barrioOf && z.barrioIgn ? `<p class="contexto barrio-ign" title="Instituto Geográfico Nacional, Nomenclátor Geográfico Básico: nombre y punto del barrio, sin límite. Es el más cercano de su municipio, una orientación y no un límite oficial.">Topónimo cercano (IGN): <b>${esc(z.barrioIgn)}</b>${z.barrioDist > 600 ? ` (a ${miles(Math.round(z.barrioDist / 100) * 100)} m)` : ""}</p>` : ""}
    <div class="acciones">
      ${z.padre ? `<button type="button" class="btn" data-acc="subir"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>${esc(zona(z.padre).nivel === "pr" ? `Provincia de ${zona(z.padre).nombre}` : zona(z.padre).nombre || "Subir")}</button>` : ""}
      <button type="button" class="btn" data-acc="comparar"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2v12M11 2v12M2 5h6M8 11h6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>Comparar</button>
      <button type="button" class="btn" data-acc="enlace"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>Copiar enlace</button>
      <button type="button" class="btn" data-acc="imagen"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 11l3.5-3.5 3 3 2-2 2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10.5" cy="6" r="1.2" fill="currentColor"/></svg>Imagen</button>
    </div></header>`;
}

/** Elección con más votantes que censo en los ficheros de Interior: la participación y su cambio no son fiables. */
const conflicto = (z, el) => (z?.calidad || []).includes(`votantes>censo:${el}`) || (() => { const r = res(z, el); return !!(r && r.censo && r.vot > r.censo); })();
/** Lo primero que se busca al abrir un sitio: quién ganó, con cuánto y cómo cambió desde la elección anterior. */
function lineaGana(z) {
  const { E } = C, r = res(z, E.el), g = ganador(r);
  if (!r || !g) return "";
  const el = elDe(E.el), i = D.elecciones.findIndex((e) => e.id === E.el);
  const ant = D.elecciones.slice(0, i).reverse().find((e) => res(z, e.id)), ra = ant ? res(z, ant.id) : null, ga = ganador(ra);
  // Una candidatura de «Otras» (Adelante Andalucía, SALF…) puede ser la más votada: se busca en su desglose oficial.
  const vg = r.v[g.id] || 0, otra = (r.cands?.OTROS || []).slice().sort((p, q) => q.votos - p.votos)[0];
  if (otra && otra.votos > vg)
    return `<p class="gana" style="--c:${colorFam("OTROS")}"><i aria-hidden="true"></i><span>${esc(`Ganó ${otra.siglas}, con el ${pct(100 * otra.votos / r.val)} de los votos válidos. ${cap(artFam(g.id))} quedó segundo, con el ${pct(cuota(r, g.id))}`)}.</span></p>`;
  if (!r.cands?.OTROS && (r.v.OTROS || 0) >= vg)
    return `<p class="gana" style="--c:${colorFam("OTROS")}"><i aria-hidden="true"></i><span>${esc(`No se puede saber qué candidatura ganó: otras candidaturas, sin desglose aquí, suman el ${pct(cuota(r, "OTROS"))}. Entre las identificadas, ${artFam(g.id)} saca el ${pct(cuota(r, g.id))}`)}.</span></p>`;
  // empate solo con los mismos votos, no con la misma cuota redondeada
  const empate = g.segundo && vg === (r.v[g.segundo] || 0), dif = g.segundo ? vg - (r.v[g.segundo] || 0) : null;
  let t = empate ? `Empate entre ${artFam(g.id)} y ${artFam(g.segundo)}, con ${miles(vg)} votos cada uno`
    : dif != null && dif < 0.0005 * r.val ? `Ganó ${artFam(g.id)} por ${miles(dif)} ${dif === 1 ? "voto" : "votos"} sobre ${artFam(g.segundo)}, con el ${pct(cuota(r, g.id))} de los votos válidos`
    : `Ganó ${artFam(g.id)}, con el ${pct(cuota(r, g.id))} de los votos válidos`;
  if (ra && !empate) {
    // si no se presentó en la anterior, no hay cambio que dar (su 0 % no es un punto de partida)
    if (new Set(presentes(ant.id)).has(g.id)) t += ` (${pts(cuota(r, g.id) - cuota(ra, g.id))} puntos frente a ${ant.corto})`;
    else t += `, candidatura que no se presentó en ${ant.corto}`;
    if (ga && ga.id !== g.id) t += `. En ${ant.corto} ganó ${artFam(ga.id)}`;
  }
  return `<p class="gana" style="--c:${colorFam(empate ? "OTROS" : g.id)}"><i aria-hidden="true"></i><span>${esc(t)}.</span>${el?.provisional ? "" : ""}</p>`;
}
/** Mientras llegan los datos de una zona: su nombre ya en la ficha y un aviso, en vez de seguir enseñando la anterior. */
export function pintarCargando(box, z) {
  if (!z) return;
  box.innerHTML = `<header class="zcab"><p class="tipo"><span>${esc(NOMBRE_NIVEL[z.nivel] || "")}</span></p><h1>${esc(z.nivel === "se" ? `Sección ${z.cod.slice(7)}` : z.nombre)}</h1>
    <p class="contexto cargando-ficha"><i aria-hidden="true"></i>Cargando los datos de ${esc(z.nivel === "se" ? "la sección" : z.nombre)}…</p></header>`;
}
/** Escrutinio sin redondear hacia arriba: con las mesas si las hay, y nunca «100 %» si falta alguna. */
const dec2Abajo = (p) => (Math.floor(p * 100) / 100).toFixed(2).replace(".", ",");
export function escrutadoTxt(r, el) {
  if (r?.mesas && r.mesasEsc != null) {
    if (r.mesasEsc >= r.mesas) return "con todas las mesas escrutadas";
    return `con el ${dec2Abajo((100 * r.mesasEsc) / r.mesas)} % de las mesas escrutadas (faltan ${miles(r.mesas - r.mesasEsc)} de ${miles(r.mesas)})`;
  }
  const p = r?.escrutado ?? el?.escrutado;
  if (p == null) return "";
  return p >= 100 ? "con el escrutinio completo según Interior" : `con el ${dec2Abajo(p)} % escrutado`;
}
/** Una familia agrupa a veces varias candidaturas (PP y UPN, Sumar y sus confluencias...). Entonces se dice y se da la cifra oficial. */
function candidaturasDe(r, f) { const l = r?.cands?.[f]; return l && l.length > 1 ? l.slice().sort((a, b) => b.votos - a.votos) : null; }
// Cada partido por su nombre de siempre: el PSOE ya incluye al PSC, Frente Amplio se entiende solo. Sin enumerar marcas.
function famEnFrase(r, f) { return artFam(f); }
function cifraOficial(r, f) {
  return "";
  const l = candidaturasDe(r, f); if (!l) return "";
  const c = l[0]; return ` Como candidatura, ${c.siglas} sola sacó el ${pct((100 * c.votos) / r.val)} (${miles(c.votos)} votos).`;
}
/** Titular calculado: dos frases, la primera con la cifra y la segunda con su otra mirada. */
function titular(z) {
  const { E } = C, r = res(z, E.el), ref = referencia(z), rr = res(ref, E.el), el = elDe(E.el);
  const donde = frase(z), cuando = el.provisional ? `el ${fechaEl(E.el)} (${escrutadoTxt(r, el)})` : `el ${fechaEl(E.el)}`;
  if (!r) return [`No hay resultados de ${cortoEl(E.el)} para ${donde}.`, el.nivelMin === "seccion" ? "La sección no existía con este código o no tenía mesas." : "La noche electoral solo da municipios y, en siete ciudades, distritos."];
  if (E.capa === "partido" || E.capa === "cambio") {
    const p = E.partido === "PART" ? null : E.partido;
    if (E.capa === "cambio") {
      const a = res(z, E.desde);
      if (!a) return [`${cap(donde)} no tiene resultado de ${cortoEl(E.desde)} con el mismo código.`, "No se puede calcular el cambio."];
      if (!p) return [`La participación pasó del ${pct(partic(a))} al ${pct(partic(r))} en ${donde} entre ${cortoEl(E.desde)} y ${cortoEl(E.el)}.`, `Votantes: de ${miles(a.vot)} a ${miles(r.vot)}.`];
      return [`${cap(famEnFrase(r, p))} pasó del ${pct(cuota(a, p))} al ${pct(cuota(r, p))} de los votos en ${donde} entre ${cortoEl(E.desde)} y ${cortoEl(E.el)}.`, `En votos, de ${miles(a.v[p] || 0)} a ${miles(r.v[p] || 0)}.`];
    }
    return [`${cap(famEnFrase(r, p))} sacó el ${pct(cuota(r, p))} de los votos en ${donde} ${cuando}, ${miles(r.v[p] || 0)} votos.`, (rr ? `En ${frase(ref)}, el ${pct(cuota(rr, p))}.` : "") + cifraOficial(r, p)];
  }
  if (E.capa === "part") return [`Votó el ${pct(partic(r))} del censo en ${donde} ${cuando}.`, rr ? `En ${frase(ref)}, el ${pct(partic(rr))}.` : `${miles(r.vot)} votantes de ${miles(r.censo)} en el censo.`];
  if (E.capa === "barrio") {
    const V = VARIABLES[E.variable], v = V.f(z);
    if (v != null) {
      const H = hermanas(z), lista = z.nivel === "se" ? H?.mun : z.nivel === "mu" ? H?.prov : H?.mun;
      const po = lista ? posicion(v, lista.filter((x) => !excluida(x, E.variable)).map((x) => V.f(x))) : null;
      const vr = V.f(ref);
      return [`${cap(donde)}: ${V.n.toLowerCase()} de ${V.fmt(v)} (${V.anio}).`, po && !excluida(z, E.variable) ? `Por encima del ${pctEnt(po.p)} de los ${H.unidad} de su ${z.nivel === "mu" ? "provincia" : "municipio"}.` : vr != null ? `En ${frase(ref)}, ${V.fmt(vr)}.` : ""];
    }
  }
  const g = ganador(r);
  if (!g) return [`Sin votos a candidaturas en ${donde}.`, ""];
  const seg = (g.segundo ? `${cap(famEnFrase(r, g.segundo))} quedó a ${dec1(g.margen)} puntos, con el ${pct(cuota(r, g.segundo))}.` : "") + cifraOficial(r, g.id);
  return [`${cap(famEnFrase(r, g.id))} fue la candidatura más votada en ${donde} ${cuando}, con el ${pct(cuota(r, g.id))}.`, seg];
}

function cifras(z) {
  const { E } = C, r = res(z, E.el), a = res(z, E.desde);
  if (!r) return "";
  const dP = a ? partic(r) - partic(a) : null;
  return `<div class="cifras">
    <div class="cifra"><b>${miles(r.censo)}</b><span>en el censo electoral</span></div>
    <div class="cifra"><b>${miles(r.vot)}</b><span>votantes</span>${a ? `<em>${a.vot <= r.vot ? "+" : "−"}${miles(Math.abs(r.vot - a.vot))} desde ${esc(elDe(E.desde).corto)}</em>` : ""}</div>
    ${conflicto(z, E.el) ? `<div class="cifra"><b>Dato en conflicto</b><span>participación: hay más votantes (${miles(r.vot)}) que censo (${miles(r.censo)}) en los ficheros de Interior</span></div>` : `<div class="cifra"><b>${pct(partic(r))}</b><span>participación</span>${dP != null && !conflicto(z, E.desde) ? `<em>${pts(dP)} puntos</em>` : ""}</div>`}
  </div>${r.vot < 300 && z.nivel === "se" ? `<p class="aviso">Pocos votantes (${miles(r.vot)}): unos pocos votos mueven mucho el porcentaje. Queda fuera de los extremos de los rankings.</p>` : ""}`;
}

function panel(z) {
  switch (C.E.pest) {
    case "resultado": return panelResultado(z);
    case "evolucion": return panelEvolucion(z);
    case "barrio": return panelBarrio(z);
    case "dentro": return panelDentro(z);
    case "records": return panelRecords(z);
  }
  return "";
}

// ── Resultado ──
function barrasResultado(r, rr, refNombre, { max = null } = {}) {
  const ord = Object.entries(r.v).filter(([k, v]) => v > 0 && k !== "OTROS").sort((a, b) => b[1] - a[1]).map(([k]) => k);
  if (r.v.OTROS) ord.push("OTROS");
  const mx = max ?? Math.max(...ord.map((p) => Math.max(cuota(r, p), rr ? cuota(rr, p) ?? 0 : 0)), 1);
  return `<div class="res">${ord.map((p, i) => {
    const v = cuota(r, p), m = rr ? cuota(rr, p) : null;
    return `<div class="rfila" style="--c:${colorFam(p)};--i:${i}"><span class="n" title="${esc(nombreFam(p))}"><i></i>${esc(nombreFam(p))}</span>
      <span class="pista"><b style="--w:${(v / mx) * 100}%"></b>${m != null ? `<u style="--m:calc(${(m / mx) * 100}% - 1px)" title="${esc(refNombre)}: ${pct(m)}"></u>` : ""}</span><span class="v">${pct(v)}</span>
      <span class="sub"><span>${miles(r.v[p])} votos${p === "OTROS" && r.otrosTop?.siglas ? `, la mayor ${esc(r.otrosTop.siglas)} (${miles(r.otrosTop.votos)})` : ""}</span>${m != null ? `<span>${esc(refNombre)}: ${pct(m)}</span>` : ""}</span></div>`;
  }).join("")}
  <div class="rfila" style="--c:var(--blanco-nulo)"><span class="n"><i></i>En blanco</span><span class="pista"><b style="--w:${(cuota({ ...r, v: { B: r.bl } }, "B") / mx) * 100}%"></b></span><span class="v">${pct((100 * r.bl) / r.val)}</span>
    <span class="sub"><span>${miles(r.bl)} votos. Nulos: ${miles(r.nu)}</span></span></div></div>`;
}
/** De cada 100 en el censo: cuadrícula de cien puntos con quién votó qué y quién no votó. */
function cienVecinos(z, r) {
  const { T, E } = C;
  if (!r?.censo || r.vot > r.censo * 1.02) return "";
  // Todas las fuerzas con votos, cada una con su cifra. Si hay candidaturas oficiales, «otros» se abre entera.
  const grupos = [];
  for (const [f, n] of Object.entries(r.v).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])) {
    const cs = f === "OTROS" ? r.cands?.OTROS : null;
    if (cs?.length) {
      // Las de «otros» con peso propio (1 de cada 100 en el censo o más) van con su nombre; el resto, juntas
      const ord = cs.slice().sort((a, b) => b.votos - a.votos), grandes = ord.filter((c) => c.votos >= r.censo / 100);
      grandes.forEach((c, i) => grupos.push({ nombre: c.siglas, n: c.votos, color: css(mezcla(T.papel, T.gris, 0.34 + (0.4 * i) / Math.max(1, grandes.length))) }));
      const resto = n - grandes.reduce((t, c) => t + c.votos, 0);
      if (resto > 0) grupos.push({ nombre: "Otras candidaturas", n: resto, color: css(mezcla(T.papel, T.gris, 0.8)) });
      continue;
    }
    grupos.push({ nombre: nombreFam(f), n, color: css(C.colP(f)) });
  }
  grupos.sort((a, b) => (a.nombre === "Otras candidaturas") - (b.nombre === "Otras candidaturas") || b.n - a.n);
  grupos.push({ nombre: "En blanco", n: r.bl, color: css(mezcla(T.papel, T.gris, 0.4)) }, { nombre: "Nulo", n: r.nu, color: css(T.gris) },
    { nombre: "No votó", n: Math.max(0, r.censo - r.vot), color: css(mezcla(T.papel, T.gris, 0.6)), hueco: true, personas: true });
  const { svg, grupos: g } = cienPuntos(grupos, T);
  return `<section class="bloque cien"><h2>De cada 100 en el censo</h2>
    <div class="cien-dentro"><div class="cien-barra" role="img" aria-label="${esc(g.filter((x) => x.k > 0).map((x) => `${x.k} de cada 100, ${x.nombre}`).join(". "))}">${svg}</div>
    <ul>${g.filter((x) => x.k > 0).map((x) => `<li><i style="--c:${x.color}" ${x.hueco ? 'class="hueco"' : ""}></i><span>${esc(x.nombre)}</span><b>${x.k}</b><small>${miles(x.n)}${x.personas ? " personas" : " votos"}</small></li>`).join("")}</ul></div>
    <p class="nota">Cada tramo es su parte de los 100 del censo electoral (${miles(r.censo)}, sin el voto exterior). ${miles(r.vot)} votaron.</p></section>`;
}
/** Escaños por familia: los de la provincia o la suma de las provincias de la zona. */
function escanosDe(z, el) {
  if (z.nivel === "pr") return z.escanos?.[el] || null;
  if (z.nivel !== "ca" && z.nivel !== "es") return null;
  const ps = [...D.Z.values()].filter((x) => x.nivel === "pr" && x.escanos?.[el] && (z.nivel === "es" || x.padre === z.id));
  if (!ps.length) return null;
  const o = {}; for (const p of ps) for (const [f, n] of Object.entries(p.escanos[el])) o[f] = (o[f] || 0) + n;
  return o;
}
function panelResultado(z) {
  const { E } = C, r = res(z, E.el), ref = referencia(z), rr = res(ref, E.el), el = elDe(E.el);
  if (!r) return `<p class="que">Sin resultados de ${esc(cortoEl(E.el))} para esta zona.${el.provisional && el.nivelMin !== "seccion" ? " Para el 29-N, la difusión de la noche llega a municipio y, en siete ciudades, a distrito." : ""}</p>${disponibles(z)}`;
  let out = cienVecinos(z, r) + `<section class="bloque"><h2>Votos de cada fuerza, ${esc(el.corto)}</h2>
    <p class="que">Porcentaje de los votos válidos (incluido el voto en blanco), como Interior.${rr ? ` La raya vertical marca ${esc(frase(ref))}.` : ""}${E.capa === "gana" ? "" : ""}</p>
    ${barrasResultado(r, rr, ref?.nombre || "")}</section>`;
  const escZ = escanosDe(z, E.el);
  if (escZ) {
    const es = escZ, partes = Object.entries(es).sort((a, b) => b[1] - a[1]).map(([f, n]) => ({ nombre: nombreFam(f), color: css(C.colP(f)), n }));
    out += `<section class="bloque graf"><h2>Escaños en el Congreso${z.nivel === "es" ? "" : `, ${esc(z.nivel === "pr" ? "por la provincia" : "por sus provincias")}`}</h2>${hemiciclo(partes, C.T)}<div class="hemiciclo-cifras">${partes.map((p) => `<span style="--c:${p.color}"><i></i>${esc(p.nombre)} <b>${p.n}</b></span>`).join("")}</div><p class="nota">${miles(partes.reduce((t, p) => t + p.n, 0))} escaños${z.nivel === "es" ? "" : ` de 350`}. ${D.escanosMeta?.[E.el]?.estado === "provisional" ? "Reparto provisional de la noche del 29-N, sin voto exterior. " : "Reparto oficial de Interior. "}${E.el === "202611" && (z.nivel === "es" || dentroDe("pr:31", z.id)) ? "UPN va aparte en 2023 y el 29-N. De 2011 a 2016 UPN-PP iba dentro del PP, así que la serie del PP en Navarra no es homogénea." : ""}</p></section>`;
  }
  // nivel y cambio: frente a la elección anterior
  const a = res(z, E.desde);
  if (a && E.desde !== E.el) {
    const fams = Object.keys({ ...r.v, ...a.v }).filter((f) => ((r.v[f] || 0) + (a.v[f] || 0)) > 0).sort((x, y) => (r.v[y] || 0) - (r.v[x] || 0));
    const pres = new Set(presentes(E.desde)), presB = new Set(presentes(E.el));
    out += `<section class="bloque"><h2>Frente a ${esc(cortoEl(E.desde))}</h2><p class="que">En puntos y en votos: con más o menos gente votando, una candidatura puede bajar en porcentaje y subir en votos.</p>
      <div class="lista">${fams.map((f) => {
        const comp = pres.has(f) && presB.has(f), d = comp ? cuota(r, f) - cuota(a, f) : null, dv = (r.v[f] || 0) - (a.v[f] || 0);
        return `<div class="lfila" style="--c:${colorFam(f)}"><span class="nom"><b>${esc(nombreFam(f))}</b><small>${pres.has(f) ? pct(cuota(a, f)) : "No se presentó"} → ${presB.has(f) ? pct(cuota(r, f)) : "No se presentó"}</small></span>
          <span class="nota">${comp ? `${dv >= 0 ? "+" : "−"}${miles(Math.abs(dv))} votos` : "Sin comparación"}</span><span class="v">${comp ? pts(d) : "–"}</span></div>`;
      }).join("")}</div><p class="nota">${z.nivel === "se" ? " Misma sección por código: sus límites pudieron cambiar." : ""}</p></section>`;
  }
  return out + disponibles(z);
}
function disponibles(z) {
  const nom = (e) => (e.corto === "2019" ? `${e.corto} (${e.nota})` : e.corto);
  const hay = D.elecciones.filter((e) => z.r[e.id]).map(nom);
  const no = D.elecciones.filter((e) => !z.r[e.id]).map(nom);
  return no.length ? `<p class="nota">Con resultado: ${esc(enumerar(hay)) || "ninguna"}. Sin resultado a este nivel: ${esc(enumerar(no))}.</p>` : "";
}

// ── Evolución ──
function panelEvolucion(z) {
  const { E, T } = C, ref = referencia(z), els = D.elecciones;
  const fams = new Set();
  for (const e of els) { const r = res(z, e.id); if (r) for (const [f, v] of Object.entries(r.v)) if (v > 0 && f !== "OTROS") fams.add(f); }
  const maxDe = (f) => Math.max(...els.map((e) => cuota(res(z, e.id), f) ?? 0));
  const orden = [...fams].sort((a, b) => maxDe(b) - maxDe(a)).filter((f) => maxDe(f) >= 1).slice(0, 9);
  const modo = E.evo || "pct";
  const serie = (f) => ({
    id: f, nombre: nombreFam(f), color: css(C.colP(f)),
    valores: els.map((e) => { const r = res(z, e.id); return { el: e.id, v: r ? (modo === "pct" ? cuota(r, f) : r.v[f] || 0) : null, votos: r?.v[f] ?? null }; }),
    ref: ref && modo === "pct" ? els.map((e) => ({ el: e.id, v: cuota(res(ref, e.id), f) })) : null,
  });
  const ss = orden.map(serie);
  const part = { id: "PART", nombre: "Participación", color: css(T.sepia), valores: els.map((e) => { const r = res(z, e.id); return { el: e.id, v: r ? partic(r) : null, votos: r?.vot ?? null }; }), ref: ref ? els.map((e) => ({ el: e.id, v: partic(res(ref, e.id)) })) : null };
  const fmt = modo === "pct" ? pct : (v) => miles(v);
  const prov = els.find((e) => e.provisional)?.id;
  const mx = modo === "pct" ? null : Math.max(...ss.flatMap((s) => s.valores.map((p) => p.v || 0)));
  const multip = multiplesEvolucion(ss, els, T, { refNombre: ref?.nombre, fmt, max: mx, provisional: prov });
  const partM = multiplesEvolucion([part], els, T, { fmt: pct, max: 100, provisional: prov });
  const hechas = els.filter((e) => res(z, e.id)).length;
  return `<section class="bloque graf"><h2>Cada partido, de ${esc(els[0].corto)} a ${esc(els.at(-1).corto)}</h2>
    <div class="mandos-graf"><div class="alternar" role="group" aria-label="Medida"><button type="button" data-evo="pct" aria-pressed="${modo === "pct"}">% de los votos</button><button type="button" data-evo="votos" aria-pressed="${modo === "votos"}">Votos</button></div></div>
    <p class="que">${modo === "pct" ? `Misma escala en todos, desde 0.${ref ? ` En gris discontinuo, ${esc(frase(ref))}.` : ""}` : "Votos de cada partido: cuentan también cuánta gente votó."} El punto hueco es el 29-N provisional.</p>
    <div class="multiples">${multip}${modo === "pct" ? partM : ""}</div>
    <p class="nota">${hechas} de ${els.length} elecciones con resultado aquí. Familias armonizadas: Podemos, IU, Sumar y sus confluencias van juntas, CiU y Junts también, Amaiur con EH Bildu.${z.nivel === "se" ? " Cada punto es la misma sección por código. Si sus límites cambiaron, el cambio puede deberse a eso." : ""}</p></section>`;
}

// ── El barrio ──
function tiraPosicion(v, lista, refs, V, T) {
  const ancho = 360, alto = 46, ml = 4, mr = 4;
  const vals = lista.filter((x) => x != null);
  if (!vals.length || v == null) return "";
  let [a, b] = cuantiles(vals.concat(refs.map((r) => r.v).filter((x) => x != null), [v]), [0, 1]);
  const [p1, p99] = cuantiles(vals, [0.01, 0.99]); a = Math.min(p1, v, ...refs.map((r) => r.v ?? p1)); b = Math.max(p99, v, ...refs.map((r) => r.v ?? p99));
  const X = (x) => ml + ((ancho - ml - mr) * (clamp(x, a, b) - a)) / (b - a || 1);
  let d = ""; for (const x of vals) d += `M${X(x).toFixed(1)} 10v10`;
  const fin = []; let filasR = 1;
  const marcas = refs.filter((r) => r.v != null).map((r) => ({ ...r, x: X(r.v) })).sort((p, q) => p.x - q.x).map((r) => {
    const w = r.t.length * 6.2 + 8, cx = clamp(r.x, w / 2, ancho - w / 2); let f = 0; while (fin[f] != null && fin[f] > cx - w / 2) f++; fin[f] = cx + w / 2; filasR = Math.max(filasR, f + 1);
    return `<line x1="${r.x}" x2="${r.x}" y1="6" y2="${26 + f * 11}" stroke="${css(T.tinta)}" stroke-width="${f ? 0.8 : 1.6}"/><text x="${cx}" y="${36 + f * 11}" text-anchor="middle">${esc(r.t)}</text>`; }).join("");
  return `<svg viewBox="0 0 ${ancho} ${alto + filasR * 11}" role="img" aria-label="${esc(V.n)}: posición entre ${vals.length} unidades">
    <path d="${d}" stroke="${css(mezcla(T.papel, T.gris, 0.38))}" stroke-width="1"/>${marcas}
    <circle cx="${X(v)}" cy="15" r="6.5" fill="${css(T.tinta)}" stroke="${css(T.papel)}" stroke-width="2.5" class="yo"/></svg>`;
}
function panelBarrio(z) {
  const { T } = C, H = hermanas(z), mun = zona(munDe(z.id)), dis = z.nivel === "se" ? zona(z.padre) : null;
  if (!z.demo) {
    if (z.nivel === "pr" || z.nivel === "ca" || z.nivel === "es") return `<p class="que">El perfil de la población se da por sección, distrito y municipio. Abre un municipio o usa «Por dentro».</p>`;
    return `<p class="que">${cargada(provDe(z.id)) ? "Sin datos de población para esta zona." : "Cargando…"}</p>`;
  }
  const marcasDemo = (z.calidad || []).filter((m) => MARCAS_CALIDAD_DEMO.includes(m));
  const leyendaCal = D.meta.calidad_leyenda || {};
  const filas = PERFIL.filter((k) => VARIABLES[k].f(z) != null).map((k) => {
    const V = VARIABLES[k], v = V.f(z), exc = excluida(z, k);
    const refs = [];
    if (dis && /^\d/.test(dis.cod) && dis.demo && mun?.hijos.length > 1) refs.push({ t: dis.nombre.replace(/^Distrito /, "Dist. "), v: V.f(dis) });
    if (mun && z.nivel !== "mu" && z.nivel !== "pr" && z.nivel !== "ca" && z.nivel !== "es") refs.push({ t: mun.nombre, v: V.f(mun) });
    // cifras oficiales de su provincia, comunidad y España (no son medias de secciones)
    for (const x of cadena(z.id).slice(1)) if (x.nivel === "pr" || x.nivel === "es" || (x.nivel === "ca" && z.nivel === "pr")) { const vv = V.f(x); if (vv != null) refs.push({ t: x.nivel === "es" ? "España" : x.nombre, v: vv }); }
    const lista = (z.nivel === "mu" ? H?.prov : H?.prov || H?.mun) || [];
    const vals = lista.filter((x) => !excluida(x, k)).map((x) => V.f(x));
    const pm = H?.mun && z.nivel === "se" ? posicion(v, H.mun.filter((x) => !excluida(x, k)).map((x) => V.f(x))) : null;
    const pp = posicion(v, vals);
    const dado = V.pctl && z.pctl ? { m: z.pctl[`pm_${V.pctl}`], p: z.pctl[`pp_${V.pctl}`] } : null;
    const pM = dado?.m ?? pm?.p, pP = dado?.p ?? pp?.p;
    const esc10 = (p) => `<span class="esc" aria-hidden="true">${Array.from({ length: 10 }, (_, j) => `<i class="${j < Math.ceil((p || 0.01) / 10) ? "si" : ""}"></i>`).join("")}</span>`;
    const pos = exc ? `<span>Renta heredada del distrito o municipio (menos de 100 habitantes): fuera de las posiciones</span>` :
      [pM != null && z.nivel === "se" ? `<span>Por encima del ${pctEnt(pM)} en su municipio${esc10(pM)}</span>` : "", pP != null ? `<span>del ${pctEnt(pP)} en su provincia${esc10(pP)}</span>` : ""].filter(Boolean).join("");
    return `<div class="pfila"><div class="cab-p"><span>${esc(V.n)}</span><b>${V.fmt(v)}</b></div>
      <small>${esc(V.universo)}.</small>
      <div class="graf">${tiraPosicion(v, vals, refs, V, T)}</div>
      ${pos ? `<div class="percentiles">${pos}</div>` : ""}</div>`;
  }).join("");
  const unidadLista = z.nivel === "mu" ? "municipios de la provincia" : z.nivel === "di" ? "distritos del municipio" : "secciones de la provincia";
  let out = `<section class="bloque"><h2>${z.nivel === "se" ? "Quién vive en la sección" : "Quién vive aquí"}</h2>
    <p class="que">Población residente (no el censo electoral) con su año y su fuente. Cada raya corta es una de las ${esc(unidadLista)}. El punto, ${esc(frase(z))}${mun && z.nivel !== "mu" ? `, y la raya larga, ${esc(mun.nombre)} entero` : ""}.</p>
    ${marcasDemo.length ? `<p class="aviso">${marcasDemo.map((m) => esc(cap(leyendaCal[m] || m))).join(". ")}.</p>` : ""}
    <div class="perfil">${filas}</div></section>`;
  // renta 2015–2024
  if (z.demo.rentaSerie?.some((x) => x != null)) {
    const anios = Array.from({ length: z.demo.rentaSerie.length }, (_, i) => 2015 + i);
    const refS = mun && z.nivel !== "mu" ? mun.demo?.rentaSerie : null;
    out += `<section class="bloque graf"><h2>Renta por persona, ${anios[0]}–${anios.at(-1)}</h2>
      <p class="que">En euros de cada año (sin descontar la inflación). El eje no empieza en cero.${refS ? ` En gris, ${esc(mun.nombre)}.` : ""}</p>
      ${(() => { const S = z.demo.rentaSerie, i0 = S.findIndex((x) => x != null), i1 = S.length - 1 - [...S].reverse().findIndex((x) => x != null), a = D.ipc?.anual; if (!a || i0 < 0 || S[i1] == null || !a[anios[i0]] || !a[anios[i1]]) return "";
        const r0 = (S[i0] * a["2024"]) / a[anios[i0]], r1 = (S[i1] * a["2024"]) / a[anios[i1]];
        return `<p class="lam-ref"><b>${anios[i0]} a ${anios[i1]}:</b> de ${euros(S[i0])} a ${euros(S[i1])} en euros de cada año (${pts((100 * (S[i1] - S[i0])) / S[i0])} %). En euros de 2024, de ${euros(r0)} a ${euros(r1)} (${pts((100 * (r1 - r0)) / r0)} %), con el IPC general nacional del INE (media anual).</p>`; })()}
      ${lineaRenta(z.demo.rentaSerie, refS, anios, C.T, { color: css(C.T.tinta2), refNombre: mun?.nombre || "", fmt: (v) => `${miles(v / 1000)} mil €` })}
      <p class="nota">Entre 2023 y 2024 el INE cambió la población de referencia del Atlas (del fichero precensal al Censo Anual): puede haber saltos.</p></section>`;
  }
  // edad
  if (z.demo.edadG && z.demo.pob) {
    const tot = z.demo.edadG.reduce((a, x) => a + (x || 0), 0) || z.demo.pob;
    const ref = mun && z.nivel !== "mu" ? mun.demo : null, totR = ref?.edadG ? ref.edadG.reduce((a, x) => a + (x || 0), 0) : 0;
    const grupos = z.demo.edadG.map((x, i) => ({ v: x == null ? null : (100 * x) / tot, t: i === 20 ? "100 y más años" : `De ${i * 5} a ${i * 5 + 4} años`, corto: i === 20 ? "100+" : `${i * 5}` }));
    const refG = ref?.edadG ? ref.edadG.map((x) => ({ v: x == null ? null : (100 * x) / totR })) : null;
    if (grupos.some((g) => g.v != null)) out += `<section class="bloque graf"><h2>Por edades</h2><p class="que">Porcentaje de residentes en cada grupo de cinco años (Censo Anual a 1-1-2026).${refG ? ` La raya, ${esc(mun.nombre)}.` : ""}</p>${edades(grupos, refG, C.T, { color: css(mezcla(C.T.papel, C.T.tinta2, 0.55)) })}</section>`;
  }
  // fuentes de ingreso
  const fi = FUENTES_INGRESO.map(([k, t]) => [t, z.demo[k]]).filter(([, v]) => v != null);
  if (fi.length >= 3) {
    const tonos = [0.9, 0.7, 0.5, 0.36, 0.22];
    const barra = (d) => `<div class="apilada" style="height:16px">${FUENTES_INGRESO.map(([k, t], i) => d?.[k] != null ? `<b style="width:${d[k]}%;--c:${css(mezcla(C.T.papel, C.T.tinta2, tonos[i]))}" title="${esc(t)}: ${pct(d[k])}"></b>` : "").join("")}</div>`;
    out += `<section class="bloque"><h2>De dónde sale la renta</h2><p class="que">Porcentaje de la renta bruta de los hogares por fuente (Atlas de Renta 2024).</p>
      ${barra(z.demo)}${mun && z.nivel !== "mu" && mun.demo ? `<p class="nota">${esc(mun.nombre)}</p>${barra(mun.demo)}` : ""}
      <div class="percentiles">${fi.map(([t, v], i) => `<span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${css(mezcla(C.T.papel, C.T.tinta2, tonos[i]))};margin-right:4px"></i>${esc(t)} ${pct(v)}</span>`).join("")}</div></section>`;
  }
  if (z.nivel === "se") out += parecidas(z);
  return out;
}
/** Secciones parecidas: las más cercanas en renta y edad (posición en su provincia) y cómo votaron. */
/** Secciones gemelas: de OTROS municipios, con renta por persona, edad media y % de nacionalidad extranjera parecidos
 * (distancia en desviaciones típicas entre las secciones de las provincias abiertas). Y cómo votaron: parecidas en lo
 * que mide el INE, no en lo que votan. */
const VARS_GEMELAS = ["renta_pp", "edad_media", "pct_ext"];
function gemelasDe(z, n = 5) {
  const { E } = C;
  const todas = seccionesDe((s) => VARS_GEMELAS.every((k) => s.demo[k] != null) && !s.calidad?.includes("renta_heredada"));
  if (!VARS_GEMELAS.every((k) => z.demo?.[k] != null) || todas.length < 50) return null;
  const est = VARS_GEMELAS.map((k) => { const v = todas.map((s) => s.demo[k]), m = v.reduce((a, x) => a + x, 0) / v.length; return [m, Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length) || 1]; });
  const dist = (s) => Math.hypot(...VARS_GEMELAS.map((k, i) => (s.demo[k] - z.demo[k]) / est[i][1]));
  const mm = z.cod.slice(0, 5);
  const cand = todas.filter((s) => s.id !== z.id && s.cod.slice(0, 5) !== mm && res(s, E.el)?.vot >= 300).map((s) => [dist(s), s]).sort((a, b) => a[0] - b[0]);
  const cerca = cand.filter((x) => x[0] < 0.25).map((x) => x[1]);
  const provs = new Set(todas.map((s) => s.cod.slice(0, 2)));
  return { top: cand.slice(0, n).map((x) => x[1]), cerca, total: todas.length, provs: provs.size };
}
function gemelasNacionales(z) {
  if (!z.gem?.length) return null;
  const faltan = [...new Set(z.gem.map((c) => c.slice(0, 2)))].filter((pp) => !cargada(pp));
  if (faltan.length) { Promise.all(faltan.map((pp) => C.cargarProvincia(pp))).then(() => { if (C.E.z === z.id && C.E.pest === "barrio") C.alCambiar({}, { mapa: false }); }); return { cargando: true }; }
  const top = z.gem.map((c, i) => ({ s: zona("se:" + c), d: z.gemDist[i] })).filter((x) => x.s && res(x.s, C.E.el)).slice(0, 5);
  return { top: top.map((x) => x.s), dist: top.map((x) => x.d), nacional: true };
}
function parecidas(z) {
  const { E } = C, r0 = res(z, E.el), GN = gemelasNacionales(z);
  if (GN?.cargando) return `<section class="bloque"><h2>Secciones gemelas</h2><p class="que">Cargando las gemelas de toda España…</p></section>`;
  const G = GN || gemelasDe(z);
  if (!G) return `<section class="bloque"><h2>Secciones gemelas</h2><p class="que">Sin renta, edad o nacionalidad para esta sección.</p></section>`;
  const fila = (s, esta) => {
    const r = res(s, E.el); if (!r) return "";
    const ord = Object.entries(r.v).sort((a, b) => b[1] - a[1]), g = ganador(r);
    const cab = esta ? `<b>Esta sección</b>` : `<b>${esc(zona(munDe(s.id))?.nombre)}</b>`;
    return `<${esta ? "div" : "button type=\"button\""} class="lfila gemela" ${esta ? 'style="background:var(--suave)"' : `data-ir="${s.id}"`}><span class="nom">${cab}<small>${euros(s.demo.renta_pp)}, ${dec1(s.demo.edad_media)} años, ${pct(s.demo.pct_ext)} extranjera</small></span>
      <span class="apilada">${ord.map(([f, v]) => `<b style="width:${(100 * v) / r.val}%;--c:${colorFam(f)}" title="${esc(nombreFam(f))}: ${pct((100 * v) / r.val)}"></b>`).join("")}</span><span class="v">${g ? `${esc(nombreFam(g.id))} ${pctEnt(cuota(r, g.id))}` : ""}</span></${esta ? "div" : "button"}>`;
  };
  const g0 = ganador(r0)?.id;
  let rango = "";
  if (g0 && !G.nacional && G.cerca.length >= 10) {
    const vs = G.cerca.map((s) => cuota(res(s, E.el), g0)).filter((v) => v != null), [a, b] = cuantiles(vs, [0.1, 0.9]);
    rango = `<p class="que">No son solo cinco: hay ${miles(G.cerca.length)} secciones de otros municipios igual de parecidas en esos tres datos. ${cap(artFam(g0))} va en ellas del ${pctEnt(a)} al ${pctEnt(b)} (de la décima parte más baja a la más alta). Aquí, el ${pct(cuota(r0, g0))}.</p>`;
  }
  return `<section class="bloque"><h2>Secciones gemelas</h2>
    <p class="que">${G.nacional ? `Las cinco de otros municipios de toda España con la renta por persona, la edad media y el porcentaje de nacionalidad extranjera más parecidos (cálculo propio con datos del INE, estandarizado sobre ${esc(String(D.metaProv?.[provDe(z.id)]?.sec?.gemelas?.candidatas || "las secciones con 300 votantes o más en 2023").replace(/^>= 300 votantes en 2023 y calidad vacía \((\d+) secciones en España\)$/, (m, n) => `${miles(+n)} secciones con 300 votantes o más en 2023 y sin avisos de calidad`))}).` : `Las cinco de otros municipios con la renta por persona, la edad media y el porcentaje de nacionalidad extranjera más parecidos, entre las ${miles(G.total)} secciones de ${G.provs === 1 ? "la provincia abierta" : `las ${G.provs} provincias abiertas`}, con 300 votantes o más.`} Barras: votos de ${esc(cortoEl(E.el))}.</p>
    <div class="lista">${r0 ? fila(z, true) : ""}${G.top.map((s) => fila(s, false)).join("")}</div>
    ${rango}
    <p class="nota">Parecidas en lo que mide el INE, no en lo que votan. Tres datos no hacen un barrio igual ni dan un voto esperado. Renta: Atlas de Renta 2024. Edad: Atlas de Renta 2024. Nacionalidad: Censo Anual a 1-1-2026. ${G.nacional ? "El voto no interviene en la búsqueda." : "Abre otras provincias en el mapa para buscar gemelas también allí."}</p></section>`;
}

// ── Por dentro / En su municipio ──
function unidadesDentro(z) {
  // contenedor y unidades: secciones del municipio, municipios de la provincia o de la comunidad, provincias de España
  let cont = z;
  if (z.nivel === "se" || z.nivel === "di") cont = zona(munDe(z.id));
  let us = [];
  if (cont.nivel === "mu") {
    us = C.secsDe(cont.cod);
    if (!us.some((s) => res(s, C.E.el)) && cont.hijos.length > 1) us = cont.hijos.map(zona);
  } else if (cont.nivel === "pr") us = cont.hijos.map(zona);
  else if (cont.nivel === "ca") us = cont.hijos.flatMap((p) => zona(p).hijos.map(zona));
  else us = [...D.Z.values()].filter((x) => x.nivel === "mu");
  return { cont, us: us.filter(Boolean) };
}
function panelDentro(z) {
  const { E, T } = C, { cont, us } = unidadesDentro(z);
  const conRes = us.filter((u) => res(u, E.el));
  const uN = conRes[0]?.nivel === "se" ? "secciones" : conRes[0]?.nivel === "di" ? "distritos" : conRes[0]?.nivel === "pr" ? "provincias" : "municipios";
  if (conRes.length < 2) {
    const prov = elDe(E.el).provisional;
    return `<p class="que">${cargada(provDe(cont.id) || "") || cont.nivel === "es" ? (prov && cont.nivel === "mu" ? `El ${esc(elDe(E.el).corto)} solo llega aquí al municipio entero. Elige otra elección en la línea de arriba para ver sus ${esc(us.length)} secciones por dentro.` : `No hay unidades con resultado de ${esc(cortoEl(E.el))} dentro de ${esc(frase(cont))}.`) : "Cargando las secciones…"}</p>`;
  }
  const pres = Object.keys(res(cont, E.el)?.v || {}).filter((f) => f !== "OTROS" && res(cont, E.el).v[f] > 0).sort((a, b) => res(cont, E.el).v[b] - res(cont, E.el).v[a]);
  let p = E.dPartido && (pres.includes(E.dPartido) || E.dPartido === "PART") ? E.dPartido : pres.includes(E.partido) ? E.partido : pres[0];
  const k = E.dVar && VARIABLES[E.dVar] ? E.dVar : "renta_pp", V = VARIABLES[k];
  const modo = E.dModo === "cambio" && res(cont, E.desde) ? "cambio" : "nivel";
  const minVot = uN === "secciones" ? 300 : uN === "distritos" ? 1000 : 500;
  const val = (u) => { const r = res(u, E.el); if (!r) return null; if (modo === "cambio") { const a = res(u, E.desde); if (!a) return null; return p === "PART" ? partic(r) - partic(a) : cuota(r, p) - cuota(a, p); } return p === "PART" ? partic(r) : cuota(r, p); };
  const selP = `<select class="sel-peq" data-d="partido" aria-label="Partido">${[...pres, "PART"].map((f) => `<option value="${f}" ${f === p ? "selected" : ""}>${esc(nombreFam(f))}</option>`).join("")}</select>`;
  const selV = `<select class="sel-peq" data-d="variable" aria-label="Dato del barrio">${Object.entries(VARIABLES).map(([kk, v]) => `<option value="${kk}" ${kk === k ? "selected" : ""}>${esc(v.n)}</option>`).join("")}</select>`;
  const alt = `<div class="alternar" role="group" aria-label="Nivel o cambio"><button type="button" data-dmodo="nivel" aria-pressed="${modo === "nivel"}">${esc(elDe(E.el).corto)}</button><button type="button" data-dmodo="cambio" aria-pressed="${modo === "cambio"}" ${res(cont, E.desde) ? "" : "disabled"}>Cambio desde ${esc(elDe(E.desde)?.corto || "")}</button></div>`;
  const color = p === "PART" ? css(T.sepia) : css(C.colP(p));
  let out = `<section class="bloque"><h2>Dentro de ${esc(frase(cont))}</h2><div class="mandos-graf">${selP}${alt}</div></section>`;
  out += sueloGente(cont, conRes, uN);
  out += flujo(cont, us, uN);
  if (p !== "PART" && conRes.some((u) => u.id === z.id)) out += enjambreDe(z, cont, conRes, pres, uN);

  // escalera y nube: solo con datos del barrio para las unidades
  const conDemo = conRes.filter((u) => V.f(u) != null && !excluida(u, k) && val(u) != null);
  if (conDemo.length >= 30) {
    const orden = conDemo.slice().sort((a, b) => V.f(a) - V.f(b));
    const pasos = Array.from({ length: 10 }, (_, j) => {
      const grupo = orden.slice(Math.floor((j * orden.length) / 10), Math.floor(((j + 1) * orden.length) / 10));
      const ag = grupo.reduce((a, u) => sumarRes(a, res(u, E.el)), vacio());
      let v = p === "PART" ? partic(ag) : cuota(ag, p);
      if (modo === "cambio") { const ag0 = grupo.reduce((a, u) => sumarRes(a, res(u, E.desde)), vacio()); v -= p === "PART" ? partic(ag0) : cuota(ag0, p); }
      const vs = grupo.map(val), [q1, q3] = cuantiles(vs, [0.25, 0.75]);
      return { v, q1, q3, n: grupo.length, ids: grupo.map((u) => u.id), desde: V.f(grupo[0]), hasta: V.f(grupo.at(-1)) };
    });
    const nubeP = [];
    pasos.forEach((s, j) => s.ids.forEach((id, i) => nubeP.push({ e: j, x: (i * 0.618034) % 1, y: val(zona(id)) })));
    const idx = orden.findIndex((u) => u.id === z.id);
    const marca = idx >= 0 ? { escalon: Math.min(10, Math.floor((idx * 10) / orden.length) + 1), y: val(z), t: "Esta" } : null;
    out += `<section class="bloque graf"><h2>La escalera: de ${esc(V.menos)} a ${esc(V.mas)}</h2><div class="mandos-graf">${selV}</div>
      <p class="que">Las ${conDemo.length} ${uN} ordenadas por ${esc(V.n.toLowerCase())} y partidas en diez escalones con las mismas ${uN}. El punto suma los votos del escalón, la franja va de una cuarta parte a tres cuartas partes de sus ${uN}, cada punto gris es una. Pasa por un escalón para encenderlo en el mapa.</p>
      ${escalera(pasos, nubeP, T, { color, nivel: modo === "nivel", marca, etiquetaX: [V.menos, V.mas] })}
      <p class="nota">Escalón 1: de ${V.fmt(pasos[0].desde)} a ${V.fmt(pasos[0].hasta)}. Escalón 10: de ${V.fmt(pasos[9].desde)} a ${V.fmt(pasos[9].hasta)}. ${esc(V.universo)}.</p>
      <p class="cautela"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M9 5v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="12.8" r="1" fill="currentColor"/></svg>
      <span>Cada punto es ${uN === "secciones" ? "una sección" : "un " + uN.slice(0, -1)}, no una persona. Que en ${esc(uN)} con ${esc(V.mas)} se vote de una forma no dice qué votó cada vecino.${k === "pct_ext" ? " En las generales solo votan quienes tienen la nacionalidad española: este cruce no dice nada del voto de la población extranjera." : ""}${k === "edad_media" || k === "pct_65_c26" ? " La edad es la de toda la población, también la que no vota." : ""}</span></p></section>`;
    const pts0 = conDemo.map((u) => ({ x: V.f(u), y: val(u), id: u.id }));
    const resal = conDemo.find((u) => u.id === z.id);
    out += `<section class="bloque graf"><h2>Todas a la vez</h2><p class="que">Cada punto, ${uN === "secciones" ? "una sección" : "un " + uN.slice(0, -1)}: ${esc(V.n.toLowerCase())} a lo ancho, ${p === "PART" ? "participación" : "% de " + esc(nombreFam(p))}${modo === "cambio" ? " (cambio en puntos)" : ""} a lo alto.</p>
      ${nube(pts0, T, { color, fmtX: V.fmtCorto || V.fmt, nivel: modo === "nivel", resalte: resal ? { x: V.f(resal), y: val(resal), t: "Esta" } : null, etX: V.corto, etY: nombreFam(p) })}</section>`;
    out += brechaDe(conDemo, V, p, uN, color);
  } else if (conRes.length) {
    out += `<p class="nota">${conDemo.length < 30 ? `El cruce con el barrio necesita al menos 30 ${uN} con dato de ${esc(V.n.toLowerCase())}${cont.nivel === "es" || cont.nivel === "ca" ? ". Para municipios, ábrelo dentro de una provincia" : ""}.` : ""}</p>`;
  }
  // ranking: dónde saca más y menos, con sus votos al lado
  const rk = conRes.filter((u) => res(u, E.el).vot >= minVot && val(u) != null).sort((a, b) => val(b) - val(a));
  if (rk.length >= 6) {
    const fila = (u) => { const r = res(u, E.el), votos = p === "PART" ? r.vot : r.v[p] || 0;
      return `<button type="button" class="lfila" data-ir="${u.id}"><span class="nom"><b>${esc(u.nivel === "se" ? `Sección ${u.cod.slice(7)}, dist. ${u.cod.slice(5, 7)}` : u.nombre)}</b><small>${miles(votos)} ${p === "PART" ? "votantes" : "votos"}${u.nivel === "se" ? `, ${esc(zona(u.padre)?.nombre || "")}` : ""}</small></span>
        <span class="apilada"><b style="width:${clamp(Math.abs(val(u)) / Math.max(...rk.map((x) => Math.abs(val(x)))) * 100, 0, 100)}%;--c:${color}"></b></span><span class="v">${modo === "cambio" ? pts(val(u)) : pct(val(u))}</span></button>`; };
    const n = 5, porVotos = conRes.slice().sort((a, b) => (p === "PART" ? res(b, E.el).vot - res(a, E.el).vot : (res(b, E.el).v[p] || 0) - (res(a, E.el).v[p] || 0)));
    const totalVotos = conRes.reduce((a, u) => a + (p === "PART" ? res(u, E.el).vot : res(u, E.el).v[p] || 0), 0);
    const diez = Math.max(1, Math.round(conRes.length / 10));
    const sumaTop = porVotos.slice(0, diez).reduce((a, u) => a + (p === "PART" ? res(u, E.el).vot : res(u, E.el).v[p] || 0), 0);
    const sumaPct = rk.slice(0, diez).reduce((a, u) => a + (p === "PART" ? res(u, E.el).vot : res(u, E.el).v[p] || 0), 0);
    out += `<section class="bloque"><h2>Dónde ${modo === "cambio" ? "sube y baja más" : "saca más y menos"} ${p === "PART" ? "la participación" : esc(artFam(p))}</h2>
      <p class="que">${uN === "secciones" ? "Secciones" : cap(uN)} con ${miles(minVot)} votantes o más (${rk.length} de ${conRes.length}). Toca una para abrirla.</p>
      <div class="dos-col"><div><h3>Más</h3><div class="lista">${rk.slice(0, n).map(fila).join("")}</div></div><div><h3>Menos</h3><div class="lista">${rk.slice(-n).reverse().map(fila).join("")}</div></div></div>
      ${modo === "nivel" ? `<p class="nota">La otra mirada: el 10 % de ${uN} con más porcentaje reúne el <b>${pctEnt((100 * sumaPct) / (totalVotos || 1))}</b> de sus ${p === "PART" ? "votantes" : "votos"} aquí. El 10 % con más ${p === "PART" ? "votantes" : "votos"}, el <b>${pctEnt((100 * sumaTop) / (totalVotos || 1))}</b>.</p>` : ""}</section>`;
  }
  return out;
}

// ── Récords: dónde saca más cada fuerza y cada bloque, quién se parece más al total, participación y fragmentación ──
// Todo sale de los resultados ya cargados (las mismas cifras que pinta el mapa). En España se añaden los barrios y las
// secciones de todo el país y el espejo de escaños, precalculados en datos/curiosidades.json (curiosidades_29n.py).
const BLOQUES = {
  DER: { n: "la derecha estatal", corto: "Derecha estatal", fams: ["PP", "VOX", "UPN", "CS"], color: "--pp" },
  IZQ: { n: "la izquierda estatal", corto: "Izquierda estatal", fams: ["PSOE", "FRENTE_AMPLIO", "PODEMOS", "PODEMOS_SUMAR"], color: "--psoe" },
};
const cuotaB = (r, fs) => (r && r.val ? (100 * fs.reduce((a, f) => a + (r.v[f] || 0), 0)) / r.val : null);
const valorCat = (r, k) => (BLOQUES[k] ? cuotaB(r, BLOQUES[k].fams) : cuota(r, k));
const nombreCat = (k) => (BLOQUES[k] ? BLOQUES[k].corto : nombreFam(k));
const colorCat = (k) => (BLOQUES[k] ? `var(${BLOQUES[k].color})` : colorFam(k));
/** Distancia euclídea en puntos entre dos repartos (0 = idénticos). */
function distancia(r, ref) {
  const ks = new Set([...Object.keys(r.v), ...Object.keys(ref.v)]);
  let s = 0; for (const k of ks) { const d = (cuota(r, k) || 0) - (cuota(ref, k) || 0); s += d * d; }
  return Math.sqrt(s);
}
const nep = (r) => { const s = Object.keys(r.v).reduce((a, k) => a + ((r.v[k] || 0) / r.val) ** 2, 0); return s ? 1 / s : null; };
let curios = null, curiosPidiendo = false;
function pedirCurios(box) {
  if (curios || curiosPidiendo) return; curiosPidiendo = true;
  fetch("datos/curiosidades.json").then((x) => (x.ok ? x.json() : null)).then((j) => { curios = j || {}; if (C.E.pest === "records" && zona(C.E.z)?.nivel === "es") pintarFicha(box, C, false); }).catch(() => { curios = {}; });
}
/** Unidades con las que se hacen los récords de una zona: ciudades, pueblos, barrios y secciones (las que estén cargadas). */
function unidadesRecord(cont) {
  const el = C.E.el, grupos = [];
  const conR = (u) => res(u, el)?.val > 0;
  if (cont.nivel !== "mu") {
    const mus = cont.nivel === "es" ? [...D.Z.values()].filter((x) => x.nivel === "mu") : cont.nivel === "ca" ? cont.hijos.flatMap((p) => zona(p).hijos.map(zona)) : cont.hijos.map(zona);
    const pob = (u) => u.pob ?? u.demo?.pob ?? 0;
    grupos.push({ k: "ciudad", n: "Ciudad", us: mus.filter((u) => u && conR(u) && pob(u) >= 20000) });
    grupos.push({ k: "pueblo", n: "Pueblo", us: mus.filter((u) => u && conR(u) && pob(u) < 20000 && res(u, el).vot >= 100) });
  }
  if (cont.nivel === "es") return grupos;                 // barrios y secciones de España: del fichero precalculado
  const enCont = cont.nivel === "mu" ? (s) => s.cod.startsWith(cont.cod) : cont.nivel === "pr" ? (s) => s.cod.startsWith(cont.cod) : (s) => cont.hijos.includes("pr:" + s.cod.slice(0, 2));
  const secs = [...D.Z.values()].filter((s) => s.nivel === "se" && enCont(s) && conR(s));
  const bar = new Map();
  for (const s of secs) if (s.barrioOf) {
    const k = s.barrioOfCiudad + "|" + s.barrioOf;
    if (!bar.has(k)) bar.set(k, { id: "mu:" + s.barrioOfCiudad, nombre: s.barrioOf, mun: s.barrioOfCiudad, secs: [], r: vacio() });
    const b = bar.get(k); b.secs.push(s.id); b.r = sumarRes(b.r, res(s, el));
  }
  const barrios = [...bar.values()].filter((b) => b.r.vot >= 300);
  if (barrios.length >= 3) grupos.push({ k: "barrio", n: "Barrio", us: barrios, barrio: true });
  const s300 = secs.filter((s) => res(s, el).vot >= 300);
  if (s300.length >= 3) grupos.push({ k: "seccion", n: "Sección", us: s300 });
  return grupos;
}
const rDe = (u) => (u.r && u.secs ? u.r : res(u, C.E.el));
function nombreRec(u, cont) {
  if (u.secs) return { t: nombreMapa(u.nombre), sub: cont.nivel === "mu" ? "" : nombreMapa(zona("mu:" + u.mun)?.nombre || "") };
  if (u.nivel === "se") return { t: `${u.cod.slice(7)}, distrito ${u.cod.slice(5, 7)}`, sub: [u.barrioOf ? nombreMapa(u.barrioOf) : "", cont.nivel === "mu" ? "" : nombreMapa(zona(munDe(u.id))?.nombre || "")].filter(Boolean).join(", ") };
  return { t: nombreMapa(u.nombre), sub: cont.nivel === "pr" ? "" : zona("pr:" + u.cod.slice(0, 2))?.nombre || "" };
}
function filaRec(g, u, cont, v, fmt, color, max) {
  const { t, sub } = nombreRec(u, cont), r = rDe(u);
  const ir = u.secs ? `data-ir="${u.id}" data-res="${u.secs.join(",")}"` : `data-ir="${u.id}"`;
  return `<button type="button" class="lfila rec" ${ir}><span class="nom"><b><i class="tipo-rec">${esc(g.n)}</i>${esc(t)}</b><small>${esc(sub ? sub + ", " : "")}${miles(r.vot)} votantes</small></span>
    <span class="apilada"><b style="width:${clamp((Math.abs(v) / (max || 100)) * 100, 0, 100)}%;--c:${color}"></b></span><span class="v">${fmt(v)}</span></button>`;
}
/** Filas de un récord para cada grupo de unidades: la que más (o menos) da el valor. */
function filasRecord(grupos, cont, val, { menos = false, fmt = pct, color = "var(--tinta)", max = 100 } = {}) {
  return grupos.map((g) => {
    let best = null, bv = null;
    for (const u of g.us) { const v = val(rDe(u)); if (v == null || !isFinite(v)) continue; if (best == null || (menos ? v < bv : v > bv)) { best = u; bv = v; } }
    return best ? filaRec(g, best, cont, bv, fmt, color, max) : "";
  }).join("");
}
function filasJson(lista, tipo, fmt = pct, color = "var(--tinta)", max = 100) {
  return (lista || []).slice(0, 1).map((x) => {
    const t = x.barrio ? nombreMapa(x.barrio) : x.id.startsWith("se:") ? `${x.id.slice(10)}, distrito ${x.id.slice(8, 10)}` : nombreMapa(x.nombre);
    const sub = x.barrio ? nombreMapa(x.municipio) : x.id.startsWith("se:") ? nombreMapa(x.municipio) : x.prov;
    return `<button type="button" class="lfila rec" data-ir="${x.id}"${x.secs?.length ? ` data-res="${x.secs.map((c) => "se:" + c).join(",")}"` : ""}><span class="nom"><b><i class="tipo-rec">${esc(tipo)}</i>${esc(t)}</b><small>${esc(sub ? sub + ", " : "")}${miles(x.votantes)} votantes</small></span>
      <span class="apilada"><b style="width:${clamp((Math.abs(x.pct) / max) * 100, 0, 100)}%;--c:${color}"></b></span><span class="v">${fmt(x.pct)}</span></button>`;
  }).join("");
}
function panelRecords(z) {
  const { E } = C, el = E.el;
  const cont = z.nivel === "se" || z.nivel === "di" ? zona(munDe(z.id)) : z;
  const rc = res(cont, el);
  if (!rc) return `<p class="que">No hay resultado de ${esc(cortoEl(el))} en ${esc(frase(cont))}.</p>`;
  const grupos = unidadesRecord(cont);
  if (cont.nivel === "es") pedirCurios($("#ficha-dentro"));
  const J = cont.nivel === "es" && el === curios?.meta?.eleccion ? curios : null;
  if (!grupos.some((g) => g.us.length >= 2) && !J) return `<p class="que">${cargada(provDe(cont.id) || "") ? `${esc(cap(frase(cont)))} no tiene secciones con al menos 300 votantes para comparar.` : "Cargando las secciones…"}</p>`;
  const pres = Object.keys(rc.v).filter((f) => f !== "OTROS" && rc.v[f] > 0).sort((a, b) => rc.v[b] - rc.v[a]).slice(0, 6);
  const cats = [...pres, ...Object.keys(BLOQUES).filter((k) => BLOQUES[k].fams.some((f) => rc.v[f] > 0))];
  const que = { ciudad: "ciudades (20.000 habitantes o más)", pueblo: "pueblos (menos de 20.000 habitantes y 100 votantes o más)", barrio: "barrios oficiales (300 votantes o más)", seccion: "secciones (300 votantes o más)" };
  const tipos = grupos.filter((g) => g.us.length).map((g) => que[g.k]);
  if (J) tipos.push("barrios oficiales y secciones de toda España (300 votantes o más)");
  let out = `<section class="bloque"><h2>Récords de ${esc(frase(cont))}</h2>
    <p class="que">${z.id !== cont.id ? `Desde ${esc(frase(z))}, los récords de su municipio. ` : ""}Entre ${esc(enumerar(tipos))}. Porcentajes sobre votos válidos. Toca una fila para abrirla en el mapa.</p></section>`;
  for (const k of cats) {
    const color = colorCat(k), val = (r) => valorCat(r, k);
    const maxV = Math.max(1, ...grupos.flatMap((g) => g.us.map((u) => val(rDe(u)) || 0)), ...(J ? [...(J.partidos?.[k]?.secciones || []), ...(J.bloques?.[BLOQUES[k] ? (k === "DER" ? "derecha" : "izquierda") : ""]?.secciones || [])].map((x) => x.pct) : []));
    let filas = filasRecord(grupos, cont, val, { color, max: maxV });
    if (J) {
      const src = BLOQUES[k] ? J.bloques?.[k === "DER" ? "derecha" : "izquierda"] : J.partidos?.[k];
      if (src) filas += filasJson(src.barrios, "Barrio", pct, color, maxV) + filasJson(src.secciones, "Sección", pct, color, maxV);
    }
    if (!filas) continue;
    const tot = valorCat(rc, k);
    out += `<section class="bloque rec-cat"><h3><span class="punto" style="--c:${color}"></span>Donde más ${BLOQUES[k] ? "vota " + esc(BLOQUES[k].n) : "saca " + esc(artFam(k))}<small>${esc(cont.nivel === "pr" ? "Provincia" : cont.nivel === "ca" ? "Comunidad" : cont.nombre)}: ${pct(tot)}</small></h3><div class="lista">${filas}</div></section>`;
  }
  if (Object.values(BLOQUES).every((b) => b.fams.some((f) => rc.v[f] > 0))) out += `<p class="nota">Derecha estatal: PP, Vox, UPN y Ciudadanos. Izquierda estatal: PSOE, Frente Amplio y Podemos. Los partidos nacionalistas y regionalistas no entran en ningún bloque.</p>`;

  // espejos: quién vota más parecido al total
  const rEs = res(zona("es"), el);
  const fmtD = (v) => dec1(v);
  let esp = filasRecord(grupos, cont, (r) => distancia(r, rc), { menos: true, fmt: fmtD, max: 40 });
  if (esp) out += `<section class="bloque"><h3>Los que más se parecen a ${esc(frase(cont))}</h3><p class="que">Distancia, en puntos, entre su reparto de votos y el de ${esc(frase(cont))}: raíz de la suma de las diferencias al cuadrado. 0 sería idéntico.</p><div class="lista">${esp}</div></section>`;
  if (cont.nivel !== "es" && rEs) {
    esp = filasRecord(grupos, cont, (r) => distancia(r, rEs), { menos: true, fmt: fmtD, max: 40 });
    if (esp) out += `<section class="bloque"><h3>Los que más se parecen a España</h3><div class="lista">${esp}</div></section>`;
  }
  if (J?.espejo_escanos?.length) {
    const x = J.espejo_escanos;
    out += `<section class="bloque"><h3>Votan como queda el Congreso</h3><p class="que">Municipios (1.000 votantes o más) cuyo reparto de votos entre candidaturas se acerca más al reparto de los ${miles(J.escanos.total)} escaños provisionales. Frente Amplio y Podemos van juntos, como se publica el reparto.</p>
      <div class="lista">${x.slice(0, 5).map((m) => `<button type="button" class="lfila rec" data-ir="${m.id}"><span class="nom"><b>${esc(nombreMapa(m.nombre))}</b><small>${esc(m.prov)}, ${miles(m.votantes)} votantes. PP ${pct(m.reparto.PP)}, PSOE ${pct(m.reparto.PSOE)}, Vox ${pct(m.reparto.VOX)}</small></span><span class="apilada"></span><span class="v">${fmtD(m.distancia)}</span></button>`).join("")}</div></section>`;
  }
  // participación
  const partFil = filasRecord(grupos, cont, (r) => partic(r), { fmt: pct, color: "var(--sepia)" }), partMen = filasRecord(grupos, cont, (r) => partic(r), { menos: true, fmt: pct, color: "var(--sepia)" });
  if (partFil) out += `<section class="bloque"><h3>Participación<small>${esc(cont.nivel === "pr" ? "Provincia" : cont.nivel === "ca" ? "Comunidad" : cont.nombre)}: ${pct(partic(rc))}</small></h3><div class="dos-col rec-dos"><div><h3>Más alta</h3><div class="lista">${partFil}</div></div><div><h3>Más baja</h3><div class="lista">${partMen}</div></div></div>
    <p class="nota">Votantes sobre censo de residentes en España (CER). Sin el voto exterior.</p></section>`;
  // fragmentación
  const fmtN = (v) => dec1(v);
  const fMas = filasRecord(grupos, cont, nep, { fmt: fmtN, max: 8 }), fMen = filasRecord(grupos, cont, nep, { menos: true, fmt: fmtN, max: 8 });
  if (fMas) out += `<section class="bloque"><h3>Voto más repartido y más concentrado<small>${esc(cont.nivel === "pr" ? "Provincia" : cont.nivel === "ca" ? "Comunidad" : cont.nombre)}: ${dec1(nep(rc))}</small></h3><p class="que">Número efectivo de partidos: 1 si todo el voto va a una candidatura; cuanto más alto, más repartido.</p><div class="dos-col rec-dos"><div><h3>Más repartido</h3><div class="lista">${fMas}</div></div><div><h3>Más concentrado</h3><div class="lista">${fMen}</div></div></div></section>`;
  // cambio desde la anterior
  const desde = E.desde && res(cont, E.desde) ? E.desde : null;
  if (desde) {
    const gr = grupos.filter((g) => g.k !== "barrio");
    const cam = pres.slice(0, 3).map((f) => {
      const v = (u) => { const a = res(u, desde), b = res(u, el); return a && b ? cuota(b, f) - cuota(a, f) : null; };
      const g2 = gr.map((g) => ({ ...g, us: g.us.filter((u) => res(u, desde)) }));
      const up = g2.map((g) => { let best = null, bv = null; for (const u of g.us) { const x = v(u); if (x != null && (best == null || x > bv)) { best = u; bv = x; } } return best ? filaRec(g, best, cont, bv, pts, colorFam(f), 30) : ""; }).join("");
      const dn = g2.map((g) => { let best = null, bv = null; for (const u of g.us) { const x = v(u); if (x != null && (best == null || x < bv)) { best = u; bv = x; } } return best ? filaRec(g, best, cont, bv, pts, colorFam(f), 30) : ""; }).join("");
      return up ? `<div class="rec-cat"><h3><span class="punto" style="--c:${colorFam(f)}"></span>${esc(nombreFam(f))}</h3><div class="dos-col rec-dos"><div><h3>Más sube</h3><div class="lista">${up}</div></div><div><h3>Más baja</h3><div class="lista">${dn}</div></div></div></div>` : "";
    }).join("");
    if (cam) out += `<section class="bloque"><h2>Cambio desde ${esc(cortoEl(desde))}</h2><p class="que">Puntos de porcentaje sobre votos válidos. Las secciones se comparan con su mismo código; si el INE cambió su límite, la diferencia mezcla votos y límites.</p>${cam}</section>`;
  }
  out += `<p class="cautela"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M9 5v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="12.8" r="1" fill="currentColor"/></svg>
    <span>Son récords de sitios, no de personas. Con pocos votantes un porcentaje extremo es más fácil: por eso los mínimos. ${elDe(el)?.provisional ? "Resultados provisionales, sin voto exterior." : ""}</span></p>`;
  return out;
}

/** Del suelo a la gente: dónde gana cada fuerza medido en terreno, en votantes de esos sitios y en votos. */
function sueloGente(cont, us, uN) {
  const { E, T } = C, rc = res(cont, E.el); if (!rc || us.length < 3) return "";
  const suelo = {}, gente = {}; let tS = 0, tG = 0;
  for (const u of us) {
    const r = res(u, E.el), g = ganador(r)?.id, a = u.area ?? (u.fd || u.f)?.area; if (!g) continue;
    if (a) { suelo[g] = (suelo[g] || 0) + a; tS += a; }
    gente[g] = (gente[g] || 0) + r.vot; tG += r.vot;
  }
  if (!tS) return "";
  const fams = Object.keys(suelo).sort((a, b) => suelo[b] - suelo[a]);
  const top = [...new Set([...fams, ...Object.keys(rc.v).filter((f) => f !== "OTROS").sort((a, b) => rc.v[b] - rc.v[a])])].slice(0, 5);
  const barra = (t, m, tot, sub) => `<div class="sg-fila"><span>${t}</span><span class="apilada" style="height:18px">${top.map((f) => (m[f] ? `<b style="width:${(100 * m[f]) / tot}%;--c:${colorFam(f)}" title="${esc(nombreFam(f))}: ${pct((100 * m[f]) / tot)}"></b>` : "")).join("")}</span><small>${sub}</small></div>`;
  const votos = Object.fromEntries(top.map((f) => [f, rc.v[f] || 0]));
  const f0 = fams[0], sS = (100 * suelo[f0]) / tS, sG = (100 * (gente[f0] || 0)) / tG, sV = cuota(rc, f0);
  return `<section class="bloque"><h2>Del suelo a la gente</h2>
    <p class="titular-peq">${cap(artFam(f0))} es primera fuerza en ${pctEnt(sS)} del terreno de ${esc(frase(cont))}. En esas ${esc(uN)} vota el ${pctEnt(sG)} de los votantes. Y saca el ${pctEnt(sV)} de los votos.</p>
    ${barra("Suelo", suelo, tS, `${esc(uN)} donde gana, por superficie`)}${barra("Gente", gente, tG, `votantes de esas ${esc(uN)}`)}${barra("Votos", votos, rc.val, "votos de cada fuerza")}
    <div class="percentiles">${top.map((f) => `<span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${colorFam(f)};margin-right:4px"></i>${esc(nombreFam(f))}</span>`).join("")}</div>
    <p class="nota">Un territorio grande y poco poblado pesa mucho en el mapa y poco en las urnas. Por eso el mapa tiene la vista «Sus votantes».</p></section>`;
}
/** Cambio de primera fuerza entre dos elecciones, como flujo de unidades (secciones o municipios), nunca de votos. */
let cintas = {};
function flujo(cont, us, uN) {
  const { E, T } = C; cintas = {};
  if (E.desde === E.el) return "";
  const n = {}; let tot = 0, cambian = 0;
  for (const u of us) {
    const ga = ganador(res(u, E.desde))?.id, gb = ganador(res(u, E.el))?.id; if (!ga || !gb) continue;
    const k = `${ga}|${gb}`; (cintas[k] ||= []).push(u.id); n[k] = (n[k] || 0) + 1; tot++; if (ga !== gb) cambian++;
  }
  if (tot < 10) return "";
  const pares = Object.entries(n).map(([k, v]) => { const [de, a] = k.split("|"); return { de, a, n: v }; });
  const eA = elDe(E.desde), eB = elDe(E.el);
  return `<section class="bloque graf"><h2>Dónde cambió la primera fuerza</h2>
    <p class="titular-peq">${miles(cambian)} de ${miles(tot)} ${esc(uN)} tuvieron otra primera fuerza en ${esc(cortoEl(E.el))} que en ${esc(cortoEl(E.desde))}.</p>
    <p class="que">Cada cinta es un grupo de ${esc(uN)}, no de votos ni de personas. Pasa por una cinta para encender sus ${esc(uN)} en el mapa. Solo las que existen con el mismo código en las dos elecciones.</p>
    ${flujoGanadores(pares, T, { colorDe: (f) => css(C.colP(f)), nombreDe: nombreFam, etA: eA.corto + (eA.nota && !eA.provisional ? ` (${eA.nota})` : ""), etB: eB.corto, unidad: uN })}
    <p class="nota">Que una sección cambie de primera fuerza no dice que sus vecinos cambiaran de voto: puede cambiar quién vive, quién vota o el reparto entre otras candidaturas.</p></section>`;
}
/** Enjambre: cada unidad de dentro, un punto en su %, con la zona abierta marcada. */
function enjambreDe(z, cont, us, pres, uN) {
  const { E, T } = C; if (us.length < 15) return "";
  const fams = pres.slice(0, 4);
  const filas = fams.map((f) => ({ nombre: nombreFam(f), color: css(C.colP(f)), puntos: us.map((u) => { const r = res(u, E.el); return { v: cuota(r, f), vot: r.vot, yo: u.id === z.id, t: "Esta" }; }).filter((p) => p.v != null) }));
  const r = res(z, E.el), f0 = fams[0], orden = us.map((u) => cuota(res(u, E.el), f0)).sort((a, b) => b - a), puesto = orden.findIndex((v) => v <= cuota(r, f0)) + 1;
  return `<section class="bloque graf"><h2>Dónde queda entre las ${esc(uN)} de ${esc(cont.nombre)}</h2>
    <p class="que">Cada punto, una de las ${miles(us.length)} ${esc(uN)}, en su porcentaje de voto. El tamaño, sus votantes. La raya marca ${esc(frase(z))}: con ${esc(nombreFam(f0))}, puesto ${miles(puesto)} de ${miles(us.length)}.</p>
    ${enjambre(filas, T)}</section>`;
}
/** La brecha a lo largo del tiempo: % de la fuerza en el 10 % de unidades con más y con menos del dato, en cada elección. */
function brechaDe(conDemo, V, p, uN, color) {
  const { T } = C;
  if (conDemo.length < 40) return "";
  const orden = conDemo.slice().sort((a, b) => V.f(a) - V.f(b)), d = Math.max(4, Math.round(orden.length / 10));
  const baja = orden.slice(0, d), alta = orden.slice(-d);
  const serie = (g) => D.elecciones.map((e) => {
    const ag = g.reduce((a, u) => sumarRes(a, res(u, e.id)), vacio()), con = g.filter((u) => res(u, e.id)).length;
    if (con < g.length * 0.8) return null;
    return p === "PART" ? partic(ag) : cuota(ag, p);
  });
  const sA = serie(alta), sB = serie(baja);
  if (sA.filter((v) => v != null).length < 2) return "";
  return `<section class="bloque graf"><h2>La brecha, elección a elección</h2>
    <p class="que">${p === "PART" ? "Participación" : `% de ${esc(nombreFam(p))}`} en el 10 % de ${esc(uN)} con ${esc(V.mas)} (línea continua) y en el 10 % con ${esc(V.menos)} (discontinua). Debajo, la diferencia en puntos. Son siempre las mismas ${miles(d)} ${esc(uN)} de cada lado, ordenadas por el dato de ${esc(V.anio)}: lo que cambia es el voto, no el barrio.</p>
    ${brecha(sA, sB, D.elecciones, T, { color, etAlta: "10 % de arriba", etBaja: "10 % de abajo" })}
    <p class="nota">Familias armonizadas entre elecciones. Si faltan más de dos de cada diez ${esc(uN)} en una elección (códigos nuevos), ese punto no se dibuja.</p></section>`;
}

// ── Comparar dos zonas ──
function pintarComparar(box, a, b, entra) {
  const { E, T } = C;
  const col = (z) => {
    const r = res(z, E.el);
    return `<div class="cmp-cab"><small>${esc(NOMBRE_NIVEL[z.nivel])} ${esc(z.cod)}</small><h2>${esc(z.nivel === "se" ? frase(z) : z.nombre)}</h2></div>
      ${r ? `<div class="cifras" style="grid-template-columns:1fr 1fr"><div class="cifra"><b>${pct(partic(r))}</b><span>participación</span></div><div class="cifra"><b>${miles(r.vot)}</b><span>votantes</span></div></div>` : `<p class="que">Sin resultado de ${esc(cortoEl(E.el))}.</p>`}`;
  };
  if (!b) {
    box.innerHTML = `${cabecera(a)}<div class="comparar"><div class="col">${col(a)}</div><div class="col"><div class="cmp-elige"><b>¿Con qué zona la comparas?</b>
      <input type="search" id="cmp-buscar" placeholder="Municipio, distrito o sección" aria-label="Busca la zona con la que comparar" autocomplete="off"><ul id="cmp-sug"></ul>
      <p class="nota">O una de estas:</p><ul>${sugerenciasComparar(a).map((z) => `<li><button type="button" data-cmp="${z.id}">${esc(z.nivel === "se" ? frase(z) : z.nombre)}<small class="nota"> ${esc(NOMBRE_NIVEL[z.nivel])}</small></button></li>`).join("")}</ul>
      <button type="button" class="btn" data-acc="sin-comparar">Cancelar</button></div></div></div>`;
    enganchar(box, a);
    const inp = $("#cmp-buscar", box), ul = $("#cmp-sug", box);
    inp.oninput = () => { ul.innerHTML = buscar(inp.value, 6).map((o) => `<li><button type="button" data-cmp="${o.id}">${esc(o.t)} <small class="nota">${esc(o.sub || "")}</small></button></li>`).join(""); };
    inp.focus({ preventScroll: true });
    return;
  }
  const ra = res(a, E.el), rb = res(b, E.el);
  // mariposa: las familias de las dos, misma escala
  const fams = [...new Set([...Object.keys(ra?.v || {}), ...Object.keys(rb?.v || {})])].filter((f) => f !== "OTROS" && ((ra?.v[f] || 0) + (rb?.v[f] || 0)) > 0)
    .sort((x, y) => (cuota(ra, y) ?? 0) + (cuota(rb, y) ?? 0) - (cuota(ra, x) ?? 0) - (cuota(rb, x) ?? 0)).slice(0, 8);
  const mx = Math.max(1, ...fams.map((f) => Math.max(cuota(ra, f) ?? 0, cuota(rb, f) ?? 0)));
  const mariposa = `<div class="mariposa">${fams.map((f) => { const x = cuota(ra, f), y = cuota(rb, f);
    return `<div class="mfila" style="--c:${colorFam(f)}"><div class="l"><b style="--w:${((x ?? 0) / mx) * 100}%"></b><span>${pct(x)}</span></div><div class="c"><i></i>${esc(nombreFam(f))}</div><div class="r"><b style="--w:${((y ?? 0) / mx) * 100}%"></b><span>${pct(y)}</span></div></div>`; }).join("")}
    <p class="nota" style="margin:8px 0 0">Participación, sobre el censo electoral. Esta fila va de 0 a 100 %.</p>
    <div class="mfila" style="--c:var(--sepia)"><div class="l"><b style="--w:${partic(ra) ?? 0}%"></b><span>${pct(partic(ra))}</span></div><div class="c"><i></i>Participación</div><div class="r"><b style="--w:${partic(rb) ?? 0}%"></b><span>${pct(partic(rb))}</span></div></div></div>`;
  // evolución: dos líneas por familia (la segunda zona en gris discontinuo)
  const els = D.elecciones;
  const ss = fams.slice(0, 6).map((f) => ({ id: f, nombre: nombreFam(f), color: css(C.colP(f)), valores: els.map((e) => ({ el: e.id, v: cuota(res(a, e.id), f), votos: res(a, e.id)?.v[f] ?? null })), ref: els.map((e) => ({ el: e.id, v: cuota(res(b, e.id), f) })) }));
  // perfil: los dos valores de cada dato
  const filasPerfil = a.demo && b.demo ? PERFIL.filter((k) => VARIABLES[k].f(a) != null && VARIABLES[k].f(b) != null).map((k) => {
    const V = VARIABLES[k], x = V.f(a), y = V.f(b), m = Math.max(Math.abs(x), Math.abs(y)) || 1;
    return `<div class="mfila" style="--c:var(--gr-4)"><div class="l"><b style="--w:${(Math.abs(x) / m) * 100}%"></b><span>${V.fmt(x)}</span></div><div class="c" style="white-space:normal;font-size:11.5px">${esc(V.corto)}</div><div class="r"><b style="--w:${(Math.abs(y) / m) * 100}%"></b><span>${V.fmt(y)}</span></div></div>`;
  }).join("") : "";
  const ga = ganador(ra), gb = ganador(rb);
  const tit = ga && gb ? [`${cap(artFam(ga.id))} ganó en ${frase(a)} con el ${pct(cuota(ra, ga.id))}${ga.id === gb.id ? ` y también en ${frase(b)}, con el ${pct(cuota(rb, gb.id))}` : `. En ${frase(b)}, ${artFam(gb.id)} con el ${pct(cuota(rb, gb.id))}`}.`,
    `Participación: ${pct(partic(ra))} frente a ${pct(partic(rb))}.`] : ["Una de las dos zonas no tiene resultado de esta elección.", ""];
  box.innerHTML = `<header class="zcab"><p class="tipo"><span>Comparación, ${esc(cortoEl(E.el))}</span>${elDe(E.el).provisional ? `<span class="sello">Provisional, sin voto exterior</span>` : ""}</p>
      <h1>${esc(a.nivel === "se" ? `Sección ${a.cod.slice(7)}` : a.nombre)} y ${esc(b.nivel === "se" ? `sección ${b.cod.slice(7)}` : b.nombre)}</h1>
      <div class="acciones"><button type="button" class="btn" data-acc="intercambiar">Intercambiar</button><button type="button" class="btn" data-acc="cambiar-cmp">Otra zona</button><button type="button" class="btn" data-acc="sin-comparar">Cerrar la comparación</button><button type="button" class="btn" data-acc="enlace">Copiar enlace</button></div></header>
    <p class="titular">${tit.map((t) => `<span>${t}</span>`).join("")}</p>
    <div class="comparar"><div class="col">${col(a)}</div><div class="col">${col(b)}</div></div>
    <section class="bloque"><h2>Votos, ${esc(cortoEl(E.el))}</h2><p class="que">A la izquierda ${esc(frase(a))}, a la derecha ${esc(frase(b))}. Las candidaturas, con la misma escala a los dos lados.</p>${mariposa}</section>
    <section class="bloque graf"><h2>De ${esc(els[0].corto)} a ${esc(els.at(-1).corto)}</h2><p class="que">Línea de color: ${esc(frase(a))}. Gris discontinuo: ${esc(frase(b))}.</p><div class="multiples">${multiplesEvolucion(ss, els, T, { provisional: els.find((e) => e.provisional)?.id })}</div></section>
    ${filasPerfil ? `<section class="bloque"><h2>Quién vive en cada una</h2><p class="que">Población residente, con el año y la fuente de cada dato en su ficha.</p><div class="mariposa">${filasPerfil}</div></section>` : `<p class="nota">El perfil de la población se compara entre secciones, distritos o municipios.</p>`}`;
  if (entra) { box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra"); }
  enganchar(box, a);
}
function sugerenciasComparar(a) {
  const out = [];
  const p = a.padre ? zona(a.padre) : null;
  if (p) { const hs = p.hijos.map(zona).filter((h) => h && h.id !== a.id && res(h, C.E.el)).sort((x, y) => (res(y, C.E.el)?.vot || 0) - (res(x, C.E.el)?.vot || 0)); out.push(...hs.slice(0, 4)); out.push(p); }
  if (a.nivel === "se") out.unshift(...(gemelasDe(a, 2)?.top || []));
  return [...new Set(out)].slice(0, 6);
}
// ── origen ──
function origen(z) {
  const m = D.meta || {}, f = m.fuentes || {}, el = elDe(C.E.el);
  const cal = (z.calidad || []).filter((x) => !MARCAS_CALIDAD_DEMO.includes(x));
  const leyenda = m.calidad_leyenda || {};
  return `<details class="origen"><summary>¿De dónde sale?</summary><ul>
    ${f.votos ? `<li>${esc(f.votos)}. Familias armonizadas entre elecciones. Totales solo de las mesas, sin el voto exterior (que no tiene sección).</li>` : ""}
    ${el?.provisional ? `<li>${esc(el.notaDatos)}</li>` : ""}
    ${f.renta ? `<li>${esc(f.renta)}.</li>` : ""}${f.censo_2026 ? `<li>${esc(f.censo_2026)}.</li>` : ""}${f.censo_2024 ? `<li>${esc(f.censo_2024)}.</li>` : ""}${f.cartografia ? `<li>${esc(f.cartografia)}.</li>` : ""}
    ${cal.length ? `<li>Marcas de esta zona: ${cal.map((c) => esc(leyenda[c.replace(/:\d+$/, ":<elección>")] || leyenda[c] || c)).join(". ")}.</li>` : ""}
    ${(m.cautelas || []).map((c) => `<li>${esc(c)}</li>`).join("")}
  </ul></details>`;
}

// ── eventos de la ficha ──
function enganchar(box, z) {
  box.querySelectorAll("[data-mirada]").forEach((b) => (b.onclick = () => C.alCambiar({ pieza: b.dataset.mirada }, { mapa: false })));
  const { E } = C;
  box.querySelectorAll(".pestanas button").forEach((b, i, todos) => {
    b.onclick = () => { E.pest = b.dataset.p; C.alCambiar({}, { mapa: false }); $(`#tab-${E.pest}`)?.focus({ preventScroll: true }); };
    b.onkeydown = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const j = (i + (e.key === "ArrowRight" ? 1 : -1) + todos.length) % todos.length; todos[j].click(); } };
  });
  box.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.acc;
    if (a === "subir") C.abrir(zona(z.padre).nivel === "di" && zona(zona(z.padre).padre)?.hijos.length === 1 ? zona(z.padre).padre : z.padre);
    if (a === "comparar" || a === "cambiar-cmp") C.comparar("");
    if (a === "sin-comparar") C.comparar(null);
    if (a === "intercambiar") { const x = E.cmp; C.comparar(null); C.abrir(x).then(() => C.comparar(z.id)); }
    if (a === "imagen") { C.imagen?.(); return; }
    if (a === "enlace") { navigator.clipboard?.writeText(location.href).then(() => C.avisar("Enlace copiado: abre este sitio con esta vista"), () => C.avisar(location.href)); }
  }));
  box.querySelectorAll("[data-cmp]").forEach((b) => (b.onclick = () => C.comparar(b.dataset.cmp)));
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-cmp]"); if (b && !b.onclick) C.comparar(b.dataset.cmp); });
  box.querySelectorAll("[data-ir]").forEach((b) => {
    b.onclick = () => C.abrir(b.dataset.ir);
    b.onpointerenter = () => C.resaltar(b.dataset.res ? b.dataset.res.split(",") : [b.dataset.ir]); b.onpointerleave = () => C.resaltar(null);
  });
  box.querySelectorAll("[data-evo]").forEach((b) => (b.onclick = () => C.alCambiar({ evo: b.dataset.evo }, { mapa: false })));
  box.querySelectorAll("[data-dmodo]").forEach((b) => (b.onclick = () => C.alCambiar({ dModo: b.dataset.dmodo }, { mapa: false })));
  box.querySelectorAll("select[data-d]").forEach((s) => (s.onchange = () => C.alCambiar(s.dataset.d === "partido" ? { dPartido: s.value } : { dVar: s.value }, { mapa: false })));
  box.querySelectorAll(".cinta").forEach((c) => {
    const on = () => C.resaltar(cintas[c.dataset.k] || []), off = () => C.resaltar(null);
    c.addEventListener("pointerenter", on); c.addEventListener("focus", on); c.addEventListener("pointerleave", off); c.addEventListener("blur", off);
  });
  // escalones de la escalera: encienden sus unidades en el mapa
  const esc0 = box.querySelector(".graf svg .esc")?.closest("svg");
  if (esc0) {
    const { us } = unidadesDentro(z);
    esc0.querySelectorAll(".esc").forEach((g) => {
      const on = () => {
        const V = VARIABLES[E.dVar && VARIABLES[E.dVar] ? E.dVar : "renta_pp"];
        const orden = us.filter((u) => res(u, E.el) && V.f(u) != null && !excluida(u, E.dVar || "renta_pp")).sort((a, b) => V.f(a) - V.f(b));
        const j = +g.dataset.j, ids = orden.slice(Math.floor((j * orden.length) / 10), Math.floor(((j + 1) * orden.length) / 10)).map((u) => u.id);
        C.resaltar(ids);
      };
      g.addEventListener("pointerenter", on); g.addEventListener("focus", on);
      g.addEventListener("pointerleave", () => C.resaltar(null)); g.addEventListener("blur", () => C.resaltar(null));
    });
  }
}
