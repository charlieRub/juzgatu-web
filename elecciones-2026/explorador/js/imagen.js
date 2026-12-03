// Imagen para compartir: el mapa de la zona abierta, encuadrado, con título, datos, leyenda y fuente, en un PNG listo
// para X, Instagram o un mensaje. Se compone en un lienzo (sin bibliotecas) con los mismos colores y cortes del mapa.

const FORMATOS = {
  horizontal: { w: 1600, h: 900, nombre: "Horizontal 16:9", uso: "X, web, presentaciones" },
  vertical: { w: 1080, h: 1350, nombre: "Vertical 4:5", uso: "Instagram, móvil" },
};
const ESCALA = 2;   // 3200×1800 o 2160×2700: nítida en cualquier pantalla y por debajo de los 5 MB de X
// Inter para todo y Newsreader (serifa de prensa) para el titular; «mono» queda como Inter: cifras igual de legibles
const F = (peso, tam, mono = false) => `${peso} ${tam}px Inter, ui-sans-serif, system-ui, sans-serif`;
const FT = (peso, tam) => `${peso} ${tam}px Newsreader, Georgia, serif`;

/** Parte un texto en líneas que caben en «ancho». Devuelve las líneas (como mucho «max», la última con «…»). */
function lineas(c, texto, ancho, max = 99) {
  const pal = String(texto || "").replace(/ (%|€|puntos?\b)/g, "\u00a0$1").split(/[ \t\n]+/).filter(Boolean), out = []; let l = "";   // «71 %» nunca partido
  for (const p of pal) { const t = l ? `${l} ${p}` : p; if (c.measureText(t).width <= ancho || !l) l = t; else { out.push(l); l = p; } }
  if (l) out.push(l);
  if (out.length > max) { const r = out.slice(0, max); let u = r[max - 1]; while (u && c.measureText(`${u}…`).width > ancho) u = u.slice(0, -1); r[max - 1] = `${u.trimEnd()}…`; return r; }
  return out;
}
function texto(c, t, x, y, { font, color, ancho = 1e4, alto, max, alinear = "left" }) {
  c.font = font; c.fillStyle = color; c.textAlign = alinear; c.textBaseline = "alphabetic";
  const ls = lineas(c, t, ancho, max); ls.forEach((l, i) => c.fillText(l, x, y + i * alto)); return ls.length * alto;
}
const redondo = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };

/** Barra de escala gráfica sobre el mapa (metros redondos, entre 60 y 160 px). */
function escalaGrafica(c, s, x, y, col) {
  const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find((v) => v * s >= 50) || 500000;
  const w = m * s, et = m >= 1000 ? `${m / 1000} km` : `${m} m`;
  c.strokeStyle = col.tinta; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.stroke();
  c.font = F(500, 12, true); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(et, x, y - 9);
}

/** Leyenda (la misma información que la de la web) en una caja de ancho «w». Devuelve el alto usado. */
function leyenda(c, L, x, y, w, col) {
  if (!L) return 0;
  let yy = y;
  c.font = F(650, 15); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(lineas(c, L.titulo, w, 1)[0], x, yy + 14); yy += 26;
  if (L.tipo === "gana" && L.filas[0]?.pasos) {
    // una fila por fuerza: su color, cuántas zonas gana y, a la derecha, sus cuatro intensidades (lo que se ve en el mapa)
    const filas = L.filas.slice(0, 5), resto = L.filas.slice(5).reduce((a, p) => a + Number(String(p.n).replace(/\./g, "")), 0);
    const sw = L.plano ? 0 : Math.min(64, (w - 230) / 4), x0 = x + w - (L.plano ? 0 : 4 * sw + 6), rh = 30;
    c.font = F(500, 15); c.textAlign = "left";
    if (!L.plano) {
      c.font = F(500, 13); c.fillStyle = col.tinta2; c.fillText("Zonas que gana", x + 24, yy + 12); c.textAlign = "center";
      L.pasosEt.forEach((et, k) => c.fillText(et, x0 + k * (sw + 2) + sw / 2, yy + 12));
      c.textAlign = "left";
      yy += 20;
    }
    for (const p of filas) {
      c.fillStyle = p.color; redondo(c, x, yy + 8, 14, 14, 3); c.fill();
      c.font = F(600, 16); c.fillStyle = col.tinta; c.fillText(p.nombre, x + 24, yy + 21);
      const nw = c.measureText(p.nombre).width; c.font = F(500, 15); c.fillStyle = col.tinta2; c.fillText(p.n, x + 24 + nw + 10, yy + 21);
      if (!L.plano) p.pasos.forEach((cc, k) => { c.fillStyle = cc; redondo(c, x0 + k * (sw + 2), yy + 6, sw, 18, k === 0 ? [4, 0, 0, 4] : k === 3 ? [0, 4, 4, 0] : 0); c.fill(); });
      yy += rh;
    }
    if (resto) { c.font = F(500, 14); c.fillStyle = col.tinta2; c.fillText(`Otras: ${resto.toLocaleString("es-ES")}`, x + 24, yy + 16); yy += 24; }
    yy += 6;
    L = { ...L, nota: L.plano ? L.nota : (L.notaInt || "") + (L.nota.includes("círculo") ? L.nota.slice(L.nota.indexOf(" Cada")) : "") };
  } else if (L.tipo === "tramos") {
    const n = L.tramos.length, cw = Math.min(150, (w - (n - 1) * 4) / n);
    L.tramos.forEach((t, i) => {
      const xx = x + i * (cw + 4);
      c.globalAlpha = L.foco != null && i !== L.foco ? 0.35 : 1;
      c.fillStyle = t.color; c.fillRect(xx, yy, cw, 14); c.globalAlpha = 1;
      if (L.foco === i) { c.strokeStyle = col.tinta; c.lineWidth = 2; c.strokeRect(xx - 1, yy - 1, cw + 2, 16); }
      c.font = F(500, 12.5, true); c.fillStyle = col.tinta2; c.textAlign = "left";
      lineas(c, t.et, cw).slice(0, 2).forEach((l, j) => c.fillText(l, xx, yy + 31 + j * 15));
    });
    yy += 58;
    if (L.simbolos?.length) {
      // la clave de los símbolos: cada forma, con el color de su fuerza (como en el mapa)
      let xx = x; c.font = F(500, 13); c.fillStyle = col.tinta2; c.textAlign = "left"; c.fillText("Primera fuerza", x, yy + 13); xx += c.measureText("Primera fuerza").width + 14;
      for (const p of L.simbolos) {
        c.font = F(560, 14); const tw = c.measureText(p.nombre).width; if (xx + tw + 30 > x + w) { xx = x; yy += 22; }
        const sx = xx + 6, sy = yy + 9, r = 5.5; c.beginPath();
        if (p.forma === "cuadrado") c.rect(sx - r, sy - r, 2 * r, 2 * r);
        else if (p.forma === "triangulo") { c.moveTo(sx, sy - r * 1.25); c.lineTo(sx - r, sy + r * 0.8); c.lineTo(sx + r, sy + r * 0.8); c.closePath(); }
        else if (p.forma === "rombo") { c.moveTo(sx, sy - r * 1.25); c.lineTo(sx - r, sy); c.lineTo(sx, sy + r * 1.25); c.lineTo(sx + r, sy); c.closePath(); }
        else c.arc(sx, sy, r, 0, 6.2832);
        c.fillStyle = p.color; c.fill(); c.strokeStyle = "#15191e"; c.lineWidth = 1.2; c.stroke();
        c.fillStyle = col.tinta; c.fillText(p.nombre, xx + 18, yy + 14); xx += tw + 34;
      }
      yy += 28;
    }
    if (L.ganan?.length) {
      let xx = x;
      for (const p of L.ganan) {
        c.font = F(560, 14); const t = `${p.nombre} ${p.n}`, tw = c.measureText(t).width;
        if (xx + tw + 40 > x + w) { xx = x; yy += 22; }
        c.fillStyle = p.color; c.beginPath(); c.arc(xx + 6, yy + 9, 6, 0, 6.3); c.fill();
        c.fillStyle = col.tinta; c.fillText(t, xx + 18, yy + 14); xx += tw + 40;
      }
      yy += 28;
    }
  } else if (L.tipo === "matriz") {
    const cab = 120, cw = Math.min(110, (w - cab) / L.columnas.length), rh = 24;
    c.font = F(500, 11.5, true); c.fillStyle = col.tinta2;
    L.columnas.forEach((et, i) => lineas(c, et, cw - 10).slice(0, 2).forEach((l, j) => c.fillText(l, x + cab + i * cw, yy + 10 + j * 13)));
    yy += 32;
    for (const f of L.filas) {
      c.fillStyle = f.color; redondo(c, x, yy + 6, 11, 11, 3); c.fill();
      c.font = F(560, 14); c.fillStyle = col.tinta; c.fillText(f.nombre, x + 18, yy + 16);
      f.celdas.forEach((cel, i) => {
        c.fillStyle = cel.color; c.fillRect(x + cab + i * cw, yy, cw - 3, rh - 3);
        c.font = F(600, 12, true); c.fillStyle = cel.claro ? "#fff" : col.tinta; c.textAlign = "center"; c.fillText(cel.t, x + cab + i * cw + (cw - 3) / 2, yy + 15); c.textAlign = "left";
      });
      yy += rh;
    }
    yy += 6;
  }
  if (L.nota) { yy += texto(c, L.nota, x, yy + 13, { font: F(400, 13), color: col.tinta2, ancho: w, alto: 18, max: 3 }); }
  return yy - y;
}

/** Resultado: una barra de reparto (los votos válidos, de izquierda a derecha) y debajo las fuerzas principales en
 *  fichas con su porcentaje grande. Sustituye a las seis barras: se lee de un vistazo, como en los mapas de prensa. */
function resultado(c, d, x, y, w, col, nFichas = 4) {
  if (!d.partidos.length) return 0;
  let yy = y;
  c.font = F(600, 13); c.fillStyle = col.tinta2; c.textAlign = "left"; c.fillText("Votos válidos", x, yy + 12); yy += 22;
  // barra de reparto
  const h = 12; let xx = x; c.save(); redondo(c, x, yy, w, h, h / 2); c.clip();
  c.fillStyle = col.suave; c.fillRect(x, yy, w, h);
  for (const p of d.partidos) { const pw = w * p.pct / 100; c.fillStyle = p.color; c.fillRect(xx, yy, pw, h); c.fillStyle = col.papel; c.fillRect(xx + pw - 1.5, yy, 1.5, h); xx += pw; }
  c.restore(); yy += h + 18;
  // fichas
  const fs = d.partidos.slice(0, nFichas), gap = 18, fw = (w - gap * (fs.length - 1)) / fs.length;
  fs.forEach((p, k) => {
    const fx = x + k * (fw + gap);
    c.fillStyle = p.color; c.fillRect(fx, yy, 28, 4);
    c.font = F(560, 15); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(lineas(c, p.nombre, fw, 1)[0], fx, yy + 26);
    c.font = F(720, 30); c.fillText(p.pctT, fx, yy + 60);
  });
  return yy + 72 - y;
}

/** Con superposición: una fila por tramo del dato, con la barra del voto sumado en sus zonas y quién saca más. */
function porTramos(c, d, x, y, w, col) {
  const T = d.tramosVoto; let yy = y;
  // el dato (lo que pinta el mapa) y, en una línea, cómo leer color y barras: es a la vez la leyenda
  c.textAlign = "left"; c.font = F(680, 17); c.fillStyle = col.tinta; c.fillText(lineas(c, T.dato, w, 1)[0], x, yy + 16); yy += 26;
  yy += texto(c, T.sub, x, yy + 13, { font: F(400, 14), color: col.tinta2, ancho: w, alto: 19, max: 2 }) + 10;
  // la clave de las barras
  let xx = x;
  for (const k of T.claves) { c.font = F(500, 14); const tw = c.measureText(k.nombre).width; if (xx + tw + 26 > x + w) { xx = x; yy += 22; }
    c.fillStyle = k.color; redondo(c, xx, yy + 3, 12, 12, 3); c.fill(); c.fillStyle = col.tinta; c.fillText(k.nombre, xx + 17, yy + 14); xx += tw + 32; }
  yy += 28;
  const et = 142, der = 112, bw = w - et - der - 14, h = 14, rh = 30;
  for (const f of T.filas) {
    if (f.foco) { c.fillStyle = col.suave; redondo(c, x - 8, yy - 3, w + 16, rh - 2, 8); c.fill(); }
    const ms = f.muestras || [f.muestra], mw = ms.length > 1 ? 9 : 24;
    ms.forEach((m, k) => { c.fillStyle = m; redondo(c, x + k * (mw + 1), yy + 4, mw, 18, ms.length > 1 ? 2 : 4); c.fill(); });
    c.font = F(f.foco ? 650 : 500, 15); c.fillStyle = col.tinta; c.textAlign = "left";
    c.fillText(lineas(c, f.et, et - 36, 1)[0], x + 34, yy + 18);
    const bx = x + et; c.save(); redondo(c, bx, yy + 6, bw, h, 3); c.clip(); c.fillStyle = col.suave; c.fillRect(bx, yy + 6, bw, h);
    let px = bx; for (const p of f.partes) { const pw = bw * p.p / 100; c.fillStyle = p.color; c.fillRect(px, yy + 6, pw, h); c.fillStyle = col.papel; c.fillRect(px + pw - 2, yy + 6, 2, h); px += pw; }
    c.restore();
    const lx = bx + bw + 14; c.fillStyle = f.lider.color; redondo(c, lx, yy + 7, 12, 12, 3); c.fill();
    c.font = F(500, 15); c.fillStyle = col.tinta; const nt = `${f.lider.nombre} `; c.fillText(nt, lx + 18, yy + 18);
    c.font = F(720, 15); c.fillText(f.lider.pct, lx + 18 + c.measureText(nt).width, yy + 18);
    yy += rh;
  }
  if (T.simbolos?.length) {
    yy += 4; let sx0 = x; c.font = F(500, 14); c.fillStyle = col.tinta2; c.fillText("Símbolo de quien gana:", x, yy + 14); sx0 += c.measureText("Símbolo de quien gana:").width + 14;
    for (const p of T.simbolos) {
      c.font = F(560, 14); const tw = c.measureText(p.nombre).width; if (sx0 + tw + 30 > x + w) { sx0 = x; yy += 22; }
      const sx = sx0 + 6, sy = yy + 9, r = 6; c.beginPath();
      if (p.forma === "cuadrado") c.rect(sx - r, sy - r, 2 * r, 2 * r);
      else if (p.forma === "triangulo") { c.moveTo(sx, sy - r * 1.25); c.lineTo(sx - r, sy + r * 0.8); c.lineTo(sx + r, sy + r * 0.8); c.closePath(); }
      else if (p.forma === "rombo") { c.moveTo(sx, sy - r * 1.25); c.lineTo(sx - r, sy); c.lineTo(sx, sy + r * 1.25); c.lineTo(sx + r, sy); c.closePath(); }
      else c.arc(sx, sy, r, 0, 6.2832);
      c.fillStyle = p.color; c.fill(); c.strokeStyle = "#15191e"; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = col.tinta; c.fillText(p.nombre, sx0 + 18, yy + 14); sx0 += tw + 34;
    }
    yy += 26;
  }
  yy += texto(c, `${T.nota ? T.nota + " " : ""}Son zonas, no personas.`, x, yy + 14, { font: F(400, 13), color: col.tinta2, ancho: w, alto: 18, max: 3 });
  return yy + 4 - y;
}

/** Las cifras clave en una línea discreta: «Participación 82,0 %   Votantes 1.988.478   Censo 2.424.214». */
function cifrasLinea(c, d, x, y, w, col) {
  if (!d.cifras.length) return 0;
  const orden = [d.cifras[2], d.cifras[1], d.cifras[0]].filter(Boolean), et = { "participación": "Participación", "votantes": "Votantes", "en el censo electoral": "Censo" };
  let xx = x, yy = y;
  for (const [v, e] of orden) {
    const a = `${et[e] || e} `; c.font = F(450, 15); const aw = c.measureText(a).width; c.font = F(680, 15); const vw = c.measureText(v).width;
    if (xx + aw + vw > x + w) { xx = x; yy += 22; }
    c.font = F(450, 15); c.fillStyle = col.tinta2; c.textAlign = "left"; c.fillText(a, xx, yy + 15);
    c.font = F(680, 15); c.fillStyle = col.tinta; c.fillText(v, xx + aw, yy + 15); xx += aw + vw + 26;
  }
  return yy + 24 - y;
}

/** Cabecera: marca y elección en una línea fina, lugar (antetítulo), titular con serifa de prensa y entradilla. */
function cabecera(c, d, x, y, w, col, grande) {
  let yy = y;
  c.font = F(800, 19); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText("JuzgaTú", x, yy + 16);
  c.font = F(500, 13); c.fillStyle = col.tinta2; c.textAlign = "right"; c.fillText(d.antetitulo, x + w, yy + 15); c.textAlign = "left";
  yy += 30; c.fillStyle = col.linea; c.fillRect(x, yy, w, 1); yy += 30;
  c.font = F(650, 14); if ("letterSpacing" in c) c.letterSpacing = "0.06em";
  yy += texto(c, d.sitio.toLocaleUpperCase("es"), x, yy + 13, { font: F(650, 14), color: col.acento, ancho: w, alto: 19, max: 2 }) + 12;
  if ("letterSpacing" in c) c.letterSpacing = "0px";
  if (d.titular) yy += texto(c, d.titular, x, yy + grande * 0.84, { font: FT(600, grande), color: col.tinta, ancho: w, alto: grande * 1.06, max: 4 }) + 12;
  if (d.entradilla) yy += texto(c, d.entradilla, x, yy + 17, { font: F(420, 18), color: col.tinta2, ancho: w, alto: 26, max: 3 }) + 6;
  return yy - y;
}

function pie(c, d, x, y, w, col) {
  c.fillStyle = col.linea; c.fillRect(x, y, w, 1);
  c.font = F(750, 16); c.fillStyle = col.tinta; c.textAlign = "right"; c.fillText("juzgatu.com", x + w, y + 28);
  const ww = w - c.measureText("juzgatu.com").width - 40;
  c.textAlign = "left"; texto(c, d.fuente, x, y + 22, { font: F(400, 12), color: col.tinta2, ancho: ww, alto: 16, max: 2 });
}

/** Alto que ocuparía un bloque, sin dibujarlo (en un lienzo de prueba). */
function medir(fn) { const c = document.createElement("canvas").getContext("2d"); return fn(c); }

/** Compone la imagen. «pintarMapa(w, h)» devuelve la zona sola, recortada ({lienzo, s, ign}). */
export async function componer(formato, d, col, pintarMapa) {
  await Promise.all(["600 48px Newsreader", "700 20px Inter", "400 14px Inter"].map((f) => document.fonts?.load(f).catch(() => null)));
  await document.fonts?.ready;
  const { w: W, h: H } = FORMATOS[formato];
  const cv = document.createElement("canvas"); cv.width = W * ESCALA; cv.height = H * ESCALA;
  const c = cv.getContext("2d", { alpha: false }); c.scale(ESCALA, ESCALA);
  c.fillStyle = col.papel; c.fillRect(0, 0, W, H);
  const M = 56, PIE = 58;
  // la zona sola, recortada, sobre el papel, con una sombra suave que la despega; la escala, discreta, al pie del mapa
  const ponerMapa = async (x, y, w, h) => {
    const { lienzo, s, ign } = await pintarMapa(w, h);
    c.save(); c.shadowColor = col.sombra; c.shadowBlur = 30; c.shadowOffsetY = 12; c.drawImage(lienzo, x, y, w, h); c.restore();
    if (ign) d.fuente = d.fuente.replace("Límites: INE e IGN.", "Límites: INE e IGN. Calles: © IGN, CC BY 4.0.");
    const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find((v) => v * s >= 50) || 500000;
    escalaGrafica(c, s, x + w - m * s, y + h - 2, col);
  };
  if (formato === "horizontal") {
    const izq = 540, mx = M + izq + 56, mw = W - mx - M, abajo = H - M - PIE;
    let y = M; y += cabecera(c, d, M, y, izq, col, 46) + 18;
    if (d.tramosVoto) {
      cifrasLinea(c, d, M, y, izq, col);
      const ht = medir((cc) => porTramos(cc, d, 0, 0, izq, col)); porTramos(c, d, M, abajo - ht, izq, col);
    } else {
      y += resultado(c, d, M, y, izq, col, 4) + 10;
      cifrasLinea(c, d, M, y, izq, col);
      const hl = medir((cc) => leyenda(cc, d.leyenda, 0, 0, izq, col));
      leyenda(c, d.leyenda, M, abajo - hl, izq, col);
    }
    await ponerMapa(mx, M, mw, abajo - M);
    pie(c, d, M, H - M - 16, W - 2 * M, col);
  } else {
    const ancho = W - 2 * M;
    let y = M; y += cabecera(c, d, M, y, ancho, col, 46) + 8;
    const L = d.tramosVoto ? null : d.leyenda;
    const hl = L ? medir((cc) => leyenda(cc, L, 0, 0, ancho, col)) : 0, hr = medir((cc) => (d.tramosVoto ? porTramos(cc, d, 0, 0, ancho, col) : resultado(cc, d, 0, 0, ancho, col, 4)) + cifrasLinea(cc, d, 0, 0, ancho, col));
    const fin = H - M - PIE, mh = Math.max(300, fin - y - hl - hr - 52);
    await ponerMapa(M, y, ancho, mh); y += mh + 22;
    if (L) y += leyenda(c, L, M, y, ancho, col) + 22;
    y += (d.tramosVoto ? porTramos(c, d, M, y, ancho, col) : resultado(c, d, M, y, ancho, col, 4)) + 4;
    cifrasLinea(c, d, M, y, ancho, col);
    pie(c, d, M, H - M - 16, ancho, col);
  }
  return cv;
}

export { FORMATOS };
