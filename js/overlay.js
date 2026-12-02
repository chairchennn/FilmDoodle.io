// FilmDoodle — 覆蓋整張照片的效果（第六版，風格 B、D）
// 規則：主角留白——只放在照片邊緣；避開相機日期；同一組亂數種子，預覽和匯出一模一樣。

import { drawCrossStitch, drawStipple, drawPrintDef, PAPER } from './print.js';
import { MOTIF_STITCH, MOTIF_STIPPLE, ART_PRINTTILE } from './art/v8.js';
import { MOTIF_STITCH2, MOTIF_STIPPLE2, MAIN_STIPPLE } from './art/v9.js';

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
    const n = Math.max(3, Math.min(20, o.count || 8));
    const occ = new Uint8Array(cols * rows), items = [];
    const band = Math.max(4, Math.round(Math.min(cols, rows) * 0.24));
    const hit = (gx, gy, gw, gh) => dateRect && (gx + gw) * cell > dateRect[0] && gx * cell < dateRect[0] + dateRect[2] && (gy + gh) * cell > dateRect[1] && gy * cell < dateRect[1] + dateRect[3];
    const PAD = sp < 0.8 ? 0 : sp < 1.4 ? 1 : 2; // 圖案之間空幾格（間距）
    const free = (gx, gy, gw, gh, pad = PAD) => {
      if (gx < 0 || gy < 0 || gx + gw > cols || gy + gh > rows) return false;
      for (let j = Math.max(0, gy - pad); j < Math.min(rows, gy + gh + pad); j++) for (let i = Math.max(0, gx - pad); i < Math.min(cols, gx + gw + pad); i++) if (occ[j * cols + i]) return false;
      return true;
    };
    const center = (gx, gy, gw, gh) => { const cx = (gx + gw / 2) / cols - 0.5, cy = (gy + gh / 2) / rows - 0.5; return (cx / 0.34) ** 2 + (cy / 0.32) ** 2 < 1; };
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
    // 點描（第十三版）：主株從底邊、靠外側長上來（橫照片 0.55–0.65 高；直照片 ≤0.5 高、≤0.75 短邊），
    // 花頭不進中間主角的橢圓；其他：另一個底角一小枝、主株旁一小枝、頂邊垂下來的植物（紫藤、常春藤，不是倒過來的花）。
    // 小枝是主株的 0.25–0.4 倍。數量 1–6。
    if (dateRect) { const c = new Path2D(); c.rect(0, 0, W, H); c.rect(...dateRect); ctx.clip(c, 'evenodd'); }
    const n = Math.max(1, Math.min(6, o.count || 3));
    const left = date ? date.x0 > 0.5 : r() < 0.5;
    const grow = ALL_STIPPLE.filter((m) => !m.hang), hangs = ALL_STIPPLE.filter((m) => m.hang);
    const draw = deck(r, grow), drawHang = deck(r, hangs);
    const portrait = H > W * 1.05;
    let hMain = (portrait ? Math.min(0.5 * H, 0.75 * S) : H * (0.55 + r() * 0.1)) * sc;
    const sizeOf = (h) => h / S; // vb 是 100×140：size 是高度
    const xIn = (fromLeft, w, maxFrac) => { const f = Math.min(maxFrac, (w * 0.42 * sp) / W); return fromLeft ? f : 1 - f; };
    // 花頭（accent 部分）的中心，換算到照片 0–1 座標，檢查有沒有進中間的橢圓
    const headsIn = (def, x, y, size, rot = 0, flip = false) => {
      const k = (size * S) / 140, c = Math.cos(rot), sn = Math.sin(rot), fl = flip ? -1 : 1;
      const toP = (px, py) => { const lx2 = (px - 50) * k * fl, ly = (py - 70) * k; return [(x * W + lx2 * c - ly * sn) / W, (y * H + lx2 * sn + ly * c) / H]; };
      const inE = ([X, Y]) => ((X - 0.5) / 0.3) ** 2 + ((Y - 0.5) / 0.28) ** 2 < 1;
      // 大花頭：花心往主角那一側 0.4 個半徑以內不能進橢圓（花瓣尖可以稍微伸進去）
      if ((def.heads || []).some((h) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inE(toP(h.cx + dx * h.R * 0.4, h.cy + dy * h.R * 0.4))))) return true;
      return def.parts.filter((p) => p.accent === true).some((p) => {
        const nums = (p.d.match(/-?\d+\.?\d*/g) || []).map(Number);
        for (let i = 0; i + 1 < nums.length; i += 2) {
          const lx2 = (nums[i] - 50) * k * fl, ly = (nums[i + 1] - 70) * k, X = (x * W + lx2 * c - ly * sn) / W, Y = (y * H + lx2 * sn + ly * c) / H;
          if (((X - 0.5) / 0.3) ** 2 + ((Y - 0.5) / 0.28) ** 2 < 1) return true;
        }
        return false;
      });
    };
    const motifs = [];
    // 主株一定要有花頭（只有葉子的放在小枝）
    // 審查後：主株是一朵大花頭（art/v9.js 的 MAIN_STIPPLE），花頭直徑約植物高度 1/3（≥ 0.18 短邊）
    const main = MAIN_STIPPLE[Math.floor(r() * MAIN_STIPPLE.length)];
    let size = sizeOf(hMain), wMain = hMain * 100 / 140, mx = xIn(left, wMain, 0.18), my = 1 - (hMain * 0.47) / H;
    // 花頭直徑至少 0.18 短邊：縮到 0.53 短邊就不再縮
    for (let t = 0; t < 5 && hMain * 0.88 >= 0.53 * S && headsIn(main, mx, my, size, 0, !left); t++) { hMain *= 0.88; size = sizeOf(hMain); wMain = hMain * 100 / 140; mx = xIn(left, wMain, 0.18); my = 1 - (hMain * 0.47) / H; }
    motifs.push({ def: main, x: mx, y: my, size, flip: !left });
    const dateLow = date && date.y0 > 0.5, dateTop = date && date.y1 < 0.5;
    const slots = [];
    // 2：另一個底角的小枝（日期在那裡就靠到主株旁）
    slots.push(dateLow ? { h: 0.38, side: left, near: true } : { h: 0.4, side: !left });
    // 3：頂邊垂下來（主株那一側的對角）
    if (!(dateTop && left)) slots.push({ h: 0.42, side: !left, hang: true });
    // 4：主株旁邊一小枝
    if (!dateLow) slots.push({ h: 0.3, side: left, near: true });
    // 5：頂邊另一角垂下來
    if (!(dateTop && !left)) slots.push({ h: 0.34, side: left, hang: true });
    // 6：另一側底邊靠內一小枝
    slots.push({ h: 0.26, side: !left, inner: true });
    slots.slice(0, n - 1).forEach((sl) => {
      const def = sl.hang ? drawHang() : draw();
      if (!def) return;
      const h = hMain * sl.h, w = h * 100 / 140;
      let x = xIn(sl.side, w, 0.2);
      if (sl.near) x = sl.side ? (wMain * 0.75 * sp + w * 0.35) / W : 1 - (wMain * 0.75 * sp + w * 0.35) / W;
      if (sl.inner) x = sl.side ? (w * 1.3 * sp) / W : 1 - (w * 1.3 * sp) / W;
      const y = sl.hang ? (h * 0.5) / H : 1 - (h * 0.47) / H;
      motifs.push({ def, x, y, size: sizeOf(h), rot: sl.hang ? 0 : (sl.side ? 1 : -1) * 0.08, flip: sl.hang ? !sl.side : !sl.side });
    });
    drawStipple(ctx, W, H, { seed: o.seed, motifs });
  } else if (kind === 'printgrid') {
    // 版畫方格：奶油紙上一格一格交錯印——墨色格挖出植物、紙色格印上植物，格與格之間留細紙縫（參考圖 11、13、32）。
    // 第十二版：分布可以選（o.layout：四周／上下／左右／四角／天空／散落），預設四周。
    // 整張照片先切成對齊的格子，依分布把「最靠邊」的格子排在前面，連成一面一面的牆（散落則隔開放）。
    // 方格總面積不超過畫面 30%；碰到相機日期的格子不放。
    const n = Math.max(1, Math.min(9, o.count || 6)), ink = INKS[Math.floor((o.seed || 1) % INKS.length)];
    const layout = ['edge', 'band', 'sides', 'corner', 'top', 'scatter'].includes(o.layout) ? o.layout : 'edge';
    const margin = S * 0.03;
    const tile = S * (H > W * 1.05 ? 0.15 : 0.17) * sc, gap = tile * 0.06 * sp, step = tile + gap;
    const cols = Math.max(1, Math.floor((W - 2 * margin + gap) / step)), rows = Math.max(1, Math.floor((H - 2 * margin + gap) / step));
    const ox = (W - (cols * step - gap)) / 2, oy = (H - (rows * step - gap)) / 2;
    const areaCap = Math.max(1, Math.floor((0.22 * W * H) / (step * step))); // 面積上限 22%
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
        // 直照片的「四周」：先排上下兩條短邊，不排成 L 形的牆
        if (H > W * 1.05 && layout === 'edge') along = (dt === dist || db === dist ? 0 : 1000) + (dt <= db ? I : cols + I) + (dl <= dr ? 0 : 0.5) * (dt === dist || db === dist ? 0 : 1) + (dt === dist || db === dist ? 0 : J);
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
