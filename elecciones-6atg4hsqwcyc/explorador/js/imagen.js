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
  const pal = String(texto || "").split(/\s+/).filter(Boolean), out = []; let l = "";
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
  const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find((v) => v * s >= 60) || 500000;
  const w = m * s, et = m >= 1000 ? `${m / 1000} km` : `${m} m`;
  c.strokeStyle = col.tinta; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.stroke();
  c.font = F(500, 12, true); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(et, x, y - 9);
}

/** Leyenda (la misma información que la de la web) en una caja de ancho «w». Devuelve el alto usado. */
function leyenda(c, L, x, y, w, col) {
  if (!L) return 0;
  let yy = y;
  c.font = F(650, 17); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(L.titulo, x, yy + 16); yy += 30;
  if (L.tipo === "gana") {
    let xx = x;
    for (const p of L.filas.slice(0, 8)) {
      c.font = F(560, 15); const t = p.nombre, tw = c.measureText(t).width; c.font = F(500, 13, true); const nw = c.measureText(p.n).width;
      const ww = 18 + tw + 8 + nw + 20; if (xx + ww > x + w) { xx = x; yy += 26; }
      c.fillStyle = p.color; redondo(c, xx, yy + 3, 12, 12, 3); c.fill();
      c.font = F(560, 15); c.fillStyle = col.tinta; c.fillText(t, xx + 18, yy + 14);
      c.font = F(500, 13, true); c.fillStyle = col.tinta2; c.fillText(p.n, xx + 18 + tw + 8, yy + 14); xx += ww;
    }
    yy += 30;
    if (L.rampa) {
      c.font = F(500, 13, true); c.fillStyle = col.tinta2; c.fillText(L.rampa.titulo, x, yy + 13);
      let xx2 = x + c.measureText(L.rampa.titulo).width + 14;
      L.rampa.pasos.forEach((paso) => {
        paso.colores.forEach((cc, j) => { c.fillStyle = cc; c.fillRect(xx2 + j * 9, yy + 2, 8, 14); });
        const bw = paso.colores.length * 9; c.font = F(500, 13, true); c.fillStyle = col.tinta2; c.fillText(paso.et, xx2 + bw + 6, yy + 13);
        xx2 += bw + 6 + c.measureText(paso.et).width + 16;
      });
      yy += 26;
    }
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

/** Barras de los votos válidos (las primeras fuerzas). Devuelve el alto usado. */
function barras(c, d, x, y, w, col) {
  if (!d.partidos.length) return 0;
  c.font = F(650, 17); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(d.barrasTitulo, x, y + 16);
  let yy = y + 32; const max = Math.max(...d.partidos.map((p) => p.pct)), nw = 132, pw = 70, bw = w - nw - pw;
  for (const p of d.partidos) {
    c.font = F(560, 15); c.fillStyle = col.tinta; c.fillText(lineas(c, p.nombre, nw - 10, 1)[0], x, yy + 15);
    c.fillStyle = col.suave; c.fillRect(x + nw, yy + 3, bw, 14);
    c.fillStyle = p.color; c.fillRect(x + nw, yy + 3, Math.max(2, bw * p.pct / max), 14);
    c.font = F(600, 14, true); c.fillStyle = col.tinta; c.textAlign = "right"; c.fillText(p.pctT, x + w, yy + 15); c.textAlign = "left";
    yy += 25;
  }
  return yy - y;
}

/** Las cifras clave, en fila (o en columna si «columna»), con el tamaño de letra que hace caber la más larga. */
function cifras(c, d, x, y, w, col, columna = false) {
  const n = d.cifras.length; if (!n) return 0; const cw = columna ? w : w / n;
  let tam = 30; c.font = F(700, tam); const mx = Math.max(...d.cifras.map(([v]) => c.measureText(v).width));
  if (mx > cw - 14) tam = Math.max(18, Math.floor(tam * (cw - 14) / mx));
  d.cifras.forEach(([v, et], i) => {
    const xx = columna ? x : x + i * cw, yy = columna ? y + i * 64 : y;
    c.font = F(700, tam); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText(v, xx, yy + 28);
    c.font = F(400, 14); c.fillStyle = col.tinta2; c.fillText(et, xx, yy + 50);
  });
  return columna ? n * 64 : 62;
}

/** Cabecera de periódico: marca, antetítulo (lugar y elección), titular con el hallazgo y entradilla. */
function cabecera(c, d, x, y, w, col, grande) {
  let yy = y;
  c.font = F(750, 22); c.fillStyle = col.tinta; c.textAlign = "left"; c.fillText("JuzgaTú", x, yy + 20);
  const bw = c.measureText("JuzgaTú").width; c.font = F(500, 14, true); c.fillStyle = col.tinta2; c.fillText("Explorador electoral", x + bw + 12, yy + 19);
  yy += 50;
  yy += texto(c, d.sitio.toLocaleUpperCase("es"), x, yy + 15, { font: F(650, 15), color: col.acento, ancho: w, alto: 20, max: 2 });
  yy += texto(c, d.antetitulo, x, yy + 15, { font: F(450, 14, true), color: col.tinta2, ancho: w, alto: 19, max: 2 }) + 12;
  if (d.titular) {
    c.fillStyle = d.fraseColor; c.fillRect(x, yy, 44, 5); yy += 16;   // filete del color del ganador, como en prensa
    yy += texto(c, d.titular, x, yy + grande * 0.86, { font: FT(620, grande * 1.12), color: col.tinta, ancho: w, alto: grande * 1.1, max: 4 }) + 10;
  }
  if (d.entradilla) yy += texto(c, d.entradilla, x, yy + 17, { font: F(430, 19), color: col.tinta2, ancho: w, alto: 26, max: 3 }) + 10;
  return yy - y + 8;
}

function pie(c, d, x, y, w, col) {
  c.strokeStyle = col.linea; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke();
  c.font = F(700, 17); c.fillStyle = col.tinta; c.textAlign = "right"; c.fillText("juzgatu.com", x + w, y + 30);
  const ww = w - c.measureText("juzgatu.com").width - 30;
  c.textAlign = "left"; texto(c, d.fuente, x, y + 22, { font: F(400, 13), color: col.tinta2, ancho: ww, alto: 17, max: 2 });
}

/** Compone la imagen. «pintarMapa(w, h)» devuelve el mapa fuera de pantalla ({lienzo, s}). */
export async function componer(formato, d, col, pintarMapa) {
  await Promise.all(["620 48px Newsreader", "700 20px Inter", "400 14px Inter"].map((f) => document.fonts?.load(f).catch(() => null)));
  await document.fonts?.ready;
  const { w: W, h: H } = FORMATOS[formato];
  const cv = document.createElement("canvas"); cv.width = W * ESCALA; cv.height = H * ESCALA;
  const c = cv.getContext("2d", { alpha: false }); c.scale(ESCALA, ESCALA);
  c.fillStyle = col.papel; c.fillRect(0, 0, W, H);
  const M = 48;
  // el mapa no es una captura: la zona sola, recortada, sobre el papel, con una sombra suave que la despega
  const ponerMapa = async (x, y, w, h) => {
    const { lienzo, s, ign } = await pintarMapa(w, h);
    c.save(); c.shadowColor = col.sombra; c.shadowBlur = 28; c.shadowOffsetY = 10;
    c.drawImage(lienzo, x, y, w, h); c.restore();
    if (ign) d.fuente = d.fuente.replace("Límites: INE e IGN.", "Límites: INE e IGN. Calles: © IGN, CC BY 4.0.");
    const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find((v) => v * s >= 60) || 500000;
    escalaGrafica(c, s, x + w - m * s, y + h - 6, col);
  };
  if (formato === "horizontal") {
    const izq = 500, mx = M + izq + 40, mw = W - mx - M;
    let y = M; y += cabecera(c, d, M, y, izq, col, 40);
    y += cifras(c, d, M, y + 4, izq, col) + 18;
    barras(c, d, M, y, izq, col);
    const altoLey = 150, mh = H - M - 70 - altoLey;
    await ponerMapa(mx, M, mw, mh);
    leyenda(c, d.leyenda, mx, M + mh + 18, mw, col);
    pie(c, d, M, H - 64, W - 2 * M, col);
  } else {
    let y = M; y += cabecera(c, d, M, y, W - 2 * M, col, 44);
    const mh = Math.min(640, H - y - 470); await ponerMapa(M, y, W - 2 * M, mh); y += mh + 20;
    y += leyenda(c, d.leyenda, M, y, W - 2 * M, col) + 14;
    const izq = 300;
    cifras(c, d, M, y, izq, col, true);
    barras(c, d, M + izq + 40, y, W - 2 * M - izq - 40, col);
    pie(c, d, M, H - 64, W - 2 * M, col);
  }
  return cv;
}

export { FORMATOS };
