// Gráficos de la ficha, en SVG generado como texto (sin bibliotecas). Reglas de la web: coma decimal, ejes recesivos,
// barras desde cero, texto en tinta (nunca del color de la serie), el color al lado de su nombre, marcas ≥ 8 px.

import { clamp, css, mezcla, pct, pctEnt, pts, miles, dec1, pasoBonito, cuantiles, esc } from "./util.js";

const ticksDe = (a, b, n = 3) => {
  const st = pasoBonito((b - a) / n || 1), out = [];
  for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) out.push(+v.toFixed(6));
  return out;
};

/**
 * Pequeños múltiplos de evolución: una línea por familia (su % en cada elección), con la del ámbito de arriba en gris
 * discontinuo. `series`: [{id, nombre, color, valores:[{el, v, votos}], ref:[{el,v}]}], `els`: [{id, corto}].
 * Escala vertical común a todos los múltiplos (comparables entre sí), desde 0.
 */
export function multiplesEvolucion(series, els, T, { ancho = 130, alto = 74, max = null, refNombre = "", fmt = pct, provisional = null } = {}) {
  const mx = max ?? Math.max(10, ...series.flatMap((s) => [...s.valores.map((p) => p.v ?? 0), ...(s.ref || []).map((p) => p.v ?? 0)]));
  const top = Math.ceil(mx / 10) * 10;
  const ml = 2, mr = 4, mt = 8, mb = 14, w = ancho - ml - mr, h = alto - mt - mb;
  const x = (i) => ml + (els.length < 2 ? w / 2 : (i / (els.length - 1)) * w), y = (v) => mt + h * (1 - v / top);
  return series.map((s) => {
    const pts0 = s.valores.map((p, i) => (p.v == null ? null : [x(i), y(p.v), p]));
    const tramo = (lista) => { let d = "", pen = false; for (const q of lista) { if (!q) { pen = false; continue; } d += `${pen ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; pen = true; } return d; };
    const refD = s.ref ? tramo(s.ref.map((p, i) => (p.v == null ? null : [x(i), y(p.v)]))) : "";
    const ult = [...pts0].reverse().find(Boolean), pri = pts0.find(Boolean);
    const cambio = ult && pri && ult !== pri ? ult[2].v - pri[2].v : null;
    const circ = pts0.filter(Boolean).map((q) => {
      const prov = provisional && q[2].el === provisional;
      return `<circle cx="${q[0]}" cy="${q[1]}" r="${q === ult ? 3.6 : 2.4}" fill="${prov ? css(T.papel) : s.color}" stroke="${prov ? s.color : css(T.papel)}" stroke-width="${prov ? 1.6 : 1}"><title>${esc(s.nombre)}, ${esc(els[s.valores.indexOf(q[2])]?.corto || "")}: ${fmt(q[2].v)}${q[2].votos != null ? ` (${miles(q[2].votos)} votos)` : ""}</title></circle>`;
    }).join("");
    const rej = [0, top / 2, top].map((v) => `<line x1="${ml}" x2="${ancho - mr}" y1="${y(v)}" y2="${y(v)}" stroke="${css(T.linea)}" stroke-width="${v ? 0.6 : 1}"/>`).join("");
    const svg = `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(s.nombre)}: ${s.valores.map((p, i) => `${els[i].corto} ${p.v == null ? "sin dato" : fmt(p.v)}`).join(", ")}">
      ${rej}${refD ? `<path d="${refD}" fill="none" stroke="${css(T.gris)}" stroke-width="1.2" stroke-dasharray="2.5 2.5"/>` : ""}
      <path d="${tramo(pts0)}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" class="trazo"/>${circ}
      <text x="${ml}" y="${alto - 2}">${esc(els[0].corto)}</text><text x="${ancho - mr}" y="${alto - 2}" text-anchor="end">${esc(els[els.length - 1].corto)}</text>
      <text x="${ancho - mr}" y="${mt - 1}" text-anchor="end">${pctEnt(top)}</text></svg>`;
    return `<div class="multiple" style="--c:${s.color}"><h3><i></i>${esc(s.nombre)}</h3>
      <p>${ult ? `${fmt(ult[2].v)}${cambio != null ? `, ${pts(cambio)} desde ${esc(els[s.valores.indexOf(pri[2])].corto)}` : ""}` : "sin dato"}</p>${svg}</div>`;
  }).join("");
}

/** Hemiciclo de escaños: un punto por escaño, en filas concéntricas, por orden de `partes` (de izquierda a derecha). */
export function hemiciclo(partes, T, { ancho = 300 } = {}) {
  const total = partes.reduce((a, p) => a + p.n, 0); if (!total) return "";
  const filas = total <= 7 ? 1 : total <= 20 ? 2 : total <= 40 ? 3 : 4;
  const R = ancho / 2 - 8, r0 = R * (filas === 1 ? 0.62 : 0.42);
  const radios = Array.from({ length: filas }, (_, i) => r0 + ((R - r0) * (i + 0.5)) / filas);
  const largo = radios.reduce((a, r) => a + r, 0);
  const porFila = radios.map((r) => Math.max(1, Math.round((total * r) / largo)));
  let dif = total - porFila.reduce((a, b) => a + b, 0); porFila[porFila.length - 1] += dif;
  const sitios = [];
  radios.forEach((r, f) => { const n = porFila[f]; for (let i = 0; i < n; i++) { const a = Math.PI * (1 - (n === 1 ? 0.5 : i / (n - 1))); sitios.push({ a, x: ancho / 2 + r * Math.cos(a), y: R + 6 - r * Math.sin(a) }); } });
  sitios.sort((p, q) => q.a - p.a);
  const pr = Math.min(11, (Math.PI * r0) / Math.max(...porFila) * 0.42 + 2);
  let k = 0;
  const circ = partes.flatMap((p) => Array.from({ length: p.n }, () => { const s = sitios[k++]; return `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${pr.toFixed(1)}" fill="${p.color}"><title>${esc(p.nombre)}: ${p.n} ${p.n === 1 ? "escaño" : "escaños"}</title></circle>`; })).join("");
  return `<svg viewBox="0 0 ${ancho} ${R + 14}" role="img" aria-label="${partes.map((p) => `${p.nombre} ${p.n}`).join(", ")}">${circ}</svg>`;
}

/**
 * Escalera de deciles con la nube de unidades detrás. `pasos`: [{v, q1, q3, n, desde, hasta}], `nube`: [{x(0–1 dentro del
 * escalón), y, id}], `marca`: valor de la zona resaltada {escalon, y}. Eje Y desde 0 en nivel, simétrico con cero en cambio.
 */
export function escalera(pasos, nube, T, { ancho = 380, alto = 230, color, nivel = true, marca = null, etiquetaX = ["", ""] } = {}) {
  const ml = 38, mr = 6, mt = 10, mb = 40;
  const todos = nube.map((p) => p.y).concat(pasos.flatMap((d) => [d.q1, d.q3, d.v]));
  const [lo, hi] = cuantiles(todos, [0.01, 0.99]);
  const y0 = nivel ? 0 : Math.min(lo ?? -1, -1), y1 = Math.max(hi ?? 1, ...pasos.map((d) => d.q3 ?? 0), nivel ? 10 : 1);
  const yy = (v) => mt + (alto - mt - mb) * (1 - (clamp(v, y0, y1) - y0) / (y1 - y0 || 1)), cw = (ancho - ml - mr) / 10;
  let d = "";
  for (const p of nube) { const x = ml + p.e * cw + 5 + p.x * (cw - 10); d += `M${x.toFixed(1)} ${yy(p.y).toFixed(1)}h0`; }
  const bandas = pasos.map((s, j) => (s.q1 == null ? "" : `<rect x="${ml + j * cw + 3}" y="${yy(s.q3)}" width="${cw - 6}" height="${Math.max(1, yy(s.q1) - yy(s.q3))}" rx="3" fill="${css(mezcla(T.papel, color, 0.2))}"/>`)).join("");
  const linea = pasos.map((s, j) => `${j ? "L" : "M"}${ml + (j + 0.5) * cw} ${yy(s.v)}`).join("");
  const puntos = pasos.map((s, j) => `<g class="esc" data-j="${j}" tabindex="0" role="button" aria-label="Escalón ${j + 1}: ${dec1(s.v)} ${nivel ? "%" : "puntos"}, ${s.n} unidades">
      <rect x="${ml + j * cw}" y="${mt}" width="${cw}" height="${alto - mt - mb + 18}" fill="transparent"/>
      <circle cx="${ml + (j + 0.5) * cw}" cy="${yy(s.v)}" r="5" fill="${color}" stroke="${css(T.papel)}" stroke-width="2"/>
      <text x="${ml + (j + 0.5) * cw}" y="${alto - mb + 14}" text-anchor="middle">${j + 1}</text></g>`).join("");
  const tk = ticksDe(y0, y1, 3).map((v) => `<line x1="${ml}" x2="${ancho - mr}" y1="${yy(v)}" y2="${yy(v)}" stroke="${css(T.linea)}"/><text x="${ml - 5}" y="${yy(v) + 3.5}" text-anchor="end">${nivel ? pctEnt(v) : pts(v)}</text>`).join("");
  const cero = nivel ? "" : `<line x1="${ml}" x2="${ancho - mr}" y1="${yy(0)}" y2="${yy(0)}" stroke="${css(T.tinta2)}"/>`;
  const mk = marca ? `<g><circle cx="${ml + (marca.escalon - 0.5) * cw}" cy="${yy(marca.y)}" r="6.5" fill="none" stroke="${css(T.tinta)}" stroke-width="2"/>
      <text class="fuerte" x="${clamp(ml + (marca.escalon - 0.5) * cw, ml + 30, ancho - 30)}" y="${Math.max(10, yy(marca.y) - 11)}" text-anchor="middle">${esc(marca.t)}</text></g>` : "";
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Escalera de diez escalones">${tk}${cero}${bandas}
    <path d="${d}" stroke="${css(mezcla(T.papel, T.gris, 0.5))}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <path d="${linea}" fill="none" stroke="${color}" stroke-width="2"/>${puntos}${mk}
    <text x="${ml}" y="${alto - 6}">1: ${esc(etiquetaX[0])}</text><text x="${ancho - mr}" y="${alto - 6}" text-anchor="end">10: ${esc(etiquetaX[1])}</text></svg>`;
}

/**
 * Nube de puntos: cada unidad (sección o municipio) con el dato del barrio en X y el voto en Y. Un solo <path> para la nube,
 * la zona resaltada encima con su nombre. Tamaño del punto fijo (no se codifica nada con el área).
 */
export function nube(puntos, T, { ancho = 380, alto = 220, color, fmtX, nivel = true, resalte = null, etX = "", etY = "" } = {}) {
  const ml = 38, mr = 8, mt = 10, mb = 32;
  const xs = puntos.map((p) => p.x), ys = puntos.map((p) => p.y);
  const [xa, xb] = cuantiles(xs, [0.005, 0.995]), [ya, yb] = cuantiles(ys, [0.005, 0.995]);
  const x0 = xa, x1 = xb === xa ? xa + 1 : xb, y0 = nivel ? 0 : Math.min(ya, -1), y1 = Math.max(yb, nivel ? 10 : 1);
  const X = (v) => ml + (ancho - ml - mr) * (clamp(v, x0, x1) - x0) / (x1 - x0), Y = (v) => mt + (alto - mt - mb) * (1 - (clamp(v, y0, y1) - y0) / (y1 - y0));
  let d = ""; for (const p of puntos) d += `M${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}h0`;
  const ty = ticksDe(y0, y1, 3).map((v) => `<line x1="${ml}" x2="${ancho - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css(T.linea)}"/><text x="${ml - 5}" y="${Y(v) + 3.5}" text-anchor="end">${nivel ? pctEnt(v) : pts(v)}</text>`).join("");
  const tx = ticksDe(x0, x1, 3).filter((v) => v >= x0 && v <= x1).map((v) => `<text x="${X(v)}" y="${alto - mb + 14}" text-anchor="middle">${fmtX(v)}</text>`).join("");
  const r = resalte ? `<circle cx="${X(resalte.x)}" cy="${Y(resalte.y)}" r="6" fill="${color}" stroke="${css(T.tinta)}" stroke-width="2"/>
      <text class="fuerte" x="${clamp(X(resalte.x), ml + 40, ancho - 40)}" y="${Math.max(9, Y(resalte.y) - 11)}" text-anchor="middle">${esc(resalte.t)}</text>` : "";
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(etY)} frente a ${esc(etX)}, ${puntos.length} puntos">${ty}${tx}
    <path d="${d}" stroke="${css(mezcla(T.papel, color, 0.55))}" stroke-width="3.4" stroke-linecap="round" fill="none"/>${r}
    <text x="${ancho - mr}" y="${alto - 3}" text-anchor="end" class="medio">${esc(etX)} →</text></svg>`;
}

/** Línea pequeña de la renta (2015–2024) de la zona frente a su municipio, en euros, desde un eje que no empieza en cero (se dice). */
export function lineaRenta(serieZona, serieRef, anios, T, { ancho = 380, alto = 120, color, refNombre = "", fmt } = {}) {
  const ml = 46, mr = 50, mt = 10, mb = 18;
  const todos = [...serieZona, ...(serieRef || [])].filter((v) => v != null);
  if (todos.length < 2) return "";
  let a = Math.min(...todos), b = Math.max(...todos); const pad = (b - a) * 0.15 || 500; a -= pad; b += pad;
  const X = (i) => ml + ((ancho - ml - mr) * i) / (anios.length - 1), Y = (v) => mt + (alto - mt - mb) * (1 - (v - a) / (b - a));
  const camino = (s) => { let d = "", pen = false; s.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; }); return d; };
  const tk = ticksDe(a, b, 2).map((v) => `<line x1="${ml}" x2="${ancho - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css(T.linea)}"/><text x="${ml - 5}" y="${Y(v) + 3.5}" text-anchor="end">${fmt(v)}</text>`).join("");
  const ultZ = serieZona.length - 1 - [...serieZona].reverse().findIndex((v) => v != null);
  const ultR = serieRef ? serieRef.length - 1 - [...serieRef].reverse().findIndex((v) => v != null) : -1;
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Renta por persona de ${anios[0]} a ${anios[anios.length - 1]}">${tk}
    ${serieRef ? `<path d="${camino(serieRef)}" fill="none" stroke="${css(T.gris)}" stroke-width="1.4" stroke-dasharray="3 3"/>` : ""}
    <path d="${camino(serieZona)}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>
    ${ultZ >= 0 ? `<circle cx="${X(ultZ)}" cy="${Y(serieZona[ultZ])}" r="3.5" fill="${color}"/><text class="fuerte" x="${X(ultZ) + 6}" y="${Y(serieZona[ultZ]) + 4}">${fmt(serieZona[ultZ])}</text>` : ""}
    ${ultR >= 0 && serieRef ? `<text x="${X(ultR) + 6}" y="${Y(serieRef[ultR]) + (Math.abs(Y(serieRef[ultR]) - Y(serieZona[ultZ])) < 12 ? (serieRef[ultR] < serieZona[ultZ] ? 12 : -6) : 4)}">${esc(refNombre)}</text>` : ""}
    <text x="${ml}" y="${alto - 3}">${anios[0]}</text><text x="${ancho - mr}" y="${alto - 3}" text-anchor="end">${anios[anios.length - 1]}</text></svg>`;
}

/** Pirámide simple por grupos de edad: barras horizontales (% de la población), con la referencia como raya. */
export function edades(grupos, ref, T, { ancho = 380, color } = {}) {
  const fila = 9, alto = grupos.length * fila + 16, ml = 44, mr = 8;
  const mx = Math.max(...grupos.map((g) => g.v || 0), ...(ref || []).map((g) => g.v || 0), 1);
  const X = (v) => ((ancho - ml - mr) * v) / mx;
  const barras = grupos.map((g, i) => {
    const y = alto - 14 - (i + 1) * fila;
    const r = ref?.[i]?.v != null ? `<line x1="${ml + X(ref[i].v)}" x2="${ml + X(ref[i].v)}" y1="${y}" y2="${y + fila - 1.5}" stroke="${css(T.tinta)}" stroke-width="1.6"/>` : "";
    return `<rect x="${ml}" y="${y}" width="${Math.max(0, X(g.v || 0))}" height="${fila - 2}" rx="1.5" fill="${color}"><title>${esc(g.t)}: ${pct(g.v)}</title></rect>${r}${i % 2 === 0 ? `<text x="${ml - 5}" y="${y + fila - 2}" text-anchor="end">${esc(g.corto)}</text>` : ""}`;
  }).join("");
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Población por grupos de edad">${barras}<text x="${ml}" y="${alto - 2}">0 %</text><text x="${ancho - mr}" y="${alto - 2}" text-anchor="end">${pctEnt(mx)}</text></svg>`;
}

/**
 * Cien puntos: cada uno es el 1 % del censo electoral de la zona (votó a cada familia, en blanco, nulo, no votó).
 * Reparto por restos mayores para que sumen 100 exactos. Filas de diez, rellenas en orden de lectura.
 */
export function cienPuntos(grupos, T) {
  // Una barra de 100 % en vez de cien círculos: se compara mejor y ocupa una franja.
  const tot = grupos.reduce((a, g) => a + g.n, 0) || 1;
  const base = grupos.map((g) => ({ ...g, k: Math.floor((100 * g.n) / tot), resto: ((100 * g.n) / tot) % 1 }));
  let falta = 100 - base.reduce((a, g) => a + g.k, 0);
  for (const g of base.slice().sort((a, b) => b.resto - a.resto)) { if (falta <= 0) break; g.k++; falta--; }
  const out = base.filter((g) => g.k > 0)
    .map((g) => `<span class="cien-tramo${g.hueco ? " hueco" : ""}" style="--c:${g.color};--w:${g.k}" title="${esc(g.nombre)}: ${g.k} de cada 100"></span>`).join("");
  return { svg: out, grupos: base };
}

/** Dos líneas por elección (el 10 % de unidades con más y con menos del dato), con la brecha escrita debajo. */
export function brecha(serieAlta, serieBaja, els, T, { ancho = 380, alto = 150, color, etAlta = "", etBaja = "" } = {}) {
  const ml = 34, mr = 70, mt = 10, mb = 38;
  const vs = [...serieAlta, ...serieBaja].filter((v) => v != null);
  if (!vs.length) return "";
  const y1 = Math.max(10, ...vs) * 1.08;
  const X = (i) => ml + ((ancho - ml - mr) * i) / Math.max(1, els.length - 1), Y = (v) => mt + (alto - mt - mb) * (1 - v / y1);
  const linea = (s, dash) => { let d = "", pen = false; s.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; }); return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" ${dash ? 'stroke-dasharray="4 3"' : ""}/>`; };
  const puntos = (s, hueco) => s.map((v, i) => (v == null ? "" : `<circle cx="${X(i)}" cy="${Y(v)}" r="3.4" fill="${hueco ? css(T.papel) : color}" stroke="${color}" stroke-width="1.6"/>`)).join("");
  const tk = ticksDe(0, y1, 3).map((v) => `<line x1="${ml}" x2="${ancho - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css(T.linea)}"/><text x="${ml - 5}" y="${Y(v) + 3.5}" text-anchor="end">${pctEnt(v)}</text>`).join("");
  const ult = (s) => { for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return i; return -1; };
  const ia = ult(serieAlta), ib = ult(serieBaja);
  let ya = ia >= 0 ? Y(serieAlta[ia]) : 0, yb = ib >= 0 ? Y(serieBaja[ib]) : 0;
  if (Math.abs(ya - yb) < 12) { const m = (ya + yb) / 2, s = ya < yb ? -1 : 1; ya = m + s * 6; yb = m - s * 6; }
  const ets = `${ia >= 0 ? `<text class="medio" x="${X(ia) + 7}" y="${ya + 3.5}">${esc(etAlta)}</text>` : ""}${ib >= 0 ? `<text class="medio" x="${X(ib) + 7}" y="${yb + 3.5}">${esc(etBaja)}</text>` : ""}`;
  const dif = els.map((e, i) => (serieAlta[i] != null && serieBaja[i] != null ? `<text x="${X(i)}" y="${alto - 6}" text-anchor="middle">${pts(serieAlta[i] - serieBaja[i])}</text>` : "")).join("");
  const xs = els.map((e, i) => `<text x="${X(i)}" y="${alto - mb + 14}" text-anchor="middle">${esc(e.corto)}</text>`).join("");
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Brecha entre el 10 % de unidades con más y con menos ${esc(etAlta)}">${tk}${linea(serieBaja, true)}${linea(serieAlta, false)}${puntos(serieBaja, true)}${puntos(serieAlta, false)}${ets}${xs}${dif}</svg>`;
}

/**
 * Flujo de ganadores: cada cinta es un grupo de SECCIONES (o municipios) que tuvo tal primera fuerza en una elección y tal
 * en la otra. Ancho de la cinta = número de unidades, no votos ni personas. Cada cinta lleva data-k para encender el mapa.
 */
export function flujoGanadores(pares, T, { ancho = 380, alto = 230, colorDe, nombreDe, etA = "", etB = "", unidad = "secciones" } = {}) {
  const tot = pares.reduce((a, p) => a + p.n, 0) || 1, hueco = 6, cw = 12, xa = 96, xb = ancho - 96;
  const ordenar = (k) => [...new Set(pares.map((p) => p[k]))].sort((x, y) => pares.filter((p) => p[k] === y).reduce((a, p) => a + p.n, 0) - pares.filter((p) => p[k] === x).reduce((a, p) => a + p.n, 0));
  const izq = ordenar("de"), der = ordenar("a");
  const util = alto - 30 - hueco * Math.max(izq.length, der.length);
  const pos = (lista, k) => { let y = 22; const m = {}; for (const f of lista) { const n = pares.filter((p) => p[k] === f).reduce((a, p) => a + p.n, 0), h = (util * n) / tot; m[f] = { y, h, n, cur: y }; y += h + hueco; } return m; };
  const L = pos(izq, "de"), R = pos(der, "a");
  let cintas = "";
  for (const p of pares.slice().sort((a, b) => izq.indexOf(a.de) - izq.indexOf(b.de) || der.indexOf(a.a) - der.indexOf(b.a))) {
    const h = (util * p.n) / tot, y0 = L[p.de].cur, y1 = R[p.a].cur; L[p.de].cur += h; R[p.a].cur += h;
    const x0 = xa + cw, x1 = xb, xm = (x0 + x1) / 2;
    cintas += `<path class="cinta" data-k="${p.de}|${p.a}" tabindex="0" role="button" aria-label="${miles(p.n)} ${unidad}: ${esc(nombreDe(p.de))} en ${esc(etA)} y ${esc(nombreDe(p.a))} en ${esc(etB)}"
      d="M${x0} ${y0}C${xm} ${y0} ${xm} ${y1} ${x1} ${y1}L${x1} ${y1 + h}C${xm} ${y1 + h} ${xm} ${y0 + h} ${x0} ${y0 + h}Z" fill="${p.de === p.a ? css(mezcla(T.papel, colorDe(p.a), 0.28)) : colorDe(p.a)}" fill-opacity="${p.de === p.a ? 1 : 0.75}"><title>${miles(p.n)} ${unidad}: ${esc(nombreDe(p.de))} → ${esc(nombreDe(p.a))}</title></path>`;
  }
  const col = (m, x, ancla, dx) => Object.entries(m).map(([f, o]) => `<rect x="${x}" y="${o.y}" width="${cw}" height="${Math.max(1, o.h)}" rx="2" fill="${colorDe(f)}"/>${o.h > 9 ? `<text class="medio" x="${x + dx}" y="${o.y + o.h / 2 + 4}" text-anchor="${ancla}">${esc(nombreDe(f))} ${miles(o.n)}</text>` : ""}`).join("");
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Flujo de ${unidad} según su primera fuerza en ${esc(etA)} y en ${esc(etB)}">
    <text class="fuerte" x="${xa + cw}" y="12" text-anchor="end">${esc(etA)}</text><text class="fuerte" x="${xb}" y="12">${esc(etB)}</text>
    ${cintas}${col(L, xa, "end", -5)}${col(R, xb, "start", cw + 5)}</svg>`;
}

/**
 * Enjambre: una fila por fuerza, cada unidad un punto en su % (área ∝ votantes), la zona elegida en tinta encima.
 * Colocación determinista: se ordenan por tamaño y se apilan arriba y abajo de la línea sin solaparse.
 */
export function enjambre(filas, T, { ancho = 380, altoFila = 74, max = null } = {}) {
  const ml = 118, mr = 10;
  const mx = max ?? Math.max(10, ...filas.flatMap((f) => f.puntos.map((p) => p.v))) * 1.04;
  const X = (v) => ml + ((ancho - ml - mr) * clamp(v, 0, mx)) / mx;
  const vmax = Math.max(1, ...filas.flatMap((f) => f.puntos.map((p) => p.vot)));
  let out = "";
  filas.forEach((f, fi) => {
    const cy = 14 + fi * altoFila + altoFila / 2, puestos = [];
    const ps = f.puntos.slice().sort((a, b) => b.vot - a.vot);
    for (const p of ps) {
      const r = 1 + 2.7 * Math.sqrt(p.vot / vmax), x = X(p.v);
      let y = cy;
      for (let k = 0; k < 160; k++) {
        const dy = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.9; y = cy + dy;
        if (Math.abs(dy) > altoFila / 2 - 3) break;
        if (!puestos.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < (q.r + r + 0.4) ** 2)) break;
      }
      puestos.push({ x, y, r, yo: p.yo });
      if (!p.yo) out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${css(mezcla(T.papel, f.color, 0.5))}"/>`;
    }
    const yo = f.puntos.find((p) => p.yo);
    out += `<line x1="${ml}" x2="${ancho - mr}" y1="${cy}" y2="${cy}" stroke="${css(T.linea)}"/><text class="medio" x="${ml - 8}" y="${cy + 4}" text-anchor="end">${esc(f.nombre)}</text>`;
    if (yo) { const x = X(yo.v); out += `<line x1="${x}" x2="${x}" y1="${cy - altoFila / 2 + 4}" y2="${cy + altoFila / 2 - 4}" stroke="${css(T.tinta)}" stroke-width="1.6"/><circle cx="${x}" cy="${cy}" r="5" fill="${f.color}" stroke="${css(T.tinta)}" stroke-width="2"/>${fi === 0 ? `<text class="fuerte" x="${clamp(x, ml + 60, ancho - 60)}" y="${cy - altoFila / 2 + 2}" text-anchor="middle">${esc(yo.t)}</text>` : ""}`; }
  });
  const alto = 14 + filas.length * altoFila + 22;
  const tk = ticksDe(0, mx, 4).map((v) => `<text x="${X(v)}" y="${alto - 6}" text-anchor="middle">${pctEnt(v)}</text>`).join("");
  return `<svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Enjambre de unidades por porcentaje de cada fuerza">${out}${tk}</svg>`;
}
