// FilmDoodle — 剪下（像真的用剪刀把照片沿著主體剪下來）
// 手指描的一圈 → 平滑 → 往外留白紙邊 → 白邊的外緣是剪刀剪的「短直線＋折角」。
// 形狀用照片的 0~1 座標存，預覽和匯出用同一組點，所以一模一樣。

const rng = (seed) => { let s = (seed * 2654435761) >>> 0 || 7; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; };

export const MARGINS = [['none', '無'], ['thin', '細'], ['wide', '寬']];
const MARGIN_K = { none: 0, thin: 0.018, wide: 0.04 }; // 白邊寬度（照片短邊的比例）

// 多邊形面積（正負表示方向）
export function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}

// 手描的點 → 閉合、平滑（Chaikin 兩次）、平均間距重新取點
export function smoothLoop(raw, step = 0.012) {
  let pts = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 0.002);
  if (pts.length < 6) return null;
  for (let it = 0; it < 2; it++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      out.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
    }
    pts = out;
  }
  // 重新取點
  let per = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const n = Math.max(24, Math.min(240, Math.round(per / step)));
  const res = [];
  let seg = 0, acc = 0, d = per / n;
  for (let k = 0, target = 0; k < n; k++, target += d) {
    while (seg < pts.length) {
      const a = pts[seg], b = pts[(seg + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + l >= target) { const t = l ? (target - acc) / l : 0; res.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); break; }
      acc += l; seg++;
    }
  }
  if (polyArea(res) < 0) res.reverse(); // 統一方向（螢幕座標順時針）
  return res;
}

// 往外推 dist（照片像素座標），再做成剪刀剪的邊：每隔一段一刀直線，刀與刀之間有小折角、寬窄不一
function offsetPoly(pts, dist) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[(i - 1 + n) % n], q = pts[(i + 1) % n];
    let nx = q[1] - p[1], ny = -(q[0] - p[0]);
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    out.push([pts[i][0] + nx * dist, pts[i][1] + ny * dist]);
  }
  return out;
}
function scissorEdge(pts, cutLen, wobble, seed) {
  const r = rng(seed), out = [];
  let acc = cutLen * r();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc >= cutLen * (0.6 + r() * 0.8)) { acc = 0; out.push([a[0] + (r() - 0.5) * wobble, a[1] + (r() - 0.5) * wobble]); }
  }
  return out.length >= 8 ? out : pts;
}

// 依照片大小（w×h 像素）算出兩條路徑：照片的剪形 inner、白紙邊外緣 outer
export function cutPaths(cut, w, h) {
  const S = Math.min(w, h);
  const inner = cut.pts.map(([x, y]) => [x * w, y * h]);
  const m = (MARGIN_K[cut.margin] ?? 0) * S;
  const base = m ? offsetPoly(inner, m * (0.8 + rng(cut.seed + 3)() * 0.4)) : inner;
  const outer = scissorEdge(base, S * 0.035, S * (m ? 0.006 : 0.004), cut.seed || 1);
  return { inner: m ? inner : outer, outer, margin: m };
}
const toPath = (pts) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };

// 把剪好的照片畫在 (x, y)：白紙邊＋紙的影子＋照片
// 剪下的那一塊在紙上的位置：dx, dy（照片寬高的比例）、s 縮放（以剪形中心為準）
export function cutCenter(cut) {
  let cx = 0, cy = 0;
  for (const [x, y] of cut.pts) { cx += x; cy += y; }
  return [cx / cut.pts.length, cy / cut.pts.length];
}
export function drawCutPhoto(ctx, photo, x, y, w, h, cut) {
  const { inner, outer, margin } = cutPaths(cut, w, h), S = Math.min(w, h);
  ctx.save();
  ctx.translate(x, y);
  if (cut.dx || cut.dy || (cut.s && cut.s !== 1)) {
    const [cx, cy] = cutCenter(cut), k = cut.s || 1;
    ctx.translate((cx + (cut.dx || 0)) * w, (cy + (cut.dy || 0)) * h);
    ctx.scale(k, k);
    ctx.translate(-cx * w, -cy * h);
  }
  const op = toPath(outer);
  ctx.shadowColor = 'rgba(60,40,30,.28)';
  ctx.shadowBlur = S * 0.02;
  ctx.shadowOffsetY = S * 0.007;
  ctx.fillStyle = margin ? '#fffdf6' : '#000';
  ctx.fill(op);
  ctx.shadowColor = 'transparent';
  ctx.save();
  ctx.clip(toPath(inner));
  ctx.drawImage(photo, 0, 0, w, h);
  ctx.restore();
  ctx.restore();
}

// 做成貼圖：只留剪下來的部分（含白邊），四周透明
export function makeCutSticker(photo, cut, maxSide = 1200) {
  const w = photo.width, h = photo.height, { outer } = cutPaths(cut, w, h);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of outer) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = Math.min(w, h) * 0.03;
  x0 = Math.max(-pad, x0 - pad); y0 = Math.max(-pad, y0 - pad);
  const bw = x1 + pad - x0, bh = y1 + pad - y0, k = Math.min(1, maxSide / Math.max(bw, bh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bw * k)); c.height = Math.max(1, Math.round(bh * k));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(k, k);
  drawCutPhoto(ctx, photo, -x0, -y0, w, h, cut);
  c.cutBox = Math.max(bw, bh) / Math.max(w, h); // 剪下的外框長邊／原圖長邊（再剪時用來保持內容大小）
  return c;
}

// 預覽用：把形狀外面壓暗，畫出白邊
export function drawCutPreview(ctx, w, h, cut) {
  const { inner, outer, margin } = cutPaths(cut, w, h);
  ctx.save();
  const dim = new Path2D();
  dim.rect(0, 0, w, h);
  dim.addPath(toPath(outer));
  ctx.fillStyle = 'rgba(40,30,25,.55)';
  ctx.fill(dim, 'evenodd');
  if (margin) {
    const ring = toPath(outer);
    ring.addPath(toPath(inner));
    ctx.fillStyle = '#fffdf6';
    ctx.fill(ring, 'evenodd');
  }
  ctx.strokeStyle = 'rgba(255,255,255,.9)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.5;
  ctx.stroke(toPath(outer));
  ctx.restore();
}

// 透明背景的圖（去背 PNG）就不用剪
export function hasTransparency(c) {
  const t = document.createElement('canvas'), s = 64;
  t.width = s; t.height = s;
  const x = t.getContext('2d');
  x.drawImage(c, 0, 0, s, s);
  const d = x.getImageData(0, 0, s, s).data;
  let clear = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 200) clear++;
  return clear > s * s * 0.03;
}

// 控制點（使用者可以拖）→ 穿過每個點的平滑閉合曲線（Catmull-Rom）
export function splineLoop(ctrl, per = 10) {
  const n = ctrl.length, out = [];
  if (n < 3) return ctrl.slice();
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return polyArea(out) < 0 ? out.reverse() : out;
}
// 手繪的一圈 → 平均挑出 n 個控制點，之後可以一個一個拖來修
export function toCtrl(loop, n = 18) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(loop[Math.floor((i * loop.length) / n)].slice());
  return out;
}

// =====================================================================
// 第十三版：基本形狀（剪下視窗和色紙共用）
// 每個形狀是一個產生器：回傳 [-0.5, 0.5] 方框裡、順時針、點很密的閉合路徑（剪刀邊才會自然）
// box：預設的形狀框寬高（以照片短邊為 1），例如橢圓比較扁
// =====================================================================
const TAU = Math.PI * 2;
const polar = (n, rf) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU - Math.PI / 2, r = rf(a); return [Math.cos(a) * r, Math.sin(a) * r]; });
// 多邊形每條邊切成小段（scissorEdge 要夠密）
function dense(poly, step = 0.02) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
function roundRect(r, n = 10) {
  const out = [], c = [[0.5 - r, -0.5 + r, -Math.PI / 2], [0.5 - r, 0.5 - r, 0], [-0.5 + r, 0.5 - r, Math.PI / 2], [-0.5 + r, -0.5 + r, Math.PI]];
  for (const [cx, cy, a0] of c) for (let k = 0; k <= n; k++) { const a = a0 + (k / n) * (Math.PI / 2); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return dense(out);
}
// 讓點填滿 [-0.5, 0.5]
function fit(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const sx = 1 / (x1 - x0 || 1), sy = 1 / (y1 - y0 || 1);
  const out = pts.map(([x, y]) => [(x - x0) * sx - 0.5, (y - y0) * sy - 0.5]);
  return polyArea(out) < 0 ? out.reverse() : out;
}
function stampEdge() {
  // 郵票邊：四邊一排半圓缺口
  const out = [], holes = 7, r = 0.5 / holes / 2 * 0.8;
  const edge = (ax, ay, bx, by) => {
    const nx = by - ay, ny = -(bx - ax), l = Math.hypot(nx, ny), ux = (bx - ax), uy = (by - ay);
    for (let i = 0; i < holes; i++) {
      const t0 = i / holes, tm = (i + 0.5) / holes;
      out.push([ax + ux * t0, ay + uy * t0]);
      const mx = ax + ux * tm, my = ay + uy * tm, len = Math.hypot(ux, uy);
      for (let k = 0; k <= 8; k++) {
        const a = Math.PI - (k / 8) * Math.PI, ex = Math.cos(a) * r, ey = Math.sin(a) * r;
        out.push([mx + (ux / len) * ex - (nx / l) * ey, my + (uy / len) * ex - (ny / l) * ey]);
      }
    }
  };
  edge(-0.5, -0.5, 0.5, -0.5); edge(0.5, -0.5, 0.5, 0.5); edge(0.5, 0.5, -0.5, 0.5); edge(-0.5, 0.5, -0.5, -0.5);
  return fit(dense(out, 0.015));
}
export const CUT_SHAPES = [
  { id: 'square', name: '方形', box: [0.7, 0.7], gen: () => dense([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) },
  { id: 'rounded', name: '圓角方', box: [0.7, 0.7], gen: () => roundRect(0.16) },
  { id: 'circle', name: '圓形', box: [0.7, 0.7], gen: () => polar(120, () => 0.5) },
  { id: 'ellipse', name: '橢圓', box: [0.7, 0.5], gen: () => polar(120, () => 0.5) },
  { id: 'heart', name: '愛心', box: [0.7, 0.66], gen: () => fit(Array.from({ length: 140 }, (_, i) => { const t = (i / 140) * TAU; return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; })) },
  { id: 'star', name: '星星', box: [0.72, 0.7], gen: () => fit(dense(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 0.2 : 0.5; return [Math.cos(a) * r, Math.sin(a) * r]; }))) },
  { id: 'triangle', name: '三角', box: [0.72, 0.64], gen: () => dense([[0, -0.5], [0.5, 0.5], [-0.5, 0.5]]) },
  { id: 'cloud', name: '雲朵', box: [0.78, 0.52], gen: () => fit(polar(160, (a) => 0.5 * (0.82 + 0.18 * Math.abs(Math.sin(3.5 * (a + Math.PI / 2)))))) },
  { id: 'tag', name: '標籤', box: [0.72, 0.42], gen: () => dense([[-0.5, 0], [-0.3, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.3, 0.5]]) },
  { id: 'arch', name: '拱窗', box: [0.56, 0.72], gen: () => fit(dense([[0.5, 0.5], [-0.5, 0.5], ...Array.from({ length: 25 }, (_, k) => { const a = Math.PI + (k / 24) * Math.PI; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; })])) },
  { id: 'stamp', name: '郵票邊', box: [0.6, 0.72], gen: stampEdge },
  { id: 'flower', name: '花朵', box: [0.72, 0.72], gen: () => fit(polar(160, (a) => 0.5 * (0.6 + 0.4 * Math.abs(Math.cos(2.5 * (a + Math.PI / 2)))))) },
];
const shapeCache = new Map();
export function shapeUnit(type) {
  if (!shapeCache.has(type)) shapeCache.set(type, (CUT_SHAPES.find((s) => s.id === type) || CUT_SHAPES[2]).gen());
  return shapeCache.get(type);
}
// 形狀框 { type, cx, cy, w, h, rot }（cx、cy：照片 0~1；w、h：以照片短邊為 1；rot：弧度）→ 照片 0~1 座標的點
export function shapePts(shape, W, H) {
  const S = Math.min(W, H), c = Math.cos(shape.rot || 0), s = Math.sin(shape.rot || 0);
  return shapeUnit(shape.type).map(([u, v]) => {
    const x = u * shape.w * S, y = v * shape.h * S;
    return [(shape.cx * W + x * c - y * s) / W, (shape.cy * H + x * s + y * c) / H];
  });
}
// 形狀 → n 個可以拖的點（沿著邊等距）
export function shapeToCtrl(shape, W, H, n = 24) {
  const pts = shapePts(shape, W, H).map(([x, y]) => [x * W, y * H]);
  let per = 0;
  const seg = pts.map((a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); per += l; return l; });
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / n) * per;
    while (acc + seg[i] < target && i < pts.length - 1) acc += seg[i++];
    const a = pts[i], b = pts[(i + 1) % pts.length], t = seg[i] ? (target - acc) / seg[i] : 0;
    out.push([(a[0] + (b[0] - a[0]) * t) / W, (a[1] + (b[1] - a[1]) * t) / H]);
  }
  return out;
}
// 形狀的小圖示（線稿或填色）
export function drawShapeIcon(ctx, type, x, y, size, { fill = null, stroke = '#5a4840', lw = 1.6 } = {}) {
  const pts = shapeUnit(type), def = CUT_SHAPES.find((s) => s.id === type) || CUT_SHAPES[2];
  const k = size / Math.max(def.box[0], def.box[1]), w = def.box[0] * k, h = def.box[1] * k;
  ctx.save();
  ctx.beginPath();
  pts.forEach(([u, v], i) => (i ? ctx.lineTo(x + u * w, y + v * h) : ctx.moveTo(x + u * w, y + v * h)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.restore();
}
