// FilmDoodle — 第十四版：三款新塗鴉框（美術總監 v14 指示）
//   水彩小景 watercolor（style 'v14wc'）：透明水彩，邊緣積色、內部不均、第二層疊色、細筆會斷
//   布片縫貼 patch（style 'v14patch'）：布片剪形，花紋（格子／細格／點點／燈芯絨／斜紋）、鬚邊、手縫虛線、捲角
//   藍墨剪貼 bluecut（style 'v14blue'）：單色鈷藍馬克筆（刮擦、乾筆斷白、排線）畫在白紙上，剪刀直線剪下
// 只學技法；造型全部原創，不重現任何參考圖的物件組合（藍墨改成室內小物，不做海邊）。
// 單位：每個圖 100×100；u ＝ 1% 照片短邊（圖案約 0.11–0.12 S 大 → 1% S ≈ 8.5 單位）。
import { rng } from '../film.js';

const { PI, cos, sin, hypot, atan2, max, min, floor, abs } = Math;
const U = 8.5;

// ---------- 幾何小工具 ----------
const E = (cx, cy, rx, ry, n = 14, rot = 0) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * PI * 2, c = cos(rot), s = sin(rot), x = cos(a) * rx, y = sin(a) * ry;
  return [cx + x * c - y * s, cy + x * s + y * c];
});
const leaf = ([x0, y0], [x1, y1], w) => {
  const dx = x1 - x0, dy = y1 - y0, L = hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const at = (t, k) => [x0 + dx * t + nx * w * k, y0 + dy * t + ny * w * k];
  return [[x0, y0], at(0.3, 0.9), at(0.65, 0.75), [x1, y1], at(0.65, -0.75), at(0.3, -0.9)];
};
const drop = (cx, cy, s) => [[cx, cy - s * 1.45], [cx + s * 0.55, cy - s * 0.35], [cx + s, cy + s * 0.45], [cx + s * 0.7, cy + s], [cx, cy + s * 1.18], [cx - s * 0.7, cy + s], [cx - s, cy + s * 0.45], [cx - s * 0.55, cy - s * 0.35]];
// Catmull-Rom 取樣
function cr(pts, closed, k = 6) {
  const N = pts.length, at = (i) => (closed ? pts[(i + N) % N] : pts[max(0, min(N - 1, i))]), out = [];
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  if (!closed) out.push(pts[N - 1]);
  return out;
}
// 直線段加密（剪紙、口袋這類有角的形狀）
function dens(pts, closed, step = 4) {
  const out = [], N = pts.length;
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const a = pts[i], b = pts[(i + 1) % N], k = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * (j / k), a[1] + (b[1] - a[1]) * (j / k)]);
  }
  if (!closed) out.push(pts[N - 1]);
  return out;
}
const sample = (s) => (s.sharp ? dens(s.pts, s.closed !== false) : cr(s.pts, s.closed !== false));
// 一維平滑雜訊
function noise1(seed) {
  const r = rng(seed), T = Array.from({ length: 64 }, () => r() * 2 - 1);
  return (x) => { const i = floor(x), f = x - i, a = T[((i % 64) + 64) % 64], b = T[(((i + 1) % 64) + 64) % 64], s = f * f * (3 - 2 * f); return a + (b - a) * s; };
}
// 邊緣用雜訊位移（沿法線）
function wob(P, amp, nz, closed = true) {
  let L = 0;
  return P.map((p, i) => {
    if (i) L += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
    const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const d = hypot(nx, ny) || 1;
    if (!closed && (i === 0 || i === P.length - 1)) return p;
    const v = amp * nz(L * 0.09);
    return [p[0] + (nx / d) * v, p[1] + (ny / d) * v];
  });
}
const cen = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
const pathOf = (P, close = true) => { const p = new Path2D(); P.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); return p; };
const hexRgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const mix = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join(''); };
const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
const satur = (h, k = 1.13) => { const c = hexRgb(h), g = (c[0] + c[1] + c[2]) / 3; return '#' + c.map((x) => max(0, min(255, Math.round(g + (x - g) * k))).toString(16).padStart(2, '0')).join(''); };
// 物件底下照片的平均亮度（讀 canvas；讀不到就當亮處）
function bgLum(ctx) { return bgInfo(ctx).l; }
// 物件底下照片的平均亮度與平均色（l, rgb）；讀不到就當亮處、無色
function bgInfo(ctx) {
  try {
    const m = ctx.getTransform(), x = m.e + m.a * 50 + m.c * 50, y = m.f + m.b * 50 + m.d * 50, k = hypot(m.a, m.b) * 40;
    const x0 = max(0, floor(x - k)), y0 = max(0, floor(y - k)), w = min(ctx.canvas.width - x0, floor(k * 2)), h = min(ctx.canvas.height - y0, floor(k * 2));
    if (w < 2 || h < 2) return { l: 1 };
    const d = ctx.getImageData(x0, y0, w, h).data; let s = 0, n = 0; const C = [0, 0, 0];
    for (let i = 0; i < d.length; i += 16) { s += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; C[0] += d[i]; C[1] += d[i + 1]; C[2] += d[i + 2]; n++; }
    return { l: s / n, rgb: C.map((v) => v / n) };
  } catch (e) { return { l: 1 }; }
}
const hueOf = ([r, g, b]) => { const M = max(r, g, b), m = min(r, g, b), d = M - m; if (!d) return 0; const h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
const sat = ([r, g, b]) => { const M = max(r, g, b), m = min(r, g, b); return M ? (M - m) / M : 0; };
const hueDist = (a, b) => { const d = abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const lum = (h) => { const [r, g, b] = hexRgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

// 顆粒（1–2 px 粒）：圖案用固定在螢幕像素上的雜訊
let GRAIN = null;
function grainCanvas() {
  if (GRAIN) return GRAIN;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(96, 96) : Object.assign(document.createElement('canvas'), { width: 96, height: 96 });
  const g = c.getContext('2d'), im = g.createImageData(96, 96), r = rng(1414);
  for (let i = 0; i < im.data.length; i += 4) { const v = r() < 0.5 ? 40 : 250; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = floor(r() * 255); }
  g.putImageData(im, 0, 0);
  return (GRAIN = c);
}
function grain(ctx, path, a) {
  const pat = ctx.createPattern(grainCanvas(), 'repeat');
  const m = ctx.getTransform(), k = hypot(m.a, m.b) || 1;
  if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(1.5 / k));
  ctx.save(); ctx.clip(path); ctx.globalAlpha *= a; ctx.fillStyle = pat; ctx.fillRect(-20, -20, 140, 140); ctx.restore();
}

// ---------- 定義 ----------
const outline = (shapes) => shapes.map((s) => ({ d: 'M' + sample(s).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z', f: 'M' }));
const def = (id, name, cat, style, color, m) => ({ id, name, cat, style, color, m, parts: outline(m.shapes.length ? m.shapes : [{ pts: [[20, 20], [80, 20], [80, 80], [20, 80]] }]) });
const S = (pts, c = 'M', o = {}) => ({ pts, c, ...o });
const Ln = (pts, o = {}) => ({ pts, ...o });

// 1 水彩小景：c＝'M'（主色）｜'L'（葉色）｜hex
const WC = [
  ['wc_berry', '一枝莓果', '#D9A3A0', { shapes: [S(E(64, 24, 7.5, 7)), S(E(75, 33, 7, 6.5)), S(E(70, 13, 6, 6)), S(E(28, 42, 7, 7.5)), S(E(37, 33, 6, 6)), S(leaf([42, 66], [22, 74], 7), 'L'), S(leaf([52, 52], [72, 58], 6), 'L')],
    lines: [Ln([[30, 90], [42, 66], [54, 46], [65, 26]]), Ln([[47, 56], [30, 43]]), Ln([[60, 36], [75, 32]])] }],
  ['wc_eucalyptus', '圓葉尤加利', '#A6B58A', { shapes: [S(E(35, 76, 10, 9)), S(E(64, 64, 10, 9)), S(E(36, 48, 9, 8.5)), S(E(64, 36, 8.5, 8)), S(E(41, 22, 7, 7)), S(E(60, 11, 6, 5.5))],
    lines: [Ln([[50, 94], [48, 70], [52, 48], [50, 26], [54, 8]])] }],
  ['wc_ginkgo', '銀杏葉', '#E9D79A', { shapes: [S([[50, 60], [28, 54], [14, 38], [18, 22], [34, 14], [46, 22], [50, 17], [56, 22], [66, 13], [82, 21], [86, 37], [72, 54]])],
    lines: [Ln([[50, 60], [52, 76], [47, 92]]), Ln([[50, 58], [34, 30]], { thin: 1 }), Ln([[50, 58], [66, 28]], { thin: 1 })] }],
  ['wc_cloud', '水滴雲', '#9CB9D0', { shapes: [S([[20, 64], [15, 52], [25, 41], [36, 41], [42, 28], [56, 24], [68, 32], [72, 42], [84, 46], [87, 58], [77, 67], [50, 69], [30, 69]])], lines: [] }],
  ['wc_lemon', '半片檸檬', '#E9D79A', { shapes: [S([[14, 62], [20, 42], [34, 30], [50, 26], [66, 30], [80, 42], [86, 62], [50, 64]]), S([[22, 60], [27, 45], [38, 36], [50, 33], [62, 36], [73, 45], [78, 60], [50, 61]])],
    lines: [Ln([[50, 60], [30, 44]], { thin: 1 }), Ln([[50, 60], [50, 36]], { thin: 1 }), Ln([[50, 60], [70, 44]], { thin: 1 })] }],
  ['wc_pear', '梨子', '#A6B58A', { shapes: [S([[50, 22], [58, 30], [60, 42], [70, 56], [72, 72], [62, 86], [50, 89], [38, 86], [28, 72], [30, 56], [40, 42], [42, 30]]), S(leaf([52, 16], [70, 9], 5), '#7E9C6B')],
    lines: [Ln([[50, 24], [52, 9]])] }],
  ['wc_lavender', '一小撮薰衣草', '#A99BC5', { shapes: [[34, 22], [50, 13], [66, 24]].flatMap(([tx, ty], j) => Array.from({ length: 5 }, (_, i) => {
    const t = i / 5, x = tx + (50 - tx) * t * 0.45 + (i % 2 ? 3.5 : -3.5), y = ty + (92 - ty) * t * 0.45; return S(E(x, y, 3.6, 5, 8, (j - 1) * 0.3));
  })), lines: [Ln([[50, 94], [42, 58], [34, 22]]), Ln([[50, 94], [50, 50], [50, 13]]), Ln([[50, 94], [58, 58], [66, 24]])] }],
  ['wc_acorn', '橡實', '#CB8875', { shapes: [S([[30, 46], [32, 64], [40, 78], [50, 86], [60, 78], [68, 64], [70, 46]], '#E9D79A'), S([[24, 46], [27, 34], [38, 27], [50, 25], [62, 27], [73, 34], [76, 46], [50, 50]])],
    lines: [Ln([[50, 26], [55, 14]])] }],
  ['wc_dandelion', '蒲公英絨球', '#E9D79A', { shapes: [S(E(50, 40, 26, 25, 16))],
    lines: [Ln([[50, 40], [48, 70], [52, 95]]), ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * PI * 2 + 0.2; return Ln([[50 + cos(a) * 6, 40 + sin(a) * 6], [50 + cos(a) * 28, 40 + sin(a) * 28]], { thin: 1 }); })] }],
  ['wc_rain', '小雨滴', '#9CB9D0', { shapes: [S(drop(30, 34, 11)), S(drop(67, 26, 10)), S(drop(52, 70, 12))], lines: [] }],
  ['wc_pebble', '鵝卵石', '#A99BC5', { shapes: [S([[18, 56], [22, 40], [40, 30], [62, 30], [80, 38], [86, 54], [76, 66], [52, 70], [30, 68]]), S([[60, 80], [72, 74], [84, 80], [76, 90], [62, 89]], '#9CB9D0')], lines: [] }],
  ['wc_feather', '羽毛', '#9CB9D0', { shapes: [S([[50, 8], [60, 20], [65, 40], [62, 62], [56, 78], [50, 84], [43, 74], [37, 58], [35, 38], [40, 20]])],
    lines: [Ln([[50, 10], [50, 84], [47, 96]]), Ln([[50, 40], [62, 32]], { thin: 1 }), Ln([[50, 56], [38, 48]], { thin: 1 }), Ln([[50, 66], [60, 58]], { thin: 1 })] }],
].map(([id, name, c, m]) => def(id, name, 'v14wc', 'v14wc', c, m));

// 2 布片縫貼：每片是一個剪影（輪廓點 ≤ 12）；lines＝縫上去的線（莖、葉脈）
const scallop = (cx, cy, R, r, n) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * PI * 2, q = i % 2 ? r : R; return [cx + cos(a) * q, cy + sin(a) * q]; });
const PT = [
  ['pt_heart', '愛心布片', '#D9A3A0', { shapes: [S([[50, 30], [62, 16], [80, 16], [90, 32], [84, 52], [66, 70], [50, 84], [34, 70], [16, 52], [10, 32], [20, 16], [38, 16]])], lines: [] }],
  ['pt_apple', '蘋果布片', '#CB8875', { shapes: [S([[50, 28], [64, 20], [82, 26], [89, 45], [83, 68], [67, 86], [50, 82], [33, 86], [17, 68], [11, 45], [18, 26], [36, 20]])], lines: [Ln([[50, 28], [54, 10]])] }],
  ['pt_pear', '洋梨布片', '#A6B58A', { shapes: [S([[50, 18], [60, 28], [62, 42], [74, 56], [76, 74], [64, 88], [36, 88], [24, 74], [26, 56], [38, 42], [40, 28]])], lines: [Ln([[50, 20], [53, 6]])] }],
  ['pt_flower', '鈕扣花', '#E9D79A', { shapes: [S(scallop(50, 50, 40, 30, 6))], lines: [Ln([[44, 44], [56, 56]]), Ln([[56, 44], [44, 56]])], holes: [[44, 44], [56, 44], [44, 56], [56, 56]] }],
  ['pt_pocket', '口袋', '#9CB9D0', { shapes: [S([[14, 14], [86, 14], [86, 62], [68, 86], [32, 86], [14, 62]], 'M', { sharp: 1 })], lines: [Ln([[18, 28], [82, 28]], { sharp: 1 })] }],
  ['pt_house', '小房子', '#CB8875', { shapes: [S([[50, 10], [88, 44], [80, 44], [80, 88], [20, 88], [20, 44], [12, 44]], 'M', { sharp: 1 })], lines: [], fab: [2, 3] }], // 只用點點／燈芯絨，不要像格子窗
  ['pt_leaf', '葉片布', '#A6B58A', { shapes: [S([[50, 8], [70, 26], [78, 50], [66, 76], [50, 92], [34, 76], [22, 50], [30, 26]])], lines: [Ln([[50, 16], [50, 86]])] }],
  ['pt_cloud', '雲朵布', '#9CB9D0', { shapes: [S([[14, 66], [11, 50], [25, 39], [36, 41], [42, 25], [60, 20], [72, 32], [86, 37], [90, 53], [82, 67], [50, 70]])], lines: [] }],
  ['pt_star', '四角星', '#E9D79A', { shapes: [S([[50, 6], [62, 38], [94, 50], [62, 62], [50, 94], [38, 62], [6, 50], [38, 38]], 'M', { sharp: 1 })], lines: [] }],
  ['pt_cherry', '櫻桃一對', '#D9A3A0', { shapes: [S(E(29, 68, 21, 20, 10)), S(E(71, 71, 20, 20, 10))], lines: [Ln([[30, 54], [44, 28], [60, 10]]), Ln([[70, 56], [64, 30], [60, 10]])] }],
].map(([id, name, c, m]) => def(id, name, 'v14patch', 'v14patch', c, m));

// 3 藍墨剪貼：lines＝馬克筆線（closed 可）；hatch＝用排線代替填色的區域。整組縮到中間 76%，外圍留給白紙
const sh = (p) => p.map(([x, y]) => [50 + (x - 50) * 0.8, 50 + (y - 50) * 0.8]);
const BL = (o = {}) => ({ shapes: (o.hatch || []).map((p) => S(sh(p))), lines: (o.lines || []).map((l) => ({ ...l, pts: o.raw ? l.pts : sh(l.pts) })), dots: (o.dots || []).map(([x, y]) => sh([[x, y]])[0]) });
// 迴紋針：長圓兩圈（約 2.5:1），兩端半圓；內圈短一截、兩個線頭都朝上
const arc = (cx, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + cos(a) * r, cy + sin(a) * r]; });
const CLIP = [[42, 30], ...arc(50, 70, 8, PI, 0), ...arc(45, 20, 13, 0, -PI), ...arc(50, 78, 18, PI, 0), [68, 32]];
const B = [
  ['bl_mug', '馬克杯', BL({ lines: [Ln([[28, 32], [64, 32], [64, 70], [58, 78], [34, 78], [28, 70]], { closed: true, sharp: 1 }), Ln([[64, 42], [78, 44], [78, 60], [64, 64]]), Ln([[40, 25], [36, 18], [41, 10]]), Ln([[53, 25], [49, 18], [54, 10]])],
    hatch: [[[28, 46], [64, 46], [64, 58], [28, 58]]] })],
  ['bl_clip', '迴紋針', BL({ raw: 1, lines: [Ln(CLIP, { sharp: 1 })] })],
  ['bl_yarn', '毛線球', BL({ lines: [Ln(E(50, 50, 36, 35, 12), { closed: true }), Ln([[24, 30], [46, 24], [72, 30]]), Ln([[18, 52], [48, 44], [84, 50]]), Ln([[24, 72], [50, 66], [76, 72]])] })],
  ['bl_sock', '單隻襪子', BL({ lines: [Ln([[36, 14], [60, 14], [60, 54], [74, 64], [80, 76], [70, 86], [50, 82], [38, 70]], { closed: true })],
    hatch: [[[36, 14], [60, 14], [60, 28], [36, 28]], [[66, 70], [80, 76], [72, 86], [62, 82]]] })],
  ['bl_key', '鑰匙', BL({ lines: [Ln(E(28, 34, 17, 17, 11), { closed: true }), Ln([[42, 44], [82, 72]], { sharp: 1 }), Ln([[72, 65], [66, 74]], { sharp: 1 }), Ln([[80, 71], [74, 80]], { sharp: 1 })] })],
  ['bl_lamp', '檯燈', BL({ lines: [Ln([[34, 14], [62, 14], [74, 42], [22, 42]], { closed: true, sharp: 1 }), Ln([[48, 42], [50, 60], [46, 80]]), Ln([[30, 84], [64, 84]])],
    hatch: [[[34, 14], [62, 14], [74, 42], [22, 42]]] })],
  ['bl_cactus', '仙人掌盆栽', BL({ lines: [Ln([[30, 58], [70, 58], [64, 88], [36, 88]], { closed: true, sharp: 1 }), Ln([[42, 58], [41, 26], [50, 14], [59, 26], [58, 58]]), Ln([[42, 44], [32, 42], [30, 30]]), Ln([[58, 38], [68, 36], [70, 26]])],
    hatch: [[[30, 66], [70, 66], [64, 88], [36, 88]]], dots: [[47, 30], [53, 40], [47, 48]] })],
  ['bl_scissors', '剪刀', BL({ lines: [Ln(E(30, 72, 10, 8, 10, 0.4), { closed: true }), Ln(E(56, 80, 10, 8, 10, -0.3), { closed: true }), Ln([[37, 64], [50, 50], [76, 16]], { sharp: 1 }), Ln([[54, 70], [50, 50], [56, 14]], { sharp: 1 })], dots: [[50, 50]] })],
  ['bl_tape', '捲尺', BL({ lines: [Ln(E(42, 46, 24, 24, 12), { closed: true }), Ln(E(42, 46, 7, 7, 8), { closed: true }), Ln([[58, 64], [88, 64], [88, 76], [56, 76]], { sharp: 1 }), Ln([[66, 64], [66, 70]], { thin: 1 }), Ln([[74, 64], [74, 70]], { thin: 1 }), Ln([[82, 64], [82, 70]], { thin: 1 })] })],
  ['bl_chair', '小椅子', BL({ lines: [Ln([[30, 12], [32, 88]], { sharp: 1 }), Ln([[32, 56], [72, 54]], { sharp: 1 }), Ln([[70, 54], [72, 88]], { sharp: 1 }), Ln([[31, 22], [52, 20]], { sharp: 1 }), Ln([[31, 34], [52, 32]], { sharp: 1 })],
    hatch: [[[32, 56], [72, 54], [72, 62], [32, 64]]] })],
  ['bl_pin', '晾衣夾', BL({ lines: [Ln([[40, 10], [52, 10], [56, 90], [46, 90]], { closed: true, sharp: 1 }), Ln(E(49, 56, 7, 7, 8), { closed: true })],
    hatch: [[[42, 10], [52, 10], [53, 40], [43, 40]]] })],
  ['bl_pencil', '鉛筆', BL({ lines: [Ln([[30, 82], [26, 90], [36, 86]], { sharp: 1 }), Ln([[30, 82], [70, 20], [80, 26], [36, 86]], { sharp: 1 }), Ln([[64, 16], [70, 20]], { sharp: 1 })],
    hatch: [[[66, 26], [76, 32], [80, 26], [70, 20]]] })],
  ['bl_button', '鈕扣', BL({ lines: [Ln(E(50, 50, 30, 28, 12), { closed: true }), Ln(E(50, 50, 22, 20, 10), { closed: true })], dots: [[43, 44], [57, 44], [43, 57], [57, 57]] })],
].map(([id, name, m]) => def(id, name, 'v14blue', 'v14blue', '#2F4FA0', m));

export const ART_V14 = [...WC, ...PT, ...B];

// ---------- 筆刷 ----------
const WC_LEAF = ['#A6B58A', '#7E9C6B'];
function drawWatercolor(ctx, d, color, seed) {
  const r = rng(seed * 13 + 7), ga = ctx.globalAlpha, m = d.m, leafC = WC_LEAF[floor(r() * 2)];
  const bg = bgInfo(ctx), paperA = bg.l < 0.35 ? 0.28 : 0.15;
  // 粉藍放在色相相近（差 < 30°）的背景（藍天、水）上會消失：改用赤陶或灰紫
  const swap = bg.rgb && hueDist(hueOf(bg.rgb), hueOf(hexRgb('#9CB9D0'))) < 30 && sat(bg.rgb) > 0.12 ? (seed % 2 ? '#CB8875' : '#A99BC5') : null;
  const res = (c) => { let h = c === 'M' ? color : c === 'L' ? leafC : c; if (swap && h.toUpperCase() === '#9CB9D0') h = swap; return satur(h); };
  m.shapes.forEach((s, si) => {
    const c = res(s.c), deep = mix(c, '#4A5A48', 0.28);
    let P = wob(sample(s), U * (0.22 + r() * 0.18), noise1(seed * 31 + si * 7));
    // 約 30%：一處水滲出的小凸起
    if (r() < 0.6) { // 至少 40% 物件有滲出（物件常有多個色塊）
      const k = floor(r() * P.length), [cx, cy] = cen(P);
      P = P.map((p, i) => { const dd = min(abs(i - k), P.length - abs(i - k)), w = Math.exp(-(dd * dd) / 6) * U * 0.6; const a = atan2(p[1] - cy, p[0] - cx); return [p[0] + cos(a) * w, p[1] + sin(a) * w]; });
    }
    const path = pathOf(P), [cx, cy] = cen(P);
    ctx.save();
    // 底：一層很淡的紙白（在照片上也透得出水彩色）
    ctx.globalAlpha = ga * paperA; ctx.fillStyle = '#FBF8F0'; ctx.fill(path);
    ctx.globalAlpha = ga * (0.75 + r() * 0.1); ctx.fillStyle = c; ctx.fill(path);
    ctx.clip(path);
    // 內部不均：2–3 個低頻斑塊（明暗差 8–15%）
    const R = max(...P.map((p) => hypot(p[0] - cx, p[1] - cy)));
    for (let k = 0, n = 2 + floor(r() * 2); k < n; k++) {
      const x = cx + (r() - 0.5) * R, y = cy + (r() - 0.5) * R, rr = R * (0.5 + r() * 0.5), dark = r() < 0.6;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr), cc = dark ? mix(c, '#3d3a36', 0.12) : mix(c, '#ffffff', 0.15);
      g.addColorStop(0, rgba(cc, 0.28)); g.addColorStop(1, rgba(cc, 0));
      ctx.globalAlpha = ga; ctx.fillStyle = g; ctx.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
    }
    // 邊緣積色（只在形內）
    ctx.strokeStyle = deep; ctx.lineJoin = 'round';
    ctx.globalAlpha = ga * 0.4; ctx.lineWidth = U * 1.6; ctx.stroke(path); // 形內 0.8% S 積色
    ctx.globalAlpha = ga * 0.35; ctx.lineWidth = U * 0.55; ctx.stroke(path);
    ctx.restore();
    // 乾後疊色：偏移 0.5–1% S、只蓋 60–80%
    const oa = r() * PI * 2, om = U * (0.5 + r() * 0.5), sc = 0.62 + r() * 0.16, ax = cx + (r() - 0.5) * R * 0.3, ay = cy + (r() - 0.5) * R * 0.3;
    const Q = wob(P.map(([x, y]) => [ax + (x - cx) * sc + cos(oa) * om, ay + (y - cy) * sc + sin(oa) * om]), U * 0.3, noise1(seed * 17 + si));
    const qp = pathOf(Q);
    ctx.save(); ctx.globalAlpha = ga * 0.3; ctx.fillStyle = c; ctx.fill(qp);
    ctx.clip(qp); ctx.globalAlpha = ga * 0.18; ctx.strokeStyle = deep; ctx.lineWidth = U * 0.5; ctx.stroke(qp); ctx.restore();
    ctx.save(); ctx.globalAlpha = ga; grain(ctx, path, 0.11); ctx.restore();
  });
  // 細筆：0.25–0.4% S，會斷
  ctx.save(); ctx.lineCap = 'round';
  m.lines.forEach((l, li) => {
    const P = wob(cr(l.pts, false, 8), U * 0.2, noise1(seed * 5 + li), false);
    ctx.strokeStyle = mix(l.thin ? color : leafC, '#4A5A48', 0.35); ctx.lineWidth = U * (l.thin ? 0.25 : 0.4);
    let on = true, run = 0;
    ctx.beginPath();
    P.forEach((p, i) => {
      if (!i) { ctx.moveTo(p[0], p[1]); return; }
      run += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
      if (run > U * (2 + r() * 3)) { run = 0; on = r() > 0.18; }
      ctx.globalAlpha = ga * 0.85;
      if (on) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
    });
    ctx.stroke();
  });
  ctx.restore();
}

// 布片：五種花紋（線用手畫，抖動、間距誤差）
const IVORY = '#F4EEDF', CHAR = '#65645D';
function handLine(ctx, x0, y0, x1, y1, r, nz, off) {
  const n = 10; ctx.moveTo(x0, y0);
  for (let i = 1; i <= n; i++) { const t = i / n, j = nz(off + t * 3) * U * 0.2; ctx.lineTo(x0 + (x1 - x0) * t + j * (y1 !== y0 ? 1 : 0), y0 + (y1 - y0) * t + j * (x1 !== x0 ? 1 : 0)); }
}
function fabric(ctx, kind, c, r, seed) {
  const nz = noise1(seed * 3 + 1), dk = mix(c, CHAR, 0.3), lt = mix(c, IVORY, 0.55);
  const steps = (gap) => { const out = []; for (let v = -10 + r() * gap; v < 110; v += gap * (0.88 + r() * 0.24)) out.push(v); return out; };
  ctx.save(); ctx.lineCap = 'round';
  if (kind === 0) { // gingham：半透明寬帶，交疊處更深
    const g = U * 1.6;
    ctx.fillStyle = rgba(IVORY, 0.42);
    for (const v of steps(g * 2)) { ctx.beginPath(); handLine(ctx, -10, v, 110, v, r, nz, v); handLine(ctx, 110, v + g, -10, v + g, r, nz, v + 5); ctx.fill(); }
    for (const v of steps(g * 2)) { ctx.beginPath(); handLine(ctx, v, -10, v, 110, r, nz, v + 9); handLine(ctx, v + g, 110, v + g, -10, r, nz, v + 13); ctx.fill(); }
  } else if (kind === 1) { // 細格
    ctx.strokeStyle = rgba(lt, 0.85); ctx.lineWidth = U * 0.2;
    for (const v of steps(U * 1.3)) { ctx.beginPath(); handLine(ctx, -10, v, 110, v, r, nz, v); ctx.stroke(); }
    ctx.strokeStyle = rgba(dk, 0.45);
    for (const v of steps(U * 1.3)) { ctx.beginPath(); handLine(ctx, v, -10, v, 110, r, nz, v + 7); ctx.stroke(); }
  } else if (kind === 2) { // 點點
    ctx.fillStyle = rgba(IVORY, 0.9); const g = U * 1.5;
    let row = 0;
    for (let y = -5; y < 110; y += g, row++) for (let x = -5 + (row % 2) * g / 2; x < 110; x += g) {
      ctx.beginPath(); ctx.ellipse(x + (r() - 0.5) * U * 0.3, y + (r() - 0.5) * U * 0.3, U * (0.3 + r() * 0.08), U * (0.27 + r() * 0.08), r(), 0, PI * 2); ctx.fill();
    }
  } else if (kind === 3) { // 燈芯絨：直條，亮暗交替
    for (const v of steps(U * 0.9)) {
      ctx.strokeStyle = rgba(dk, 0.45); ctx.lineWidth = U * 0.35; ctx.beginPath(); handLine(ctx, v, -10, v, 110, r, nz, v); ctx.stroke();
      ctx.strokeStyle = rgba(lt, 0.35); ctx.lineWidth = U * 0.15; ctx.beginPath(); handLine(ctx, v + U * 0.4, -10, v + U * 0.4, 110, r, nz, v + 3); ctx.stroke();
    }
  } else { // 斜紋
    ctx.strokeStyle = rgba(dk, 0.4); ctx.lineWidth = U * 0.22;
    for (const v of steps(U * 0.8)) { ctx.beginPath(); handLine(ctx, v - 60, 110, v + 60, -10, r, nz, v); ctx.stroke(); }
  }
  ctx.restore();
}
function normals(P) {
  return P.map((p, i) => { const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length]; const nx = b[1] - a[1], ny = -(b[0] - a[0]), d = hypot(nx, ny) || 1; return [nx / d, ny / d]; });
}
const areaSign = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
function stitches(ctx, P, closed, r, col, partial) {
  // 沿路徑走：針腳 1.2% S ±25%、空 0.8% S
  const segs = []; for (let i = 1; i < P.length + (closed ? 1 : 0); i++) segs.push([P[i - 1], P[i % P.length]]);
  let total = 0; for (const [a, b] of segs) total += hypot(b[0] - a[0], b[1] - a[1]);
  const stop = partial ? total * (0.45 + r() * 0.2) : total;
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = U * (0.32 + r() * 0.03); ctx.lineCap = 'round';
  let pos = 0, on = true, want = U * 0.9, acc = 0, last = null;
  ctx.beginPath();
  for (const [a, b] of segs) {
    const L = hypot(b[0] - a[0], b[1] - a[1]);
    let t = 0;
    while (t < L && pos < stop) {
      const step = min(want - acc, L - t), x = a[0] + ((b[0] - a[0]) * (t + step)) / L, y = a[1] + ((b[1] - a[1]) * (t + step)) / L;
      if (on) { if (acc === 0) ctx.moveTo(a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L); ctx.lineTo(x, y); }
      t += step; acc += step; pos += step; last = [x, y];
      if (acc >= want - 1e-6) { acc = 0; on = !on; want = on ? U * 0.9 * (0.75 + r() * 0.5) : U * 0.6; }
    }
  }
  ctx.globalAlpha *= 0.92; ctx.stroke();
  if (partial && last) { // 線頭
    ctx.beginPath(); ctx.moveTo(last[0], last[1]);
    const a = r() * PI * 2; ctx.quadraticCurveTo(last[0] + cos(a) * U * 1.5, last[1] + sin(a) * U * 1.5, last[0] + cos(a + 0.8) * U * 2.6, last[1] + sin(a + 0.8) * U * 2.6);
    ctx.lineWidth = U * 0.25; ctx.stroke();
  }
  ctx.restore();
}
function drawPatch(ctx, d, color, seed) {
  const r = rng(seed * 11 + 5), ga = ctx.globalAlpha, m = d.m, kind0 = floor(r() * 5), kind = m.fab ? m.fab[kind0 % m.fab.length] : kind0;
  const thread = lum(color) < 0.62 ? IVORY : CHAR;
  const curl = r() < 0.2, partialAt = r() < 0.25 ? floor(r() * m.shapes.length) : -1;
  m.shapes.forEach((s, si) => {
    let P = sample(s); if (areaSign(P) < 0) P = P.reverse();
    P = wob(P, U * 0.2, noise1(seed * 7 + si));
    const path = pathOf(P), N = normals(P);
    // 柔影：右下 0.4% S
    ctx.save(); ctx.fillStyle = CHAR;
    for (const [k, a] of [[0.25, 0.09], [0.45, 0.09], [0.65, 0.05]]) { ctx.globalAlpha = ga * a; ctx.translate(U * k * 0.6, U * k * 0.6); ctx.fill(path); ctx.translate(-U * k * 0.6, -U * k * 0.6); }
    ctx.restore();
    // 布
    ctx.save(); ctx.globalAlpha = ga; ctx.fillStyle = color; ctx.fill(path); ctx.clip(path); fabric(ctx, kind, color, r, seed + si);
    ctx.restore();
    // 鬚邊
    ctx.save(); ctx.strokeStyle = mix(color, CHAR, 0.15); ctx.lineWidth = U * 0.12; ctx.globalAlpha = ga * 0.5; ctx.beginPath();
    let acc = 0;
    P.forEach((p, i) => {
      if (i) acc += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
      while (acc >= U * 0.6) {
        acc -= U * 0.6; const len = U * (0.3 + r() * 0.4), a = atan2(N[i][1], N[i][0]) + (r() - 0.5) * 0.9;
        ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + cos(a) * len, p[1] + sin(a) * len);
      }
    });
    ctx.stroke(); ctx.restore();
    // 縫線：距邊 1% S
    const Q = P.map((p, i) => [p[0] - N[i][0] * U * 0.75, p[1] - N[i][1] * U * 0.75]);
    ctx.save(); ctx.globalAlpha = ga; stitches(ctx, Q, true, r, thread, si === partialAt); ctx.restore();
    // 捲角：露出背面（比正面淡 20%）
    if (curl && si === 0) {
      const i = floor(r() * P.length), p = P[i], [cx, cy] = cen(P), a = atan2(cy - p[1], cx - p[0]), w = U * 1.8;
      const b1 = P[(i + 3) % P.length], b0 = P[(i - 3 + P.length) % P.length], tip = [p[0] + cos(a) * w * 1.3, p[1] + sin(a) * w * 1.3];
      ctx.save(); ctx.globalAlpha = ga;
      ctx.fillStyle = mix(color, IVORY, 0.2); ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(b1[0], b1[1]); ctx.closePath();
      ctx.save(); ctx.globalAlpha = ga * 0.25; ctx.fillStyle = CHAR; ctx.translate(U * 0.3, U * 0.3); ctx.fill(); ctx.restore();
      ctx.fill(); ctx.strokeStyle = rgba(CHAR, 0.25); ctx.lineWidth = U * 0.12; ctx.stroke();
      ctx.restore();
    }
    ctx.save(); ctx.globalAlpha = ga; grain(ctx, path, 0.12); ctx.restore();
  });
  // 鈕扣孔
  for (const [x, y] of m.holes || []) { ctx.save(); ctx.globalAlpha = ga * 0.55; ctx.fillStyle = mix(color, CHAR, 0.55); ctx.beginPath(); ctx.ellipse(x, y, U * 0.45, U * 0.42, 0, 0, PI * 2); ctx.fill(); ctx.restore(); }
  m.lines.forEach((l, li) => { ctx.save(); ctx.globalAlpha = ga; stitches(ctx, wob(sample({ ...l, closed: false }), U * 0.15, noise1(seed + li * 9), false), false, r, m.holes ? thread : CHAR, false); ctx.restore(); });
}

// 藍墨：白紙剪邊（6–9 條剪刀直線，外擴 1.5–2.5% S）
const BLUE = '#2F4FA0', BLUE2 = '#4767B5', PAPER = '#FBF8F0';
function cutPaper(pts, r) {
  const n = 6 + floor(r() * 4), off = r() * PI * 2, L = [];
  for (let k = 0; k < n; k++) {
    const a = off + (k / n) * PI * 2 + (r() - 0.5) * (PI / n) * 0.6, dx = cos(a), dy = sin(a);
    const h = max(...pts.map((p) => p[0] * dx + p[1] * dy)) + U * (1.1 + r() * 0.6);
    L.push([dx, dy, h]);
  }
  const out = [];
  for (let k = 0; k < n; k++) {
    const [a1, b1, c1] = L[k], [a2, b2, c2] = L[(k + 1) % n], det = a1 * b2 - a2 * b1;
    if (abs(det) < 1e-6) continue;
    out.push([max(1, min(99, (c1 * b2 - c2 * b1) / det)), max(1, min(99, (a1 * c2 - a2 * c1) / det))]);
  }
  return out;
}
function marker(ctx, P, r, nz, ga) {
  // 每段 alpha 0.6–1.0；15% 長度乾筆斷白
  const lw = U * (0.7 + r() * 0.2);
  ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = hypot(b[0] - a[0], b[1] - a[1]);
    ctx.globalAlpha = ga * (0.8 + 0.2 * nz(acc * 0.05)); ctx.strokeStyle = BLUE;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    acc += L;
  }
  // 起訖墨點
  ctx.fillStyle = BLUE; ctx.globalAlpha = ga * 0.95;
  for (const p of [P[0], P[P.length - 1]]) { ctx.beginPath(); ctx.arc(p[0], p[1], lw * 0.6, 0, PI * 2); ctx.fill(); }
  // 乾筆：沿線方向 2–4 條細縫
  acc = 0; let dry = r() < 0.15;
  ctx.lineCap = 'butt';
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = hypot(b[0] - a[0], b[1] - a[1]);
    acc += L; if (acc > U * 1.5) { acc = 0; dry = r() < 0.15; } // 約 15% 線長
    if (!dry || L < 1e-3) continue;
    const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    for (let k = 0, m = 3 + floor(r() * 2); k < m; k++) {
      const o = (r() - 0.5) * lw * 0.7;
      ctx.strokeStyle = r() < 0.75 ? PAPER : BLUE2; ctx.globalAlpha = ga * (0.55 + r() * 0.35); ctx.lineWidth = U * 0.18;
      ctx.beginPath(); ctx.moveTo(a[0] + nx * o, a[1] + ny * o); ctx.lineTo(b[0] + nx * o, b[1] + ny * o); ctx.stroke();
    }
  }
}
function drawBlue(ctx, d, color, seed) {
  const r = rng(seed * 19 + 3), ga = ctx.globalAlpha, m = d.m;
  const lines = m.lines.map((l, li) => wob(sample(l), U * 0.15, noise1(seed * 23 + li), l.closed));
  const all = [...lines.flat(), ...m.shapes.flatMap((s) => s.pts), ...m.dots];
  const paper = cutPaper(all, r), pp = pathOf(paper);
  // 紙影
  ctx.save(); ctx.globalAlpha = ga * 0.2; ctx.fillStyle = CHAR; ctx.translate(U * 0.3, U * 0.35); ctx.fill(pp); ctx.restore();
  ctx.save(); ctx.globalAlpha = ga; ctx.fillStyle = PAPER; ctx.fill(pp); ctx.clip(pp);
  // 紙纖維
  ctx.strokeStyle = '#8a8478'; ctx.lineWidth = U * 0.06; ctx.globalAlpha = ga * 0.06;
  for (let k = 0; k < 40; k++) { const x = r() * 100, y = r() * 100, a = r() * PI; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + cos(a) * 3 + r() * 2, y + sin(a) * 3, x + cos(a) * 6, y + sin(a) * 6); ctx.stroke(); }
  ctx.restore();
  // 排線（線距 1.2% S、角度一致 ±8°）
  const ang = PI / 4 + (r() - 0.5) * 0.28;
  m.shapes.forEach((s) => {
    ctx.save(); ctx.clip(pathOf(sample(s))); ctx.strokeStyle = BLUE; ctx.lineWidth = U * 0.22; ctx.lineCap = 'round';
    const ca = cos(ang), sa = sin(ang);
    for (let v = -80; v < 80; v += U * 1.4 * (0.92 + r() * 0.16)) {
      ctx.globalAlpha = ga * (0.65 + r() * 0.3); ctx.beginPath();
      ctx.moveTo(50 - ca * 80 - sa * v + (r() - 0.5), 50 - sa * 80 + ca * v); ctx.lineTo(50 + ca * 80 - sa * v, 50 + sa * 80 + ca * v + (r() - 0.5)); ctx.stroke();
    }
    ctx.restore();
  });
  ctx.save();
  lines.forEach((P, li) => { const Q = m.lines[li].closed ? [...P, P[0]] : P; if (m.lines[li].thin) { ctx.strokeStyle = BLUE; ctx.globalAlpha = ga * 0.85; ctx.lineWidth = U * 0.3; ctx.lineCap = 'round'; ctx.beginPath(); Q.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); } else marker(ctx, Q, r, noise1(seed * 41 + li), ga); });
  ctx.fillStyle = BLUE; ctx.globalAlpha = ga;
  for (const [x, y] of m.dots) { ctx.beginPath(); ctx.ellipse(x, y, U * 0.4, U * 0.34, r(), 0, PI * 2); ctx.fill(); }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = ga; grain(ctx, pp, 0.09); ctx.restore();
}

export function drawV14Def(ctx, def, color, strokeScale = 1, seed = 1) {
  ctx.save();
  if (def.style === 'v14wc') drawWatercolor(ctx, def, color, seed);
  else if (def.style === 'v14patch') drawPatch(ctx, def, color, seed);
  else drawBlue(ctx, def, color, seed);
  ctx.restore();
}

// ---------- 風格包 ----------
const ids = (A) => Object.fromEntries(A.map((d) => [d.id, 1]));
const WC_COL = ['#9CB9D0', '#A6B58A', '#E9D79A', '#CB8875', '#A99BC5', '#D9A3A0'];
export const PACKS_V14 = {
  watercolor: {
    name: '水彩小景', glow: 0, noGlow: true, lw: 0.0034, maxRot: 0.26, bleed: 0.3,
    sizes: { small: [0.11, 0.125], medium: [0.12, 0.14], large: [0.135, 0.15] },
    colors: WC_COL, recolor: 0,
    fixed: { wc_berry: ['#D9A3A0', '#CB8875', '#A99BC5'], wc_eucalyptus: ['#A6B58A', '#9CB9D0', '#7E9C6B'], wc_ginkgo: ['#E9D79A'], wc_cloud: ['#9CB9D0', '#A99BC5'],
      wc_lemon: ['#E9D79A'], wc_pear: ['#A6B58A', '#E9D79A'], wc_lavender: ['#A99BC5'], wc_acorn: ['#CB8875'], wc_dandelion: ['#E9D79A', '#9CB9D0'],
      wc_rain: ['#9CB9D0'], wc_pebble: ['#A99BC5', '#9CB9D0', '#D9A3A0'], wc_feather: ['#9CB9D0', '#D9A3A0', '#A99BC5'] },
    small: ids(WC), medium: ids(WC), large: ids(WC), max: Object.fromEntries(WC.map((d) => [d.id, 2])),
  },
  patch: {
    name: '布片縫貼', glow: 0, noGlow: true, lw: 0.0034, maxRot: 0.26, inside: true,
    sizes: { small: [0.11, 0.125], medium: [0.12, 0.14], large: [0.13, 0.15] },
    colors: ['#CB8875', '#A6B58A', '#E9D79A', '#9CB9D0', '#D9A3A0'], recolor: 0.6,
    small: ids(PT), medium: ids(PT), large: ids(PT), max: Object.fromEntries(PT.map((d) => [d.id, 2])),
  },
  bluecut: {
    name: '藍墨剪貼', glow: 0, noGlow: true, lw: 0.0034, maxRot: 0.26, inside: true,
    sizes: { small: [0.11, 0.12], medium: [0.115, 0.13], large: [0.125, 0.14] },
    keepColor: B.map((d) => d.id),
    small: ids(B), medium: ids(B), large: ids(B), max: Object.fromEntries(B.map((d) => [d.id, 1])), // 13 種、最多 13 個：不重複
  },
};
export const PRESETS_V14 = [
  { id: 'watercolor', name: '水彩小景', pack: 'watercolor', layout: 'edge', count: 10, maxCount: 16, section: 'draw' },
  { id: 'patch', name: '布片縫貼', pack: 'patch', layout: 'corner', count: 8, maxCount: 14, section: 'sticker' },
  { id: 'bluecut', name: '藍墨剪貼', pack: 'bluecut', layout: 'edge', count: 9, maxCount: 15, section: 'line' },
];
export const AMOUNTS_V14 = { watercolor: [6, 10, 14], patch: [5, 8, 12], bluecut: [5, 9, 13] };
