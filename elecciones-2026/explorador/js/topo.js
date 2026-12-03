// TopoJSON → trozos listos para pintar en canvas (Path2D en coordenadas del mundo, metros, y hacia arriba).
// Sin dependencias: el decodificador sigue la especificación (arcos cuantizados y delta, índices negativos = arco al revés).
// Proyección: si el fichero viene en longitud y latitud, cónica conforme de Lambert centrada en España (paralelos 37 y 43);
// si ya viene en metros (UTM 30 del INE), se usa tal cual. Canarias se dibuja en un recuadro al suroeste de la península.

const R = 6371008.8, RAD = Math.PI / 180;
const φ1 = 37 * RAD, φ2 = 43 * RAD, φ0 = 40 * RAD, λ0 = -3.5 * RAD;
const n = Math.log(Math.cos(φ1) / Math.cos(φ2)) / Math.log(Math.tan(Math.PI / 4 + φ2 / 2) / Math.tan(Math.PI / 4 + φ1 / 2));
const F = (Math.cos(φ1) * Math.tan(Math.PI / 4 + φ1 / 2) ** n) / n;
const ρ0 = (R * F) / Math.tan(Math.PI / 4 + φ0 / 2) ** n;
function lcc(lon, lat) {
  const ρ = (R * F) / Math.tan(Math.PI / 4 + (lat * RAD) / 2) ** n, θ = n * (lon * RAD - λ0);
  return [ρ * Math.sin(θ), ρ0 - ρ * Math.cos(θ)];
}
// Recuadro de Canarias: su centro va a este punto del mundo (al sur de Huelva y Cádiz, bajo Ceuta y Melilla).
const CANARIAS_DESTINO = [-520000, -700000];
const CANARIAS_CENTRO = lcc(-15.6, 28.4);
const DESPL = [CANARIAS_DESTINO[0] - CANARIAS_CENTRO[0], CANARIAS_DESTINO[1] - CANARIAS_CENTRO[1]];

export const proyeccion = {
  modo: "lonlat",
  /** longitud y latitud → mundo (con el recuadro de Canarias). */
  lonlat(lon, lat) { const p = lcc(lon, lat); if (lat < 30.5 && lon < -12) { p[0] += DESPL[0]; p[1] += DESPL[1]; } return p; },
  /** Contorno del recuadro de Canarias en el mundo (para dibujar su marco). */
  marcoCanarias() {
    const a = this.lonlat(-18.4, 27.5), b = this.lonlat(-13.2, 29.5);
    return [Math.min(a[0], b[0]) - 25000, Math.min(a[1], b[1]) - 25000, Math.max(a[0], b[0]) + 25000, Math.max(a[1], b[1]) + 25000];
  },
};

/** Mundo → longitud y latitud (inversa de la cónica; sin el recuadro de Canarias, que se deshace aparte). */
export function mundoALonLat(x, y) {
  if (proyeccion.modo !== "lonlat") return null;
  const m = proyeccion.marcoCanarias();
  if (x >= m[0] && x <= m[2] && y >= m[1] && y <= m[3]) { x -= DESPL[0]; y -= DESPL[1]; }
  const dy = ρ0 - y, ρ = Math.sign(n) * Math.hypot(x, dy), θ = Math.atan2(x, dy);
  return [(θ / n + λ0) / RAD, (2 * Math.atan((R * F / ρ) ** (1 / n)) - Math.PI / 2) / RAD];
}

// UTM 30 ETRS89 (por si los contornos llegan en metros del INE). Solo hace falta el sentido directo, para «Mi sección».
export function utm30(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), l0 = (-3 * Math.PI) / 180;
  const φ = lat * RAD, λ = lon * RAD, N = a / Math.sqrt(1 - e2 * Math.sin(φ) ** 2), t = Math.tan(φ) ** 2, c = ep2 * Math.cos(φ) ** 2, A = Math.cos(φ) * (λ - l0);
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * φ - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * φ) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * φ) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * φ));
  const x = 500000 + k0 * N * (A + ((1 - t + c) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5) / 120);
  const y = k0 * (M + N * Math.tan(φ) * (A * A / 2 + ((5 - t + 9 * c + 4 * c * c) * A ** 4) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6) / 720));
  return [x, y];
}

/** Posición del lector (grados) → mundo, en el mismo sistema que los contornos cargados. */
export function lectorAMundo(lat, lon) {
  if (proyeccion.modo === "lonlat") return proyeccion.lonlat(lon, lat);
  return utm30(lat, lon);
}

function decodificarArcos(topo) {
  const t = topo.transform;
  return topo.arcs.map((arc) => {
    const out = new Float64Array(arc.length * 2);
    let x = 0, y = 0;
    for (let i = 0; i < arc.length; i++) {
      let px, py;
      if (t) { x += arc[i][0]; y += arc[i][1]; px = x * t.scale[0] + t.translate[0]; py = y * t.scale[1] + t.translate[1]; }
      else { px = arc[i][0]; py = arc[i][1]; }
      out[2 * i] = px; out[2 * i + 1] = py;
    }
    return out;
  });
}

/** Detecta si la topología está en grados (longitud y latitud) o en metros. */
function esGrados(topo) {
  const b = topo.bbox;
  if (b) return Math.abs(b[0]) <= 180 && Math.abs(b[2]) <= 180 && Math.abs(b[1]) <= 90 && Math.abs(b[3]) <= 90;
  const t = topo.transform;
  if (t) return Math.abs(t.translate[0]) <= 180 && Math.abs(t.translate[1]) <= 90;
  const a = topo.arcs[0]?.[0] || [0, 0];
  return Math.abs(a[0]) <= 180 && Math.abs(a[1]) <= 90;
}

/**
 * Decodifica una topología y devuelve, por objeto, la lista de trozos:
 * { id, props, path (Path2D), bb [x0,y0,x1,y1], area (m²), c [x,y] (centro del anillo mayor) }.
 */
export function decodificar(topo) {
  const grados = esGrados(topo);
  proyeccion.modo = grados ? "lonlat" : "metros";
  const crudos = decodificarArcos(topo);
  // proyectar una sola vez cada arco
  const arcos = crudos.map((a) => {
    if (!grados) return a;
    const o = new Float64Array(a.length);
    for (let i = 0; i < a.length; i += 2) { const p = proyeccion.lonlat(a[i], a[i + 1]); o[i] = p[0]; o[i + 1] = p[1]; }
    return o;
  });
  const anillo = (refs) => {
    const pts = [];
    for (const r of refs) {
      const a = arcos[r < 0 ? ~r : r], k = a.length / 2;
      if (r >= 0) for (let i = pts.length ? 1 : 0; i < k; i++) pts.push(a[2 * i], a[2 * i + 1]);
      else for (let i = pts.length ? k - 2 : k - 1; i >= 0; i--) pts.push(a[2 * i], a[2 * i + 1]);
    }
    return pts;
  };
  const salida = {};
  for (const [nombre, obj] of Object.entries(topo.objects)) {
    const geoms = obj.type === "GeometryCollection" ? obj.geometries : [obj];
    salida[nombre] = geoms.filter((g) => g.type === "Polygon" || g.type === "MultiPolygon").map((g) => {
      const polis = g.type === "Polygon" ? [g.arcs] : g.arcs;
      const p = new Path2D();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, areaTot = 0, mejor = { a: -1, c: [0, 0] };
      // borde: el contorno sin los huecos diminutos (restos de unir secciones), que al trazarlo parecen rayas sueltas
      let borde = null;
      for (const poli of polis) {
        let aExt = 0;
        poli.forEach((refs, k) => {
          const pts = anillo(refs);
          let a = 0, cx = 0, cy = 0;
          for (let i = 0; i < pts.length; i += 2) {
            const x = pts[i], y = pts[i + 1];
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            const j = (i + 2) % pts.length, xx = pts[j], yy = pts[j + 1], cr = x * yy - xx * y;
            a += cr; cx += (x + xx) * cr; cy += (y + yy) * cr;
          }
          const traza = (q) => { for (let i = 0; i < pts.length; i += 2) i ? q.lineTo(pts[i], pts[i + 1]) : q.moveTo(pts[i], pts[i + 1]); q.closePath(); };
          a /= 2;
          if (k === 0) aExt = Math.abs(a);
          const mini = k > 0 && Math.abs(a) < aExt * 0.03;
          if (mini && !borde) { borde = new Path2D(); borde.addPath(p); }   // todo lo anterior, sin este hueco
          else if (borde && !mini) traza(borde);
          traza(p);
          if (k === 0) { areaTot += Math.abs(a); if (Math.abs(a) > mejor.a && a !== 0) mejor = { a: Math.abs(a), c: [cx / (6 * a), cy / (6 * a)] }; }
          else areaTot -= Math.abs(a);
        });
      }
      const id = String(g.properties?.cusec ?? g.properties?.cod ?? g.properties?.codigo ?? g.properties?.id ?? g.id ?? "");
      return { id, props: g.properties || {}, path: p, borde: borde || p, bb: [x0, y0, x1, y1], area: Math.max(areaTot, 1), c: mejor.a > 0 ? mejor.c : [(x0 + x1) / 2, (y0 + y1) / 2], polis };
    });
  }
  Object.defineProperty(salida, "_arcos", { value: arcos, enumerable: false });
  return salida;
}
