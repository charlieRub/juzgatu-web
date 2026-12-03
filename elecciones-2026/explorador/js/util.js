// Utilidades comunes: formato en español (coma decimal, punto de miles), color en OKLab y pequeñas ayudas del DOM.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const MOV_REDUCIDO = matchMedia("(prefers-reduced-motion: reduce)");
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = (t) => 1 - Math.pow(1 - t, 3);
export const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ── números ──────────────────────────────────────────────────────────────────────────────────────────────────────
const nf0 = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: "always" });
const nf1 = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });
const NB = " "; // espacio irrompible entre cifra y unidad
export const miles = (v) => (v == null || !isFinite(v) ? "–" : nf0.format(Math.round(v)));
export const dec1 = (v) => (v == null || !isFinite(v) ? "–" : nf1.format(v));
export const pct = (v) => (v == null || !isFinite(v) ? "–" : `${nf1.format(v)}${NB}%`);
export const pctEnt = (v) => (v == null || !isFinite(v) ? "–" : `${nf0.format(v)}${NB}%`);
export const euros = (v) => (v == null || !isFinite(v) ? "–" : `${nf0.format(Math.round(v))}${NB}€`);
export const anios = (v) => (v == null || !isFinite(v) ? "–" : `${nf1.format(v)}${NB}años`);
/** Diferencia con signo (−, no guion) y un decimal: «+2,3», «−0,4», «0,0». */
export const pts = (v) => {
  if (v == null || !isFinite(v)) return "–";
  const t = nf1.format(Math.abs(v));
  return `${t === "0,0" ? "" : v > 0 ? "+" : "−"}${t}`;
};
export const conSigno = (v) => (v == null || !isFinite(v) ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf0.format(Math.abs(Math.round(v)))}`);
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export function pasoBonito(r) { const b = 10 ** Math.floor(Math.log10(r || 1)), m = r / b; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * b; }
export function cuantiles(vals, qs) {
  const v = vals.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
  return qs.map((q) => { if (!v.length) return null; const i = (v.length - 1) * q, a = Math.floor(i), b = Math.ceil(i); return v[a] + (v[b] - v[a]) * (i - a); });
}
/** Enumera en llano: «a, b y c». */
export const enumerar = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
export const normal = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ── DOM ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export const html = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };

// ── color (mezclas en OKLab: las rampas de cada partido salen de su propio token) ────────────────────────────────────
export function hexRgb(h) {
  h = (h || "#888").trim();
  if (h.startsWith("rgb")) return h.match(/[\d.]+/g).slice(0, 3).map(Number);
  h = h.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&");
  const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const delin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export function oklab(c) {
  let [r, g, b] = typeof c === "string" ? hexRgb(c) : c;
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function rgbDe([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [delin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), delin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), delin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)].map((v) => clamp(Math.round(v), 0, 255));
}
export function mezcla(a, b, t) { const A = oklab(a), B = oklab(b); return rgbDe(A.map((v, i) => v + (B[i] - v) * t)); }
export const css = (c) => (c ? `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})` : "transparent");
/** Luminancia relativa WCAG y el color de texto (tinta o blanco) que mejor contrasta sobre un relleno. */
export function luminancia([r, g, b]) { return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
export function textoSobre(c) {
  const L = luminancia(c), cb = (1.05) / (L + 0.05), cn = (L + 0.05) / 0.05;
  return cn >= cb ? "#15171b" : "#ffffff";
}

// ── tiempo ───────────────────────────────────────────────────────────────────────────────────────────────────────
export const siguienteFotograma = () => new Promise((r) => requestAnimationFrame(r));
export function debounce(f, ms) { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; }
/** Nombre oficial a nombre de mapa: «Ejido, El» → «El Ejido», «Barr.» → «Barrios rurales». */
export const ART = /^(.*),\s*(el|la|los|las|l'|els|les|lo|o|a|os|as|s'|sa|ses|es)$/i;
export function nombreMapa(s) {
  const partes = String(s || "").split("/").map((p) => {
    const m = p.trim().match(ART); if (!m) return p.trim();
    const art = m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase();
    return /'$/.test(art) ? art + m[1] : `${art} ${m[1]}`;
  });
  return partes.join("/").replace(/\bBarr\.\s*/g, "Barrios rurales ").replace(/\bPobl\.\s*/g, "Poblats ").replace(/\bBda\.\s*/g, "Barriada ").replace(/\s+/g, " ").trim();
}
