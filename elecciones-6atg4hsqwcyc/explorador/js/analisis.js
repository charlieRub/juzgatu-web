// Modo «Análisis»: piezas anchas de comparación (movilización, cambio entre fuerzas, edad y renta, datos curiosos,
// esta zona frente a su alrededor, inmigración y barrios). Se dibujan en la lámina de piezas.js con las mismas reglas:
// secciones y municipios, nunca personas. Sin verbos causales. Votos y porcentaje juntos. Tabla con las mismas cifras.

import { lectorAMundo } from "./topo.js";
import { esc, clamp, css, mezcla, pct, pctEnt, pts, miles, dec1, euros, cap, enumerar, normal } from "./util.js";
import { D, zona, res, cuota, partic, ganador, munDe, provDe, presentes, sumarRes, vacio, dentroDe, cargada } from "./datos.js";
import { nombreFam, colorFam } from "./ficha.js";
import { AY } from "./piezas.js";

const C = () => AY.C;
const FAMS_EST = ["PP", "PSOE", "VOX", "PODEMOS_SUMAR", "FRENTE_AMPLIO", "PODEMOS"];
const BLOQUE_A = ["PP", "VOX", "CS", "UPN"], BLOQUE_B = ["PSOE", "PODEMOS_SUMAR", "FRENTE_AMPLIO", "PODEMOS"];
const sumaV = (r, fs) => fs.reduce((a, f) => a + (r.v[f] || 0), 0);
const conSigno = (n) => `${n >= 0 ? "+" : "−"}${miles(Math.abs(Math.round(n)))}`;

// ── unidades de análisis ─────────────────────────────────────────────────────────────────────────────────────────────
/** Unidades comparables de una zona entre dos elecciones: secciones si las dos llegan a sección, si no municipios. */
export function unidadesDe(z, A, B, { forzarMun = false } = {}) {
  const conSecAB = AY.conSec(A) && (B == null || AY.conSec(B)) && !forzarMun;
  let nivel, lista, ambito;
  if (conSecAB && ["pr", "mu", "di", "se"].includes(z.nivel)) {
    const pp = provDe(z.id);
    const mun = z.nivel === "pr" ? null : zona(munDe(z.id));
    lista = [...D.Z.values()].filter((s) => s.nivel === "se" && (mun ? s.cod.startsWith(mun.cod) : s.cod.startsWith(pp)));
    nivel = "se"; ambito = mun ? mun.nombre : `la provincia de ${z.nombre}`;
    if (lista.length < 8 && !mun) lista = [];
  }
  if (!lista?.length) {
    const cont = ["es", "ca", "pr"].includes(z.nivel) ? z : zona("pr:" + provDe(z.id));
    lista = [...D.Z.values()].filter((m) => m.nivel === "mu" && (cont.id === "es" || dentroDe(m.id, cont.id)));
    nivel = "mu"; ambito = cont.id === "es" ? "España" : cont.nivel === "pr" ? `la provincia de ${cont.nombre}` : cont.nombre;
  }
  return { nivel, lista, ambito, unidad: nivel === "se" ? "secciones" : "municipios", una: nivel === "se" ? "sección" : "municipio" };
}
const pendiente = (r) => r?.mesas != null && r.mesasEsc != null && r.mesasEsc < r.mesas;
const nomU = (u) => (u.nivel === "se" ? `${AY.nomCorto(u)}, ${zona(munDe(u.id))?.nombre || ""}` : u.nombre);
const featCache = new Map();
function featDe(u) {
  if (u.f) return u.f;
  if (u.fd) return u.fd;
  const pp = provDe(u.id); const P = D.prov[pp]; if (!P) return null;
  if (!featCache.has(pp)) featCache.set(pp, new Map([...P.sec, ...P.mu, ...(P.di || [])].map((f) => [f.id, f])));
  return featCache.get(pp).get(u.id) || null;
}
/** Mapa pequeño en canvas de unas unidades, con su color. */
function pintarMapa(cv, us, colorDe, { borde = true, rotulos = [], encuadre } = {}) {
  const T = C().T, fs = us.map((u) => [u, featDe(u)]).filter(([, f]) => f);
  if (!fs.length) return;
  const marco = encuadre ? fs.filter(([u]) => encuadre.has(u.cod)) : fs;
  const bb = (marco.length ? marco : fs).reduce((b, [, f]) => [Math.min(b[0], f.bb[0]), Math.min(b[1], f.bb[1]), Math.max(b[2], f.bb[2]), Math.max(b[3], f.bb[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const W = cv.clientWidth || 300, H = cv.clientHeight || 300, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d");
  const s = Math.min((W - 8) / (bb[2] - bb[0]), (H - 8) / (bb[3] - bb[1])), ox = (W - s * (bb[2] - bb[0])) / 2, oy = (H - s * (bb[3] - bb[1])) / 2;
  g.setTransform(dpr * s, 0, 0, -dpr * s, dpr * (ox - s * bb[0]), dpr * (oy + s * bb[3]));
  for (const [u, f] of fs) { const c = colorDe(u); g.fillStyle = c ? css(c) : css(T.suave); g.fill(f.path); }
  if (borde) { g.lineWidth = 0.6 / s; g.strokeStyle = css(T.papel); for (const [, f] of fs) g.stroke(f.path); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.font = "700 12px Geist, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const puestos = [];
  for (const { nombre, ll } of rotulos) {
    if (!ll) continue;
    const [lon, lat] = ll, [x, y] = lectorAMundo(lat, lon);
    const sx = ox + s * (x - bb[0]), sy = oy + s * (bb[3] - y), w = g.measureText(nombre).width;
    if (sx < w / 2 + 5 || sx > W - w / 2 - 5 || sy < 10 || sy > H - 10) continue;
    if (puestos.some(([px, py, pw]) => Math.abs(py - sy) < 16 && Math.abs(px - sx) < (pw + w) / 2 + 8)) continue;
    puestos.push([sx, sy, w]);
    g.lineWidth = 5;
    g.strokeStyle = css(T.papel);
    g.strokeText(nombre, sx, sy);
    g.fillStyle = css(T.tinta);
    g.fillText(nombre, sx, sy);
  }
  g.setTransform(dpr * s, 0, 0, -dpr * s, dpr * (ox - s * bb[0]), dpr * (oy + s * bb[3]));
  cv._pick = (mx, my) => { const x = (mx - ox) / s + bb[0], y = bb[3] - (my - oy) / s; const h = fs.find(([, f]) => x >= f.bb[0] && x <= f.bb[2] && y >= f.bb[1] && y <= f.bb[3] && g.isPointInPath(f.path, x, y)); return h?.[0] || null; };
}
function engancharMapa(cv, punta, texto) {
  const caja = cv.parentElement;
  cv.onpointermove = (e) => { const rc = cv.getBoundingClientRect(), u = cv._pick?.(e.clientX - rc.left, e.clientY - rc.top); if (!u) { punta.hidden = true; return; } punta.hidden = false; punta.innerHTML = texto(u); const pr = caja.getBoundingClientRect(); punta.style.left = `${clamp(e.clientX - pr.left, 90, pr.width - 90)}px`; punta.style.top = `${e.clientY - pr.top - 14}px`; };
  cv.onpointerleave = () => (punta.hidden = true);
  cv.onclick = (e) => { const rc = cv.getBoundingClientRect(), u = cv._pick?.(e.clientX - rc.left, e.clientY - rc.top); if (u) C().abrir(u.id); };
}
/** Dispersión en canvas con cuadrantes opcionales y punto marcado. */
function dispersion(cv, pts0, { x0 = null, y0 = null, etX, etY, fmtX, fmtY, marca = null, color }) {
  const T = C().T, W = cv.clientWidth || 600, H = cv.clientHeight || 380, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const ml = 54, mb = 34, mt = 10, mr = 12;
  const q = (arr, p) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
  const xs = pts0.map((p) => p.x), ys = pts0.map((p) => p.y);
  let [xa, xb] = [q(xs, 0.005), q(xs, 0.995)], [ya, yb] = [q(ys, 0.005), q(ys, 0.995)];
  if (x0 != null) { xa = Math.min(xa, x0); xb = Math.max(xb, x0); } if (y0 != null) { ya = Math.min(ya, y0); yb = Math.max(yb, y0); }
  const px = (xb - xa) * 0.06 || 1, py = (yb - ya) * 0.06 || 1; xa -= px; xb += px; ya -= py; yb += py;
  const X = (v) => ml + ((W - ml - mr) * (clamp(v, xa, xb) - xa)) / (xb - xa), Y = (v) => mt + ((H - mt - mb) * (1 - (clamp(v, ya, yb) - ya) / (yb - ya)));
  g.font = "500 10.5px 'Geist Mono', monospace"; g.fillStyle = css(T.gris); g.strokeStyle = css(T.suave); g.lineWidth = 1;
  const ticks = (a, b) => { const paso = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find((p) => (b - a) / p <= 6) || 1000; const o = []; for (let v = Math.ceil(a / paso) * paso; v <= b; v += paso) o.push(+v.toFixed(6)); return o; };
  g.textAlign = "right"; for (const v of ticks(ya, yb)) { g.beginPath(); g.moveTo(ml, Y(v)); g.lineTo(W - mr, Y(v)); g.stroke(); g.fillText(fmtY(v), ml - 6, Y(v) + 3.5); }
  g.textAlign = "center"; for (const v of ticks(xa, xb)) { g.beginPath(); g.moveTo(X(v), mt); g.lineTo(X(v), H - mb); g.stroke(); g.fillText(fmtX(v), X(v), H - mb + 14); }
  g.fillStyle = css(T.tinta2); g.font = "600 11.5px Geist, sans-serif"; g.textAlign = "right"; g.fillText(etX, W - mr, H - 4);
  g.save(); g.translate(12, mt); g.rotate(-Math.PI / 2); g.textAlign = "right"; g.fillText(etY, 0, 0); g.restore();
  g.strokeStyle = css(mezcla(T.papel, T.tinta, 0.45)); g.setLineDash([4, 3]);
  if (x0 != null) { g.beginPath(); g.moveTo(X(x0), mt); g.lineTo(X(x0), H - mb); g.stroke(); }
  if (y0 != null) { g.beginPath(); g.moveTo(ml, Y(y0)); g.lineTo(W - mr, Y(y0)); g.stroke(); }
  g.setLineDash([]);
  const rmx = Math.max(...pts0.map((p) => p.w || 1)), muchos = pts0.length > 800, rM = muchos ? 3.2 : 6;
  for (const p of pts0.slice().sort((a, b) => (b.w || 1) - (a.w || 1))) { const r = (muchos ? 0.9 : 1.4) + rM * Math.sqrt((p.w || 1) / rmx); g.beginPath(); g.arc(X(p.x), Y(p.y), r, 0, 6.2832); g.fillStyle = css(mezcla(T.papel, p.c || color, muchos ? 0.75 : 0.6)); g.globalAlpha = muchos ? 0.45 : 0.85; g.fill(); g.globalAlpha = 1; }
  if (marca) { const p = pts0.find((q2) => q2.u === marca); if (p) { g.beginPath(); g.arc(X(p.x), Y(p.y), 7, 0, 6.2832); g.lineWidth = 2.2; g.strokeStyle = css(T.tinta); g.stroke(); } }
  cv._pick = (mx, my) => { let b = null, d = 12; for (const p of pts0) { const e = Math.hypot(X(p.x) - mx, Y(p.y) - my); if (e < d) { d = e; b = p; } } return b?.u || null; };
}
/** Cuantiles por número de unidades: devuelve, para cada unidad, su décimo (1–10). */
function deciles(us, val) {
  const ok = us.filter((u) => val(u) != null).sort((a, b) => val(a) - val(b));
  const m = new Map(); ok.forEach((u, i) => m.set(u, 1 + Math.floor((10 * i) / ok.length)));
  const lim = Array.from({ length: 10 }, (_, d) => { const g2 = ok.filter((u) => m.get(u) === d + 1); return [val(g2[0]) ?? null, val(g2.at(-1)) ?? null]; });
  return { de: m, lim, n: ok.length };
}
/**
 * Líneas por décimo (SVG): todas las series a la vez, la elegida en trazo grueso y con sus puntos. Las etiquetas
 * directas al final se colocan sin pisarse: si no caben, se quedan solo las de las series marcadas.
 */
function lineasDecil(series, { etY = "", fmt = pct, lim, fmtLim = (v) => v, alto = 260, sel = null }) {
  const T = C().T, W = 640, H = alto, ml = 44, mr = 176, mt = 14, mb = 44;
  const vals = series.flatMap((s) => s.v.filter((x) => x != null));
  let a = Math.min(...vals), b = Math.max(...vals); const pad = (b - a) * 0.08 || 1; a = Math.max(0, a - pad); b += pad;
  const X = (i) => ml + ((W - ml - mr) * i) / 9, Y = (v) => mt + (H - mt - mb) * (1 - (v - a) / (b - a));
  const paso = [1, 2, 5, 10, 20].find((p) => (b - a) / p <= 6) || 20;
  let out = "";
  for (let v = Math.ceil(a / paso) * paso; v <= b; v += paso) out += `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css(T.suave)}"/><text x="${ml - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  for (let i = 0; i < 10; i++) out += `<text x="${X(i)}" y="${H - mb + 16}" text-anchor="middle">${i + 1}.º</text>`;
  out += `<text x="${X(0)}" y="${H - mb + 32}" text-anchor="start">${esc(fmtLim(lim[0][0]))} a ${esc(fmtLim(lim[0][1]))}</text><text x="${X(9)}" y="${H - mb + 32}" text-anchor="end">${esc(fmtLim(lim[9][0]))} a ${esc(fmtLim(lim[9][1]))}</text>`;
  // la elegida, delante: trazo grueso, puntos y etiqueta segura. Las demás, finas y sin pisarse.
  const ultimo = (s) => { for (let i = 9; i >= 0; i--) if (s.v[i] != null) return i; return -1; };
  const dest = sel == null ? null : series.find((s) => s.n === sel);
  const etiquetables = series.filter((s) => ultimo(s) >= 0).sort((a, b) => (b === dest) - (a === dest) || Y(a.v[ultimo(a)]) - Y(b.v[ultimo(b)]));
  const puestos = [];
  const anchoTxt = (t) => t.length * 5.9;
  const sitio = (y, w) => {
    const y0 = clamp(y - 6, mt + 2, H - mb - 12), y1 = y0 + 12;
    return puestos.every((p) => y1 + 1 < p[0] || y0 - 1 > p[1]) ? [y0, y1] : null;
  };
  for (const s of etiquetables) {
    const i = ultimo(s), txt = `${s.n} ${fmt(s.v[i])}`, w = anchoTxt(txt), x1 = X(9);
    if (x1 + 12 + w > W - 2) continue;
    let y = Y(s.v[i]), sitioOk = sitio(y, w);
    if (!sitioOk) for (let d = 7; d < 70 && !sitioOk; d += 7) { sitioOk = sitio(y + d, w) || sitio(y - d, w); }
    if (!sitioOk && s !== dest) continue;
    const [y0] = sitioOk || [clamp(y - 6, mt + 2, H - mb - 12)];
    puestos.push([y0, y0 + 12]); s.yl = y0 + 8.5;
  }
  for (const s of series.slice().sort((a, b) => (a === dest) - (b === dest))) {
    const d = s.v.map((v, i) => (v == null ? "" : `${i && s.v[i - 1] != null ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`)).join("");
    const fuerte = s === dest || s.grueso;
    out += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${fuerte ? 3 : 1.5}" stroke-opacity="${fuerte ? 1 : 0.5}" stroke-linejoin="round"/>`;
    if (fuerte) out += s.v.map((v, i) => (v == null ? "" : `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="${s.c}"><title>${esc(s.n)}, ${i + 1}.º décimo: ${fmt(v)}</title></circle>`)).join("");
    if (s.yl != null) out += `<text class="medio" x="${X(9) + 10}" y="${s.yl}" fill="${s.c}" ${fuerte ? "" : 'opacity=".75"'}>${esc(s.n)} ${fmt(s.v[ultimo(s)])}</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(etY)} por décimo">${out}</svg>`;
}
const aviso = (t) => `<p class="aviso">${t}</p>`;
const marcoMapa = (k, pie = "") => `<div class="an-mapa"><canvas data-mapa="${k}" aria-hidden="true"></canvas><div class="punta an-punta" hidden></div>${pie}</div>`;

// ══ Hub del modo Análisis ════════════════════════════════════════════════════════════════════════════════════════════
export function analisis(box, z) {
  const ks = AY.piezasPara ? AY.piezasPara(z) : [];
  const P = AY.PIEZAS;
  const grupos = [["Participación y voto", ["movilizacion", "cambio", "cruce", "edadrenta"]], ["Quién vive y cómo vota", ["inmigracion", "alrededor", "barrios", "telar"]], ["El mapa y el reparto", ["marea", "acta", "cremallera", "cantera", "curiosos", "ciudades", "asiento"]]];
  box.innerHTML = grupos.map(([t, l]) => { const xs = l.filter((k) => ks.includes(k)); return xs.length ? `<h2 class="lam-h2">${esc(t)}</h2><div class="an-tarjetas">${xs.map((k) => `<button type="button" class="an-tarjeta" data-ir-pieza="${k}"><b>${esc(P[k].t)}</b><span>${esc(P[k].q)}</span><em>${esc(P[k].intro)}</em></button>`).join("")}</div>` : ""; }).join("")
    + `<p class="nota">Cada mirada se abre al lado del mapa, con «Gráfico | Tabla». Todas hablan de secciones o municipios, nunca de personas.</p>`;
  box.querySelectorAll("[data-ir-pieza]").forEach((b) => (b.onclick = () => C().alCambiar({ pieza: b.dataset.irPieza }, { mapa: false })));
}

// ══ 1. Movilización ═════════════════════════════════════════════════════════════════════════════════════════════════
export function movilizacion(box, z, enTabla) {
  const { E, T } = C();
  const B = E.el, A = E.lamDesde && E.lamDesde !== B ? E.lamDesde : E.desde && E.desde !== B ? E.desde : D.elecciones.filter((e) => e.id < B).at(-1)?.id;
  if (!A) { box.innerHTML = aviso("Elige una elección con otra anterior."); return; }
  const U = unidadesDe(z, A, B);
  const us = U.lista.map((u) => ({ u, a: res(u, A), b: res(u, B) })).filter((x) => x.a?.censo && x.b?.censo && !pendiente(x.b) && !pendiente(x.a));
  const fams = presentes(B).filter((f) => f !== "OTROS" && presentes(A).includes(f)).sort((p, q) => (res(zona("es"), B).v[q] || 0) - (res(zona("es"), B).v[p] || 0));
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : AY.famInicial(z, B, fams);
  const dP = (x) => partic(x.b) - partic(x.a), dV = (x, f) => (100 * ((x.b.v[f] || 0) - (x.a.v[f] || 0))) / x.a.censo;
  const ord = us.slice().sort((p, q) => dP(q) - dP(p)), n4 = Math.max(1, Math.floor(us.length / 4));
  const sube = ord.slice(0, n4), baja = ord.slice(-n4);
  const saldo = (l) => { const o = { vot: 0 }; for (const x of l) { o.vot += x.b.vot - x.a.vot; for (const f of [...fams, "OTROS"]) o[f] = (o[f] || 0) + (x.b.v[f] || 0) - (x.a.v[f] || 0); o.bn = (o.bn || 0) + (x.b.bl + x.b.nu) - (x.a.bl + x.a.nu); } return o; };
  const sS = saldo(sube), sB = saldo(baja);
  const marca = us.find((x) => x.u.id === z.id)?.u || null;
  const Q = { "Sube la participación y suma votos": 0, "Sube la participación y pierde votos": 0, "Baja la participación y suma votos": 0, "Baja la participación y pierde votos": 0 };
  for (const x of us) Q[`${dP(x) >= 0 ? "Sube" : "Baja"} la participación y ${dV(x, F) >= 0 ? "suma" : "pierde"} votos`]++;
  const cab = `${AY.chipsFam(fams, F)}<div class="mandos-graf">${AY.selEleccion("lamDesde", A, D.elecciones.filter((e) => e.id < B), "De")}<span class="sel-et">a <b>${esc(AY.corto(B))}</b> <small>(la de la línea de arriba)</small></span></div>`;
  const barrasSaldo = (s, titulo, n) => { const fs = [...fams.slice(0, 6), "OTROS"], mx = Math.max(1, ...[...fs.map((f) => Math.abs(s[f] || 0)), Math.abs(s.bn)]);
    return `<div class="an-saldo"><h3>${titulo}</h3><p class="que">${miles(n)} ${U.unidad}. Votantes: ${conSigno(s.vot)}.</p>${[...fs, "bn"].map((f) => { const v = s[f] || 0, w = (50 * Math.abs(v)) / mx;
      return `<div class="an-sfila"><span>${f === "bn" ? "Blanco y nulo" : esc(nombreFam(f))}</span><span class="an-sbar"><i style="${v >= 0 ? `left:50%` : `right:50%`};width:${w}%;background:${f === "bn" ? "var(--gr-3)" : colorFam(f)}"></i></span><b>${conSigno(v)}</b></div>`; }).join("")}</div>`; };
  const lectura = `<p class="titular-peq">En el cuarto de ${U.unidad} de ${esc(U.ambito)} donde más subió la participación (${pts(dP(sube.at(-1)))} puntos o más), ${esc(nombreFam(F))} tuvo un saldo de ${conSigno(sS[F] || 0)} votos. En el cuarto donde menos subió, ${conSigno(sB[F] || 0)}.</p>`;
  const notas = `<p class="nota">Saldos contables de cada ${U.una}: votos de una elección menos votos de la otra. No dicen quién votó a quién ni de dónde salió cada voto (eso no se puede saber con resultados agregados). Eje vertical: cambio de votos de la fuerza por cada 100 personas del censo de ${esc(AY.corto(A))}. ${U.nivel === "mu" && !AY.conSec("202611") ? "El 29-N no llega a sección: se comparan municipios. " : ""}Mismas ${U.unidad} por código${U.nivel === "se" ? ", sin comprobar límites entre elecciones" : ""}. ${miles(us.length)} ${U.unidad} con las dos elecciones y todas las mesas escrutadas. El tamaño del punto, su censo. Solo aparecen las fuerzas con votos en las dos fechas: si en 2026 no existe Sumar, esas candidaturas no tienen serie comparable.</p>`;
  // participación por décimo de renta y de edad
  const varD = E.lamVar === "edad" ? "edad" : "renta";
  const valD = (u) => (varD === "renta" ? u.demo?.renta_pp : u.demo?.edad_media);
  const ULarga = unidadesDe(z, "202307", "202307");
  const DD = deciles(ULarga.lista.filter((u) => res(u, "202307")), valD);
  const elsS = D.elecciones.filter((e) => (ULarga.nivel === "se" ? AY.conSec(e.id) : true));
  const serieDec = (d) => elsS.map((e) => { let c = 0, v = 0; for (const [u, k] of DD.de) if (k === d) { const r = res(u, e.id); if (r?.censo && !pendiente(r)) { c += r.censo; v += r.vot; } } return c ? (100 * v) / c : null; });
  const s1 = serieDec(1), s5 = serieDec(5), s10 = serieDec(10);
  const brecha = elsS.map((_, i) => (s10[i] != null && s1[i] != null ? s10[i] - s1[i] : null));
  const lineasEl = (() => {
    if (DD.n < 30) return `<p class="que">Hacen falta al menos 30 ${ULarga.unidad} con ${varD === "renta" ? "renta" : "edad media"} para repartir en décimos.</p>`;
    const Wd = 640, Hd = 250, ml = 44, mr = 150, mt = 12, mb = 30, vals = [...s1, ...s10, ...s5].filter((x) => x != null), a = Math.floor(Math.min(...vals) / 5) * 5, b = Math.ceil(Math.max(...vals) / 5) * 5;
    const X = (i) => ml + ((Wd - ml - mr) * i) / Math.max(1, elsS.length - 1), Y = (v) => mt + (Hd - mt - mb) * (1 - (v - a) / (b - a || 1));
    let o = ""; for (let v = a; v <= b; v += 5) o += `<line x1="${ml}" x2="${Wd - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css(T.suave)}"/><text x="${ml - 6}" y="${Y(v) + 4}" text-anchor="end">${v} %</text>`;
    elsS.forEach((e, i) => (o += `<text x="${X(i)}" y="${Hd - 8}" text-anchor="middle">${esc(AY.corto(e.id).replace(" (", " ("))}</text>`));
    const linea = (s, col, n, gr) => `<path d="${s.map((v, i) => (v == null ? "" : `${i && s[i - 1] != null ? "L" : "M"}${X(i)} ${Y(v)}`)).join("")}" fill="none" stroke="${col}" stroke-width="${gr}"/>${s.map((v, i) => (v == null ? "" : `<circle cx="${X(i)}" cy="${Y(v)}" r="3.2" fill="${col}"><title>${esc(n)}, ${esc(AY.corto(elsS[i].id))}: ${pct(v)}</title></circle>`)).join("")}<text class="medio" x="${X(elsS.length - 1) + 10}" y="${Y(s.at(-1)) + 4}" fill="${col}">${esc(n)} ${pct(s.at(-1))}</text>`;
    const cA = css(T.tinta), cB = css(mezcla(T.papel, T.sepia, 0.8)), cM = css(T.gr[2]);
    o += `<path d="${s10.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join("")}${[...s1].reverse().map((v, i) => `L${X(elsS.length - 1 - i)} ${Y(v)}`).join("")}Z" fill="${css(mezcla(T.papel, T.sepia, 0.12))}"/>`;
    o += linea(s5, cM, "5.º décimo", 1.4) + linea(s10, cA, varD === "renta" ? "Más renta (10.º)" : "Más edad (10.º)", 2.6) + linea(s1, cB, varD === "renta" ? "Menos renta (1.º)" : "Menos edad (1.º)", 2.6);
    return `<svg viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="Participación por décimo">${o}</svg>`;
  })();
  const bloqueDec = `<h2 class="lam-h2">Participación por décimo de ${varD === "renta" ? "renta por persona" : "edad media"}, ${esc(AY.corto(elsS[0].id))} a ${esc(AY.corto(elsS.at(-1).id))}</h2>
    <div class="alternar" role="group" aria-label="Décimos de"><button type="button" data-var="renta" aria-pressed="${varD === "renta"}">Renta por persona</button><button type="button" data-var="edad" aria-pressed="${varD === "edad"}">Edad media</button></div>
    ${DD.n >= 30 ? `<p class="titular-peq">La distancia de participación entre el décimo de ${ULarga.unidad} con más ${varD === "renta" ? "renta" : "edad media"} y el de menos pasa de ${pts(brecha[0])} puntos en ${esc(AY.corto(elsS[0].id))} a ${pts(brecha.at(-1))} en ${esc(AY.corto(elsS.at(-1).id))}.</p>` : ""}
    <figure class="an-fig">${lineasEl}</figure>
    <p class="nota">${miles(DD.n)} ${ULarga.unidad} de ${esc(ULarga.ambito)} repartidas en diez grupos con el mismo número de ${ULarga.unidad} según su ${varD === "renta" ? "renta neta por persona (Atlas de Renta 2024)" : "edad media (Atlas de Renta 2024)"}. El dato de 2024 se usa para todas las elecciones: el grupo no cambia, la gente que vive allí sí pudo cambiar. Participación de cada grupo: suma de votantes entre suma del censo, solo mesas.</p>`;
  const filasT = ord.slice(0, 300).map((x) => `<tr><th scope="row">${x.u.nivel === "se" || x.u.nivel === "mu" ? `<button type="button" class="enlace" data-ir="${x.u.id}">${esc(nomU(x.u))}</button>` : esc(nomU(x.u))}</th><td class="num">${pct(partic(x.a))} → ${pct(partic(x.b))}</td><td class="num">${pts(dP(x))}</td><td class="num">${conSigno((x.b.v[F] || 0) - (x.a.v[F] || 0))}</td><td class="num">${pts(dV(x, F))}</td></tr>`);
  const tablaH = AY.tabla([U.una[0].toUpperCase() + U.una.slice(1), "Participación", "Puntos", `Votos de ${esc(nombreFam(F))}`, "Por cada 100 del censo"], filasT, us.length > 300 ? "Las 300 donde más subió la participación." : "");
  const saldos = `<div class="an-pila">${barrasSaldo(sS, "Donde más subió la participación", sube.length)}${barrasSaldo(sB, "Donde menos subió (o bajó)", baja.length)}</div>`;
  if (enTabla) { box.innerHTML = cab + lectura + saldos + tablaH + bloqueDec + notas; enganchar(); return; }
  box.innerHTML = `${cab}${lectura}<div class="an-rejilla"><figure class="an-fig an-disp"><canvas class="an-lienzo" aria-hidden="true"></canvas><div class="punta an-punta" hidden></div>
    <figcaption>Cada punto, una ${U.una}. ${Object.entries(Q).map(([k, v]) => `${k}: ${miles(v)}`).join(". ")}.</figcaption></figure>${saldos}</div>${bloqueDec}${notas}`;
  enganchar();
  const cv = box.querySelector(".an-lienzo");
  dispersion(cv, us.map((x) => ({ u: x.u, x: dP(x), y: dV(x, F), w: x.a.censo })), { x0: 0, y0: 0, etX: "Cambio de participación, puntos", etY: `Votos de ${nombreFam(F)} por cada 100 del censo`, fmtX: (v) => `${v > 0 ? "+" : ""}${dec1(v)}`, fmtY: (v) => `${v > 0 ? "+" : ""}${dec1(v)}`, marca, color: C().colP(F) });
  engancharMapa(cv, box.querySelector(".an-disp .an-punta"), (u) => { const x = us.find((y) => y.u === u); return `<b>${esc(nomU(u))}</b> participación ${pct(partic(x.a))} → ${pct(partic(x.b))}, ${esc(nombreFam(F))} ${conSigno((x.b.v[F] || 0) - (x.a.v[F] || 0))} votos`; });
  function enganchar() {
    AY.engancharChips(box); AY.engancharSel(box); AY.engancharIr(box);
    box.querySelectorAll("[data-var]").forEach((b) => (b.onclick = () => C().alCambiar({ lamVar: b.dataset.var === "edad" ? "edad" : null }, { mapa: false })));
  }
}

// ══ 2. Cambio entre fuerzas (saldos, volatilidad, bloque) y hueco para la matriz del CIS ═════════════════════════════
export function cambio(box, z, enTabla) {
  const { E, T } = C();
  const B = E.el, A = E.lamDesde && E.lamDesde !== B ? E.lamDesde : E.desde && E.desde !== B ? E.desde : D.elecciones.filter((e) => e.id < B).at(-1)?.id;
  const U = unidadesDe(z, A, B);
  const us = U.lista.map((u) => ({ u, a: res(u, A), b: res(u, B) })).filter((x) => x.a?.val && x.b?.val && !pendiente(x.b) && !pendiente(x.a));
  const famsT = [...new Set([...presentes(A), ...presentes(B)])];
  const vol = (x) => 0.5 * famsT.reduce((s, f) => s + Math.abs(cuota(x.b, f) - cuota(x.a, f)), 0) + 0.5 * Math.abs((100 * x.b.bl) / x.b.val - (100 * x.a.bl) / x.a.val);
  const blo = (r) => (sumaV(r, BLOQUE_A) > sumaV(r, BLOQUE_B) ? "A" : sumaV(r, BLOQUE_A) < sumaV(r, BLOQUE_B) ? "B" : "=");
  const modo = ["vol", "bloque", "gana"].includes(E.lamModo) ? E.lamModo : "saldo";
  const fams = presentes(B).filter((f) => f !== "OTROS" && presentes(A).includes(f)).sort((p, q) => (res(zona("es"), B).v[q] || 0) - (res(zona("es"), B).v[p] || 0));
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : AY.famInicial(z, B, fams);
  const dv = (x) => (100 * ((x.b.v[F] || 0) - (x.a.v[F] || 0))) / x.a.censo;
  const vs = us.map(vol).sort((a, b) => a - b), med = vs[Math.floor(vs.length / 2)];
  const camb = us.filter((x) => blo(x.a) !== blo(x.b) && blo(x.a) !== "=" && blo(x.b) !== "=");
  const cambG = us.filter((x) => ganador(x.a)?.id !== ganador(x.b)?.id);
  const cab = `<div class="mandos-graf">${AY.selEleccion("lamDesde", A, D.elecciones.filter((e) => e.id < B), "De")}<span class="sel-et">a <b>${esc(AY.corto(B))}</b></span>
    <div class="alternar" role="group" aria-label="Qué se pinta">${[["saldo", "Saldo de una fuerza"], ["vol", "Volatilidad"], ["gana", "Cambio de más votada"], ["bloque", "Cambio de bloque"]].map(([k, t]) => `<button type="button" data-modo="${k}" aria-pressed="${modo === k}">${t}</button>`).join("")}</div></div>${modo === "saldo" ? AY.chipsFam(fams, F) : ""}`;
  const mxS = Math.max(1, ...us.map((x) => Math.abs(dv(x))).sort((a, b) => a - b).slice(Math.floor(us.length * 0.95), Math.floor(us.length * 0.95) + 1));
  const mxV = Math.max(5, vs[Math.floor(vs.length * 0.95)] || 5);
  const colorDe = (u) => { const x = us.find((y) => y.u === u); if (!x) return null;
    if (modo === "saldo") { const v = dv(x), t = clamp(Math.abs(v) / mxS, 0, 1); return v >= 0 ? mezcla(T.papel, C().colP(F), 0.12 + 0.88 * t) : mezcla(T.papel, T.gr[4], 0.12 + 0.88 * t); }
    if (modo === "vol") return mezcla(T.papel, T.sepia, 0.08 + 0.92 * clamp(vol(x) / mxV, 0, 1));
    if (modo === "gana") { const g1 = ganador(x.b)?.id; return ganador(x.a)?.id !== g1 ? C().colP(g1) : mezcla(T.papel, T.gris, 0.18); }
    const a = blo(x.a), b = blo(x.b); return a !== b && a !== "=" && b !== "=" ? (b === "A" ? C().colP("PP") : C().colP("PSOE")) : mezcla(T.papel, T.gris, 0.18); };
  const usMap = new Map(us.map((x) => [x.u, x]));
  const leyenda = { saldo: `<span>${esc(nombreFam(F))}: pierde votos</span><span class="rampa" style="background:linear-gradient(90deg, ${css(T.gr[4])}, ${css(T.papel)}, ${css(C().colP(F))})"></span><span>gana votos (por cada 100 del censo, hasta ${dec1(mxS)})</span>`,
    vol: `<span>Volatilidad baja</span><span class="rampa" style="background:linear-gradient(90deg, ${css(mezcla(T.papel, T.sepia, 0.08))}, ${css(T.sepia)})"></span><span>${dec1(mxV)} puntos o más</span>`,
    gana: `<span>Color: la nueva más votada donde cambió. Gris: no cambió.</span>`,
    bloque: `<span>Color: azul si pasa a sumar más PP, Vox, Cs y UPN. Rojo si pasa a sumar más PSOE y Podemos-IU-Sumar. Gris: no cambia.</span>` }[modo];
  const titular = { saldo: `${esc(nombreFam(F))} sumó votos en ${miles(us.filter((x) => (x.b.v[F] || 0) > (x.a.v[F] || 0)).length)} de ${miles(us.length)} ${U.unidad} y perdió en ${miles(us.filter((x) => (x.b.v[F] || 0) < (x.a.v[F] || 0)).length)}.`,
    vol: `Volatilidad mediana de ${dec1(med)} puntos entre ${esc(AY.corto(A))} y ${esc(AY.corto(B))}: la mitad de las ${U.unidad} cambió menos que eso y la otra mitad más.`,
    gana: `Cambió la fuerza más votada en ${miles(cambG.length)} de ${miles(us.length)} ${U.unidad} (${pct((100 * cambG.length) / (us.length || 1))}).`,
    bloque: `Cambió el bloque con más votos en ${miles(camb.length)} de ${miles(us.length)} ${U.unidad}.` }[modo];
  const notas = `<p class="nota">Volatilidad (índice de Pedersen): la mitad de la suma de los cambios de porcentaje de todos los partidos y el blanco. 0 si todo queda igual, 100 si cambia todo. Bloques definidos aquí, solo para contar: suma de PP, Vox, Cs y UPN frente a suma de PSOE y Podemos-IU-Sumar (las demás fuerzas no cuentan en ninguno). Saldos contables por ${U.una}, no transferencias de votos. Mismas ${U.unidad} por código, solo mesas. Solo las fuerzas que concurren en las dos fechas.${U.nivel === "mu" ? " El 29-N no llega a sección: municipios." : ""}</p>`;
  const cis = `<section class="an-cis"><h2 class="lam-h2">¿Quién pasó de una fuerza a otra?</h2>
    <p>Con resultados por sección no se puede saber: una sección donde una fuerza pierde 50 votos y otra gana 50 es compatible con muchos movimientos distintos. Por eso aquí no hay flechas entre partidos.</p>
    <p>La fuente que lo pregunta es el CIS, que cruza el recuerdo de voto de 2023 con la intención declarada (estudio preelectoral 3584). Esos microdatos no están en el archivo del proyecto ni en el catálogo de estudios del CIS en datos.gob.es a 30-11-2026, así que la matriz queda pendiente. Cuando estén (o el postelectoral), irá aquí como «intención declarada en la encuesta del CIS, no voto real», con intervalos de Wilson corregidos por el diseño (Kish).</p></section>`;
  const filasT = us.slice().sort((p, q) => vol(q) - vol(p)).slice(0, 300).map((x) => `<tr><th scope="row"><button type="button" class="enlace" data-ir="${x.u.id}">${esc(nomU(x.u))}</button></th><td>${esc(nombreFam(ganador(x.a)?.id))} → ${esc(nombreFam(ganador(x.b)?.id))}</td><td class="num">${dec1(vol(x))}</td><td class="num">${conSigno((x.b.v[F] || 0) - (x.a.v[F] || 0))}</td><td>${blo(x.a) === blo(x.b) ? "" : "cambia"}</td></tr>`);
  const tablaH = AY.tabla([cap(U.una), "Más votada", "Volatilidad", `Saldo de ${esc(nombreFam(F))}`, "Bloque"], filasT, us.length > 300 ? "Las 300 con más volatilidad." : "");
  if (enTabla) { box.innerHTML = `${cab}<p class="titular-peq">${titular}</p>${tablaH}${notas}${cis}`; enganchar(); return; }
  box.innerHTML = `${cab}<p class="titular-peq">${titular}</p>${marcoMapa("c")}<div class="ca-leyenda">${leyenda}</div>${notas}${cis}`;
  enganchar();
  const cv = box.querySelector("[data-mapa]");
  pintarMapa(cv, us.map((x) => x.u), colorDe);
  engancharMapa(cv, box.querySelector(".an-punta"), (u) => { const x = usMap.get(u); return `<b>${esc(nomU(u))}</b> ${esc(nombreFam(ganador(x.a)?.id))} → ${esc(nombreFam(ganador(x.b)?.id))}, volatilidad ${dec1(vol(x))}, ${esc(nombreFam(F))} ${conSigno((x.b.v[F] || 0) - (x.a.v[F] || 0))} votos`; });
  function enganchar() { AY.engancharChips(box); AY.engancharSel(box); AY.engancharIr(box); box.querySelectorAll("[data-modo]").forEach((b) => (b.onclick = () => C().alCambiar({ lamModo: b.dataset.modo === "saldo" ? null : b.dataset.modo }, { mapa: false }))); }
}

// ══ 3. Edad y renta: escalera por décimos y pirámides ═══════════════════════════════════════════════════════════════
const VARS_ESC = { renta: ["Renta neta por persona", (u) => u.demo?.renta_pp, (v) => euros(v), "Atlas de Renta 2024"], edad: ["Edad media", (u) => u.demo?.edad_media, (v) => `${dec1(v)} años`, "Atlas de Renta 2024"], p65: ["De 65 y más años", (u) => u.demo?.pct_65_c26 ?? u.demo?.pct_65, (v) => pct(v), "Censo Anual a 1-1-2026"] };
export function edadrenta(box, z, enTabla) {
  const { E, T } = C();
  const el = AY.conSec(E.el) ? E.el : "202307";
  const U = unidadesDe(z, el, null);
  const vk = VARS_ESC[E.lamVar] ? E.lamVar : "renta", [vn, vf, vfmt, vfuente] = VARS_ESC[vk];
  const us = U.lista.filter((u) => res(u, el)?.val && !u.calidad?.includes("renta_heredada"));
  const DD = deciles(us, vf);
  const fams = presentes(el).filter((f) => f !== "OTROS").sort((p, q) => (res(zona("es"), el).v[q] || 0) - (res(zona("es"), el).v[p] || 0)).slice(0, 6);
  const agg = (d, f) => { let v = 0, val = 0; for (const [u, k] of DD.de) if (k === d) { const r = res(u, el); v += r.v[f] || 0; val += r.val; } return val ? (100 * v) / val : null; };
  const aggP = (d) => { let v = 0, c = 0; for (const [u, k] of DD.de) if (k === d) { const r = res(u, el); v += r.vot; c += r.censo || 0; } return c ? (100 * v) / c : null; };
  const series = fams.map((f) => ({ n: nombreFam(f), c: css(C().colP(f)), v: Array.from({ length: 10 }, (_, d) => agg(d + 1, f)) }));
  series.push({ n: "Participación", c: css(T.gris), v: Array.from({ length: 10 }, (_, d) => aggP(d + 1)) });
  const cab = `<div class="mandos-graf">${AY.selEleccion("el", el, D.elecciones.filter((e) => AY.conSec(e.id) || U.nivel === "mu"), "Elección")}<div class="alternar" role="group" aria-label="Décimos de">${Object.entries(VARS_ESC).map(([k, [t]]) => `<button type="button" data-var="${k}" aria-pressed="${vk === k}">${esc(t)}</button>`).join("")}</div></div>`;
  if (DD.n < 30) { box.innerHTML = cab + aviso(`Hacen falta al menos 30 ${U.unidad} con ${vn.toLowerCase()} en ${esc(U.ambito)}.`); enganchar(); return; }
  const fmtLim = vk === "renta" ? (v) => `${miles(Math.round(v / 100) / 10)} mil €` : vfmt;
  const P = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : fams[0];
  const d1 = series.find((s) => s.n === nombreFam(P)) || series[0];
  const tit = `En el décimo de ${U.unidad} con más ${vk === "renta" ? "renta" : vk === "edad" ? "edad media" : "peso de 65 y más años"}, ${esc(d1.n)} tiene el ${pct(d1.v[9])} y en el de menos, el ${pct(d1.v[0])}.`;
  const conEdad = U.lista.filter((u) => u.demo?.edadG && res(u, el)?.val);
  let piram = "";
  if (U.nivel === "se" && conEdad.length >= 20) {
    const ord = conEdad.slice().sort((a, b) => cuota(res(a, el), P) - cuota(res(b, el), P)), n5 = Math.floor(ord.length / 5);
    const suma = (l) => { const o = Array(21).fill(0); for (const u of l) u.demo.edadG.forEach((x, i) => (o[i] += x || 0)); const t = o.reduce((a, x) => a + x, 0) || 1; return o.map((x) => (100 * x) / t); };
    const fuerte = suma(ord.slice(-n5)), debil = suma(ord.slice(0, n5)), mx = Math.max(...fuerte, ...debil);
    const rf = [cuota(res(ord.at(-n5), el), P), cuota(res(ord.at(-1), el), P)], rd = [cuota(res(ord[0], el), P), cuota(res(ord[n5 - 1], el), P)];
    const filas = Array.from({ length: 21 }, (_, i) => 20 - i).map((i) => `<div class="pir-fila"><span class="pir-l"><i style="width:${(100 * fuerte[i]) / mx}%;background:${colorFam(P)}"></i></span><span class="pir-e">${i === 20 ? "100+" : i * 5}</span><span class="pir-r"><i style="width:${(100 * debil[i]) / mx}%"></i></span></div>`).join("");
    piram = `<h2 class="lam-h2">Por edades, donde ${esc(nombreFam(P))} es más fuerte y más débil</h2>${AY.chipsFam(fams, P)}
      <div class="pir"><div class="pir-cab"><b>Quinto de secciones donde más vota a ${esc(nombreFam(P))}</b><small>${miles(n5)} secciones, del ${pctEnt(rf[0])} al ${pctEnt(rf[1])}</small></div><div></div><div class="pir-cab der"><b>Quinto donde menos</b><small>${miles(n5)} secciones, del ${pctEnt(rd[0])} al ${pctEnt(rd[1])}</small></div></div>
      <div class="pir">${filas}</div>
      <p class="nota">Población residente de todas las secciones de cada grupo sumada, por grupos de cinco años (Censo Anual a 1-1-2026), en porcentaje de su total. Es la población de esas secciones, también la que no vota: no es la edad de quienes votan a ${esc(nombreFam(P))}.</p>`;
  }
  const filasT = Array.from({ length: 10 }, (_, d) => `<tr><th scope="row">${d + 1}.º <small>${esc(fmtLim(DD.lim[d][0]))} a ${esc(fmtLim(DD.lim[d][1]))}</small></th>${series.map((s) => `<td class="num">${s.v[d] == null ? "–" : pct(s.v[d])}</td>`).join("")}</tr>`);
  const tablaH = AY.tabla(["Décimo", ...series.map((s) => esc(s.n))], filasT);
  const notas = `<p class="nota">${miles(DD.n)} ${U.unidad} de ${esc(U.ambito)} repartidas en diez grupos con el mismo número de ${U.unidad} según su ${vn.toLowerCase()} (${vfuente}). Porcentaje de cada fuerza: suma de sus votos entre suma de válidos del grupo, ${esc(AY.corto(el))}. Describe secciones, no personas: dentro de cada sección vive gente de todas las edades y rentas.</p>`;
  if (enTabla) { box.innerHTML = `${cab}<p class="titular-peq">${tit}</p>${tablaH}${notas}${piram}`; enganchar(); return; }
  box.innerHTML = `${cab}<p class="titular-peq">${tit}</p>${AY.chipsFam(fams, P)}<figure class="an-fig">${lineasDecil(series, { etY: vn, lim: DD.lim, fmtLim, alto: 300, sel: nombreFam(P) })}<figcaption>Todas las fuerzas del municipio o la provincia a la vez, en trazo fino. La elegida, en trazo grueso. Del 1.º décimo (menos ${vk === "renta" ? "renta" : vk === "edad" ? "edad media" : "65 y más"}) al 10.º (más). Debajo, el rango del primero y del último.</figcaption></figure>${notas}${piram}`;
  enganchar();
  function enganchar() { AY.engancharSel(box); AY.engancharChips(box); box.querySelectorAll("[data-var]").forEach((b) => (b.onclick = () => C().alCambiar({ lamVar: b.dataset.var === "renta" ? null : b.dataset.var }, { mapa: false }))); }
}

// ══ 5. Datos curiosos ══════════════════════════════════════════════════════════════════════════════════════════════
export function curiosos(box, z, enTabla) {
  const { E, T } = C();
  const el = E.el, A = E.desde && E.desde !== el ? E.desde : null;
  const U = unidadesDe(z, el, A);
  const us = U.lista.map((u) => ({ u, r: res(u, el), a: A ? res(u, A) : null })).filter((x) => x.r?.val && !pendiente(x.r));
  if (us.length < 3) { box.innerHTML = aviso("No hay suficientes unidades con resultado."); return; }
  const rE = res(zona("es"), el), fT = [...new Set([...presentes(el)])];
  const dist = (r) => fT.reduce((s, f) => s + Math.abs(cuota(r, f) - cuota(rE, f)), 0) / 2;
  const nep = (r) => 1 / fT.reduce((s, f) => s + (cuota(r, f) / 100) ** 2, 0);
  const marg = (r) => { const o = Object.values(r.v).sort((a, b) => b - a); return o[0] - (o[1] || 0); };
  const vol = (x) => (x.a?.val ? 0.5 * fT.reduce((s, f) => s + Math.abs(cuota(x.r, f) - cuota(x.a, f)), 0) : null);
  const minCenso = U.nivel === "se" ? 300 : 100;
  const grandes = us.filter((x) => (x.r.censo || 0) >= minCenso);
  const top = (l, f, asc = false, n = 5) => l.filter((x) => f(x) != null).sort((p, q) => (asc ? f(p) - f(q) : f(q) - f(p))).slice(0, n);
  const fila = (x, txt) => `<li><button type="button" class="enlace" data-ir="${x.u.id}">${esc(nomU(x.u))}</button><span>${txt}</span></li>`;
  const gana = (r) => { const g = ganador(r); return g ? `${esc(nombreFam(g.id))} ${pct(cuota(r, g.id))}` : ""; };
  const ajustadas = us.filter((x) => marg(x.r) < 5).sort((p, q) => marg(p.r) - marg(q.r));
  const tarjetas = [
    ["La que más se parece a España", `El resultado de ${esc(AY.corto(el))} más cercano al de toda España (diferencia total en puntos, la mitad de la suma de las diferencias de cada familia).`, top(us, (x) => dist(x.r), true).map((x) => fila(x, `${dec1(dist(x.r))} puntos de diferencia. ${gana(x.r)}`)), null],
    ["Decididas por menos de 5 votos", `${miles(ajustadas.length)} ${U.unidad} donde la primera fuerza sacó menos de 5 votos a la segunda.`, ajustadas.slice(0, 6).map((x) => { const o = Object.entries(x.r.v).sort((a, b) => b[1] - a[1]); return fila(x, `${esc(nombreFam(o[0][0]))} ${miles(o[0][1])} y ${esc(nombreFam(o[1][0]))} ${miles(o[1][1])} votos`); }), null],
    ["Donde más cambió el voto", A ? `Volatilidad (Pedersen) entre ${esc(AY.corto(A))} y ${esc(AY.corto(el))}.` : "Elige una elección de partida.", A ? top(grandes, vol).map((x) => fila(x, `${dec1(vol(x))} puntos. ${esc(nombreFam(ganador(x.a)?.id))} → ${esc(nombreFam(ganador(x.r)?.id))}`)) : [], "cambio"],
    ["Más participación", `Entre las de ${miles(minCenso)} o más personas en el censo.`, top(grandes, (x) => partic(x.r)).map((x) => fila(x, `${pct(partic(x.r))} (${miles(x.r.vot)} de ${miles(x.r.censo)})`)), "marea"],
    ["Menos participación", `Entre las de ${miles(minCenso)} o más personas en el censo.`, top(grandes, (x) => partic(x.r), true).map((x) => fila(x, `${pct(partic(x.r))} (${miles(x.r.vot)} de ${miles(x.r.censo)})`)), "marea"],
    ["La más repartida", "Número efectivo de partidos: cuántas fuerzas de igual tamaño darían el mismo reparto.", top(grandes, (x) => nep(x.r)).map((x) => fila(x, `${dec1(nep(x.r))} fuerzas efectivas. ${gana(x.r)}`)), null],
    ["La más de una sola fuerza", "Mayor porcentaje de la primera fuerza.", top(grandes, (x) => cuota(x.r, ganador(x.r).id)).map((x) => fila(x, `${gana(x.r)}, ${miles(x.r.v[ganador(x.r).id])} votos`)), null],
    ["Más voto en blanco y nulo", "Blanco y nulo sobre votantes.", top(grandes, (x) => (100 * (x.r.bl + x.r.nu)) / x.r.vot).map((x) => fila(x, `${pct((100 * (x.r.bl + x.r.nu)) / x.r.vot)}: ${miles(x.r.bl)} en blanco y ${miles(x.r.nu)} nulos`)), null],
  ];
  const cab = `<p class="que">${miles(us.length)} ${U.unidad} de ${esc(U.ambito)}, ${esc(AY.corto(el))}, solo mesas. Las listas de participación, reparto y blanco solo miran ${U.unidad} con ${miles(minCenso)} o más personas en el censo, para que no salgan siempre las más pequeñas.</p>`;
  const bn = us.map((x) => ({ x, v: (100 * (x.r.bl + x.r.nu)) / x.r.vot })), mxB = bn.map((b) => b.v).sort((a, b) => a - b)[Math.floor(bn.length * 0.95)] || 5;
  if (enTabla) { box.innerHTML = cab + tarjetas.map(([t, q, l]) => `<h2 class="lam-h2">${esc(t)}</h2><p class="que">${q}</p><ul class="an-lista">${l.join("")}</ul>`).join(""); AY.engancharIr(box); return; }
  box.innerHTML = `${cab}<div class="an-curiosos">${tarjetas.map(([t, q, l, pz]) => `<section class="an-cur"><h3>${esc(t)}</h3><p class="que">${q}</p><ul class="an-lista">${l.join("") || "<li><span>Ninguna.</span></li>"}</ul>${pz ? `<button type="button" class="btn peq" data-ir-pieza="${pz}">Otra mirada: ${esc(AY.PIEZAS[pz].t)}</button>` : ""}</section>`).join("")}</div>
    <h2 class="lam-h2">Geografía del blanco y nulo</h2>${marcoMapa("bn")}<div class="ca-leyenda"><span>Blanco y nulo sobre votantes</span><span class="rampa" style="background:linear-gradient(90deg, ${css(mezcla(T.papel, T.gris, 0.08))}, ${css(T.gr[4])})"></span><span>${dec1(mxB)} % o más</span></div>`;
  AY.engancharIr(box);
  box.querySelectorAll("[data-ir-pieza]").forEach((b) => (b.onclick = () => C().alCambiar({ pieza: b.dataset.irPieza }, { mapa: false })));
  const cv = box.querySelector("[data-mapa]"), mapB = new Map(bn.map((b) => [b.x.u, b]));
  pintarMapa(cv, us.map((x) => x.u), (u) => { const b = mapB.get(u); return b ? mezcla(T.papel, T.gr[4], 0.08 + 0.92 * clamp(b.v / mxB, 0, 1)) : null; });
  engancharMapa(cv, box.querySelector(".an-punta"), (u) => { const b = mapB.get(u); return `<b>${esc(nomU(u))}</b> ${pct(b.v)} en blanco o nulo (${miles(b.x.r.bl + b.x.r.nu)} de ${miles(b.x.r.vot)})`; });
}

// ══ Esta zona frente a su alrededor ═══════════════════════════════════════════════════════════════════════════════
/** Anillo de una sección: las secciones que comparten con ella un tramo de límite (o el que traiga el contrato). */
/** Ficheros extra (anillo, barrios): se piden una vez y la mirada se repinta al llegar. */
const EXTRA = new Map();
function extra(url) {
  if (!EXTRA.has(url)) {
    const p = { d: null, err: false }; EXTRA.set(url, p);
    fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => (p.d = d)).catch(() => (p.err = true)).finally(() => { if (C().E.pieza) C().alCambiar({}, { mapa: false }); });
  }
  return EXTRA.get(url);
}
/** Anillo oficial del contrato (anillo/<pp>.json): vecinas que comparten límite, con sus agregados ya sumados. */
function anilloOficial(z) {
  const A = extra(`datos/anillo/${provDe(z.id)}.json`);
  if (!A.d) return A.err ? false : null;
  A.idx ??= new Map(A.d.cusec.map((c, i) => [c, i]));
  const i = A.idx.get(z.cod); if (i == null || !A.d.n[i]) return false;
  const rDe = (el) => { const e = A.d.e[el]; if (!e || e.censo[i] == null) return null; const v = {}; for (const [f, l] of Object.entries(e.v)) v[f] = l[i] || 0; return { censo: e.censo[i], vot: e.votantes[i], val: e.validos[i], bl: 0, nu: 0, v }; };
  return { n: A.d.n[i], vecinas: A.d.vecinas[i] || [], pob: A.d.pob[i], renta: A.d.renta_pp[i], edad: A.d.edad_media[i], ext: A.d.pct_ext[i], rDe, meta: A.d.meta };
}
function anilloDe(z) {
  const o = anilloOficial(z);
  if (o) return o.vecinas.map((c) => zona("se:" + c)).filter(Boolean);
  if (z.anillo?.length) return z.anillo.map((c) => zona("se:" + c)).filter(Boolean);
  const V = AY.vecinasDe(z); return V ? V.vecinas.map((v) => v.z).filter(Boolean) : [];
}
/** Perfil del alrededor: el agregado oficial si está (votos, población, renta, edad, extranjeros), y el paro de las vecinas cargadas. */
function perfilAnillo(z, el) {
  const o = anilloOficial(z), zs = anilloDe(z);
  if (!o) return zs.length ? { ...perfilAgregado(zs, el), oficial: false } : null;
  const r = o.rDe(el); if (!r) return null;
  const parc = perfilAgregado(zs, el);
  return { r, pob: o.pob, renta: o.renta, ext: o.ext, edad: o.edad, paro: parc.paro, n: o.n, nParo: zs.length, oficial: true };
}
function perfilAgregado(us, el) {
  const r = us.map((u) => res(u, el)).filter(Boolean).reduce(sumarRes, vacio());
  const pond = (k, w = "pob") => { let s = 0, p = 0; for (const u of us) { const v = u.demo?.[k], q = u.demo?.[w] ?? u.demo?.pob; if (v != null && q) { s += v * q; p += q; } } return p ? s / p : null; };
  const pob = us.reduce((a, u) => a + (u.demo?.pob || 0), 0);
  return { r, pob, renta: pond("renta_pp", "pob_adrh"), ext: pond("pct_ext"), paro: pond("pct_paro", "n_act16"), edad: pond("edad_media", "pob_adrh"), n: us.length };
}
export function alrededor(box, z, enTabla) {
  const { E, T } = C();
  const el = AY.conSec(E.el) ? E.el : "202307";
  if (z.nivel !== "se") { box.innerHTML = aviso("Abre una sección para compararla con las que la rodean."); return; }
  if (anilloOficial(z) === null) { box.innerHTML = `<p class="que">Cargando el alrededor…</p>`; return; }
  const anillo = anilloDe(z), al = perfilAnillo(z, el);
  if (!al) { box.innerHTML = aviso("Esta sección no comparte límite con ninguna otra (o sus vecinas no tienen datos en esta elección)."); return; }
  const yo = perfilAgregado([z], el);
  const fams = Object.keys(yo.r.v || {}).filter((f) => f !== "OTROS" && ((yo.r.v[f] || 0) + (al.r.v[f] || 0)) > 0).sort((p, q) => (al.r.v[q] || 0) - (al.r.v[p] || 0)).slice(0, 6);
  const filas = [
    ...fams.map((f) => [nombreFam(f), cuota(yo.r, f), cuota(al.r, f), pct, `${miles(yo.r.v[f] || 0)} y ${miles(al.r.v[f] || 0)} votos`, colorFam(f)]),
    ["Participación", partic(yo.r), partic(al.r), pct, `${miles(yo.r.vot)} y ${miles(al.r.vot)} votantes`],
    ["Censo electoral sobre población", yo.pob ? (100 * yo.r.censo) / yo.pob : null, al.pob ? (100 * al.r.censo) / al.pob : null, pct, `${miles(yo.r.censo)} de ${miles(yo.pob)} y ${miles(al.r.censo)} de ${miles(al.pob)} residentes`],
    ["Renta neta por persona", yo.renta, al.renta, euros, "Atlas de Renta 2024"],
    ["Nacionalidad extranjera", yo.ext, al.ext, pct, "Censo Anual a 1-1-2026"],
    ["En paro (Censo)", yo.paro, al.paro, pct, `Censo Anual a 1-1-2024, sobre activos${al.oficial && al.nParo < al.n ? ` (alrededor: ${miles(al.nParo)} de ${miles(al.n)} vecinas, las de esta provincia)` : ""}`],
    ["Edad media", yo.edad, al.edad, (v) => `${dec1(v)} años`, "Atlas de Renta 2024"],
  ];
  const dif = (a, b, fmt) => (a == null || b == null ? "–" : fmt === euros ? `${a >= b ? "+" : "−"}${euros(Math.abs(a - b))}` : `${pts(a - b)}${fmt === pct ? " puntos" : ""}`);
  const notas = `<p class="nota">Alrededor: las ${miles(al.n)} secciones que comparten con esta al menos un metro de límite en el seccionado del INE de 2023 (también de otros municipios o provincias), sumadas (votos y población) o ponderadas por su población (renta, edad, paro). La propia sección no cuenta. El censo electoral (${esc(AY.corto(el))}) y la población residente (1-1-2026) no son el mismo universo ni la misma fecha: el cociente sirve para ver dónde mucha población no está en el censo, sobre todo por nacionalidad extranjera. Los resultados describen a quienes votan en cada sitio. Diferencias entre secciones, sin causa.</p>`;
  const cabT = ["", "Esta sección", "Su alrededor", "Diferencia", "Detalle"];
  const tablaH = AY.tabla(cabT, filas.map(([t, a, b, fmt, det]) => `<tr><th scope="row">${esc(t)}</th><td class="num">${a == null ? "–" : fmt(a)}</td><td class="num">${b == null ? "–" : fmt(b)}</td><td class="num">${dif(a, b, fmt)}</td><td><small>${esc(det)}</small></td></tr>`));
  if (enTabla) { box.innerHTML = tablaH + notas; return; }
  const mx = (fmt) => (fmt === euros ? null : 100);
  box.innerHTML = `<div class="al-rejilla">${marcoMapa("al")}<div class="al-filas">${filas.map(([t, a, b, fmt, det, col]) => {
      const top = fmt === euros ? Math.max(a || 0, b || 0) * 1.1 : fmt === pct ? Math.max(10, Math.ceil(Math.max(a || 0, b || 0) / 10) * 10) : Math.max(a || 0, b || 0) * 1.15;
      return `<div class="al-fila"><div class="al-cab"><span>${esc(t)}</span><b>${dif(a, b, fmt)}</b></div>
        <div class="al-barra yo"><em>Esta</em><span class="p"><i style="width:${a == null ? 0 : (100 * a) / top}%;${col ? `background:${col}` : ""}"></i></span><b>${a == null ? "–" : fmt(a)}</b></div>
        <div class="al-barra al"><em>Alrededor</em><span class="p"><i style="width:${b == null ? 0 : (100 * b) / top}%;${col ? `background:${col}` : ""}"></i></span><b>${b == null ? "–" : fmt(b)}</b></div><small>${esc(det)}</small></div>`; void mx; }).join("")}</div></div>${notas}`;
  const cv = box.querySelector("[data-mapa]"), set = new Set(anillo);
  pintarMapa(cv, [z, ...anillo], (u) => (u === z ? T.tinta : set.has(u) ? mezcla(T.papel, T.sepia, 0.45) : null));
  engancharMapa(cv, box.querySelector(".an-punta"), (u) => `<b>${esc(nomU(u))}</b>${u === z ? " (esta)" : ""}`);
}

// ══ Inmigración: secciones por % de nacionalidad extranjera dentro de cada ciudad ════════════════════════════════════
export function inmigracion(box, z, enTabla) {
  const { E, T } = C();
  const el = AY.conSec(E.el) ? E.el : "202307";
  const mun = z.nivel === "mu" ? z : zona(munDe(z.id));
  const us = C().secsDe(mun.cod).filter((u) => u.demo?.pct_ext != null && res(u, el)?.val);
  if (us.length < 30) { box.innerHTML = aviso(`Esta mirada necesita un municipio con al menos 30 secciones con dato. ${esc(mun.nombre)} tiene ${miles(us.length)}.`); return; }
  const fams = presentes(el).filter((f) => f !== "OTROS" && (res(mun, el).v[f] || 0) > 0).sort((p, q) => (res(mun, el).v[q] || 0) - (res(mun, el).v[p] || 0)).slice(0, 6);
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : fams[0];
  const DD = deciles(us, (u) => u.demo.pct_ext);
  const grupo = (d) => [...DD.de].filter(([, k]) => k === d).map(([u]) => u);
  const cen = (l) => { const c = l.reduce((a, u) => a + (res(u, el)?.censo || 0), 0), p = l.reduce((a, u) => a + (u.demo?.pob || 0), 0); return p ? (100 * c) / p : null; };
  const series = [...fams.map((f) => ({ n: nombreFam(f), c: css(C().colP(f)), v: Array.from({ length: 10 }, (_, d) => { const r = grupo(d + 1).map((u) => res(u, el)).reduce(sumarRes, vacio()); return cuota(r, f); }) })),
    { n: "Participación", c: css(T.gris), v: Array.from({ length: 10 }, (_, d) => partic(grupo(d + 1).map((u) => res(u, el)).reduce(sumarRes, vacio()))) },
    { n: "Censo sobre población", c: css(T.sepia), grueso: true, v: Array.from({ length: 10 }, (_, d) => cen(grupo(d + 1))) }];
  const modoY = E.lamModo === "part" ? "part" : "fam";
  const caveat = `<div class="an-cautela"><b>Antes de leer</b><p>La mayoría de residentes con nacionalidad extranjera no puede votar en unas generales. Donde hay más, el censo electoral es una parte menor de la población (la línea «Censo sobre población»). Los votos describen a los votantes con nacionalidad española que viven en esas secciones, nunca a la población extranjera. Son diferencias entre secciones, sin causa.</p></div>`;
  const cab = `${caveat}<div class="mandos-graf">${AY.selEleccion("el", el, D.elecciones.filter((e) => AY.conSec(e.id)), "Elección")}</div>`;
  const tit = `En el décimo de secciones de ${esc(mun.nombre)} con más nacionalidad extranjera (${pctEnt(DD.lim[9][0])} o más), el censo electoral equivale al ${pct(series.at(-1).v[9])} de la población residente. En el de menos, al ${pct(series.at(-1).v[0])}.`;
  // altas en extranjeros frente a su alrededor
  const altas = grupo(10);
  const comp = altas.map((u) => { const a = perfilAnillo(u, el); if (!a || a.ext == null) return null; return { u, y: perfilAgregado([u], el), a }; }).filter(Boolean);
  const media = (f) => comp.reduce((s, c) => s + f(c), 0) / (comp.length || 1);
  const resumen = comp.length ? `<p class="titular-peq">Frente a las secciones que las rodean, las ${miles(comp.length)} con más nacionalidad extranjera tienen de media ${pts(media((c) => c.y.ext - c.a.ext))} puntos más de población extranjera, ${pts(media((c) => partic(c.y.r) - partic(c.a.r)))} puntos de participación y ${pts(media((c) => cuota(c.y.r, F) - cuota(c.a.r, F)))} puntos de ${esc(nombreFam(F))}.</p>` : "";
  const filasA = comp.sort((p, q) => q.y.ext - p.y.ext).map((c) => `<tr><th scope="row"><button type="button" class="enlace" data-ir="${c.u.id}">${esc(AY.nomCorto(c.u))}</button></th><td class="num">${pct(c.y.ext)} / ${pct(c.a.ext)}</td><td class="num">${pct((100 * c.y.r.censo) / c.y.pob)} / ${pct((100 * c.a.r.censo) / c.a.pob)}</td><td class="num">${pct(partic(c.y.r))} / ${pct(partic(c.a.r))}</td><td class="num">${pct(cuota(c.y.r, F))} / ${pct(cuota(c.a.r, F))}</td></tr>`);
  const tablaA = `<h2 class="lam-h2">Las de más nacionalidad extranjera, frente a su alrededor</h2>${resumen}${AY.tabla(["Sección", "Extranjera (esta / alrededor)", "Censo sobre población", "Participación", `${esc(nombreFam(F))}`], filasA)}`;
  const notas = `<p class="nota">${miles(DD.n)} secciones de ${esc(mun.nombre)} en diez grupos con el mismo número de secciones según su porcentaje de residentes con nacionalidad extranjera (Censo Anual a 1-1-2026). Votos de ${esc(AY.corto(el))}, solo mesas. Alrededor: secciones que comparten un tramo de límite. Población residente y censo electoral son universos y fechas distintos.</p>`;
  const tablaD = AY.tabla(["Décimo", ...series.map((s) => esc(s.n))], Array.from({ length: 10 }, (_, d) => `<tr><th scope="row">${d + 1}.º <small>${pctEnt(DD.lim[d][0])} a ${pctEnt(DD.lim[d][1])}</small></th>${series.map((s) => `<td class="num">${s.v[d] == null ? "–" : pct(s.v[d])}</td>`).join("")}</tr>`));
  if (enTabla) { box.innerHTML = `${cab}<p class="titular-peq">${tit}</p>${AY.chipsFam(fams, F)}${tablaD}${tablaA}${notas}`; AY.engancharChips(box); AY.engancharSel(box); AY.engancharIr(box); return; }
  box.innerHTML = `${cab}<p class="titular-peq">${tit}</p><figure class="an-fig">${lineasDecil(series, { etY: "%", lim: DD.lim, fmtLim: (v) => pctEnt(v), alto: 300, sel: nombreFam(F) })}<figcaption>Todas las fuerzas a la vez, en trazo fino. La elegida, en trazo grueso, y el censo sobre la población en verde. Del 1.º décimo (menos nacionalidad extranjera) al 10.º (más).</figcaption></figure>
    <h2 class="lam-h2">Sección a sección</h2>${AY.chipsFam(fams, F)}<div class="alternar" role="group" aria-label="Eje vertical"><button type="button" data-modo="fam" aria-pressed="${modoY === "fam"}">% de ${esc(nombreFam(F))}</button><button type="button" data-modo="part" aria-pressed="${modoY === "part"}">Participación</button></div>
    <figure class="an-fig an-disp"><canvas class="an-lienzo" aria-hidden="true"></canvas><div class="punta an-punta" hidden></div><figcaption>Cada punto, una sección de ${esc(mun.nombre)}. El tamaño, su población residente.</figcaption></figure>${tablaA}${notas}`;
  AY.engancharChips(box); AY.engancharSel(box); AY.engancharIr(box);
  box.querySelectorAll("[data-modo]").forEach((b) => (b.onclick = () => C().alCambiar({ lamModo: b.dataset.modo === "part" ? "part" : null }, { mapa: false })));
  const cv = box.querySelector(".an-lienzo");
  const yv = (u) => (modoY === "part" ? partic(res(u, el)) : cuota(res(u, el), F));
  dispersion(cv, us.map((u) => ({ u, x: u.demo.pct_ext, y: yv(u), w: u.demo.pob || 1 })), { etX: "Residentes con nacionalidad extranjera, %", etY: modoY === "part" ? "Participación, %" : `${nombreFam(F)}, % de los votos`, fmtX: (v) => `${dec1(v)}`, fmtY: (v) => `${dec1(v)}`, marca: z.nivel === "se" ? z : null, color: modoY === "part" ? T.gris : C().colP(F) });
  engancharMapa(cv, box.querySelector(".an-disp .an-punta"), (u) => `<b>${esc(AY.nomCorto(u))}</b> ${pct(u.demo.pct_ext)} extranjera, participación ${pct(partic(res(u, el)))}, ${esc(nombreFam(F))} ${pct(cuota(res(u, el), F))}`);
}

// ══ Barrios por ciudad (capas oficiales de ayuntamientos y de Eustat; lista en datos/barrios/indice.json) ═══════════════
let CIUDADES_BARRIO = { "02003": "Albacete", "28079": "Madrid", "08019": "Barcelona", "46250": "València", "50297": "Zaragoza" };
let CAL_BARRIO = {};
fetch("datos/barrios/indice.json").then((x) => (x.ok ? x.json() : null)).then((j) => {
  if (!j?.ciudades) return;
  CAL_BARRIO = j.ciudades;
  CIUDADES_BARRIO = Object.fromEntries(Object.entries(j.ciudades).sort((a, b) => b[1].secciones - a[1].secciones).map(([c, m]) => [c, m.ciudad]));
}).catch(() => {});
// Nombres populares sin límite oficial: el barrio oficial donde queda la mayor parte.
const ALIAS_BARRIO = { lavapies: ["28079", "Embajadores"], malasana: ["28079", "Universidad"], chueca: ["28079", "Justicia"], ruzafa: ["46250", "Russafa"], "el carmen": ["46250", "El Carme"], carmen: ["46250", "El Carme"], "barrio gotico": ["08019", "el Barri Gòtic"], born: ["08019", "Sant Pere, Santa Caterina i la Ribera"] };
function barriosCiudad(cod, el) {
  const X = extra(`datos/barrios/${cod}.json`); if (!X.d) return X;
  if (X.lista) return X;
  const tit = (n) => (/[a-zà-ÿ]/.test(n) ? n : n.toLowerCase().replace(/(^|[\s'-])(\p{L})(\p{L}*)/gu, (m, a, b, r, o) => (o > 0 && ["de", "del", "la", "el", "els", "les", "i", "y"].includes(b + r) ? m : a + b.toUpperCase() + r)));
  const B = X.d.barrios, lista = B.cod.map((c, i) => ({ cod: c, nombre: tit(B.nombre[i]), distrito: tit(B.distrito[i]), nSec: B.n_secciones[i], nDiv: B.n_divididas[i], ll: B.ll?.[i], pob: B.pob[i], renta: B.renta_pp[i], edad: B.edad_media[i], ext: B.pct_ext[i], secs: [],
    rDe: (e) => { const E2 = B.e[e]; if (!E2 || E2.censo[i] == null) return null; const v = {}; for (const [f, l] of Object.entries(E2.v)) v[f] = l[i] || 0; return { censo: E2.censo[i], vot: E2.votantes[i], val: E2.validos[i], bl: 0, nu: 0, v }; } }));
  const porCod = new Map(lista.map((b) => [b.cod, b]));
  X.deSec = new Map(); X.d.cusec.forEach((c, k) => { const b = porCod.get(X.d.barrio[k]); if (b) { b.secs.push(c); X.deSec.set(c, { b, pct: X.d.pct_barrio[k], div: X.d.dividida[k] }); } });
  X.lista = lista; X.elecciones = Object.keys(B.e).sort();
  return X;
}
export function barrios(box, z, enTabla) {
  const { E, T } = C();
  const mun = z.nivel === "mu" ? z : zona(munDe(z.id));
  if (!CIUDADES_BARRIO[mun.cod]) {
    const dis = [...D.Z.values()].filter((d) => d.nivel === "di" && d.padre === mun.id && d.nombre);
    box.innerHTML = `${aviso(`Hay barrios con nombre y límite oficial para ${Object.keys(CIUDADES_BARRIO).length} ciudades, de sus ayuntamientos y de Eustat. Cada sección se asigna al barrio con el que comparte más superficie. Para ${esc(mun.nombre)} falta localizar una capa oficial verificable.`)}
      <div class="mandos-graf">${Object.entries(CIUDADES_BARRIO).map(([c, n]) => `<button type="button" class="btn peq" data-ir="mu:${c}">${esc(n)}</button>`).join("")}</div>
      ${dis.length ? `<h2 class="lam-h2">Distritos de ${esc(mun.nombre)}</h2><ul class="an-lista">${dis.map((d) => `<li><button type="button" class="enlace" data-ir="${d.id}">${esc(d.nombre)}</button></li>`).join("")}</ul>` : ""}`;
    box.querySelectorAll("[data-ir]").forEach((b) => (b.onclick = () => { C().abrir(b.dataset.ir); setTimeout(() => C().alCambiar({ pieza: "barrios" }, { mapa: false }), 0); })); return;
  }
  const X = barriosCiudad(mun.cod);
  if (!X.d) { box.innerHTML = X.err ? aviso("No se pudo cargar el fichero de barrios.") : `<p class="que">Cargando los barrios de ${esc(mun.nombre)}…</p>`; return; }
  if (X.d.meta.fiable === false) {
    // barrios más pequeños que las secciones: se enseñan nombres y población, no el voto (sería engañoso)
    const q = X.d.meta.calidad || {};
    box.innerHTML = `${aviso(`En ${esc(mun.nombre)} los barrios oficiales no encajan con las secciones censales, que es donde se cuentan los votos: el ${dec1(q.pct_secciones_divididas)} % de las secciones cruza el límite de un barrio${q.barrios_sin_seccion ? ` y ${miles(q.barrios_sin_seccion)} barrios no tienen ninguna sección entera` : ""}. El voto por barrio sería engañoso y no se muestra; los nombres sí salen en el mapa.`)}
      ${AY.tabla(["Barrio", "Secciones asignadas", "Población (1-1-2026)"], X.lista.slice().sort((a, b) => (b.pob || 0) - (a.pob || 0)).map((b) => `<tr><th scope="row">${esc(b.nombre)}</th><td class="num">${miles(b.nSec)}</td><td class="num">${b.nSec ? miles(b.pob) : "–"}</td></tr>`))}
      <p class="nota">${esc(X.d.meta.fuente)}. ${esc(X.d.meta.regla_fiable || "")}</p>`;
    return;
  }
  const L = X.lista, els = X.elecciones, el = els.includes(E.el) ? E.el : els.at(-1), A = els.includes(E.lamDesde) && E.lamDesde < el ? E.lamDesde : els[els.indexOf(el) - 1];
  const rCity = L.map((b) => b.rDe(el)).reduce(sumarRes, vacio()), rCityA = A ? L.map((b) => b.rDe(A)).reduce(sumarRes, vacio()) : null;
  const fams = Object.keys(rCity.v).filter((f) => f !== "OTROS" && rCity.v[f] > 0).sort((p, q) => rCity.v[q] - rCity.v[p]).slice(0, 6);
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : fams[0];
  // barrio elegido: el de la sección abierta, el buscado o el más poblado
  const norm = (t) => normal(t || "").trim();
  const q = norm(E.lamBuscar);
  const alias = q && ALIAS_BARRIO[q]?.[0] === mun.cod ? L.find((b) => norm(b.nombre) === norm(ALIAS_BARRIO[q][1])) : null;
  const hallados = q ? L.filter((b) => norm(b.nombre).includes(q) || norm(b.distrito).includes(q)) : [];
  const deSec = z.nivel === "se" ? X.deSec.get(z.cod) : null;
  const sel = L.find((b) => b.cod === E.lamSonda) || alias || (hallados.length === 1 ? hallados[0] : null) || deSec?.b || hallados[0] || L.slice().sort((a, b) => b.pob - a.pob)[0];
  const r = sel.rDe(el), rA = A ? sel.rDe(A) : null;
  const ganaB = (b) => {
    const x = b.rDe(el), g = ganador(x);
    return g && g.margen > 0 && (x.v.OTROS || 0) < x.v[g.id] ? g.id : null;
  };
  // alrededor del barrio: secciones vecinas de las suyas que no son del barrio
  const propias = new Set(sel.secs);
  const anillo = [...new Set(sel.secs.flatMap((c) => { const o = anilloOficial(zona("se:" + c) || { id: "se:" + c, cod: c }); return o ? o.vecinas : []; }))].filter((c) => !propias.has(c)).map((c) => zona("se:" + c)).filter(Boolean);
  const al = anillo.length ? perfilAgregado(anillo, el) : null;
  const cab = `<div class="mandos-graf"><label class="sel-et">Buscar barrio <input type="search" class="buscar-peq" data-buscar-barrio value="${esc(E.lamBuscar || "")}" placeholder="${mun.cod === "08019" ? "el Raval, Gràcia…" : mun.cod === "46250" ? "Russafa, el Carme…" : mun.cod === "50297" ? "Delicias, San José…" : mun.cod === "02003" ? "Fátima, Franciscanos…" : "Lavapiés, Salamanca…"}" list="barrios-lista"></label>
    <datalist id="barrios-lista">${L.map((b) => `<option value="${esc(b.nombre)}">`).join("")}</datalist>
    ${AY.selEleccion("el", el, D.elecciones.filter((e) => els.includes(e.id)), "Elección")}${A ? AY.selEleccion("lamDesde", A, D.elecciones.filter((e) => els.includes(e.id) && e.id < el), "Cambio desde") : ""}</div>
    ${alias ? `<p class="nota">«${esc(E.lamBuscar)}» es un nombre popular sin límite oficial: la mayor parte queda en el barrio oficial ${esc(alias.nombre)}.</p>` : ""}
    ${q && hallados.length > 1 ? `<div class="mandos-graf">${hallados.slice(0, 14).map((b) => `<button type="button" class="btn peq" data-barrio="${b.cod}" ${b === sel ? 'aria-pressed="true"' : ""}>${esc(b.nombre)}</button>`).join("")}</div>` : ""}
    ${q && !hallados.length && !alias ? `<p class="nota">Ningún barrio ni distrito oficial de ${esc(mun.nombre)} se llama así. Se muestra ${esc(sel.nombre)}.</p>` : ""}`;
  const ratio = (x, pob) => (x && pob ? (100 * x.censo) / pob : null);
  const filasPerfil = [
    ["Población residente", miles(sel.pob), miles(L.reduce((a, b) => a + b.pob, 0)), "Censo Anual a 1-1-2026"],
    ["Censo electoral sobre población", pct(ratio(r, sel.pob)), pct(ratio(rCity, L.reduce((a, b) => a + b.pob, 0))), `censo de ${AY.corto(el)} entre población 2026: universos y fechas distintos`],
    ["Nacionalidad extranjera", pct(sel.ext), pct(pondL(L, "ext")), "Censo Anual a 1-1-2026"],
    ["Renta neta por persona", euros(sel.renta), euros(pondL(L, "renta")), "Atlas de Renta 2024"],
    ["Edad media", `${sel.edad == null ? "–" : `${dec1(sel.edad)} años`}`, `${dec1(pondL(L, "edad"))} años`, "Atlas de Renta 2024"],
    ["Participación", pct(partic(r)), pct(partic(rCity)), AY.corto(el)],
  ];
  const cambioCuota = (actual, anterior, f) => {
    const a = cuota(actual, f), b = cuota(anterior, f);
    return a == null || b == null ? null : a - b;
  };
  const votoFila = (f) => { const a = cuota(r, f), c = cuota(rCity, f), d = cambioCuota(r, rA, f), dc = cambioCuota(rCity, rCityA, f);
    return `<div class="br-fila"><span class="br-n"><i style="background:${colorFam(f)}"></i>${esc(nombreFam(f))}</span><span class="br-pista"><i style="width:${a}%;background:${colorFam(f)}"></i><b class="br-ciudad" style="left:${c}%" title="${esc(mun.nombre)}: ${pct(c)}"></b></span><b>${pct(a)}</b><small>${d == null ? "" : `${pts(d)} desde ${esc(AY.corto(A))}`}${dc == null ? "" : ` (ciudad ${pts(dc)})`}</small></div>`; };
  const alrededorH = al ? `<h3>Frente a su alrededor</h3><p class="nota">Alrededor: ${miles(anillo.length)} secciones vecinas que no son de ${esc(sel.nombre)}.</p>${AY.tabla(["", esc(sel.nombre), "Alrededor", "Diferencia"], [
      ...fams.slice(0, 4).map((f) => [nombreFam(f), cuota(r, f), cuota(al.r, f)]), ["Participación", partic(r), partic(al.r)], ["Censo sobre población", ratio(r, sel.pob), ratio(al.r, al.pob)], ["Nacionalidad extranjera", sel.ext, al.ext]]
      .map(([t, a, b]) => `<tr><th scope="row">${esc(t)}</th><td class="num">${pct(a)}</td><td class="num">${pct(b)}</td><td class="num">${a == null || b == null ? "–" : `${pts(a - b)} puntos`}</td></tr>`))}` : "";
  const ficha = `<section class="br-ficha"><p class="lam-eti">Barrio oficial${sel.distrito ? `, distrito ${esc(sel.distrito)}` : ""}</p><h2 class="br-tit">${esc(sel.nombre)}</h2>
    <p class="que">${miles(sel.nSec)} secciones asignadas${sel.nDiv ? `, ${miles(sel.nDiv)} de ellas cruzan el límite del barrio` : ""}.</p>
    ${r?.val ? `<p class="que">La raya vertical marca la cuota de ${esc(mun.nombre)} en las secciones asignadas.</p><div class="br-votos">${fams.map(votoFila).join("")}</div>` : '<p class="que">Sin votos válidos disponibles para este barrio en la elección seleccionada.</p>'}
    ${AY.tabla(["", esc(sel.nombre), esc(mun.nombre), "Fuente"], filasPerfil.map(([t, a, b, f]) => `<tr><th scope="row">${esc(t)}</th><td class="num">${a}</td><td class="num">${b}</td><td><small>${esc(f)}</small></td></tr>`))}${alrededorH}</section>`;
  const ord = L.slice().sort((a, b) => (cuota(b.rDe(el), F) ?? -1) - (cuota(a.rDe(el), F) ?? -1));
  const tablaB = `<h2 class="lam-h2">Los ${miles(L.length)} barrios, de más a menos ${esc(nombreFam(F))}</h2>${AY.chipsFam(fams, F)}${AY.tabla(["Barrio", "Distrito", esc(nombreFam(F)), A ? `Cambio desde ${esc(AY.corto(A))}` : "", "Participación", "Extranjera", "Renta por persona", "Población"],
    ord.map((b) => { const x = b.rDe(el), cambio = A ? cambioCuota(x, b.rDe(A), F) : null; return `<tr${b === sel ? ' class="sel"' : ""}><th scope="row"><button type="button" class="enlace" data-barrio="${b.cod}">${esc(b.nombre)}</button></th><td>${esc(b.distrito)}</td><td class="num">${pct(cuota(x, F))}</td><td class="num">${cambio == null ? "–" : pts(cambio)}</td><td class="num">${pct(partic(x))}</td><td class="num">${pct(b.ext)}</td><td class="num">${euros(b.renta)}</td><td class="num">${miles(b.pob)}</td></tr>`; }))}`;
  const crimen = crimenMunicipio(mun);
  const fuera = X.d.meta.secciones_fuera_de_capa;
  const notas = `<p class="nota">${fuera ? `Cobertura: ${miles(L.reduce((n, b) => n + b.nSec, 0))} de ${miles(X.d.meta.secciones_cartografiadas)} secciones cartografiadas. ` : ""}${esc(sinPC(X.d.meta.fuente.split(", http")[0]))}. ${esc(sinPC(X.d.meta.metodo))} ${esc(sinPC(X.d.meta.cautela))} Los votos describen a quienes votan en cada barrio (personas con nacionalidad española inscritas allí), no a toda su población. Diferencias entre barrios, sin causa.</p>`;
  const enganchar = () => {
    AY.engancharChips(box); AY.engancharSel(box);
    const inp = box.querySelector("[data-buscar-barrio]");
    if (inp) inp.onchange = () => {
      const consulta = inp.value.trim() || null;
      // El cambio también puede dispararse al perder el foco durante un repintado.
      queueMicrotask(() => {
        if (E.pieza === "barrios" && munDe(E.z) === mun.id && consulta !== E.lamBuscar) {
          C().alCambiar({ lamBuscar: consulta, lamSonda: null }, { mapa: false });
        }
      });
    };
    box.querySelectorAll("[data-barrio]").forEach((b) => (b.onclick = () => C().alCambiar({ lamSonda: b.dataset.barrio }, { mapa: false })));
  };
  if (enTabla) { box.innerHTML = cab + ficha + tablaB + crimen + notas; enganchar(); return; }
  box.innerHTML = `${cab}<div class="br-rejilla">${marcoMapa("br", `<p class="nota">Cada sección con el color de la fuerza más votada en su barrio (${esc(AY.corto(el))}). En color más intenso, ${esc(sel.nombre)}. Pulsa para elegir otro barrio.</p>${sel.nSec ? `<button type="button" class="btn peq" data-br-zoom aria-pressed="false">Acercar al barrio</button>` : ""}`)}${ficha}</div>${tablaB}${crimen}${notas}`;
  enganchar();
  const cv = box.querySelector("[data-mapa]");
  const us = C().secsDe(mun.cod);
  const colB = new Map(L.map((b) => [b, ganaB(b)]));
  const rotulos = [sel, ...L.filter(b => b !== sel).sort((a, b) => b.pob - a.pob)].filter(b => b.nSec);
  const foco = new Set([...sel.secs, ...anillo.map(z => z.cod)]);
  const dibujar = (cerca) => pintarMapa(cv, us, (u) => {
    const b = X.deSec.get(u.cod)?.b, f = colB.get(b);
    return f ? mezcla(T.papel, C().colP(f), b === sel ? 0.9 : 0.55) : null;
  }, { rotulos, encuadre: cerca ? foco : null });
  const zoom = box.querySelector("[data-br-zoom]");
  if (zoom) zoom.onclick = () => {
    const cerca = zoom.getAttribute("aria-pressed") !== "true";
    zoom.setAttribute("aria-pressed", String(cerca));
    zoom.textContent = cerca ? "Ver todo el municipio" : "Acercar al barrio";
    dibujar(cerca);
  };
  dibujar(false);
  cv.onclick = null;
  engancharMapa(cv, box.querySelector(".an-mapa .an-punta"), (u) => { const h = X.deSec.get(u.cod); if (!h) return esc(AY.nomCorto(u)); const x = h.b.rDe(el), f = colB.get(h.b); return `<b>${esc(h.b.nombre)}</b> ${h.b.distrito ? `(${esc(h.b.distrito)}) ` : ""}${f ? `${esc(nombreFam(f))} ${pct(cuota(x, f))}` : "Sin primera fuerza identificable"}`; });
  cv.onclick = (e) => { const rc = cv.getBoundingClientRect(), u = cv._pick?.(e.clientX - rc.left, e.clientY - rc.top); const h = u && X.deSec.get(u.cod); if (h) C().alCambiar({ lamSonda: h.b.cod, lamBuscar: null }, { mapa: false }); };
}
const pondL = (L, k) => { let s = 0, p = 0; for (const b of L) if (b[k] != null && b.pob) { s += b[k] * b.pob; p += b.pob; } return p ? s / p : null; };
/** Criminalidad registrada: solo el municipio, aparte y sin cruzarla con secciones ni barrios. */
const sinPC = (t) => String(t || "").replace(/\s*;\s*/g, ", ");
function crimenMunicipio(mun) {
  const K = D.crimen, i = D.crimenIdx?.get(mun.cod); if (!K || i == null || K.tasa_total_2025[i] == null) return "";
  const fila = (t, k) => `<tr><th scope="row">${esc(t)}</th><td class="num">${miles(K[k + "_2025"][i])}</td><td class="num">${miles(K[k + "_2024"][i])}</td><td class="num">${K[k + "_2024"][i] ? `${pts((100 * (K[k + "_2025"][i] - K[k + "_2024"][i])) / K[k + "_2024"][i])} %` : "–"}</td></tr>`;
  return `<section class="an-cis"><h2 class="lam-h2">El municipio en el Balance de Criminalidad (aparte)</h2>
    <p class="que">Dato del municipio entero de ${esc(mun.nombre)}, no de sus barrios ni secciones: no existe por barrio y aquí no se cruza con el voto ni con la población de ningún barrio.</p>
    <p class="titular-peq">${dec1(K.tasa_total_2025[i])} infracciones penales registradas por cada 1.000 habitantes en ${K.anio} (${pts(K.var_pct_total[i])} % frente a ${K.anio_base}).</p>
    ${AY.tabla(["", String(K.anio), String(K.anio_base), "Variación"], [fila("Total registrado", "total"), fila("Criminalidad convencional", "convencional"), fila("Cibercriminalidad", "ciber"), fila("Robos con violencia o intimidación", "robos_violencia"), fila("Hurtos", "hurtos")])}
    <p class="nota">${esc(sinPC(K.fuente.split(", https")[0]))}. Tasa: ${esc(sinPC(K.tasa))}. ${esc(sinPC(K.cautela))}</p></section>`;
}

// ══ Cruce: cualquier variable del Censo o del Atlas frente al voto, y lo que dicen los encuestados del CIS ═══════════
const VARS_CRUCE = {
  pct_paro: ["En paro (parados sobre activos)", "Censo Anual a 1-1-2024"], pct_ocupados: ["Ocupados (sobre 16 y más)", "Censo Anual a 1-1-2024"], pct_inactivos: ["Inactivos (sobre 16 y más)", "Censo Anual a 1-1-2024"],
  pct_ocu_alta: ["Ocupación de dirección, profesional o técnica", "Censo Anual a 1-1-2024"], pct_ocu_media: ["Ocupación intermedia", "Censo Anual a 1-1-2024"], pct_ocu_elem: ["Ocupación elemental", "Censo Anual a 1-1-2024"],
  pct_propia: ["Trabajan por cuenta propia", "Censo Anual a 1-1-2024"], pct_sup: ["Estudios superiores", "Censo Anual a 1-1-2024"], pct_prim: ["Primaria o menos", "Censo Anual a 1-1-2024"],
  f_salario: ["Renta que viene del salario", "Atlas de Renta 2024"], f_pensiones: ["Renta que viene de pensiones", "Atlas de Renta 2024"], f_desempleo: ["Renta que viene de prestaciones por desempleo", "Atlas de Renta 2024"],
  renta_pp: ["Renta neta por persona", "Atlas de Renta 2024"], edad_media: ["Edad media", "Atlas de Renta 2024"], pct_65_c26: ["De 65 y más años", "Censo Anual a 1-1-2026"], pct_ext: ["Nacionalidad extranjera", "Censo Anual a 1-1-2026"],
};
const fmtVar = (k, v) => (v == null ? "–" : k === "renta_pp" ? euros(v) : k === "edad_media" ? `${dec1(v)} años` : pct(v));
const CIS_FAM = { PP: "PP", PSOE: "PSOE", VOX: "Vox", PODEMOS_SUMAR: "Sumar, Podemos e IU", FRENTE_AMPLIO: "Sumar, Podemos e IU", PODEMOS: "Sumar, Podemos e IU" };
let CIS = null;
export function cruce(box, z, enTabla) {
  const { E, T } = C();
  if (!CIS) { fetch("datos_extra/cis_perfiles.json").then((r) => r.json()).then((d) => { CIS = d; if (E.pieza === "cruce") C().alCambiar({}, { mapa: false }); }).catch(() => (CIS = { error: true })); }
  const el = AY.conSec(E.el) ? E.el : "202307";
  const U = unidadesDe(z, el, null);
  const disp = Object.keys(VARS_CRUCE).filter((k) => U.lista.some((u) => u.demo?.[k] != null));
  const vk = disp.includes(E.lamVar) ? E.lamVar : disp.includes("pct_paro") ? "pct_paro" : disp[0];
  const fams = presentes(el).filter((f) => f !== "OTROS").sort((p, q) => (res(zona("es"), el).v[q] || 0) - (res(zona("es"), el).v[p] || 0)).slice(0, 8);
  const F = E.lamFam && fams.includes(E.lamFam) ? E.lamFam : AY.famInicial(z, el, fams);
  const base = ["censo", "pob"].includes(E.lamModo) ? E.lamModo : "val";
  const BASES = { val: "% de los votos válidos", censo: "votos por cada 100 en el censo", pob: "votos por cada 100 residentes" };
  const us = U.lista.filter((u) => u.demo?.[vk] != null && res(u, el)?.val && !(VARS_CRUCE[vk][1].startsWith("Atlas") && u.calidad?.includes("renta_heredada")));
  const yDe = (r, pob, f = F) => (base === "val" ? cuota(r, f) : base === "censo" ? (100 * (r.v[f] || 0)) / r.censo : pob ? (100 * (r.v[f] || 0)) / pob : null);
  const cab = `<div class="mandos-graf"><label class="sel-et">Variable <select class="sel-peq" data-var-cruce>${disp.map((k) => `<option value="${k}" ${k === vk ? "selected" : ""}>${esc(VARS_CRUCE[k][0])}</option>`).join("")}</select></label>${AY.selEleccion("el", el, D.elecciones.filter((e) => AY.conSec(e.id) || U.nivel === "mu"), "Elección")}
    <div class="alternar" role="group" aria-label="Medida">${Object.entries(BASES).map(([k, t]) => `<button type="button" data-base="${k}" aria-pressed="${base === k}">${esc(cap(t))}</button>`).join("")}</div></div>${AY.chipsFam(fams, F)}`;
  const eco = `<div class="an-cautela"><b>Secciones, no personas</b><p>Esto compara ${U.unidad} con más o menos ${esc(VARS_CRUCE[vk][0].toLowerCase())}. No dice cómo vota la gente en paro, jubilada o con estudios: en cada ${U.una} vive gente de todo tipo y una ${U.una} con más paro puede votar distinto por otras razones (falacia ecológica). Para lo que declaran las personas, mira abajo «Lo que dicen los encuestados (CIS)».</p></div>`;
  if (!disp.length || us.length < 30) { box.innerHTML = cab + eco + aviso(`Hacen falta al menos 30 ${U.unidad} con esta variable.${U.nivel === "mu" ? " En España y por comunidades, los municipios solo traen renta, edad, nacionalidad y 65 y más: abre una provincia para cruzar el paro, la ocupación o los estudios." : ""}`); enganchar(); return; }
  const DD = deciles(us, (u) => u.demo[vk]);
  const grupo = (d) => [...DD.de].filter(([, k]) => k === d).map(([u]) => u);
  const agg = (l) => { const r = l.map((u) => res(u, el)).reduce(sumarRes, vacio()); const pob = l.reduce((a, u) => a + (u.demo?.pob || 0), 0); return { r, pob }; };
  const AG = Array.from({ length: 10 }, (_, d) => agg(grupo(d + 1)));
  const series = fams.map((f) => ({ n: nombreFam(f), c: css(C().colP(f)), v: AG.map((a) => yDe(a.r, a.pob, f)) }));
  series.push({ n: "Participación", c: css(T.gris), v: AG.map((a) => partic(a.r)) });
  if (base !== "val") series.push({ n: "Censo por cada 100 residentes", c: css(T.sepia), grueso: true, v: AG.map((a) => (a.pob ? (100 * a.r.censo) / a.pob : null)) });
  const s0 = (series.find((s) => s.n === nombreFam(F)) || series[0]).v, tit = `En el décimo de ${U.unidad} de ${esc(U.ambito)} con más ${esc(VARS_CRUCE[vk][0].toLowerCase())} (${fmtVar(vk, DD.lim[9][0])} o más), ${esc(nombreFam(F))} tiene ${base === "val" ? `el ${pct(s0[9])} de los votos` : `${dec1(s0[9])} ${BASES[base]}`}. En el de menos (${fmtVar(vk, DD.lim[0][1])} o menos), ${base === "val" ? `el ${pct(s0[0])}` : dec1(s0[0])}.`;
  const marca = us.find((u) => u.id === z.id) || null;
  const notas = `<p class="nota">${esc(VARS_CRUCE[vk][0])}: ${esc(VARS_CRUCE[vk][1])}. ${miles(DD.n)} ${U.unidad} en diez grupos con el mismo número de ${U.unidad}. Votos de ${esc(AY.corto(el))}, solo mesas. ${base === "pob" ? "Por cada 100 residentes: el censo electoral y la población residente son universos y fechas distintos (los residentes con nacionalidad extranjera y los menores de 18 no votan en las generales), y esa es la razón de mirarlo así: donde mucha gente no vota, el porcentaje de válidos engaña sobre el peso en la población. " : base === "censo" ? "Por cada 100 en el censo: cuenta también a quien no votó. " : ""}En el gráfico de puntos, el tamaño es el número de votantes.</p>`;
  const cis = cisBloque(F);
  const tablaD = AY.tabla(["Décimo", ...series.map((s) => esc(s.n))], Array.from({ length: 10 }, (_, d) => `<tr><th scope="row">${d + 1}.º <small>${esc(fmtVar(vk, DD.lim[d][0]))} a ${esc(fmtVar(vk, DD.lim[d][1]))}</small></th>${series.map((s) => `<td class="num">${s.v[d] == null ? "–" : dec1(s.v[d])}</td>`).join("")}</tr>`));
  if (enTabla) { box.innerHTML = `${cab}${eco}<p class="titular-peq">${tit}</p>${tablaD}${notas}${cis}`; enganchar(); return; }
  box.innerHTML = `${cab}${eco}<p class="titular-peq">${tit}</p>
    <div class="an-tres"><figure class="an-fig">${lineasDecil(series, { lim: DD.lim, fmt: (v) => dec1(v), fmtLim: (v) => fmtVar(vk, v), alto: 290, sel: nombreFam(F) })}<figcaption>Todas las fuerzas a la vez, la elegida en trazo grueso. Por décimos de ${esc(VARS_CRUCE[vk][0].toLowerCase())}. ${esc(nombreFam(F))}: ${esc(BASES[base])}.</figcaption></figure>
    <figure class="an-fig an-disp"><canvas class="an-lienzo" aria-hidden="true"></canvas><div class="punta an-punta" hidden></div><figcaption>Cada punto, una ${U.una}. ${marca ? "Con aro, la abierta." : ""}</figcaption></figure></div>
    <h2 class="lam-h2">En el mapa: ${esc(VARS_CRUCE[vk][0].toLowerCase())}</h2>${marcoMapa("cr")}${notas}${cis}`;
  enganchar();
  const cv = box.querySelector(".an-lienzo");
  dispersion(cv, us.map((u) => { const r = res(u, el); return { u, x: u.demo[vk], y: yDe(r, u.demo.pob), w: r.vot }; }).filter((p) => p.y != null), { etX: VARS_CRUCE[vk][0], etY: `${nombreFam(F)}, ${BASES[base]}`, fmtX: (v) => (vk === "renta_pp" ? `${miles(v / 1000)} mil` : dec1(v)), fmtY: (v) => dec1(v), marca, color: C().colP(F) });
  engancharMapa(cv, box.querySelector(".an-disp .an-punta"), (u) => { const r = res(u, el); return `<b>${esc(nomU(u))}</b> ${esc(VARS_CRUCE[vk][0])}: ${fmtVar(vk, u.demo[vk])}. ${esc(nombreFam(F))} ${pct(cuota(r, F))} (${miles(r.v[F] || 0)} votos)`; });
  const cm = box.querySelector("[data-mapa]"), vals = us.map((u) => u.demo[vk]).sort((a, b) => a - b), lo = vals[Math.floor(vals.length * 0.02)], hi = vals[Math.floor(vals.length * 0.98)];
  pintarMapa(cm, U.lista, (u) => (u.demo?.[vk] == null ? null : u === marca ? T.tinta : mezcla(T.papel, T.gr[4], 0.08 + 0.92 * clamp((u.demo[vk] - lo) / (hi - lo || 1), 0, 1))));
  engancharMapa(cm, box.querySelector(".an-mapa .an-punta"), (u) => `<b>${esc(nomU(u))}</b> ${fmtVar(vk, u.demo?.[vk])}`);
  function enganchar() {
    AY.engancharChips(box); AY.engancharSel(box); AY.engancharIr(box);
    const s = box.querySelector("[data-var-cruce]"); if (s) s.onchange = () => C().alCambiar({ lamVar: s.value }, { mapa: false });
    box.querySelectorAll("[data-base]").forEach((b) => (b.onclick = () => C().alCambiar({ lamModo: b.dataset.base === "val" ? null : b.dataset.base }, { mapa: false })));
  }
}
/** Bloque aparte con los porcentajes ponderados del CIS por situación laboral y edad, con su intervalo. */
function cisBloque(F) {
  if (!CIS) return `<section class="an-cis"><h2 class="lam-h2">Lo que dicen los encuestados (CIS)</h2><p class="que">Cargando…</p></section>`;
  if (CIS.error) return `<section class="an-cis"><h2 class="lam-h2">Lo que dicen los encuestados (CIS)</h2><p class="que">No se pudo cargar.</p></section>`;
  const o = CIS_FAM[F];
  const filas = (l) => { const mx = Math.max(...l.map((f) => f[o]?.hi || 0), 1);
    return l.map((f) => { const p = f[o]; return `<div class="cis-fila ${f.poco_preciso ? "poco" : ""}"><span class="cis-g">${esc(f.grupo)}<small>${miles(f.n)} entrevistas${f.poco_preciso ? ", poco preciso" : ""}</small></span>
      <span class="cis-pista"><i class="cis-int" style="left:${(100 * p.lo) / mx}%;width:${(100 * (p.hi - p.lo)) / mx}%"></i><i class="cis-p" style="left:${(100 * p.valor) / mx}%;background:${colorFam(F)}"></i></span><b>${pctEnt(p.valor)}</b><small class="cis-r">${pctEnt(p.lo)} a ${pctEnt(p.hi)}</small></div>`; }).join(""); };
  const fu = CIS.meta.fuentes.map((f) => `${f.titulo} (estudio ${f.estudio}, ${miles(f.n)} entrevistas)`);
  return `<section class="an-cis"><h2 class="lam-h2">Lo que dicen los encuestados (CIS)</h2>
    <p class="que">Otra fuente y otra pregunta: personas entrevistadas que dicen a quién votaron en las generales de 2023. No es el voto real ni el del 29-N.</p>
    ${o ? `<div class="an-dos"><div><h3>Por situación laboral</h3>${filas(CIS.situacion)}</div><div><h3>Por edad</h3>${filas(CIS.edad_g)}</div></div>
    <p class="nota">Porcentaje que dice haber votado a ${esc(o)} entre todas las personas entrevistadas de cada grupo (también las que no votaron o no contestan). Raya: intervalo del 95 % (Wilson, con el tamaño efectivo de Kish por los pesos). Con menos de 100 entrevistas, «poco preciso». ${esc(enumerar(fu))}, microdatos oficiales con su peso. El preelectoral del 29-N (estudio 3584), que pregunta la intención, aún no tiene microdatos publicados.</p>`
    : `<p class="que">El CIS agrupa a ${esc(nombreFam(F))} con otras candidaturas: elige PP, PSOE, Vox o Podemos-IU-Sumar.</p>`}</section>`;
}
