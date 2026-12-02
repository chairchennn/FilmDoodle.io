// FilmDoodle — 色紙（v13）：一整張有顏色的紙，使用者剪成任何形狀貼在照片上。
// 美術規格（美術總監 v13，參考圖 11、13、14、24、32）：
//   平塗＋±3% 大塊明暗不均（褪色）＋3–5% 細纖維顆粒，偶爾一條長纖維；材質依「照片實際尺寸」固定，不跟剪下的大小縮放。
//   剪刀邊：直線段為主，每 30–60px 一個 1–3° 小轉折；約 40% 的邊露出 0.5–1px 白色紙芯。手撕邊：2–5px 白色纖維毛邊。
//   投影往下 1–2px、blur 3–4px、alpha 0.18–0.25；可選一角微翹（投影加長、帶一點背面白）。
//   （上面的 px 都是「照片短邊 1000px」時的大小，實際照 unit 等比換算。）
//
// 座標約定（和 drawTape 一樣）：
//   drawPaper(ctx, pts, w, h, opts) 以目前 ctx 的 (0,0) 為中心、在 w×h 的框裡畫。
//   pts：正規化的封閉多邊形 [[x,y]…]，x、y 在 0–1（cutout.js 的 CUT_SHAPES、或剪下的 ctrl 點換算成框內 0–1）；
//        點 (x,y) 畫在 ((x-0.5)·w, (y-0.5)·h)。不用重複第一點。曲線請先取樣成足夠多的點（圓約 48 點）。
//   opts.unit：照片短邊在 ctx 單位裡的長度（例如照片座標畫就是 min(photoW, photoH)）。紋理、剪口、陰影大小都照它算，
//        所以預覽和匯出（不同解析度）看起來一樣，剪大剪小紋理也不會跟著縮放。沒給就用 max(w,h)×4 估。
//   畫出來的範圍會比框多一點（陰影、毛邊），約 unit 的 1%。
import { rng } from './film.js';
import { drawTapePattern } from './tape.js';

const { PI, sin, cos, abs, min, max, hypot, floor, round, ceil, pow, sqrt, atan2 } = Math;
const clamp = (v, a, b) => max(a, min(b, v));

// ---------- 24 色（褪色顏料，基本色齊全） ----------
export const PAPER_COLORS = [
  ['ivory', '象牙白', '#F6F1E4'], ['cream', '奶油黃', '#E9D79A'], ['crayon', '蠟筆黃', '#E8C04E'], ['apricot', '杏橘', '#F0B07A'],
  ['orange', '橘', '#DE8540'], ['vermilion', '朱紅', '#C9503E'], ['terra', '赤陶', '#CB8875'], ['sakura', '櫻粉', '#EDB7C0'],
  ['rose', '玫瑰粉', '#D46F8C'], ['lilac', '灰紫', '#A99BC5'], ['grape', '葡萄紫', '#74598F'], ['powder', '粉藍', '#9CB9D0'],
  ['mist', '霧藍', '#6F8FB5'], ['cobalt', '鈷藍', '#3D5FA3'], ['navy', '藏青', '#2E3B58'], ['mint', '薄荷', '#A8D2BF'],
  ['lime', '萊姆綠', '#B4C85A'], ['sage', '鼠尾草綠', '#A6B58A'], ['grass', '草綠', '#6F9A58'], ['forest', '墨綠', '#3E5B45'],
  ['camel', '駝色', '#C9A275'], ['choc', '巧克力', '#655047'], ['silver', '淺灰', '#B9B4A8'], ['ink', '墨黑', '#2B2622'],
].map(([id, name, hex]) => ({ id, name, hex }));
export const paperColorOf = (v) => PAPER_COLORS.find((c) => c.id === v || c.hex.toLowerCase() === String(v).toLowerCase()) || PAPER_COLORS[1];

// ---------- 紙材 ----------
// 包裝紙用膠帶的花紋庫：opts.pattern（TAPE_PATTERNS 的 id）、opts.color2（花紋色）、opts.patScale
export const PAPER_MATERIALS = [['matte', '色紙'], ['kraft', '牛皮紙'], ['tracing', '描圖紙'], ['corrugated', '瓦楞紙'], ['wrap', '包裝紙'], ['print', '版畫色紙']];
export const PAPER_MATERIAL_DEFAULT_COLOR = { kraft: '#C9A275', corrugated: '#C9A275', tracing: '#F6F1E4' };
export const PAPER_EDGES = [['scissor', '剪刀邊'], ['torn', '手撕邊']];

// ---------- 顏色小工具 ----------
const hexRgb = (hex) => { let h = String(hex || '#E9D79A').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const v = parseInt(h, 16) || 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const toHex = (a) => '#' + a.map((x) => clamp(round(x), 0, 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return toHex(A.map((x, i) => x + (B[i] - x) * t)); };
const lum = (c) => { const [r, g, b] = hexRgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, ceil(w)); c.height = max(1, ceil(h)); return c; };

// ---------- 快取的雜訊貼圖（和顏色無關） ----------
function lattice(seed, G) {
  const r = rng(seed), a = new Float32Array(G * G);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return (x, y) => {
    const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % G) + G) % G, y0 = ((yi % G) + G) % G, x1 = (x0 + 1) % G, y1 = (y0 + 1) % G;
    const a0 = a[y0 * G + x0] + (a[y0 * G + x1] - a[y0 * G + x0]) * sx, a1 = a[y1 * G + x0] + (a[y1 * G + x1] - a[y1 * G + x0]) * sx;
    return a0 + (a1 - a0) * sy;
  };
}
const texCache = new Map();
// grain：一像素一顆的細顆粒（±）；mottle：大塊的深淺（±，可重複）；fiber：短纖維
function tex(name) {
  if (texCache.has(name)) return texCache.get(name);
  const S = name === 'mottle' ? 128 : 192, c = newCanvas(S, S), g = c.getContext('2d'), r = rng(name.length * 131 + 7);
  const id = g.createImageData(S, S), px = id.data;
  const put = (x, y, v) => { const i = (y * S + x) * 4, light = v > 0; px[i] = light ? 255 : 40; px[i + 1] = light ? 252 : 30; px[i + 2] = light ? 244 : 20; px[i + 3] = clamp(round(abs(v) * 255), 0, 255); };
  if (name === 'grain') for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) put(x, y, (r() - 0.5) * 0.09 + (r() < 0.012 ? -0.12 : 0));
  else if (name === 'mottle') {
    const L4 = lattice(11, 4), L8 = lattice(12, 8);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) put(x, y, (L4((x / S) * 4, (y / S) * 4) * 0.7 + L8((x / S) * 8, (y / S) * 8) * 0.3 - 0.5) * 0.12);
  }
  if (name !== 'fiber') g.putImageData(id, 0, 0);
  if (name === 'fiber') { // 一張只有幾根纖維的透明圖（淺的多、深的少）
    for (let i = 0; i < 46; i++) {
      const light = r() < 0.7, x = r() * S, y = r() * S, L = 3 + r() * 6, a = r() * PI * 2;
      g.strokeStyle = light ? `rgba(255,252,242,${0.18 + r() * 0.2})` : `rgba(50,35,20,${0.08 + r() * 0.1})`; g.lineWidth = 0.6 + r() * 0.5;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + cos(a) * L * 0.5 + (r() - 0.5) * 2, y + oy + sin(a) * L * 0.5 + (r() - 0.5) * 2, x + ox + cos(a + 0.3) * L, y + oy + sin(a + 0.3) * L); g.stroke(); }
    }
  }
  texCache.set(name, c);
  return c;
}
// 鋪貼圖：s＝貼圖一個像素等於畫布幾像素
function overlay(t, name, W, H, s, alpha, op = 'source-atop') {
  const p = t.createPattern(tex(name), 'repeat');
  if (p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix().scale(s));
  t.save(); t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = op; t.globalAlpha = alpha; t.fillStyle = p; t.fillRect(0, 0, W, H); t.restore();
}

// ---------- 剪下的邊 ----------
// 回傳畫布座標的外框點（已經是剪刀邊或手撕邊），unitPx＝照片短邊在畫布上的像素數
function cutEdge(poly, edge, unitPx, r) {
  const u = unitPx / 1000, out = [];
  // 先把每個轉角標出來（轉角保留，曲線上的點只當作路線）
  const N = poly.length, corner = poly.map((p, i) => {
    const a = poly[(i - 1 + N) % N], b = poly[(i + 1) % N];
    const t1 = atan2(p[1] - a[1], p[0] - a[0]), t2 = atan2(b[1] - p[1], b[0] - p[0]);
    let d = abs(t2 - t1); if (d > PI) d = 2 * PI - d;
    return d > 0.3; // 約 17° 以上算轉角（保留）
  });
  // 沿著外框走，每 step 取一點
  const walk = (step, fn) => {
    let carry = 0;
    for (let i = 0; i < N; i++) {
      const a = poly[i], b = poly[(i + 1) % N], L = hypot(b[0] - a[0], b[1] - a[1]);
      if (corner[i] || i === 0) { fn(a[0], a[1], b[0] - a[0], b[1] - a[1], L, true); carry = 0; }
      let s = step() - carry;
      while (s < L) { fn(a[0] + ((b[0] - a[0]) * s) / L, a[1] + ((b[1] - a[1]) * s) / L, b[0] - a[0], b[1] - a[1], L, false); s += step(); }
      carry = L - (s - step());
      if (carry < 0) carry = 0;
    }
  };
  if (edge === 'torn') {
    let w = 0;
    walk(() => u * (2.2 + r() * 1.6), (x, y, dx, dy, L) => {
      w = w * 0.7 + (r() - 0.5) * u * 2.2;
      const nx = dy / (L || 1), ny = -dx / (L || 1), o = w + (r() - 0.5) * u * 1.6;
      out.push([x + nx * o, y + ny * o]);
    });
  } else {
    // 剪刀：30–60px 一段，每段的點往法線方向偏一點（1–3° 的小轉折）
    // 小片的時候段數要夠，形狀才不會走樣：一段最長約周長的 1/28
    let per = 0; for (let i = 0; i < N; i++) per += hypot(poly[(i + 1) % N][0] - poly[i][0], poly[(i + 1) % N][1] - poly[i][1]);
    const segMax = per / 28;
    walk(() => min(u * (30 + r() * 30), segMax * (0.75 + r() * 0.5)), (x, y, dx, dy, L, isCorner) => {
      if (isCorner) { out.push([x, y]); return; }
      const nx = dy / (L || 1), ny = -dx / (L || 1), o = (r() < 0.5 ? -1 : 1) * min(u * 45, segMax) * Math.tan(((1 + r() * 2) * PI) / 180) * 0.5;
      out.push([x + nx * o, y + ny * o]);
    });
  }
  return out.length > 2 ? out : poly;
}
const pathOf = (t, pts) => { t.beginPath(); pts.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); t.closePath(); };

// ---------- 畫一張 ----------
function render(pts, w, h, o, k) {
  const r = rng(((o.seed ?? 1) | 0) * 7 + 5), mat = PAPER_MATERIALS.some(([id]) => id === o.material) ? o.material : 'matte';
  const unitPx = (o.unit > 0 ? o.unit : max(w, h) * 4) * k, u = unitPx / 1000; // u：照片短邊 1000px 時的 1px
  const mg = max(u * 22, 5), Wp = w * k, Hp = h * k, CW = ceil(Wp + mg * 2), CH = ceil(Hp + mg * 2);
  let color = o.color || PAPER_COLORS[1].hex;
  if (mat === 'tracing') color = mix(color, '#ffffff', 0.55);
  const poly = pts.map(([x, y]) => [mg + x * Wp, mg + y * Hp]);
  const edge = o.edge === 'torn' ? 'torn' : 'scissor';
  const O = cutEdge(poly, edge, unitPx, r);
  // 1. 紙面（離屏）
  const P = newCanvas(CW, CH), t = P.getContext('2d');
  pathOf(t, O); t.fillStyle = color; t.fill();
  t.globalCompositeOperation = 'source-atop';
  if (mat === 'wrap') { // 包裝紙：膠帶花紋庫鋪滿，花紋大小以「照片短邊 7%」當膠帶高
    t.save(); pathOf(t, O); t.clip(); t.globalCompositeOperation = 'source-atop';
    drawTapePattern(t, o.pattern || 'tp_dots', 0, 0, CW, CH, { color, color2: o.color2, unit: unitPx * 0.07, patScale: o.patScale || 1, k: 1, seed: o.seed || 1 });
    t.restore(); t.globalCompositeOperation = 'source-atop';
  }
  const ts = max(1, u * 0.9); // 細顆粒：至少一個畫布像素
  overlay(t, 'mottle', CW, CH, (unitPx * 0.25) / 128, mat === 'kraft' ? 0.9 : mat === 'print' ? 1 : 0.5); // ±3% 大塊不均（版畫、牛皮紙多一點）
  overlay(t, 'grain', CW, CH, ts, mat === 'tracing' ? 0.4 : mat === 'kraft' ? 1 : 0.7);
  overlay(t, 'fiber', CW, CH, max(1, u * 1.1), mat === 'kraft' ? 1 : mat === 'tracing' ? 0.5 : 0.55);
  if (mat === 'kraft') { // 牛皮紙：明顯的深色纖維
    t.lineWidth = max(0.6, u * 0.7); t.beginPath();
    for (let i = 0; i < (CW * CH) / (u * u * 900); i++) { const x = r() * CW, y = r() * CH, L = u * (3 + r() * 8), a = r() * PI * 2; t.moveTo(x, y); t.lineTo(x + cos(a) * L, y + sin(a) * L); }
    t.strokeStyle = 'rgba(70,45,25,.16)'; t.stroke();
  } else if (mat === 'corrugated') { // 瓦楞紙：表面淡淡的條紋凹凸
    const sp = max(3, u * 9);
    for (let y = -sp; y < CH + sp; y += sp) {
      const g = t.createLinearGradient(0, y, 0, y + sp);
      g.addColorStop(0, 'rgba(40,28,15,.07)'); g.addColorStop(0.45, 'rgba(255,250,235,.08)'); g.addColorStop(1, 'rgba(40,28,15,.07)');
      t.fillStyle = g; t.fillRect(0, y, CW, sp);
    }
  } else if (mat === 'print') { // 版畫色紙：印壓不均的拖痕＋偶爾漏印（露出紙色）
    t.lineCap = 'round';
    for (let i = 0; i < (CW * CH) / (unitPx * unitPx) * 60; i++) {
      const x = r() * CW, y = r() * CH, L = u * (20 + r() * 60);
      t.strokeStyle = r() < 0.5 ? 'rgba(255,250,235,.06)' : 'rgba(30,20,10,.05)'; t.lineWidth = u * (3 + r() * 8);
      t.beginPath(); t.moveTo(x, y); t.lineTo(x + L * 0.94, y - L * 0.34); t.stroke();
    }
    t.fillStyle = '#F4EEDF';
    for (let i = 0; i < (CW * CH) / (u * u * 260); i++) { t.globalAlpha = 0.4 + r() * 0.5; const s2 = u * (0.8 + r() * 1.8); t.fillRect(r() * CW, r() * CH, s2 * (1 + r()), s2); }
    t.globalAlpha = 1;
  }
  // 2. 邊：剪刀邊約 40% 露出白色紙芯；手撕邊一圈白色纖維毛邊
  const core = mat === 'kraft' || mat === 'corrugated' ? '#e9dcc4' : mat === 'print' ? '#F4EEDF' : '#fffdf6';
  if (edge === 'scissor' && mat !== 'tracing') {
    t.globalCompositeOperation = 'source-atop'; t.strokeStyle = core; t.lineCap = 'round';
    for (let i = 0; i < O.length; i++) {
      if (r() > 0.4) continue;
      const a = O[i], b = O[(i + 1) % O.length];
      t.lineWidth = max(0.8, u * (1 + r()) * 1.6); t.globalAlpha = 0.65 + r() * 0.3;
      t.beginPath(); t.moveTo(a[0], a[1]); t.lineTo(b[0], b[1]); t.stroke();
    }
    t.globalAlpha = 1;
  }
  if (mat === 'corrugated') { // 剪口露出波浪芯：沿邊一圈牛皮色的短波
    t.globalCompositeOperation = 'source-atop'; t.strokeStyle = 'rgba(176,138,90,.85)'; t.lineWidth = max(1, u * 2.4); t.setLineDash([max(1.5, u * 3), max(1.5, u * 3)]);
    pathOf(t, O); t.stroke(); t.setLineDash([]);
  }
  // 3. 一角微翹（背面白一點）
  let lift = null;
  if (o.curl) {
    const xs = O.map((p) => p[0]), ys = O.map((p) => p[1]);
    const bx0 = min(...xs), bx1 = max(...xs), by0 = min(...ys), by1 = max(...ys);
    const ci = typeof o.curl === 'number' ? ((o.curl | 0) % 4 + 4) % 4 : floor(r() * 4), cc = [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]][ci];
    let best = O[0]; for (const p of O) if (hypot(p[0] - cc[0], p[1] - cc[1]) < hypot(best[0] - cc[0], best[1] - cc[1])) best = p;
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, d = min(u * 40, hypot(best[0] - cx, best[1] - cy) * 0.35);
    const ux = (best[0] - cx) / (hypot(best[0] - cx, best[1] - cy) || 1), uy = (best[1] - cy) / (hypot(best[0] - cx, best[1] - cy) || 1);
    lift = { x: best[0], y: best[1], ux, uy, d };
    const g = t.createLinearGradient(best[0] - ux * d, best[1] - uy * d, best[0], best[1]);
    g.addColorStop(0, 'rgba(255,253,246,0)'); g.addColorStop(0.55, 'rgba(255,253,246,.12)'); g.addColorStop(1, 'rgba(255,253,246,.5)');
    t.globalCompositeOperation = 'source-atop'; t.fillStyle = g; t.fillRect(0, 0, CW, CH);
    t.strokeStyle = 'rgba(40,28,18,.12)'; t.lineWidth = max(0.8, u); // 翹起來的折線
    t.beginPath(); t.moveTo(best[0] - ux * d - uy * d, best[1] - uy * d + ux * d); t.lineTo(best[0] - ux * d + uy * d, best[1] - uy * d - ux * d); t.stroke();
  }
  t.globalCompositeOperation = 'source-over';
  if (edge === 'torn') { // 手撕：白色纖維羽化毛邊（畫在紙外緣）
    t.globalCompositeOperation = 'destination-over';
    t.strokeStyle = core; t.lineJoin = 'round'; t.lineWidth = max(1.5, u * 4.5); t.globalAlpha = 0.9; pathOf(t, O); t.stroke();
    t.globalCompositeOperation = 'source-over'; t.globalAlpha = 0.75; t.lineWidth = max(0.5, u * 0.5); t.beginPath();
    const cx0 = O.reduce((s2, p) => s2 + p[0], 0) / O.length, cy0 = O.reduce((s2, p) => s2 + p[1], 0) / O.length;
    for (const [x, y] of O) {
      if (r() > 0.55) continue;
      const dx = x - cx0, dy = y - cy0, L = hypot(dx, dy) || 1, l = u * (2 + r() * 3), a = (r() - 0.5) * 1.4;
      const ex = dx / L, ey = dy / L, fx = ex * cos(a) - ey * sin(a), fy = ey * cos(a) + ex * sin(a);
      t.moveTo(x, y); t.quadraticCurveTo(x + fx * l * 0.5 + (r() - 0.5) * u, y + fy * l * 0.5, x + fx * l, y + fy * l);
    }
    t.stroke(); t.globalAlpha = 1;
  }
  // 4. 合成：投影（往下 1–2px、blur 3–4px）；翹起的角投影加長
  const out = newCanvas(CW, CH), g = out.getContext('2d');
  const sa = mat === 'tracing' ? 0.09 : 0.18 + (((o.seed | 0) % 5 + 5) % 5) * 0.014;
  if (lift) {
    g.save(); g.filter = 'none';
    const sx = lift.x - lift.ux * lift.d * 0.3 + u * 2, sy = lift.y - lift.uy * lift.d * 0.3 + u * 4, rad = min(lift.d * 0.8, u * 18);
    const rg = g.createRadialGradient(sx, sy, 0, sx, sy, rad);
    rg.addColorStop(0, 'rgba(40,30,20,.2)'); rg.addColorStop(1, 'rgba(40,30,20,0)');
    g.fillStyle = rg; g.fillRect(0, 0, CW, CH); g.restore();
  }
  g.shadowColor = `rgba(40,30,20,${sa.toFixed(3)})`; g.shadowBlur = max(1.5, u * 3.5); g.shadowOffsetY = max(0.8, u * 1.5); g.shadowOffsetX = u * 0.3;
  g.globalAlpha = mat === 'tracing' ? 0.6 : 1; // 描圖紙：半透明霧白
  g.drawImage(P, 0, 0);
  P.width = 0;
  return { c: out, W: CW / k, H: CH / k, mg: mg / k };
}

// ---------- 對外 ----------
const cache = new Map();
const hashPts = (pts) => { let hsh = 2166136261; for (const [x, y] of pts) { hsh = Math.imul(hsh ^ round(x * 4096), 16777619); hsh = Math.imul(hsh ^ round(y * 4096), 16777619); } return (hsh >>> 0).toString(36) + ':' + pts.length; };
// drawPaper(ctx, pts, w, h, { color, material, seed, edge, curl, unit, pattern, color2, patScale })
//   color：hex（PAPER_COLORS 的 hex）；material：PAPER_MATERIALS 的 id；edge：'scissor'（預設）｜'torn'
//   curl：false／true（隨機一角）／0–3（左上、右上、右下、左下）；unit：見檔頭說明
export function drawPaper(ctx, pts, w, h, o = {}) {
  if (!(w > 0 && h > 0) || !pts || pts.length < 3) return;
  const m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0 };
  let k = hypot(m.a, m.b) || 1;
  k = pow(2, ceil(Math.log2(k) * 4 - 1e-6) / 4); // 2^(1/4) 一階，只縮小不放大
  k = min(k, 2600 / w, 2600 / h);
  const key = [hashPts(pts), w.toFixed(1), h.toFixed(1), k.toFixed(3), o.color, o.material, o.seed, o.edge, o.curl, o.unit && o.unit.toFixed(1), o.pattern, o.color2, o.patScale].join('|');
  let R = cache.get(key);
  if (R) { cache.delete(key); cache.set(key, R); } else {
    R = render(pts, w, h, o, k);
    cache.set(key, R);
    let tot = 0; for (const v of cache.values()) tot += v.c.width * v.c.height;
    while ((cache.size > 60 || tot > 1.6e7) && cache.size > 1) { const k0 = cache.keys().next().value, v = cache.get(k0); tot -= v.c.width * v.c.height; v.c.width = 0; cache.delete(k0); }
  }
  ctx.drawImage(R.c, -w / 2 - R.mg, -h / 2 - R.mg, R.W, R.H);
}
// 剪下後實際的外框（box 內 0–1 座標、已經套剪刀邊）——要做點選判斷時可以用；和畫出來的一樣（同 seed、unit）
export function paperOutline(pts, w, h, o = {}) {
  const k = 1, unitPx = (o.unit > 0 ? o.unit : max(w, h) * 4), r = rng(((o.seed ?? 1) | 0) * 7 + 5);
  const O = cutEdge(pts.map(([x, y]) => [x * w, y * h]), o.edge === 'torn' ? 'torn' : 'scissor', unitPx * k, r);
  return O.map(([x, y]) => [x / w, y / h]);
}
// 色紙的預設：顏色奶油黃、紙材色紙、剪刀邊
export const PAPER_DEFAULT = { color: '#E9D79A', material: 'matte', edge: 'scissor' };
