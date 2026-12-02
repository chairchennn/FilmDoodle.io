// FilmDoodle — 第十三版：蠟筆貓咪整套重畫（cat: 'cats'，style: 'catcrayon'，筆刷在本檔的 drawCatCrayonDef）
// 依美術總監的 v13 指示（參考圖 22、28、31 的「畫法」）：
//   ・外框：暖深咖啡、半透明、會抖、分好幾筆畫、有斷口、局部描兩次、關節處交叉超出。
//   ・填色：順著身體長軸來回塗（zigzag），邊緣留不規則的紙白，色塊和外框錯開一點（套印偏移），蠟質毛邊。
//   ・造型：管狀身體、細長直腿、小頭（站姿約全身 1/5）、尖耳朵；臉只有小點眼或閉眼短線、小鼻子、細鬍鬚。
//   ・約 1/3 的貓有手畫花紋（直條、棋盤、格紋、虎斑短筆觸）。
// 侵權紅線：不做參考圖 22 的姿勢＋配色（青藍伸懶腰、深灰吊著、紫色橫躺拉長、黃色正面跨腿、橘貓配蝴蝶、萊姆綠舉雙手）、
// 不做時鐘排列；也不畫魚（使用者不要「貓咪小魚」）。全部原創姿勢。
import { n, poly } from './shapes.js';
import { crayonStyle } from '../crayon.js';

const { PI, cos, sin, hypot, atan2, max, min, abs, sqrt } = Math;

// ---------- 幾何小工具 ----------
function cr(pts, closed = false, per = 6) {
  const N = pts.length, at = (i) => (closed ? pts[(i + N) % N] : pts[max(0, min(N - 1, i))]), out = [];
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  if (!closed) out.push(pts[N - 1]);
  return out;
}
const arc = (cx, cy, rx, ry, a0, a1, k = 10) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return [cx + rx * cos(a), cy + ry * sin(a)]; });
// 沿中心線的帶子（腿、尾巴）：w0 → w1，尾端圓頭。回傳填色多邊形與「開口」外框（從 skip 處開始畫，根部藏在身體裡）
function ribbon(center, w0, w1, skip = 0.18) {
  const C = cr(center, false, 6), L = [0];
  for (let i = 1; i < C.length; i++) L.push(L[i - 1] + hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
  const T = L[L.length - 1] || 1, left = [], right = [];
  C.forEach((p, i) => {
    const a = C[max(0, i - 1)], b = C[min(C.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], m = hypot(dx, dy) || 1;
    const hw = (w0 + (w1 - w0) * (L[i] / T)) / 2;
    left.push([p[0] - (dy / m) * hw, p[1] + (dx / m) * hw]);
    right.push([p[0] + (dy / m) * hw, p[1] - (dx / m) * hw]);
  });
  const e = C[C.length - 1], pe = C[C.length - 2], ang = atan2(e[1] - pe[1], e[0] - pe[0]);
  const cap = arc(e[0], e[1], w1 / 2, w1 / 2, ang + PI / 2, ang - PI / 2, 8);
  const fill = [...left, ...cap.slice(1, -1), ...right.reverse()];
  const s0 = Math.floor(skip * left.length);
  const line = [...left.slice(s0), ...cap.slice(1, -1), ...right.slice(0, right.length - s0)];
  return { fill, line };
}
function rot(pts, cx, cy, deg) { const a = (deg * PI) / 180, c = cos(a), s = sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); }

// ---------- 組合一隻貓 ----------
// 每個部件：{ fill: 點, line: 點, closed, c: 'M'|hex, pat }；臉：dots（小黑點）與 thin（細線：閉眼、鼻子、鬍鬚）
class Cat {
  constructor() { this.fills = []; this.lines = []; this.thin = []; this.dots = []; this.marks = []; }
  body(pts, o = {}) { const P = cr(pts, true, 6); this.fills.push({ pts: P, c: o.c || 'M', pat: o.pat }); this.lines.push({ pts: P, closed: true }); return this; }
  leg(center, w = 5, o = {}) { const R = ribbon(center, w, w * 0.88, o.skip ?? 0.34); this.fills.push({ pts: R.fill, c: o.c || 'M' }); this.lines.push({ pts: R.line }); return this; }
  tail(center, w0 = 5, w1 = 2.6, o = {}) { const R = ribbon(center, w0, w1, o.skip ?? 0.12); this.fills.push({ pts: R.fill, c: o.c || 'M' }); this.lines.push({ pts: R.line }); return this; }
  // 頭：中心 (cx, cy)、寬 w、高 h；ear：耳朵高（相對 h）；eL/eR：左右耳大小比例；look：臉偏左右；eyes 'dot' | 'closed' | 'none'
  head(cx, cy, w, h, o = {}) {
    const { tilt = 0, ear = 0.42, eL = 1, eR = 1, look = 0, eyes = 'dot', c = 'M', whisk = 3, nose = true } = o;
    const pts = [
      ...arc(0, 0, w / 2, h / 2, -0.55, PI + 0.55, 14), // 右太陽穴 → 下巴 → 左太陽穴
      [-w * 0.44, -h * 0.36], [-w * 0.36, -h * 0.5 - ear * h * eL], [-w * 0.12, -h * 0.47], // 左耳
      [0, -h * 0.45],
      [w * 0.12, -h * 0.47], [w * 0.36, -h * 0.5 - ear * h * eR], [w * 0.44, -h * 0.36], // 右耳
    ].map(([x, y]) => [cx + x, cy + y]);
    const P = rot(pts, cx, cy, tilt);
    this.fills.push({ pts: P, c, head: true });
    this.lines.push({ pts: P, closed: true });
    const L = (x, y) => rot([[cx + x, cy + y]], cx, cy, tilt)[0], lx = look * w;
    if (eyes === 'dot') this.dots.push([...L(lx - w * 0.17, h * 0.0), w * 0.035], [...L(lx + w * 0.17, h * 0.0), w * 0.035]);
    if (eyes === 'closed') for (const k of [-1, 1]) this.thin.push([L(lx + k * w * 0.17 - w * 0.06, h * 0.01), L(lx + k * w * 0.17, h * 0.05), L(lx + k * w * 0.17 + w * 0.06, h * 0.01)]);
    if (nose && eyes !== 'none') this.thin.push([L(lx - w * 0.035, h * 0.13), L(lx, h * 0.18), L(lx + w * 0.035, h * 0.13)]);
    if (whisk && eyes !== 'none') for (const k of [-1, 1]) for (let j = 0; j < whisk; j++) {
      const y0 = h * (0.17 + j * 0.05), x0 = lx + k * w * 0.2, x1 = k * (w * 0.5 + w * (0.32 + 0.08 * ((j + (k > 0 ? 1 : 0)) % 3))), dy = (j - (whisk - 1) / 2) * h * 0.1;
      this.thin.push([L(x0, y0), L((x0 + x1) / 2, y0 + dy * 0.3 - h * 0.02), L(x1, y0 + dy)]);
    }
    return this;
  }
  // 物件：任意閉合形（籃子、書、箱子、花瓶…），c 固定色；open：不畫外框
  shape(pts, c, o = {}) { const P = o.smooth === false ? pts : cr(pts, true, 6); this.fills.push({ pts: P, c, pat: o.pat }); if (!o.noLine) this.lines.push({ pts: P, closed: true }); return this; }
  line(pts, o = {}) { (o.thin ? this.thin : this.lines).push(o.thin ? cr(pts, false, 5) : { pts: cr(pts, false, 5) }); return this; }
  mark(pts) { this.marks.push(cr(pts, false, 4)); return this; } // 色塊上的深色筆觸（花紋、籃子編織）
}
// 正規化：算外框、四周留白，產生 def
const PAD = 3;
function build(id, name, color, cat, o = {}) {
  const all = [...cat.fills.flatMap((f) => f.pts), ...cat.thin.flat(), ...cat.dots.map(([x, y]) => [x, y])];
  const x0 = min(...all.map((p) => p[0])) - PAD, y0 = min(...all.map((p) => p[1])) - PAD;
  const x1 = max(...all.map((p) => p[0])) + PAD, y1 = max(...all.map((p) => p[1])) + PAD;
  const T = (P) => P.map(([x, y]) => [+(x - x0).toFixed(2), +(y - y0).toFixed(2)]);
  const geo = {
    fills: cat.fills.map((f) => ({ ...f, pts: T(f.pts) })),
    lines: cat.lines.map((l) => ({ ...l, pts: T(l.pts) })),
    thin: cat.thin.map(T),
    marks: cat.marks.map(T),
    dots: cat.dots.map(([x, y, r]) => [x - x0, y - y0, r]),
    unit: o.unit || (y1 - y0), // 線寬、抖動的基準（站姿貓＝全身高）
  };
  const vb = [Math.ceil(x1 - x0), Math.ceil(y1 - y0)];
  return {
    id, name, cat: 'cats', style: 'catcrayon', color, vb, geo, ...(o.anchor ? { anchor: o.anchor } : {}),
    parts: geo.fills.map((f) => ({ d: poly(f.pts), f: f.c })),
  };
}

// ---------- 姿勢產生器 ----------
// 站著／走著（側面、臉朝右）：身體是不規則的管子，腿細長直、長短不一，頭小
function stand(o = {}) {
  const { L = 52, bh = 15, leg = 29, arch = 0, gait = [0, 0, 0, 0], hx = 0, hy = 0, tail = 'up', tilt = 4, look = 0.1, eyes = 'dot', pat, ear = [1, 1], bodyC } = o;
  const c = new Cat();
  // 遠的兩條腿先畫（在身體後面）
  c.leg([[13, bh * 0.6], [14 + gait[1] * 0.5, bh + leg * 0.5], [15 + gait[1], bh + leg]], 4.4);
  c.leg([[L - 13, bh * 0.6], [L - 13 + gait[3] * 0.5, bh + leg * 0.5], [L - 12 + gait[3], bh + leg]], 4.4);
  const tails = {
    up: [[1, 5], [-8, -2], [-11, -16], [-6, -28], [-1, -31]],
    hook: [[1, 5], [-9, 0], [-12, -12], [-11, -24], [-16, -27]],
    flat: [[1, 6], [-12, 4], [-24, 2], [-34, 4]],
    down: [[1, 8], [-6, 16], [-9, 30], [-5, 40]],
    high: [[1, 4], [-4, -10], [-3, -24], [2, -34]],
  }[tail];
  c.tail(tails, 5.2, 2.4);
  c.body([[0, 2], [L * 0.3, 0 - arch * 0.6], [L * 0.6, -1 - arch], [L - 2, 0], [L + 4, -4 + hy * 0.4], [L + 6, 4], [L + 2, bh], [L * 0.62, bh + 1 - arch * 0.3], [L * 0.3, bh + 0.5], [2, bh - 1], [-3, bh * 0.5]], { pat, c: bodyC });
  c.leg([[7, bh * 0.6], [6 + gait[0] * 0.5, bh + leg * 0.5], [5 + gait[0], bh + leg + 0.5]], 5);
  c.leg([[L - 6, bh * 0.6], [L - 5 + gait[2] * 0.5, bh + leg * 0.5], [L - 4 + gait[2], bh + leg + 0.5]], 5);
  c.head(L + 9 + hx, -7 + hy, 17, 12.5, { tilt, look, eyes, eL: ear[0], eR: ear[1] });
  return c;
}
// 側坐（臉朝右）：梨形身體＋直直的前腳＋尾巴圍在腳邊
function sitSide(o = {}) {
  const { tail = 'wrap', look = 0.12, tilt = 0, eyes = 'dot', pat, hx = 0, hy = 0, lick = false } = o;
  const c = new Cat();
  const tails = { wrap: [[4, 40], [-6, 44], [0, 50], [22, 50], [34, 48]], up: [[4, 38], [-8, 34], [-12, 18], [-8, 6], [-3, 4]], back: [[4, 40], [-10, 42], [-22, 38], [-30, 42]] }[tail];
  c.tail(tails, 5.4, 2.6);
  c.body([[2, 44], [0, 30], [6, 16], [16, 6], [26, 4], [31, 14], [32, 30], [34, 44], [18, 46]], { pat });
  c.leg([[24, 20], [24.5, 34], [25, 47]], 4.6);
  if (lick) c.leg([[30, 18], [36, 10], [33, 0]], 4.8); else c.leg([[30, 20], [30.5, 34], [31, 47]], 5);
  c.head(25 + hx, 0 + hy, 16, 12, { tilt, look, eyes });
  return c;
}
// 正面坐：直筒身體、兩條直直的前腳、尾巴從旁邊繞上來
function sitFront(o = {}) {
  const { pat, tilt = 0, eyes = 'dot', tail = 'right', look = 0, ear = [1, 1] } = o;
  const c = new Cat();
  if (tail === 'right') c.tail([[12, 40], [22, 42], [26, 32], [22, 22]], 5, 2.6);
  else c.tail([[-12, 41], [-24, 44], [-30, 40]], 5, 2.8);
  c.body([[-10, 0], [10, 0], [14, 16], [16, 32], [17, 44], [0, 46], [-17, 44], [-16, 30], [-13, 14]], { pat });
  c.leg([[-5, 14], [-5.5, 30], [-6, 47]], 5.4);
  c.leg([[5, 14], [5.5, 30], [6, 47]], 5.4);
  c.head(0, -3, 17, 12.5, { tilt, look, eyes, eL: ear[0], eR: ear[1] });
  return c;
}

// ---------- 24 隻貓（原創姿勢）＋ 6 個貓咪小物 ----------
const TER = '#CB8875', MUS = '#D9B04A', SAGE = '#A6B58A', LIL = '#A99BC5', COB = '#6F8FC4', PNK = '#E7A3B3', CHO = '#8B5B3F', CHA = '#65645D', LIME = '#B4C85A';
const WOOD = '#C99A63', PAPER = '#F1E6CC', BOX = '#C8A273', VASE = '#6F8FC4', YARN = '#D46F8C';

const CATS = [];
const add = (id, name, color, c, o) => CATS.push(build(id, name, color, c, o));

add('c13_walk', '散步的貓', TER, stand({ tail: 'up', gait: [-4, 3, 4, -3] }), { anchor: 'bottom' });
add('c13_sniff', '低頭聞聞的貓', SAGE, stand({ tail: 'flat', hx: -1, hy: 14, tilt: 28, gait: [2, -2, -3, 2] }), { anchor: 'bottom' });
add('c13_trot', '小跑步的貓', CHO, stand({ L: 58, tail: 'flat', gait: [-8, 6, 8, -6], tilt: -6, pat: 'tabby' }), { anchor: 'bottom' });
add('c13_arch', '弓背的貓', CHA, stand({ L: 46, leg: 30, arch: 10, tail: 'high', hy: 6, tilt: 8, gait: [2, 0, -2, 0] }), { anchor: 'bottom' });
add('c13_stripewalk', '條紋貓散步', MUS, stand({ L: 56, tail: 'hook', pat: 'stripe', gait: [-3, 2, 5, -2], ear: [1, 0.8] }), { anchor: 'bottom' });
add('c13_lookback', '走一走回頭的貓', COB, stand({ L: 52, tail: 'down', look: -0.18, tilt: -12, hx: -2, gait: [3, -2, -2, 2] }), { anchor: 'bottom' });

add('c13_sitside', '側坐的貓', COB, sitSide({}));
add('c13_sittail', '尾巴豎起來坐著', SAGE, sitSide({ tail: 'up', tilt: -6 }));
add('c13_lick', '舔腳掌的貓', LIME, sitSide({ lick: true, eyes: 'closed', tilt: 18, hx: 2, hy: 2, tail: 'back' }));
add('c13_checksit', '格子貓坐著', LIL, sitSide({ pat: 'check', look: 0.05 }));

add('c13_front', '正面坐好的貓', LIL, sitFront({}));
add('c13_frontclose', '瞇眼坐著的貓', PNK, sitFront({ eyes: 'closed', tilt: -8, tail: 'left', pat: 'plaid', ear: [0.8, 1] }));
add('c13_kitten', '小小貓', SAGE, (() => {
  const c = new Cat();
  c.tail([[8, 24], [16, 26], [18, 18]], 4, 2.4);
  c.body([[-7, 4], [7, 4], [10, 16], [11, 27], [-11, 27], [-10, 15]]);
  c.leg([[-4, 14], [-4, 29]], 4.4); c.leg([[4, 14], [4, 29]], 4.4);
  c.head(0, -1, 15, 11, { tilt: 8 });
  return c;
})());

// 背對坐著、回頭看
add('c13_back', '背對坐著回頭的貓', CHA, (() => {
  const c = new Cat();
  c.body([[-12, 2], [10, 0], [16, 20], [20, 40], [0, 46], [-20, 40], [-16, 18]]);
  c.tail([[10, 42], [24, 44], [30, 36], [26, 26]], 5.2, 2.6);
  c.head(-3, -2, 16, 12, { tilt: -14, look: -0.2, ear: 0.45 });
  return c;
})());
// 拱成麵包
add('c13_loaf', '麵包貓', CHO, (() => {
  const c = new Cat();
  c.tail([[40, 22], [48, 24], [44, 28], [20, 29]], 4.6, 3);
  c.body([[0, 20], [4, 8], [24, 3], [44, 6], [50, 16], [46, 27], [24, 29], [2, 27]], { pat: 'tabby' });
  c.head(4, 8, 16, 12, { tilt: -4, eyes: 'closed' });
  return c;
})(), { unit: 44 });
// 側躺抱尾巴
add('c13_curl', '抱著尾巴睡的貓', PNK, (() => {
  const c = new Cat();
  c.body([[6, 16], [20, 6], [44, 6], [58, 14], [56, 26], [34, 30], [10, 28]]);
  c.leg([[46, 22], [54, 28], [62, 28]], 4.4);
  c.tail([[56, 22], [52, 32], [36, 36], [18, 32], [12, 26]], 5, 3);
  c.head(10, 16, 15, 11.5, { tilt: -70, eyes: 'closed' });
  return c;
})(), { unit: 46 });
// 仰躺翻肚
add('c13_roll', '翻肚子的貓', MUS, (() => {
  const c = new Cat();
  c.leg([[40, 14], [42, 4], [46, -6]], 4.6); c.leg([[48, 16], [54, 6], [58, -2]], 4.6);
  c.body([[4, 16], [20, 10], [44, 10], [58, 16], [56, 26], [30, 28], [6, 26]], { pat: 'stripe' });
  c.leg([[14, 14], [12, 4], [16, -4]], 4.6); c.leg([[22, 13], [24, 2], [28, -4]], 4.6);
  c.tail([[56, 22], [66, 24], [74, 18], [78, 24]], 4.6, 2.4);
  c.head(0, 20, 15, 11.5, { tilt: 100 });
  return c;
})(), { unit: 46 });
// 準備撲（低低的身體、尾巴往後平伸）
add('c13_pounce', '準備撲的貓', COB, (() => {
  const c = new Cat();
  c.leg([[14, 12], [10, 18], [18, 22]], 4.4);
  c.tail([[2, 10], [-12, 12], [-26, 10], [-36, 12]], 5, 2.4);
  c.body([[0, 8], [20, 2], [40, 5], [52, 12], [46, 20], [24, 21], [2, 18]], { pat: 'tabby' });
  c.leg([[8, 14], [4, 20], [12, 23]], 5);
  c.leg([[44, 15], [52, 21], [60, 22]], 4.6); c.leg([[40, 16], [46, 22], [54, 23]], 4.6);
  c.head(58, 9, 14.5, 11, { tilt: 6, look: 0.12 });
  return c;
})(), { unit: 46, anchor: 'bottom' });
// 趴著（頭抬起）
add('c13_lie', '趴著看的貓', LIME, (() => {
  const c = new Cat();
  c.tail([[2, 14], [-12, 16], [-24, 13]], 5, 2.6);
  c.body([[0, 12], [16, 4], [40, 3], [54, 8], [56, 18], [30, 20], [0, 19]], { pat: 'tabby' });
  c.leg([[48, 15], [60, 17], [70, 18]], 4.6); c.leg([[42, 16], [54, 18], [64, 19]], 4.6);
  c.head(56, 0, 15, 11, { tilt: -4, look: 0.1 });
  return c;
})(), { unit: 42 });
// 從照片底邊探頭（頭＋兩隻前腳搭在邊上）
add('c13_peek', '探頭的貓', TER, (() => {
  const c = new Cat();
  c.body([[-14, 14], [14, 14], [18, 26], [-18, 26]]);
  c.head(0, 2, 22, 16, { look: 0.06 });
  c.leg([[-10, 20], [-11, 13]], 5.4, { skip: 0.4 }); c.leg([[10, 20], [11, 13]], 5.4, { skip: 0.4 });
  return c;
})(), { unit: 46, anchor: 'bottom' });
// 兩隻背靠背坐
add('c13_twins', '背靠背的兩隻貓', SAGE, (() => {
  const c = new Cat();
  c.tail([[-16, 40], [-24, 44], [-30, 38]], 4.6, 2.4, { c: TER });
  c.body([[-2, 2], [-18, 0], [-22, 20], [-24, 44], [-4, 46], [-1, 26]], { c: TER });
  c.leg([[-14, 18], [-14.5, 47]], 4.6, { c: TER });
  c.head(-11, -3, 15, 11.5, { tilt: -8, look: -0.14, c: TER, eyes: 'closed' });
  c.tail([[16, 40], [26, 42], [30, 34]], 4.6, 2.4);
  c.body([[2, 2], [18, 0], [22, 20], [24, 44], [4, 46], [1, 26]]);
  c.leg([[14, 18], [14.5, 47]], 4.6);
  c.head(11, -3, 15, 11.5, { tilt: 8, look: 0.14 });
  return c;
})());
// 坐在籃子裡（籃子格紋）
add('c13_basket', '籃子裡的貓', LIL, (() => {
  const c = new Cat();
  c.body([[-14, 14], [14, 14], [16, 30], [-16, 30]]);
  c.head(0, 4, 18, 13, { tilt: -6, look: -0.06 });
  c.leg([[-8, 22], [-9, 14]], 5, { skip: 0.4 });
  c.shape([[-26, 20], [26, 20], [22, 44], [-22, 44]], WOOD, { pat: 'check', smooth: false });
  c.line([[-24, 21], [-30, 4], [-14, -6]]).line([[24, 21], [30, 4], [14, -6]]);
  return c;
})());
// 趴在書上睡
add('c13_book', '趴在書上睡的貓', CHA, (() => {
  const c = new Cat();
  c.shape([[-6, 28], [30, 24], [66, 28], [66, 36], [30, 32], [-6, 36]], PAPER, { smooth: false });
  c.shape([[-8, 36], [30, 32], [68, 36], [68, 40], [30, 37], [-8, 40]], '#C9503E', { smooth: false });
  c.tail([[52, 22], [62, 24], [64, 18]], 4.4, 2.4);
  c.body([[4, 22], [14, 12], [36, 10], [54, 14], [58, 24], [30, 27], [6, 27]], { pat: 'stripe' });
  c.leg([[12, 22], [2, 25]], 4.4);
  c.head(4, 15, 15, 11, { tilt: -10, eyes: 'closed' });
  return c;
})(), { unit: 44 });
// 窩在花瓶旁
add('c13_vase', '花瓶旁的貓', MUS, (() => {
  const c = new Cat();
  c.line([[46, 18], [44, 4], [38, -8]]).line([[48, 18], [52, 2], [58, -10]]);
  c.shape([[36, -8], [40, -14], [44, -8], [40, -4]], '#C9503E').shape([[54, -10], [58, -16], [62, -10], [58, -6]], '#E7A3B3');
  c.shape([[40, 18], [54, 18], [58, 32], [54, 46], [40, 46], [36, 32]], VASE, { pat: 'stripe' });
  c.tail([[4, 40], [-6, 44], [0, 48], [24, 48]], 4.6, 2.4);
  c.body([[2, 44], [0, 30], [6, 18], [16, 10], [26, 8], [30, 18], [31, 32], [33, 44], [18, 46]]);
  c.leg([[24, 22], [25, 46]], 4.6); c.leg([[30, 22], [30.5, 46]], 4.8);
  c.head(23, 3, 15.5, 11.5, { tilt: 6, look: -0.06 });
  return c;
})());
// 紙箱裡探頭
add('c13_box', '紙箱裡的貓', PNK, (() => {
  const c = new Cat();
  c.head(0, 6, 18, 13, { tilt: 10, look: 0.08 });
  c.leg([[-10, 20], [-11, 12]], 5, { skip: 0.4 });
  c.shape([[-24, 18], [24, 18], [24, 44], [-24, 44]], BOX, { smooth: false });
  c.shape([[-24, 18], [-34, 10], [-30, 26]], '#B48A5E', { smooth: false }).shape([[24, 18], [34, 12], [30, 26]], '#B48A5E', { smooth: false });
  c.mark([[-6, 30], [6, 30]]);
  return c;
})());
// 玩毛線球
add('c13_yarn', '玩毛線球的貓', TER, (() => {
  const c = new Cat();
  c.tail([[2, 14], [-10, 10], [-18, 0], [-16, -8]], 5, 2.4);
  c.body([[0, 12], [16, 4], [36, 4], [48, 10], [48, 20], [26, 22], [0, 20]]);
  c.leg([[40, 16], [50, 18], [58, 14]], 4.6); c.leg([[36, 18], [48, 22], [56, 22]], 4.6);
  c.head(50, 2, 14.5, 11, { tilt: 14, look: 0.12 });
  c.shape(arc(68, 16, 8, 8, 0, 2 * PI, 12), YARN);
  c.line([[62, 12], [70, 20], [74, 14]], { thin: true }).line([[63, 18], [68, 10], [74, 18]], { thin: true }).line([[66, 24], [60, 28], [48, 30], [36, 28]], { thin: true });
  return c;
})(), { unit: 44 });

// ---------- 貓咪小物（不畫魚） ----------
const ITEMS = [];
const addItem = (id, name, color, c) => ITEMS.push(build(id, name, color, c, { unit: 46 }));
addItem('c13_it_yarn', '毛線球', YARN, (() => {
  const c = new Cat();
  c.shape(arc(0, 0, 18, 18, 0, 2 * PI, 14), 'M');
  for (const [a, b] of [[-0.6, 2.2], [0.4, 3.4], [1.2, 4.0], [2.4, 5.2]]) c.mark(arc(0, 0, 14, 14, a, b, 6));
  c.line([[14, 12], [24, 22], [34, 18], [42, 26]], { thin: true });
  return c;
})());
addItem('c13_it_paws', '貓掌印', CHO, (() => {
  const c = new Cat();
  for (const [x, y, a] of [[0, 30, -10], [20, 14, 8], [6, -4, -6], [26, -20, 10]]) {
    c.shape(rot(arc(x, y, 5.5, 4.6, 0, 2 * PI, 10), x, y, a), 'M', { noLine: true });
    for (const k of [-1, 0, 1]) c.shape(arc(x + k * 4.6, y - 6.4 + abs(k) * 1.4, 1.9, 2.3, 0, 2 * PI, 8), 'M', { noLine: true });
  }
  return c;
})());
addItem('c13_it_box', '空紙箱', BOX, (() => {
  const c = new Cat();
  c.shape([[-22, -6], [22, -6], [22, 22], [-22, 22]], 'M', { smooth: false });
  c.shape([[-22, -6], [-32, -16], [-28, 4]], '#B48A5E', { smooth: false }).shape([[22, -6], [34, -14], [28, 4]], '#B48A5E', { smooth: false });
  c.mark([[-8, 6], [8, 6]]).mark([[-6, 12], [6, 12]]);
  return c;
})());
addItem('c13_it_basket', '空籃子', WOOD, (() => {
  const c = new Cat();
  c.shape([[-24, 0], [24, 0], [20, 22], [-20, 22]], 'M', { pat: 'check', smooth: false });
  c.line([[-22, 1], [-26, -16], [0, -24], [26, -16], [22, 1]]);
  return c;
})());
addItem('c13_it_cushion', '格子坐墊', PNK, (() => {
  const c = new Cat();
  c.shape([[-24, -10], [0, -14], [24, -10], [26, 8], [0, 12], [-26, 8]], 'M', { pat: 'check' });
  return c;
})());
addItem('c13_it_bowl', '飼料碗', COB, (() => {
  const c = new Cat();
  for (const [x, y] of [[-10, -4], [-3, -7], [4, -5], [11, -4], [-6, -1], [7, 0]]) c.shape(arc(x, y, 3, 2.4, 0, 2 * PI, 8), CHO, { noLine: true });
  c.shape([[-20, -2], [20, -2], [15, 12], [-15, 12]], 'M', { pat: 'stripe' });
  return c;
})());

export const ART_CATS13 = [...CATS, ...ITEMS];
export const CATS13_STAND = CATS.filter((d) => d.anchor === 'bottom').map((d) => d.id);

// =====================================================================
// 筆刷：蠟筆來回塗＋手抖的分段外框
// =====================================================================
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
function noise1(seed) {
  const r = rng(seed), g = Array.from({ length: 64 }, () => r() * 2 - 1);
  return (t) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), a = g[((i % 64) + 64) % 64], b = g[(((i + 1) % 64) + 64) % 64]; return a + (b - a) * u; };
}
const hexRgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const mixHex = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join(''); };
// 長軸方向（主成分）
function axisOf(P) {
  let cx = 0, cy = 0;
  P.forEach(([x, y]) => { cx += x; cy += y; });
  cx /= P.length; cy /= P.length;
  let a = 0, b = 0, d = 0;
  P.forEach(([x, y]) => { a += (x - cx) ** 2; b += (x - cx) * (y - cy); d += (y - cy) ** 2; });
  return { cx, cy, ang: 0.5 * atan2(2 * b, a - d) };
}
// 低頻手抖
function wob(P, amp, nz, closed) {
  let s = 0;
  return P.map((p, i) => {
    if (i) s += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
    return [p[0] + amp * nz(s * 0.06), p[1] + amp * nz(s * 0.06 + 37)];
  });
}
const pathOf = (P, close = true) => { const p = new Path2D(); P.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); return p; };
const INK = '#3A302A';

export function drawCatCrayonDef(ctx, def, color, strokeScale = 1, seed = 1) {
  const G = def.geo, U = G.unit, r = rng(seed * 7 + 3), nz = noise1(seed * 5 + 11), ga = ctx.globalAlpha;
  const res = (c) => (c === 'M' ? color : c);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // ① 填色（整版往一個方向偏 1.5–3%：套印偏移）
  const oa = r() * PI * 2, om = U * (0.015 + r() * 0.015), ox = cos(oa) * om, oy = sin(oa) * om;
  G.fills.forEach((f, fi) => {
    const c = res(f.c), P = wob(f.pts, U * 0.004, noise1(seed * 3 + fi), true), path = pathOf(P);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.clip(path);
    // 底：很淡的紙白＋一點顏色（參考圖 22 沒塗到的地方是紙的顏色）
    ctx.globalAlpha = ga * 0.9; ctx.fillStyle = mixHex(c, '#FBF7EE', 0.62); ctx.fill(path); // 沒塗到的地方是紙白（在照片上也看得清楚）
    // 順長軸來回塗
    const { cx, cy, ang } = axisOf(P), ca = cos(ang), sa = sin(ang);
    const uv = P.map(([x, y]) => [(x - cx) * ca + (y - cy) * sa, -(x - cx) * sa + (y - cy) * ca]);
    const u0 = min(...uv.map((q) => q[0])), u1 = max(...uv.map((q) => q[0])), v0 = min(...uv.map((q) => q[1])), v1 = max(...uv.map((q) => q[1]));
    const lw = Math.min(U * 0.05, (v1 - v0) * 0.42) * (0.9 + r() * 0.2), step = lw * 0.92;
    const W = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    ctx.strokeStyle = crayonStyle(ctx, c, U * 0.006);
    ctx.lineWidth = lw;
    ctx.globalAlpha = ga * 0.93;
    let pts = [];
    const flush = () => { if (pts.length > 1) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); } pts = []; };
    const rows = Math.max(1, Math.ceil((v1 - v0) / step));
    for (let k = 0; k <= rows; k++) {
      const v = v0 + k * step + (r() - 0.5) * lw * 0.25, edge = k < 2 || k > rows - 2;
      if (r() < (edge ? 0.35 : 0.08)) { flush(); continue; } // 這一排沒塗到（多在邊緣）
      const span = u1 - u0, a0 = u0 + span * (r() < 0.5 ? r() * 0.18 : -0.05), a1 = u1 - span * (r() < 0.5 ? r() * 0.18 : -0.05);
      const fw = k % 2 === 0;
      pts.push(W(fw ? a0 : a1, v), W(fw ? a1 : a0, v + step * 0.35));
    }
    flush();
    // 中間再壓幾筆（中間比邊緣實）
    ctx.globalAlpha = ga * 0.5;
    ctx.lineWidth = lw * 0.8;
    for (let k = 0; k < rows * 0.6; k++) {
      const v = v0 + (v1 - v0) * (0.25 + r() * 0.5), u = u0 + (u1 - u0) * (0.15 + r() * 0.5), L = (u1 - u0) * (0.2 + r() * 0.35);
      ctx.beginPath(); ctx.moveTo(...W(u, v)); ctx.lineTo(...W(u + L, v + (r() - 0.5) * lw)); ctx.stroke();
    }
    // 花紋（同色系加深，手畫、格線歪）
    if (f.pat) {
      const dk = mixHex(c, '#2a2020', 0.34), pz = noise1(seed * 17 + fi);
      ctx.strokeStyle = crayonStyle(ctx, dk, U * 0.006);
      ctx.fillStyle = crayonStyle(ctx, dk, U * 0.006);
      const cell = U * 0.085;
      const J = (u, v) => W(u + pz(u * 0.3 + v * 0.11) * cell * 0.12, v + pz(v * 0.3 + u * 0.07 + 9) * cell * 0.12);
      if (f.pat === 'stripe' || f.pat === 'plaid') {
        ctx.globalAlpha = ga * (f.pat === 'plaid' ? 0.55 : 0.85);
        ctx.lineWidth = U * (f.pat === 'plaid' ? 0.018 : 0.03);
        for (let u = u0 + cell * 0.6; u < u1; u += cell * (f.pat === 'plaid' ? 0.9 : 1.1)) { ctx.beginPath(); for (let v = v0; v <= v1 + 0.1; v += (v1 - v0) / 6) { const p = J(u, v); v === v0 ? ctx.moveTo(...p) : ctx.lineTo(...p); } ctx.stroke(); }
        if (f.pat === 'plaid') for (let v = v0 + cell * 0.6; v < v1; v += cell * 0.9) { ctx.beginPath(); for (let u = u0; u <= u1 + 0.1; u += (u1 - u0) / 8) { const p = J(u, v); u === u0 ? ctx.moveTo(...p) : ctx.lineTo(...p); } ctx.stroke(); }
      } else if (f.pat === 'check') {
        ctx.globalAlpha = ga * 0.78;
        for (let i = 0, u = u0; u < u1; u += cell, i++) for (let j = 0, v = v0; v < v1; v += cell, j++) {
          if ((i + j) % 2) continue;
          ctx.beginPath(); ctx.moveTo(...J(u, v)); ctx.lineTo(...J(u + cell, v)); ctx.lineTo(...J(u + cell, v + cell)); ctx.lineTo(...J(u, v + cell)); ctx.closePath(); ctx.fill();
        }
      } else if (f.pat === 'tabby') {
        ctx.globalAlpha = ga * 0.7;
        ctx.lineWidth = U * 0.022;
        for (let u = u0 + cell * 0.8; u < u1 - cell * 0.4; u += cell * (0.9 + r() * 0.5)) {
          const L = (v1 - v0) * (0.25 + r() * 0.2);
          ctx.beginPath(); ctx.moveTo(...W(u, v0)); ctx.quadraticCurveTo(...W(u + cell * 0.2, v0 + L * 0.5), ...W(u - cell * 0.1, v0 + L)); ctx.stroke();
        }
      }
    }
    // 蠟質毛邊：沿邊緣再擦一圈顆粒
    ctx.globalAlpha = ga * 0.45;
    ctx.strokeStyle = crayonStyle(ctx, c, U * 0.005);
    ctx.lineWidth = U * 0.02;
    ctx.stroke(path);
    ctx.restore();
  });
  // 物件上的深色筆觸（編織、箱子的膠帶）
  ctx.strokeStyle = INK; ctx.globalAlpha = ga * 0.55; ctx.lineWidth = U * 0.008 * strokeScale;
  G.marks.forEach((M) => ctx.stroke(pathOf(wob(M, U * 0.004, nz, false), false)));
  // ② 外框：分段、斷口、頭尾超出、局部重描
  const lw = Math.max(0.4, U * 0.0074 * strokeScale); // 細細的鉛筆線
  ctx.strokeStyle = crayonStyle(ctx, INK, U * 0.004);
  const piece = (P, a, b, alpha, shift = 0) => {
    const Q = P.slice(a, b + 1);
    if (Q.length < 2) return;
    const ext = (p, q, L) => { const d = hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + ((p[0] - q[0]) / d) * L, p[1] + ((p[1] - q[1]) / d) * L]; };
    if (r() < 0.6) Q.unshift(ext(Q[0], Q[1], U * (0.02 + r() * 0.02)));
    if (r() < 0.6) Q.push(ext(Q[Q.length - 1], Q[Q.length - 2], U * (0.02 + r() * 0.02)));
    ctx.globalAlpha = ga * alpha;
    ctx.lineWidth = lw * (0.85 + r() * 0.3);
    ctx.stroke(pathOf(Q.map(([x, y]) => [x + shift, y + shift * 0.6]), false));
  };
  G.lines.forEach((l, li) => {
    const P = wob(l.closed ? [...l.pts, l.pts[0]] : l.pts, U * 0.006, noise1(seed * 7 + li * 13), l.closed), N = P.length;
    const k = l.closed ? 2 + (r() < 0.5 ? 1 : 0) : (N > 24 && r() < 0.5 ? 2 : 1);
    const cuts = [0, ...Array.from({ length: k - 1 }, (_, i) => Math.floor(((i + 1) / k + (r() - 0.5) * 0.15) * (N - 1))), N - 1];
    for (let i = 0; i < k; i++) {
      // 斷口：每一筆的尾巴有時候短一點（留 1–2.5% 的縫）
      const gap = r() < 0.4 ? Math.max(1, Math.round(N * 0.04)) : 0;
      const a = cuts[i], b = Math.max(a + 1, cuts[i + 1] - gap);
      piece(P, a, b, 0.55);
      if (r() < 0.3) { const m = Math.floor((b - a) * (0.2 + r() * 0.3)); piece(P, a + m, b - Math.floor(m * 0.5), 0.4, U * 0.007); } // 局部描兩次
    }
  });
  // ③ 臉：小黑點眼、細線（閉眼、鼻子、鬍鬚）
  ctx.globalAlpha = ga * 0.85;
  ctx.fillStyle = INK;
  G.dots.forEach(([x, y, rr]) => { ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 1.15, 0, 0, PI * 2); ctx.fill(); });
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.5;
  ctx.globalAlpha = ga * 0.75;
  G.thin.forEach((T) => ctx.stroke(pathOf(T, false)));
  ctx.restore();
  ctx.globalAlpha = ga;
}
