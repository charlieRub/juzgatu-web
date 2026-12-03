// Nombres de las calles y números de portal, del mapa base vectorial del IGN (teselas MVT, CC BY 4.0).
// Se leen solo dos capas de cada tesela (vías urbanas y portales) y se rotulan con la letra del sitio, a lo largo de
// cada calle, con halo y sin pisarse: nítidos a cualquier zoom, sin imágenes ampliadas.
// Los nombres se pintan con fillText (nunca como HTML) y cada tesela se limita en tamaño.

const URL_VT = (z, x, y) => `https://vt-mapabase.idee.es/1.0.0/mapabase/${z}/${x}/${y}.pbf`;
const MAX_BYTES = 3e6, MAX_TESELAS = 160, CAPAS = new Set(["via_urbana_lin", "portal_pto"]);
const lonT = (x, z) => x / 2 ** z * 360 - 180, latT = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;

// ── protobuf mínimo (lo justo para MVT 2.x) ──
function lector(buf) {
  let i = 0;
  const varint = () => { let r = 0, m = 1, b; do { b = buf[i++]; r += (b & 127) * m; m *= 128; } while (b >= 128 && i < buf.length); return r; };
  const saltar = (t) => { if (t === 0) varint(); else if (t === 1) i += 8; else if (t === 2) { const n = varint(); i += n; } else if (t === 5) i += 4; else throw new Error("tipo protobuf"); };
  return {
    get fin() { return i >= buf.length; }, get pos() { return i; }, set pos(v) { i = v; },
    clave() { const k = varint(); return [k >>> 3, k & 7]; }, varint, saltar,
    trozo() { const n = varint(), a = i; i += n; return buf.subarray(a, a + n); },
    texto() { return new TextDecoder().decode(this.trozo()); },
    doble() { const v = new DataView(buf.buffer, buf.byteOffset + i, 8).getFloat64(0, true); i += 8; return v; },
    flotante() { const v = new DataView(buf.buffer, buf.byteOffset + i, 4).getFloat32(0, true); i += 4; return v; },
    empaquetados() { const t = this.trozo(), l = lector(t), out = []; while (!l.fin) out.push(l.varint()); return out; },
  };
}
function valor(buf) {
  const l = lector(buf);
  while (!l.fin) {
    const [f, t] = l.clave();
    if (f === 1) return l.texto(); if (f === 2) return l.flotante(); if (f === 3) return l.doble();
    if (f === 4 || f === 5) return l.varint(); if (f === 6) { const v = l.varint(); return v % 2 ? -(v + 1) / 2 : v / 2; }
    if (f === 7) return !!l.varint(); l.saltar(t);
  }
  return null;
}
/** Lee una tesela MVT y devuelve, en lon/lat, las calles con nombre y los portales con número. */
function leerTesela(buf, z, tx, ty) {
  const out = { calles: [], portales: [] }, l = lector(buf);
  while (!l.fin) {
    const [f, t] = l.clave();
    if (f !== 3) { l.saltar(t); continue; }
    const capa = lector(l.trozo());
    let nombre = "", ext = 4096; const claves = [], valores = [], feats = [];
    while (!capa.fin) {
      const [g, u] = capa.clave();
      if (g === 1) nombre = capa.texto(); else if (g === 2) feats.push(capa.trozo()); else if (g === 3) claves.push(capa.texto());
      else if (g === 4) valores.push(capa.trozo()); else if (g === 5) ext = capa.varint(); else capa.saltar(u);
    }
    if (!CAPAS.has(nombre)) continue;
    const n = 2 ** z, aLon = (px) => (tx + px / ext) / n * 360 - 180, aLat = (py) => Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + py / ext) / n))) * 180 / Math.PI;
    for (const fb of feats) {
      const fl = lector(fb); let tags = [], geo = [], tipo = 0;
      while (!fl.fin) { const [g, u] = fl.clave(); if (g === 2) tags = fl.empaquetados(); else if (g === 3) tipo = fl.varint(); else if (g === 4) geo = fl.empaquetados(); else fl.saltar(u); }
      const props = {}; for (let k = 0; k + 1 < tags.length; k += 2) props[claves[tags[k]]] = valor(valores[tags[k + 1]]);
      // geometría: MoveTo / LineTo con deltas en zigzag
      const lineas = []; let x = 0, y = 0, cur = null;
      for (let k = 0; k < geo.length;) {
        const c = geo[k++], id = c & 7, cnt = c >> 3;
        if (id === 7) continue;
        for (let j = 0; j < cnt; j++) {
          const dx = geo[k++], dy = geo[k++]; x += dx % 2 ? -(dx + 1) / 2 : dx / 2; y += dy % 2 ? -(dy + 1) / 2 : dy / 2;
          if (id === 1) { cur = [[aLon(x), aLat(y)]]; lineas.push(cur); } else cur?.push([aLon(x), aLat(y)]);
        }
      }
      // portales: solo el número (fuera los accesos secundarios, «2 accB», y las variantes con letra)
      if (nombre === "portal_pto") { const r = String(props.ref ?? "").trim(); if (/^[1-9][0-9]{0,3}$/.test(r) && lineas[0]) out.portales.push({ t: r, p: lineas[0][0] }); }
      else if (tipo === 2) {
        const t = limpiarNombre(String(props.nombre ?? "").replace(/\s+/g, " ").trim());
        if (!t || /^none( none)?$/i.test(t) || t.length > 60) continue;
        for (const ln of lineas) if (ln.length > 1) out.calles.push({ t, p: ln });
      }
    }
  }
  return out;
}

// El IGN trae algunos tipos de vía mal traducidos («Masía», «Lloc» en calles de Sevilla) y nombres en mayúsculas:
// se quita ese prefijo (sin inventar otro) y las mayúsculas pasan a la forma normal, con los números romanos intactos.
const MENORES = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "a", "en", "o", "u", "al"]);
const PREF_MAL = /^(Masía|Masia|Lloc) /;
function limpiarNombre(t) {
  t = t.replace(PREF_MAL, "");
  const enMayusculas = /[A-ZÁÉÍÓÚÑ]{3,}/.test(t);
  return t.split(" ").map((w, i) => {
    if (enMayusculas && i > 0 && w.length === 1 && MENORES.has(w.toLowerCase())) return w.toLowerCase();
    if (!/^[A-ZÁÉÍÓÚÜÑÇ'.]{2,}$/.test(w) || /^[IVXLCDM]+$/.test(w)) return w;
    const l = w.toLocaleLowerCase("es");
    return i > 0 && MENORES.has(l) ? l : l.charAt(0).toLocaleUpperCase("es") + l.slice(1);
  }).join(" ");
}

// abreviaturas de uso común, solo si el nombre entero no cabe en la calle
const ABREV = [[/^Calle /, "C. "], [/^Avenida /, "Av. "], [/^Plaza /, "Pl. "], [/^Paseo /, "P.º "], [/^Carretera /, "Ctra. "], [/^Camino /, "Cno. "],
  [/^Glorieta /, "Gta. "], [/^Ronda /, "Rda. "], [/^Travesía /, "Trv. "], [/^Callej[oó]n /, "Cjón. "], [/^Barriada /, "Bda. "], [/^Urbanización /, "Urb. "], [/^Pasaje /, "Pje. "]];
const abreviar = (t) => { for (const [re, a] of ABREV) if (re.test(t)) return t.replace(re, a); return null; };

/** Une los trozos de una misma calle que se tocan (se cortan en cada tesela y en cada cruce). */
function unir(trozos) {
  const porNombre = new Map();
  for (const c of trozos) { let l = porNombre.get(c.t); if (!l) porNombre.set(c.t, (l = [])); l.push(c.p.slice()); }
  const k = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`, out = [];
  for (const [t, ls] of porNombre) {
    const vivos = new Set(ls.map((_, i) => i)), ext = new Map();
    const alta = (i) => { for (const e of [k(ls[i][0]), k(ls[i].at(-1))]) { let s = ext.get(e); if (!s) ext.set(e, (s = new Set())); s.add(i); } };
    const baja = (i) => { for (const e of [k(ls[i][0]), k(ls[i].at(-1))]) ext.get(e)?.delete(i); };
    ls.forEach((_, i) => alta(i));
    for (const i of [...vivos]) {
      if (!vivos.has(i)) continue;
      let cambio = true;
      while (cambio) {
        cambio = false;
        for (const lado of [0, 1]) {
          const a = ls[i], e = k(lado ? a.at(-1) : a[0]);
          const j = [...(ext.get(e) || [])].find((j) => j !== i && vivos.has(j)); if (j === undefined) continue;
          // solo se sigue recto (sin unir ramas que forman una T)
          if ((ext.get(e)?.size || 0) > 2) continue;
          baja(i); baja(j); vivos.delete(j);
          let b = ls[j]; if (k(lado ? b[0] : b.at(-1)) !== e) b = b.slice().reverse();
          ls[i] = lado ? a.concat(b.slice(1)) : b.slice(0, -1).concat(a); alta(i); cambio = true;
        }
      }
    }
    for (const i of vivos) out.push({ t, p: ls[i] });
  }
  return out;
}

export function crearCalles(alLlegar) {
  const cache = new Map();
  let firma = "", unidas = [], portales = [], mundo = null;
  function pedir(z, x, y) {
    const key = `${z}/${x}/${y}`; let t = cache.get(key);
    if (t) { t.visto = performance.now(); return t; }
    if (cache.size > MAX_TESELAS) { let viejo = null; for (const [k2, v] of cache) if (v.estado && (!viejo || v.visto < viejo[1].visto)) viejo = [k2, v]; if (viejo) cache.delete(viejo[0]); }
    t = { estado: 0, visto: performance.now() }; cache.set(key, t);
    fetch(URL_VT(z, x, y), { credentials: "omit", referrerPolicy: "no-referrer" })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((b) => { if (b.byteLength > MAX_BYTES) throw new Error("tesela demasiado grande"); t.datos = leerTesela(new Uint8Array(b), z, x, y); t.estado = 1; alLlegar(); })
      .catch(() => { t.estado = -1; });
    return t;
  }
  return {
    /** Pide las teselas de la vista (lon/lat de las esquinas) y devuelve las calles unidas y los portales, ya en coordenadas del mundo. */
    vista(z, lon0, lat0, lon1, lat1, aMundo) {
      const n = 2 ** z, tx = (lon) => Math.floor((lon + 180) / 360 * n), ty = (lat) => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
      const x0 = tx(lon0), x1 = tx(lon1), y0 = ty(lat1), y1 = ty(lat0);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 48) return null;
      const listas = []; let pend = 0, caidas = 0, total = 0;
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const t = pedir(z, x, y); total++; if (t.estado === 1) listas.push([`${x}/${y}`, t.datos]); else if (t.estado === 0) pend++; else caidas++; }
      const f = `${z}|${listas.map((l) => l[0]).join(",")}`;
      if (f !== firma) {
        firma = f;
        const aM = (p) => aMundo(p[0], p[1]);
        unidas = unir(listas.flatMap((l) => l[1].calles)).map((c) => ({ t: c.t, m: c.p.map(aM) }));
        const vistos = new Set(); portales = [];
        for (const l of listas) for (const p of l[1].portales) { const k = `${p.t}@${p.p[0].toFixed(6)},${p.p[1].toFixed(6)}`; if (!vistos.has(k)) { vistos.add(k); portales.push({ t: p.t, m: aM(p.p) }); } }
        mundo = { calles: unidas, portales };
      }
      return { ...mundo, pendientes: pend, caido: total > 0 && caidas === total };
    },
  };
}

/** Coloca y pinta los nombres de las calles a lo largo de su trazado (en píxeles de pantalla, con transformación dpr ya puesta).
 *  ocupados: rectángulos [cx, cy, w, h] que no se pueden pisar (los rótulos del mapa). */
export function rotularCalles(c, datos, o) {
  const { aPantalla, W, H, tam, tinta, papel, portalesVisibles, ocupados, fuera } = o;
  const cajas = [], margen = 6;
  const choca = (x, y, r) => {
    if (x - r < 8 || x + r > W - 8 || y - r < 8 || y + r > H - 8 || fuera(x, y, r)) return true;
    for (const q of ocupados) if (Math.abs(q[0] - x) < q[2] / 2 + r && Math.abs(q[1] - y) < q[3] / 2 + r) return true;
    for (const q of cajas) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < (q[2] + r) ** 2) return true;
    return false;
  };
  c.save();
  c.font = `500 ${tam}px Geist, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  if ("letterSpacing" in c) c.letterSpacing = "0.01em";
  const anchos = new Map(), ancho = (s) => { let w = anchos.get(s); if (w === undefined) anchos.set(s, (w = c.measureText(s).width)); return w; };
  const colocadas = [], ultimo = new Map(), REP = Math.max(260, tam * 26);
  // las calles más largas en pantalla, primero (las avenidas se rotulan antes que los callejones)
  const lista = [];
  for (const k of datos.calles) {
    const s = k.m.map((p) => aPantalla(p[0], p[1]));
    let L = 0; const acc = [0]; for (let i = 1; i < s.length; i++) { L += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); acc.push(L); }
    if (L < 40) continue;
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity; for (const p of s) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
    if (maxx < 0 || minx > W || maxy < 0 || miny > H) continue;
    lista.push({ t: k.t, s, acc, L });
  }
  lista.sort((a, b) => b.L - a.L);
  const punto = (k, d) => {
    d = Math.max(0, Math.min(k.L, d)); let i = 1; while (i < k.acc.length - 1 && k.acc[i] < d) i++;
    const a = k.s[i - 1], b = k.s[i], seg = k.acc[i] - k.acc[i - 1] || 1, u = (d - k.acc[i - 1]) / seg;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const rumbo = (k, d) => { const a = punto(k, d - 4), b = punto(k, d + 4); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  for (const k of lista) {
    for (const texto of [k.t, abreviar(k.t)]) {
      if (!texto) continue;
      const w = ancho(texto) + 2 * margen; if (w > k.L) continue;
      let puestos = 0;
      const n = Math.max(1, Math.floor(k.L / REP)), paso = k.L / n;
      for (let j = 0; j < n; j++) {
        const centro = paso * (j + 0.5); if (centro - w / 2 < 0 || centro + w / 2 > k.L) continue;
        const [cx, cy] = punto(k, centro);
        // la misma calle, como mucho un nombre cada REP píxeles
        if ((ultimo.get(k.t) || []).some((p) => Math.hypot(p[0] - cx, p[1] - cy) < REP * 0.8)) continue;
        // derecho: si la calle va hacia la izquierda, el texto se recorre al revés
        const a0 = punto(k, centro - w / 2), a1 = punto(k, centro + w / 2), dir = a1[0] >= a0[0] ? 1 : -1;
        const chars = [...texto], anchosC = chars.map((ch) => ancho(ch)), total = anchosC.reduce((x, y) => x + y, 0);
        let d = centro - dir * total / 2, prev = null, ok = true; const glifos = [];
        for (let i = 0; i < chars.length; i++) {
          const dm = d + dir * anchosC[i] / 2, [x, y] = punto(k, dm); let ang = rumbo(k, dm); if (dir < 0) ang += Math.PI;
          if (prev !== null) { let da = Math.abs(ang - prev); if (da > Math.PI) da = 2 * Math.PI - da; if (da > 0.42) { ok = false; break; } }
          prev = ang; glifos.push([chars[i], x, y, ang]); d += dir * anchosC[i];
        }
        if (!ok) continue;
        const r = tam * 0.62;
        if (glifos.some((g, i) => i % 2 === 0 && choca(g[1], g[2], r))) continue;
        for (let i = 0; i < glifos.length; i += 2) cajas.push([glifos[i][1], glifos[i][2], r]);
        colocadas.push(glifos); puestos++;
        let l = ultimo.get(k.t); if (!l) ultimo.set(k.t, (l = [])); l.push([cx, cy]);
      }
      if (puestos) break;
    }
  }
  // halo primero y letras después: así un halo nunca tapa la letra de al lado
  const pinta = (relleno) => {
    for (const gl of colocadas) for (const [ch, x, y, ang] of gl) {
      c.setTransform(o.dpr * Math.cos(ang), o.dpr * Math.sin(ang), -o.dpr * Math.sin(ang), o.dpr * Math.cos(ang), o.dpr * x, o.dpr * y);
      relleno ? c.fillText(ch, 0, 0.5) : c.strokeText(ch, 0, 0.5);
    }
  };
  c.strokeStyle = papel; c.lineWidth = Math.max(3, tam * 0.3); pinta(false);
  c.fillStyle = tinta; pinta(true);
  // números de portal, muy de cerca: pequeños, junto a su puerta
  if (portalesVisibles) {
    c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0); c.font = `500 ${Math.round(tam * 0.82)}px Geist, sans-serif`; if ("letterSpacing" in c) c.letterSpacing = "0px";
    c.lineWidth = 3;
    for (const p of datos.portales) {
      const [x, y] = aPantalla(p.m[0], p.m[1]); if (x < 0 || y < 0 || x > W || y > H) continue;
      const rp = Math.max(ancho(p.t) / 2, tam * 0.45) + 3;
      if (choca(x, y, rp)) continue; cajas.push([x, y, rp]);
      c.strokeStyle = papel; c.strokeText(p.t, x, y); c.fillStyle = o.tintaPortal; c.fillText(p.t, x, y);
    }
  }
  c.restore();
}
