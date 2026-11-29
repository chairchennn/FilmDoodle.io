// FilmDoodle — 覆蓋整張照片的效果（第六版，風格 B、D）
// 規則：主角留白——只放在照片邊緣；避開相機日期；同一組亂數種子，預覽和匯出一模一樣。

import { drawCrossStitch, drawStipple, drawPrintDef, PAPER } from './print.js';
import { MOTIF_STITCH, MOTIF_STIPPLE, ART_PRINTTILE } from './art/v8.js';
import { MOTIF_STITCH2, MOTIF_STIPPLE2 } from './art/v9.js';

const rng = (seed) => { let s = (seed * 2654435761) >>> 0 || 3; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; };
const pick = (r, list) => list[Math.floor(r() * list.length)];
// 十字繡全部圖案（舊的 7 種補上擺放位置）；點描全部圖案
const ST_AT = { st_tulip: 'ground', st_daisy: 'ground', st_branch: 'top', st_tuft: 'ground', st_tuft2: 'ground', st_spark: 'any', st_bird: 'any' };
const ALL_STITCH = [...MOTIF_STITCH.map((m) => ({ ...m, at: ST_AT[m.id] || 'any' })), ...MOTIF_STITCH2];
const ALL_STIPPLE = [...MOTIF_STIPPLE, ...MOTIF_STIPPLE2];
const M = (id) => ALL_STITCH.find((m) => m.id === id);
// 洗牌後一張一張抽：全部抽過一輪才會重複
function deck(r, list) {
  let pile = [];
  return (ok = () => true) => {
    for (let round = 0; round < 2; round++) {
      if (!pile.length) pile = list.slice().sort(() => r() - 0.5);
      const i = pile.findIndex(ok);
      if (i >= 0) return pile.splice(i, 1)[0];
      pile = [];
    }
    return null;
  };
}
const INKS = ['#a6c75a', '#8fb0c9', '#cb8875', '#a99bc5'];
// 紙纖維：很淡的深淺小點與短纖維（奶油紙的質感）
let fiber = null;
function paperFiber() {
  if (fiber) return fiber;
  const c = document.createElement('canvas'), r = rng(31);
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(120,95,60,.07)' : 'rgba(255,255,255,.35)';
    const x = r() * 128, y = r() * 128;
    if (r() < 0.15) { g.save(); g.translate(x, y); g.rotate(r() * 6.3); g.fillRect(0, 0, 3 + r() * 5, 0.6); g.restore(); } else g.fillRect(x, y, 1, 1);
  }
  fiber = c;
  return c;
}

// date：日期戳記範圍（0~1）或 null
// o：{ count, scale, seed, spacing?, layout? }
//   spacing（第十二版）0.6–1.8，預設 1：圖案之間的距離倍數
//   layout（第十二版，只有版畫方格用）'edge' 四周｜'band' 上下｜'sides' 左右｜'corner' 四角｜'top' 天空｜'scatter' 散落
export function drawOverlay(kind, ctx, W, H, o, date) {
  const r = rng(o.seed || 1), S = Math.min(W, H), sc = (o.scale || 100) / 100;
  const dateRect = date && [date.x0 * W - S * 0.02, date.y0 * H - S * 0.02, (date.x1 - date.x0) * W + S * 0.04, (date.y1 - date.y0) * H + S * 0.04];
  const rightDate = date && date.x0 > 0.5;
  const sp = Math.min(1.8, Math.max(0.6, +o.spacing || 1));
  ctx.save();
  if (kind === 'stitch') {
    // 十字繡：淡格線只在邊緣（往中間淡掉）。第一株從底邊一側長上來（沒有日期的那一側），
    // 其他圖案一張一張抽（全部用過才重複）：長在底邊的放底邊、掛的放頂邊、小的散在四邊；中間留白、彼此不重疊
    const cell = S / (44 / sc), cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
    const left = date ? date.x0 > 0.5 : r() < 0.5;
    const n = Math.max(2, Math.min(40, o.count || 6));
    const occ = new Uint8Array(cols * rows), items = [];
    const band = Math.max(4, Math.round(Math.min(cols, rows) * 0.24));
    const hit = (gx, gy, gw, gh) => dateRect && (gx + gw) * cell > dateRect[0] && gx * cell < dateRect[0] + dateRect[2] && (gy + gh) * cell > dateRect[1] && gy * cell < dateRect[1] + dateRect[3];
    const PAD = sp < 0.8 ? 0 : sp < 1.4 ? 1 : 2; // 圖案之間空幾格（間距）
    const free = (gx, gy, gw, gh, pad = PAD) => {
      if (gx < 0 || gy < 0 || gx + gw > cols || gy + gh > rows) return false;
      for (let j = Math.max(0, gy - pad); j < Math.min(rows, gy + gh + pad); j++) for (let i = Math.max(0, gx - pad); i < Math.min(cols, gx + gw + pad); i++) if (occ[j * cols + i]) return false;
      return true;
    };
    const center = (gx, gy, gw, gh) => { const cx = (gx + gw / 2) / cols - 0.5, cy = (gy + gh / 2) / rows - 0.5; return (cx / 0.3) ** 2 + (cy / 0.28) ** 2 < 1; };
    const inBand = (gx, gy, gw, gh) => gx <= band || gx + gw >= cols - band || gy <= band || gy + gh >= rows - band;
    const put = (m, gx, gy, flip) => {
      G(m).forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'X') occ[(gy + j) * cols + gx + i] = 1; });
      // 圖案外框也算佔位（圖案之間留一點空）
      for (let j = gy; j < gy + G(m).length; j++) for (let i = gx; i < gx + G(m)[0].length; i++) occ[j * cols + i] = 1;
      items.push({ grid: G(m), gx, gy, flip });
    };
    const G = (m) => m.grid;
    const tryPlace = (m, first) => {
      const gw = m.grid[0].length, gh = m.grid.length;
      if (gh > rows * 0.7 || gw > cols * 0.6) return false;
      for (let k = 0; k < 70; k++) {
        let gx, gy;
        if (first) { gx = left ? 1 + Math.floor(r() * 3) : cols - gw - 1 - Math.floor(r() * 3); gy = rows - 1 - gh; }
        else if (m.at === 'ground') { gx = Math.floor(r() * (cols - gw)); gy = rows - 1 - gh; }
        else if (m.at === 'top') { gx = Math.floor(r() * (cols - gw)); gy = 1 + Math.floor(r() * 2); }
        else {
          // 小圖案：四邊的帶子裡隨機一點
          const e = Math.floor(r() * 4);
          gx = e === 0 ? 1 + Math.floor(r() * band) : e === 1 ? cols - gw - 1 - Math.floor(r() * band) : Math.floor(r() * (cols - gw));
          gy = e === 2 ? 1 + Math.floor(r() * band) : e === 3 ? rows - gh - 1 - Math.floor(r() * band) : Math.floor(r() * (rows - gh));
        }
        if (!free(gx, gy, gw, gh) || hit(gx, gy, gw, gh) || center(gx, gy, gw, gh) || !inBand(gx, gy, gw, gh)) continue;
        put(m, gx, gy, first ? !left : r() < 0.4);
        return true;
      }
      return false;
    };
    const draw = deck(r, ALL_STITCH);
    // 第一株：比較高的植物
    const tall = ALL_STITCH.filter((m) => m.at === 'ground' && m.grid.length >= 14 && m.grid.length <= rows * 0.7);
    if (tall.length) tryPlace(pick(r, tall), true);
    let tries = 0;
    while (items.length < n && tries++ < n * 4) {
      const m = draw((q) => q.grid.length <= rows * 0.7);
      if (!m) break;
      tryPlace(m, false);
    }
    drawCrossStitch(ctx, W, H, { seed: o.seed, cell, items, avoid: dateRect });
  } else if (kind === 'stipple') {
    // 點描：一大枝植物從照片底邊、靠一側長上來（避開日期那一側），另一角再一小枝；
    // 數量多時：主株旁邊再長幾枝、頂邊兩角垂下小枝、底邊中間偶爾一小株——中間留白。圖案全部用過才重複。
    if (dateRect) { const c = new Path2D(); c.rect(0, 0, W, H); c.rect(...dateRect); ctx.clip(c, 'evenodd'); }
    const left = date ? date.x0 > 0.5 : r() < 0.5, n = Math.max(1, Math.min(9, o.count || 2));
    const draw = deck(r, ALL_STIPPLE);
    const main = draw();
    // vb 是 100×140：size 是高度。主株約 0.95 張照片高（直式照片最多 1.3 個短邊），底部稍微超出照片
    const hMain = Math.min(0.97 * H, 1.3 * S) * sc, size = hMain / S;
    const wMain = hMain * 100 / 140;
    const motifs = [{ def: main, x: left ? (wMain * 0.42) / W : 1 - (wMain * 0.42) / W, y: 1 - (hMain * 0.47) / H, size, flip: !left }];
    const dateLow = date && date.y0 > 0.5, dateTop = date && date.y1 < 0.5;
    const sx = (fromLeft, w) => (fromLeft ? (w * sp) / W : 1 - (w * sp) / W); // 間距：旁邊的小枝離主株遠一點／近一點
    const slots = [];
    // 2：另一個底角（日期在那裡時改靠在主株旁）
    slots.push(dateLow ? { h: 0.5, x: sx(left, wMain * 0.88), rot: (left ? 1 : -1) * 0.12, flip: !left } : { h: 0.5, x: sx(!left, hMain * 0.5 * 0.36), flip: left });
    // 3：主株旁邊一小枝
    if (!dateLow) slots.push({ h: 0.36, x: sx(left, wMain * 0.95), rot: (left ? 1 : -1) * 0.18, flip: !left });
    // 4–5：頂邊兩角垂下來（倒掛）
    const hang = (fromLeft, h) => ({ h, x: sx(fromLeft, hMain * h * 0.3), top: true, rot: Math.PI + (fromLeft ? -1 : 1) * 0.15, flip: fromLeft });
    if (!(dateTop && !left)) slots.push(hang(!left, 0.34));
    if (!(dateTop && left)) slots.push(hang(left, 0.28));
    // 6+：另一側再一枝、底邊靠內的小株、頂邊靠內再一枝
    slots.push({ h: 0.3, x: sx(!left, hMain * 0.5 * 0.36 + hMain * 0.24), rot: (left ? -1 : 1) * 0.1, flip: left });
    slots.push({ h: 0.24, x: sx(left, wMain * 1.25), rot: (left ? 1 : -1) * 0.22, flip: !left });
    slots.push(hang(!left, 0.22), hang(left, 0.2));
    slots.slice(0, n - 1).forEach((sl, i) => {
      const def = draw(), h = hMain * sl.h;
      // 頂邊的小枝：位置換算到頂邊（右側時往內收一點）
      const x = sl.top && i >= 4 ? (sl.x < 0.5 ? sl.x + (hMain * 0.22) / W : sl.x - (hMain * 0.22) / W) : sl.x;
      motifs.push({ def, x, y: sl.top ? (h * 0.45) / H : 1 - (h * 0.45) / H, size: size * sl.h, rot: sl.rot || 0, flip: sl.flip });
    });
    drawStipple(ctx, W, H, { seed: o.seed, motifs });
  } else if (kind === 'printgrid') {
    // 版畫方格：奶油紙上一格一格交錯印——墨色格挖出植物、紙色格印上植物，格與格之間留細紙縫（參考圖 11、13、32）。
    // 第十二版：分布可以選（o.layout：四周／上下／左右／四角／天空／散落），預設四周。
    // 整張照片先切成對齊的格子，依分布把「最靠邊」的格子排在前面，連成一面一面的牆（散落則隔開放）。
    // 方格總面積不超過畫面 30%；碰到相機日期的格子不放。
    const n = Math.max(1, Math.min(16, o.count || 4)), ink = INKS[Math.floor((o.seed || 1) % INKS.length)];
    const layout = ['edge', 'band', 'sides', 'corner', 'top', 'scatter'].includes(o.layout) ? o.layout : 'edge';
    const margin = S * 0.03;
    const tile = S * 0.17 * sc, gap = tile * 0.06 * sp, step = tile + gap;
    const cols = Math.max(1, Math.floor((W - 2 * margin + gap) / step)), rows = Math.max(1, Math.floor((H - 2 * margin + gap) / step));
    const ox = (W - (cols * step - gap)) / 2, oy = (H - (rows * step - gap)) / 2;
    const areaCap = Math.max(1, Math.floor((0.3 * W * H) / (step * step)));
    const hitDate = (x, y) => dateRect && x < dateRect[0] + dateRect[2] + gap && x + tile > dateRect[0] - gap && y < dateRect[1] + dateRect[3] + gap && y + tile > dateRect[1] - gap;
    // 每一格：dist＝離這個分布的邊有幾格（0 最靠邊），along＝沿著邊的順序（同一圈裡連續排）
    const flipX = (o.seed || 1) % 2 === 1, flipY = ((o.seed || 1) >> 1) % 2 === 1;
    const all = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const I = flipX ? cols - 1 - i : i, J = flipY ? rows - 1 - j : j;
      const dl = i, dr = cols - 1 - i, dt = j, db = rows - 1 - j;
      let dist, along;
      if (layout === 'band') { dist = Math.min(dt, db); along = I * 2 + (dt <= db ? 0 : 1); }
      else if (layout === 'sides') { dist = Math.min(dl, dr); along = J * 2 + (dl <= dr ? 0 : 1); }
      else if (layout === 'top') { dist = dt; along = Math.abs(I - (cols - 1) / 2); }
      else if (layout === 'corner') {
        const cd = [[dl, dt], [dr, dt], [dl, db], [dr, db]].map(([a, b]) => Math.max(a, b) + Math.min(a, b) * 0.01);
        const k = cd.indexOf(Math.min(...cd));
        dist = Math.floor(Math.min(...cd)); along = k + (Math.min(...cd) % 1) * 4;
      } else {
        // 四周／散落：沿著外圈繞一圈的位置（從角落開始）
        dist = Math.min(dl, dr, dt, db);
        const per = 2 * (cols + rows);
        along = dt === dist ? I : dr === dist ? cols + J : db === dist ? cols + rows + (cols - I) : per - J;
      }
      all.push({ x: ox + i * step, y: oy + j * step, i, j, dist, along, rnd: r() });
    }
    // 中間主角的橢圓不放
    const center = (c) => { const cx = (c.x + tile / 2) / W - 0.5, cy = (c.y + tile / 2) / H - 0.5; return (cx / 0.26) ** 2 + (cy / 0.24) ** 2 < 1; };
    const maxDepth = layout === 'scatter' ? 99 : 1; // 牆最多兩層深
    const pool = all.filter((c) => c.dist <= maxDepth && !center(c) && !hitDate(c.x, c.y));
    const want = Math.min(n, areaCap);
    const cells = [];
    if (layout === 'scatter') {
      // 散落：隨機挑，彼此至少隔一格（間距大時隔兩格）
      const sepCells = sp >= 1.4 ? 2 : sp >= 0.8 ? 1 : 0;
      pool.sort((a, b) => a.rnd - b.rnd);
      for (const c of pool) {
        if (cells.length >= want) break;
        if (cells.some((q) => Math.max(Math.abs(q.i - c.i), Math.abs(q.j - c.j)) <= sepCells)) continue;
        cells.push(c);
      }
    } else {
      // 牆：先排最外圈，再排第二圈；同一圈照順序連續排（四角：四個角輪流長）
      pool.sort((a, b) => a.dist - b.dist || a.along - b.along);
      cells.push(...pool.slice(0, want));
    }
    cells.forEach((c) => { c.par = (c.i + c.j) % 2; });
    if (cells.length) {
      // 紙：每格外擴一點，連起來變成一整張奶油紙（只畫一次投影）
      const pad = gap * 1.4;
      ctx.save();
      ctx.shadowColor = 'rgba(60,45,30,.26)'; ctx.shadowBlur = S * 0.012; ctx.shadowOffsetY = S * 0.004;
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      cells.forEach((c) => ctx.rect(c.x - pad, c.y - pad, tile + pad * 2, tile + pad * 2));
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      cells.forEach((c) => ctx.rect(c.x - pad, c.y - pad, tile + pad * 2, tile + pad * 2));
      ctx.clip();
      ctx.fillStyle = ctx.createPattern(paperFiber(), 'repeat');
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      const inkDeck = deck(r, ART_PRINTTILE.filter((d) => d.tile === 'ink')), paperDeck = deck(r, ART_PRINTTILE.filter((d) => d.tile === 'paper'));
      cells.forEach((c, i) => {
        const def = (c.par === 0 ? inkDeck : paperDeck)();
        if (!def) return;
        ctx.save();
        ctx.translate(Math.round(c.x), Math.round(c.y));
        ctx.scale(tile / 100, tile / 100);
        drawPrintDef(ctx, def, ink, 1, (o.seed || 1) * 7 + i);
        ctx.restore();
      });
    }
  }
  ctx.restore();
}
