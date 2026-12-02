// FilmDoodle — 紙膠帶（第九版／網站 v11：全部程式畫，不用圖檔）
// 參考圖 24、25（真實紙膠帶照片）、31、32（手繪格紋、布紋拼貼）：
// 先選「貼法與形狀」（TAPE_SHAPES），再選「花紋」（TAPE_PATTERNS）與「配色」（TAPE_COLORWAYS），最後選「材質」（TAPE_MATERIALS）。
// 質感：皺褶用高度場算光影（亮面／暗面／局部光澤）、和紙纖維與半透明、撕邊毛邊、布料織紋、布膠帶金屬皺紋、紙張顆粒。
// 每一條膠帶先畫在離屏畫布（可以在那裡擦、挖洞），最後只用 source-over 貼到照片上，不會擦掉底下的照片。

import { rng } from './film.js';

const { PI, sin, cos, abs, min, max, hypot, floor, round, ceil, exp, pow, sqrt } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const smooth01 = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };

// ---------- 顏色 ----------
const hexRgb = (hex) => {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const v = parseInt(h, 16) || 0;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const toHex = (a) => '#' + a.map((x) => clamp(round(x), 0, 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return toHex(A.map((x, i) => x + (B[i] - x) * t)); };
const lum = (c) => { const [r, g, b] = hexRgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const saturate = (c, k) => { const A = hexRgb(c), l = 0.299 * A[0] + 0.587 * A[1] + 0.114 * A[2]; return toHex(A.map((x) => l + (x - l) * k)); };
const rgba = (c, a) => { const [r, g, b] = hexRgb(c); return `rgba(${r},${g},${b},${a})`; };

// =====================================================================
// 1. 貼法與形狀
// =====================================================================
// group：'strip' 長條（貼法）、'shape' 造型（拼貼用的小片）
export const TAPE_SHAPES = [
  { id: 'strip', name: '長條直撕', ratio: 0.27, group: 'strip' },
  { id: 'short', name: '短截撕邊', ratio: 0.42, group: 'strip' },
  { id: 'slant', name: '斜剪兩端', ratio: 0.3, group: 'strip' },
  { id: 'notch', name: '燕尾剪', ratio: 0.27, group: 'strip' },
  { id: 'pinking', name: '花邊剪', ratio: 0.3, group: 'strip' },
  { id: 'pinch', name: '中間皺一折', ratio: 0.4, group: 'strip' },
  { id: 'crumple', name: '整條揉皺', ratio: 0.36, group: 'strip' },
  { id: 'double', name: '兩張疊貼', ratio: 0.46, group: 'strip' },
  { id: 'fold', name: '對折包邊', ratio: 0.42, group: 'strip' },
  { id: 'curl', name: '捲起一角', ratio: 0.32, group: 'strip' },
  { id: 'thin', name: '細長條', ratio: 0.13, group: 'strip' },
  { id: 'hair', name: '髮絲細條', ratio: 0.06, group: 'strip' },
  { id: 'block', name: '寬短方塊', ratio: 0.62, group: 'strip' },
  { id: 'triangle', name: '三角片', ratio: 0.8, group: 'shape' },
  { id: 'corner', name: '相片角', ratio: 1, group: 'shape' },
  { id: 'pennant', name: '三角旗', ratio: 0.9, group: 'shape' },
  { id: 'dot', name: '圓點貼', ratio: 1, group: 'shape' },
  { id: 'heart', name: '愛心', ratio: 0.9, group: 'shape' },
  { id: 'shard', name: '撕小片', ratio: 0.72, group: 'shape' },
  { id: 'confetti', name: '小碎塊', ratio: 0.62, group: 'shape' },
  { id: 'cross', name: '交叉 X', ratio: 0.8, group: 'shape' },
];
export const tapeAspect = (shape) => (TAPE_SHAPES.find((s) => s.id === shape) || TAPE_SHAPES[0]).ratio;
export const TAPE_RATIO = 0.27; // 舊介面：長條的高／寬
export const TAPE_SHAPE_GROUPS = [['strip', '長條'], ['shape', '造型']];
const CUSTOM_SHAPES = new Set(['triangle', 'corner', 'pennant', 'dot', 'heart', 'shard', 'chip']);

// =====================================================================
// 2. 材質
// =====================================================================
// alpha：不透明度；kd：皺褶明暗強度；ks／sh：光澤；noise：細皺紋（相對高度）；end：兩端（torn 撕、cut 剪、fray 鬚邊、pinked 鋸齒）
const MAT = {
  washi: { alpha: 0.86, kd: 1.15, ks: 0.22, sh: 16, noise: 0.010, ns: 0.3, end: 'torn', fringe: 'fiber', tex: 'washi', shadow: 0.16, cloud: 0.12 },
  paper: { alpha: 1, kd: 1.25, ks: 0.06, sh: 8, noise: 0.008, ns: 0.35, end: 'torn', fringe: 'paper', tex: 'paper', shadow: 0.26 },
  silk: { alpha: 0.93, kd: 0.9, ks: 0.25, sh: 9, calm: true, noise: 0.004, ns: 0.4, end: 'fray', tex: 'silk', shadow: 0.2 },
  satin: { alpha: 0.98, kd: 0.85, ks: 0.35, sh: 30, calm: true, noise: 0.003, ns: 0.5, end: 'cut', tex: 'satin', shadow: 0.24 },
  plastic: { alpha: 0.9, kd: 0.55, ks: 0.8, sh: 70, calm: true, long: true, hl: 0.85, sat: 1.25, noise: 0.003, ns: 0.5, end: 'cut', tex: null, shadow: 0.1 },
  // 布料（參考圖 35、36）：fab＝織紋畫法；fringe＝兩端鬚邊長度（相對膠帶高）；edgeFray＝長邊也有線頭
  velvet: { alpha: 1, kd: 0.6, ks: 0, sh: 1, noise: 0.005, ns: 0.35, end: 'fray', fab: 'cord', shadow: 0.3, fringe: 0.025, fuzz: true }, // 燈芯絨（舊 id 沿用）
  linen: { alpha: 0.98, kd: 0.95, ks: 0.03, sh: 6, noise: 0.006, ns: 0.4, end: 'fray', fab: 'linen', shadow: 0.22, fringe: 0.06, edgeFray: 0.35, frayAmp: 0.9 },
  cotton: { alpha: 0.9, kd: 0.9, ks: 0.02, sh: 6, calm: true, noise: 0.022, ns: 0.75, end: 'fray', fab: 'gauze', shadow: 0.14, fringe: 0.07, edgeFray: 0.6, wavy: true }, // 紗布（舊 id 沿用）
  seersucker: { alpha: 1, kd: 1.1, ks: 0.04, sh: 6, noise: 0.004, ns: 0.4, end: 'fray', fab: 'seer', pucker: true, shadow: 0.22, fringe: 0.04 },
  burlap: { alpha: 0.97, kd: 0.9, ks: 0.02, sh: 5, noise: 0.008, ns: 0.4, end: 'fray', fab: 'burlap', shadow: 0.22, fringe: 0.13, edgeFray: 1 },
  mesh: { alpha: 1, kd: 0.8, ks: 0.02, sh: 5, calm: true, noise: 0.01, ns: 0.6, end: 'fray', fab: 'mesh', shadow: 0.2, fringe: 0.12, edgeFray: 0.9, wavy: true, frayAmp: 0.6 }, // 粗紗網格（圖 35 黃、綠）：線之間是空的
  cloth: { alpha: 1, kd: 0.85, ks: 0.25, sh: 10, metal: 0.1, noise: 0.012, ns: 0.3, end: 'pinked', tex: 'scrim', shadow: 0.28 },
};
// 材質建議配色（[底色, 花紋色]）：選了這個材質時，介面可以把它們排在配色最前面／當預設
export const TAPE_MATERIAL_COLORWAYS = {
  velvet: [['#7d8a2e', '#e9dfc4'], ['#7a2a35', '#f0d9c8'], ['#c9962e', '#5a4020'], ['#3f4a5c', '#e9dfc4']],
  seersucker: [['#f6f1e6', '#8fb3e0'], ['#f6f1e6', '#e58f9b'], ['#f6f1e6', '#93ad6e']],
  burlap: [['#e7b9b3', '#b8665c'], ['#cfb48a', '#7a5636'], ['#a9b98a', '#5f6a3a']],
  mesh: [['#efd77a', '#c9a93a'], ['#b4c85a', '#7f9a3a'], ['#f6f1e4', '#c9bfa8']],
  linen: [['#ece6d8', '#8a7a62'], ['#d9cbb0', '#6d5a40'], ['#c9d3d6', '#5b6a70']],
  cotton: [['#f1ead8', '#93bf4b'], ['#f6f1e4', '#e58f9b'], ['#f1ead8', '#8fb3e0']],
};
export const TAPE_MATERIALS = [
  ['washi', '和紙'], ['paper', '紙'], ['silk', '絲綢'], ['satin', '緞面'], ['plastic', '塑膠'],
  ['velvet', '燈芯絨'], ['linen', '亞麻'], ['cotton', '紗布'], ['seersucker', '泡泡紗'], ['burlap', '粗麻布'], ['mesh', '粗紗網'], ['cloth', '布膠帶'],
];

// =====================================================================
// 3. 花紋（colors：[底色, 花紋色, 輔色]；colorways：可換的配色；多出來的顏色是調色盤）
// kind 是舊版的 pattern 名稱，舊存檔用得到
// =====================================================================
const pat = (id, name, kind, colorways, extra = {}) => ({
  id, name, kind, pattern: kind, colors: colorways[0], colorways, color: colorways[0][0], ink: colorways[0][1] || colorways[0][0], ...extra,
});
export const TAPE_PATTERNS = [
  pat('tp_plain', '素色', 'plain', [['#efe3cb', '#f2c230'], ['#f2c230', '#efe3cb'], ['#6fa6c9', '#efe3cb'], ['#b8322f', '#f2c4c0'], ['#93bf4b', '#efe3cb'], ['#3fa9d5', '#f2c230'], ['#ef69a8', '#f6d9e6'], ['#a8bf7e', '#efe3cb'], ['#cfe0ea', '#f2c4c0'], ['#f3c6c4', '#cfe0ea'], ['#d877c4', '#f2c230'], ['#4a4b50', '#f3d77a']], { group: 'plain' }),
  pat('tp_clear', '霧面透明', 'plain', [['#ffffff', '#f2c230'], ['#e9f3f7', '#ffffff'], ['#fff4e0', '#ffffff'], ['#f7e6ee', '#ffffff']], { alpha: 0.55 , group: 'plain' }),
  pat('tp_dots', '大圓點', 'dots', [['#ef7b6d', '#fbf6ee'], ['#f2c94c', '#fbf6ee'], ['#f4a742', '#fbe7a4'], ['#9cb9d0', '#fbf6ee'], ['#a8bf7e', '#fbf6ee'], ['#f4b6c2', '#fbf6ee']], { group: 'stripe' }),
  pat('tp_dots_s', '小圓點', 'dots_s', [['#f4eee0', '#2b2622'], ['#f4a9bd', '#fbf6ee'], ['#efe3cb', '#b8322f'], ['#cfe0ea', '#5b7fa6'], ['#2b2622', '#f4eee0']], { group: 'stripe' }),
  pat('tp_speckle', '亂點點', 'speckle', [['#fbf6dc', '#5b5752'], ['#f6dc8c', '#c9d4e0'], ['#f6e2e2', '#d4524a'], ['#e3ead3', '#6f7f56']], { group: 'stripe' }),
  pat('tp_diamond', '彩色鑽石點', 'diamond', [['#f4eee0', '#CB8875', '#9CB9D0', '#A6B58A', '#E9D79A'], ['#f8f6f1', '#ef8fae', '#f2c94c', '#9cc5e0', '#a8cf8e', '#c7a6e0'], ['#f4eee0', '#b8322f', '#2f5f9e']], { group: 'motif' }),
  pat('tp_plaid', '格紋', 'plaid', [['#e6dcc4', '#7fb3ae', '#7a5a48'], ['#ecdcd0', '#d98c8c', '#6d4c3d'], ['#f1e6cf', '#9cb9d0', '#c0503f'], ['#e4ddc8', '#a6b58a', '#5f4a3a'], ['#f2e4c6', '#e0b25c', '#7b4a33']], { group: 'check' }),
  pat('tp_gingham', '千鳥格', 'gingham', [['#f6f1e4', '#93ad6e'], ['#fbf3ee', '#e58f9b'], ['#f6f1e4', '#6f9cc4'], ['#f6f1e4', '#d4a24a'], ['#f6f1e4', '#2e2a26'], ['#fbf3ee', '#d6433a']], { group: 'check' }),
  pat('tp_finecheck', '細格布', 'finecheck', [['#fbeee9', '#ef9fa6'], ['#f6e0a0', '#a07a52'], ['#eef3f6', '#8fb3d3'], ['#f3f4ea', '#93ad6e'], ['#fbeee9', '#c9356a']], { group: 'check' }),
  pat('tp_checker', '棋盤格', 'checker', [['#f6f3ea', '#1f6e3a'], ['#f6f3ea', '#2a55b8'], ['#f7e9e4', '#e06a6a'], ['#f6f3ea', '#2b2622'], ['#f8eecf', '#b9b236']], { group: 'check' }),
  pat('tp_grid', '方格紙', 'grid', [['#f7f4ea', '#7cae3e'], ['#f7f4ea', '#3a3530'], ['#fbeee9', '#e98f8a'], ['#d9b88f', '#7a5636'], ['#f8e3a0', '#2f8a4a', '#a9b4cf'], ['#fff6e3', '#f0a39a']], { group: 'check' }),
  pat('tp_madras', '粉紅格紋', 'madras', [['#f2a18f', '#d4524a', '#fbe6dc'], ['#c9dde7', '#5b84a8', '#f4efe6'], ['#e9e2c6', '#8aa25c', '#fff8e8']], { group: 'check' }),
  pat('tp_crosshatch', '交叉網紋', 'crosshatch', [['#f3ead8', '#6b4a3a'], ['#fbeee9', '#d9547a'], ['#eef0e4', '#5f7a52'], ['#f6dc8c', '#9a6a2a']], { group: 'check' }),
  pat('tp_stripe', '斜條紋', 'stripes', [['#f5f2ea', '#6ea6cf'], ['#fbf5dc', '#f2d64b'], ['#f7ecea', '#e58f9b'], ['#f5f2ea', '#a8bf7e'], ['#e8f1ec', '#4f9a82']], { group: 'stripe' }),
  pat('tp_vstripe', '直條紋', 'vstripe', [['#f7f1e6', '#d6433a'], ['#fbeef0', '#ec9bb0'], ['#f4efe2', '#2a55b8'], ['#f4efe2', '#93ad6e']], { group: 'stripe' }),
  pat('tp_hearts', '小愛心', 'hearts', [['#e7a3b3', '#c2334f'], ['#f7d7de', '#e8657f'], ['#f4eee0', '#d6433a'], ['#cfe0ea', '#f6f1e8']], { group: 'motif' }),
  pat('tp_heartline', '線條愛心', 'heartline', [['#8d9a6a', '#2f3326'], ['#f3c6c4', '#e2574c'], ['#ecebe2', '#3a3530']], { group: 'motif' }),
  pat('tp_berry', '草莓', 'berry', [['#f8eed6', '#cf2f37'], ['#f6d7dc', '#cf2f37'], ['#e9f0dc', '#d6433a'], ['#fbf3e2', '#e26a8d']], { group: 'motif' }),
  pat('tp_stars', '星星', 'stars', [['#cbbfe6', '#fff1a8'], ['#2f3b5c', '#f2d46b'], ['#f4eee0', '#e0a02c'], ['#cfe0ea', '#ffffff']], { group: 'motif' }),
  pat('tp_argyle', '菱格', 'argyle', [['#f2b928', '#df6f9b'], ['#a8c7e6', '#f6f1e4'], ['#a8bf7e', '#f4e2a1'], ['#f3c6c4', '#b8322f']], { group: 'check' }),
  pat('tp_stitch', '縫線', 'stitch', [['#fbf6dc', '#d6433a'], ['#f6e39a', '#5b7fa6'], ['#a8bf7e', '#fbf6ee'], ['#4a4b50', '#f3d77a']], { group: 'fabric' }),
  pat('tp_flower', '小碎花', 'flowers', [['#6d8189', '#efe6cf', '#a9b78a'], ['#fff0a6', '#ff9fb8', '#9cc07a'], ['#f4eee0', '#d97a8a', '#8fae6e'], ['#3c4a3a', '#f2d9a8', '#c8705a']], { group: 'motif' }),
  pat('tp_kraft', '牛皮紙', 'kraft', [['#d6b48a', '#9c7650'], ['#c9a275', '#6d4f33'], ['#e6cfa8', '#a98458']], { group: 'fabric' }),
  pat('tp_duct', '銀色布膠帶', 'plain', [['#9a9c9e', '#6e7175'], ['#7e8184', '#55585c'], ['#c7c2b4', '#8f8a7c'], ['#3c3d40', '#222']], { material: 'cloth' , group: 'fabric' }),
  pat('tp_lace', '蕾絲', 'lace', [['#fbf8f1', '#fbf8f1'], ['#f6e3e6', '#f6e3e6'], ['#efe6d2', '#efe6d2']], { material: 'paper' , group: 'fabric' }),
  pat('tp_rainbow', '彩虹', 'rainbow', [['#CB8875', '#E9D79A', '#A6B58A', '#9CB9D0', '#A99BC5', '#e0ab92'], ['#e7a3b3', '#f2d58c', '#bcd3a0', '#a9c7dc', '#c9b8de']], { group: 'stripe' }),
  // ---- v13 新花紋（手畫感，參考圖 11、13、14、25、28、30、31、32）----
  pat('tp_crayonchk', '蠟筆棋盤', 'crayonchk', [['#f6f1e4', '#C9503E'], ['#f6f1e4', '#3D5FA3'], ['#f6f1e4', '#B4C85A'], ['#fbeee9', '#D46F8C']], { group: 'check' }),
  pat('tp_stitchcheck', '格紋縫線', 'stitchcheck', [['#fbeee9', '#ef9fa6', '#3f8a3a'], ['#f6e39a', '#a07a52', '#C9503E'], ['#eef3f6', '#8fb3d3', '#C9503E'], ['#F4EEDF', '#A6B58A', '#655047']], { group: 'check' }),
  pat('tp_pindot', '針點', 'pindot', [['#fbf6dc', '#6b6660'], ['#F4EEDF', '#C9503E'], ['#CFE0EA', '#3D5FA3'], ['#E9D79A', '#655047']], { group: 'stripe' }),
  pat('tp_diag', '斜線網', 'diag', [['#F4EEDF', '#6F9A58'], ['#fbeee9', '#C9503E'], ['#E9D79A', '#655047'], ['#CFE0EA', '#3D5FA3']], { group: 'stripe' }),
  pat('tp_wave', '波浪條紋', 'wave', [['#F4EEDF', '#9CB9D0'], ['#F4EEDF', '#D46F8C'], ['#E8C04E', '#F4EEDF'], ['#A6B58A', '#F4EEDF']], { group: 'stripe' }),
  pat('tp_dstripe', '細雙條紋', 'dstripe', [['#F4EEDF', '#C9503E'], ['#CFE0EA', '#3D5FA3'], ['#f6e0e4', '#D46F8C'], ['#E9D79A', '#655047']], { group: 'stripe' }),
  pat('tp_star8', '八角星', 'star8', [['#655047', '#F4EEDF'], ['#2E3B58', '#E9D79A'], ['#3D5FA3', '#F4EEDF'], ['#F4EEDF', '#CB8875']], { group: 'motif' }),
  pat('tp_radflower', '放射小花', 'radflower', [['#F4EEDF', '#C9503E', '#E8C04E'], ['#CFE0EA', '#3D5FA3', '#E8C04E'], ['#E9D79A', '#D46F8C', '#C9503E'], ['#A6B58A', '#F4EEDF', '#E8C04E']], { group: 'motif' }),
  pat('tp_cherry', '櫻桃', 'cherry', [['#F4EEDF', '#C9503E', '#6F9A58'], ['#f6d7dc', '#C9503E', '#3E5B45'], ['#CFE0EA', '#C9503E', '#6F9A58'], ['#E9D79A', '#C9503E', '#3E5B45']], { group: 'motif' }),
  pat('tp_pencil', '色鉛筆塗', 'pencil', [['#F4EEDF', '#9CB9D0'], ['#F4EEDF', '#CB8875'], ['#F4EEDF', '#A99BC5'], ['#F4EEDF', '#A6B58A'], ['#F4EEDF', '#655047']], { group: 'plain' }),
  pat('tp_watercolor', '水彩暈', 'watercolor', [['#fbf8f0', '#9CB9D0'], ['#fbf8f0', '#EDB7C0'], ['#fbf8f0', '#E9D79A'], ['#fbf8f0', '#A6B58A'], ['#fbf8f0', '#A99BC5']], { group: 'plain' }),
  pat('tp_printleaf', '版畫葉', 'printleaf', [['#F4EEDF', '#9DC044'], ['#F4EEDF', '#8FB0C9'], ['#F4EEDF', '#CB8875'], ['#CFE0EA', '#9DC044']], { group: 'motif' }),
];
// v13 新配色（底／花紋）：加到兩色花紋的配色後面
const CW_V13 = [['#F4EEDF', '#C9503E'], ['#E8C04E', '#D46F8C'], ['#A6B58A', '#F4EEDF'], ['#CFE0EA', '#ffffff'], ['#1F6E3A', '#ffffff'], ['#3D5FA3', '#ffffff'], ['#C9503E', '#ffffff'], ['#9CB9D0', '#E9D79A'], ['#B4C85A', '#CFE6F0'], ['#655047', '#F4EEDF'], ['#F2B928', '#FBF0B8']];
const NO_EXTRA = new Set(['tp_rainbow', 'tp_diamond', 'tp_duct', 'tp_lace', 'tp_clear', 'tp_kraft', 'tp_watercolor', 'tp_pencil']);
for (const p of TAPE_PATTERNS) if (!NO_EXTRA.has(p.id)) for (const c of CW_V13) if (!p.colorways.some((w) => w[0].toLowerCase() === c[0].toLowerCase() && (w[1] || '').toLowerCase() === c[1].toLowerCase())) p.colorways.push(p.colorways[0].length > 2 && p.colorways[0][2] ? [...c, p.colorways[0][2]] : c);
export const TAPE_PATTERN_GROUPS = [['plain', '素色'], ['check', '格紋'], ['stripe', '條紋點點'], ['motif', '圖案'], ['fabric', '布與紙']];
export const TAPES = TAPE_PATTERNS; // 舊介面
export const TAPE_COLORWAYS = Object.fromEntries(TAPE_PATTERNS.map((p) => [p.id, p.colorways]));
export const TAPE_COLORS = ['#efe3cb', '#f2c230', '#6fa6c9', '#b8322f', '#93bf4b', '#3fa9d5', '#ef69a8', '#a8bf7e', '#cfe0ea', '#f3c6c4', '#ef7b6d', '#d6b48a', '#9a9c9e', '#4a4b50', '#ffffff'];
const KIND_ID = { dots: 'tp_dots', hearts: 'tp_hearts', stripes: 'tp_stripe', gingham: 'tp_gingham', grid: 'tp_grid', stars: 'tp_stars', flowers: 'tp_flower', lace: 'tp_lace', plain: 'tp_plain', rainbow: 'tp_rainbow', kraft: 'tp_kraft' };
export const tapeOf = (id) => TAPE_PATTERNS.find((t) => t.id === id) || TAPE_PATTERNS.find((t) => t.id === KIND_ID[id]) || TAPE_PATTERNS[0];

// =====================================================================
// 雜訊與材質貼圖（快取）
// =====================================================================
function lattice(seed, G = 64) {
  const r = rng(seed), a = new Float32Array(G * G);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return (x, y) => {
    const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % G) + G) % G, y0 = ((yi % G) + G) % G, x1 = (x0 + 1) % G, y1 = (y0 + 1) % G;
    const a0 = a[y0 * G + x0] + (a[y0 * G + x1] - a[y0 * G + x0]) * sx, a1 = a[y1 * G + x0] + (a[y1 * G + x1] - a[y1 * G + x0]) * sx;
    return a0 + (a1 - a0) * sy;
  };
}
const fbm = (nz) => (x, y) => nz(x, y) * 0.55 + nz(x * 2.1 + 17, y * 2.1 + 5) * 0.28 + nz(x * 4.3 + 3, y * 4.3 + 31) * 0.17;

// 快取的貼圖轉成 ImageBitmap：createPattern 用 canvas 每次都要整張複製一份，ImageBitmap 不用（縮圖省很多）
function frozen(c) {
  try {
    if (typeof OffscreenCanvas === 'undefined') return c;
    const o = new OffscreenCanvas(c.width, c.height), g = o.getContext('2d');
    g.drawImage(c, 0, 0);
    const bm = o.transferToImageBitmap();
    c.width = 0;
    return bm;
  } catch (e) { return c; }
}
const newCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, w); c.height = max(1, h); return c; };
const texCache = new Map();
// 貼圖都是「淺色／深色＋透明度」，疊在膠帶上（source-atop），所以和顏色無關、可以共用
function tex(name) {
  if (texCache.has(name)) return texCache.get(name);
  const S = name === 'scrim' ? 96 : 256, c = newCanvas(S, S), g = c.getContext('2d'), r = rng(name.length * 977 + name.charCodeAt(0));
  const id = g.createImageData(S, S), px = id.data;
  const put = (x, y, light, a) => {
    const i = ((y % S) * S + (x % S)) * 4;
    const v = light ? 255 : 30;
    px[i] = v; px[i + 1] = light ? 252 : 22; px[i + 2] = light ? 245 : 15; px[i + 3] = clamp(round(a * 255), 0, 255);
  };
  const lat = {}, nzS = (x, y, s) => (lat[s] || (lat[s] = lattice(name.length * 31 + 7 + s, s)))((x / S) * s, (y / S) * s); // 每個頻率一張剛好 s 格的網格 → 貼圖接縫看不出來
  if (name === 'grain' || name === 'paper' || name === 'washi' || name === 'kraft') {
    const k = name === 'paper' ? 0.3 : name === 'kraft' ? 0.38 : 0.2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const cl = nzS(x, y, 8) - 0.5, v = r() - 0.5 + cl * 0.5;
      put(x, y, v > 0, abs(v) * k);
    }
    g.putImageData(id, 0, 0);
    if (name !== 'grain') {
      // 纖維：細長、微彎；和紙多而長（淺色），紙張短而少，牛皮紙偏深
      const n = name === 'washi' ? 700 : name === 'kraft' ? 260 : 120;
      for (let i = 0; i < n; i++) {
        const light = name === 'kraft' ? r() < 0.4 : r() < 0.78;
        g.strokeStyle = light ? `rgba(255,253,246,${0.1 + r() * 0.2})` : `rgba(60,40,25,${0.05 + r() * 0.1})`;
        g.lineWidth = 0.3 + r() * (name === 'washi' ? 0.5 : 0.6);
        const L = (name === 'washi' ? 5 : 4) + r() * (name === 'washi' ? 22 : 12), a = r() * PI * 2, x = r() * S, y = r() * S;
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
          g.beginPath(); g.moveTo(x + ox, y + oy);
          g.quadraticCurveTo(x + ox + cos(a) * L * 0.5 + (r() - 0.5) * 8, y + oy + sin(a) * L * 0.5 + (r() - 0.5) * 8, x + ox + cos(a + 0.3) * L, y + oy + sin(a + 0.3) * L);
          g.stroke();
        }
      }
      // 紙裡的小雜點（參考圖 24 米色和紙）
      for (let i = 0; i < (name === 'washi' ? 60 : 110); i++) { g.fillStyle = `rgba(80,60,40,${0.1 + r() * 0.2})`; g.fillRect(r() * S, r() * S, 0.8 + r(), 0.8 + r()); }
    }
  } else if (name === 'pile') { // 燈芯絨的絨毛倒向、粗麻布的染色不均：大片柔和的亮暗（±12% 左右）
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = (nzS(x, y, 8) * 0.7 + nzS(x, y, 16) * 0.3 - 0.5) * 0.75; put(x, y, v > 0, abs(v)); }
    g.putImageData(id, 0, 0);
  } else if (name === 'cloud') { // 和紙的厚薄不均（用來擦掉一點透明度）
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = nzS(x, y, 4) * 0.6 + nzS(x, y, 16) * 0.4; put(x, y, true, clamp((v - 0.35) * 1.3, 0, 1)); }
    g.putImageData(id, 0, 0);
  } else if (name === 'silk') { // 很細的橫向絲線
    for (let y = 0; y < S; y++) {
      const row = (r() - 0.5) * 0.07 + (y % 2 ? 0.04 : -0.03);
      for (let x = 0; x < S; x++) { const v = row + (nzS(x, y, 32) - 0.5) * 0.12; put(x, y, v > 0, abs(v)); }
    }
    g.putImageData(id, 0, 0);
  } else if (name === 'satin') {
    for (let y = 0; y < S; y++) { const row = (r() - 0.5) * 0.08; for (let x = 0; x < S; x++) put(x, y, row > 0, abs(row)); }
    g.putImageData(id, 0, 0);
  } else if (name === 'linen' || name === 'cotton') {
    // 平織：每格輪流是經線或緯線在上面；亞麻的線粗細不均（竹節），棉布細而平均
    const P = name === 'linen' ? 4 : 3, rowK = [], colK = [];
    for (let i = 0; i < S / P; i++) { rowK.push((name === 'linen' ? 0.55 : 0.85) + r() * (name === 'linen' ? 0.9 : 0.3)); colK.push((name === 'linen' ? 0.6 : 0.85) + r() * (name === 'linen' ? 0.8 : 0.3)); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const cx = floor(x / P), cy = floor(y / P), fx = (x % P + 0.5) / P, fy = (y % P + 0.5) / P;
      const horiz = (cx + cy) % 2 === 0;
      const prof = horiz ? sin(PI * fy) : sin(PI * fx), k = horiz ? rowK[cy] : colK[cx];
      const slub = name === 'linen' ? (nzS(x, y * (horiz ? 0.25 : 1), 16) - 0.5) * 0.5 : 0;
      const v = (prof - 0.62) * 0.55 * k + slub * 0.4 + (r() - 0.5) * 0.08;
      put(x, y, v > 0, min(0.6, abs(v) * (name === 'linen' ? 1.1 : 0.8)));
    }
    g.putImageData(id, 0, 0);
  } else if (name === 'velvet') { // 絨毛：細碎的深淺＋壓痕的大片明暗
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = (nzS(x, y, 4) - 0.5) * 0.14 + (nzS(x, y, 32) - 0.5) * 0.2 + (r() - 0.5) * 0.2;
      put(x, y, v > 0, abs(v) * 0.9);
    }
    g.putImageData(id, 0, 0);
  } else if (name === 'scrim') { // 布膠帶裡的布紋：細細的經緯線壓紋
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = y % 4 === 0 ? 0.26 : y % 4 === 1 ? -0.18 : 0, b = x % 3 === 0 ? 0.17 : x % 3 === 1 ? -0.12 : 0;
      const v = a + b + (r() - 0.5) * 0.12;
      put(x, y, v > 0, abs(v));
    }
    g.putImageData(id, 0, 0);
  }
  const fc = frozen(c);
  texCache.set(name, fc);
  return fc;
}
// 在離屏畫布上（像素座標）把貼圖鋪滿
function overlayTex(t, name, CW, CH, scale, alpha = 1, op = 'source-atop') {
  const p = t.createPattern(tex(name), 'repeat');
  if (p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix().scale(scale));
  t.save(); t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = op; t.globalAlpha = alpha; t.fillStyle = p; t.fillRect(0, 0, CW, CH);
  t.restore();
}

// =====================================================================
// 花紋（畫在「攤平」的膠帶上：x 從左到右、y 從 -u/2 到 u/2，u = 膠帶高）
// 手畫感（參考圖 31、32）：格線、條紋的邊會微微抖動，不是尺畫的直線
// =====================================================================
function heartPath(t, x, y, s) {
  t.moveTo(x, y + s * 0.42);
  t.bezierCurveTo(x - s * 0.95, y - s * 0.18, x - s * 0.42, y - s * 0.9, x, y - s * 0.32);
  t.bezierCurveTo(x + s * 0.42, y - s * 0.9, x + s * 0.95, y - s * 0.18, x, y + s * 0.42);
  t.closePath();
}
function starPath(t, x, y, s, rot = 0) {
  for (let i = 0; i < 10; i++) {
    const a = -PI / 2 + rot + (i * PI) / 5, rr = i % 2 ? s * 0.45 : s;
    t.lineTo(x + rr * cos(a), y + rr * sin(a));
  }
  t.closePath();
}
// 手畫的帶子：沿著 axis 方向的長條，兩邊微抖
function wobBand(t, vertical, pos, wd, a0, a1, r, amp) {
  const N = max(4, ceil((a1 - a0) / (amp * 30 || 1))), ph1 = r() * 9, ph2 = r() * 9, f = (2 * PI) / (amp * 160 || 1);
  const e1 = [], e2 = [];
  for (let i = 0; i <= N; i++) {
    const s = a0 + ((a1 - a0) * i) / N;
    e1.push([s, pos + amp * sin(s * f + ph1)]);
    e2.push([s, pos + wd + amp * sin(s * f * 1.3 + ph2)]);
  }
  const P = [...e1, ...e2.reverse()];
  t.beginPath();
  P.forEach(([s, q], i) => (vertical ? (i ? t.lineTo(q, s) : t.moveTo(q, s)) : i ? t.lineTo(s, q) : t.moveTo(s, q)));
  t.closePath(); t.fill();
}
// 花紋大小：每種花紋的「特徵尺寸」＝ coef × u（u＝花紋基準：形狀原本的高 × 花紋大小），
// 再用膠帶實際高 H 的絕對上下限夾住（美術總監 v13 規格），輸出時至少 3px。
const PAT_SIZE = {
  dots: [0.33, 0.15, 0.7], dots_s: [0.075, 0.06, 0.2], pindot: [0.07, 0.06, 0.2], speckle: [0.036, 0.02, 0.1],
  gingham: [0.25, 0.1, 0.5, 6], finecheck: [0.085, 0.06, 0.5, 6], checker: [0.2, 0.1, 0.5], crayonchk: [0.24, 0.1, 0.5], grid: [0.155, 0.1, 0.5],
  stitchcheck: [0.25, 0.1, 0.5, 6], diamond: [0.34, 0.1, 0.5], crosshatch: [0.075, 0.05, 0.3], argyle: [0.25, 0.15, 0.8],
  stripes: [0.26, 0.15, 0.8], vstripe: [0.3, 0.15, 0.8], wave: [0.3, 0.15, 0.8], dstripe: [0.4, 0.15, 0.8], diag: [0.12, 0.08, 0.5], rainbow: [0.3, 0.15, 0.8],
  plaid: [0.44, 0.5, 1.6], madras: [0.5, 0.5, 1.6],
  hearts: [0.2, 0.12, 0.8], heartline: [0.6, 0.4, 1.2], berry: [0.3, 0.25, 0.8], stars: [0.15, 0.1, 0.6], flowers: [0.13, 0.08, 0.6],
  star8: [0.32, 0.25, 0.8], radflower: [0.32, 0.25, 0.8], cherry: [0.36, 0.25, 0.8], printleaf: [0.42, 0.25, 0.8], watercolor: [0.5, 0.3, 1.2], stitch: [0.2, 0.12, 0.6],
};
export function patUnit(kind, u, H, k = 4) {
  const d = PAT_SIZE[kind];
  if (!d) return H;
  const f = max(clamp(d[0] * u, d[1] * H, d[2] * H), (d[3] || 3) / k); // 第 4 個數：最小像素（千鳥格一個循環是兩格，至少 6px → 一格 3px）
  return f / d[0];
}
// hRef：夾花紋大小用的「膠帶高」（色紙整張鋪花紋時，範圍比膠帶高很多，要另外給）
function drawPattern(t, kind, x0, y0, W, H, u, cols, r, k = 4, wavy = 1, hRef = H) {
  const [base, ink = base, acc] = cols, x1 = x0 + W, y1 = y0 + H;
  u = patUnit(kind, u ?? hRef, hRef, k);
  const wob = u * 0.006, LW = 0.025 * hRef, A = (W * H) / (u * u); // LW：線寬跟膠帶高走，不跟花紋大小；A：面積換算數量
  t.fillStyle = base; t.fillRect(x0, y0, W, H);
  t.fillStyle = ink; t.strokeStyle = ink;
  switch (kind) {
    case 'dots': { // 參考圖 24 紅底白點：兩排大點交錯，邊緣切掉
      const sp = u * 0.47, R = u * 0.165;
      for (let j = -1, y = y0 + u * 0.18; y < y1 + sp; y += sp * 0.86, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        t.beginPath(); t.ellipse(x + (r() - 0.5) * u * 0.01, y, R * (1 + (r() - 0.5) * 0.04), R * (1 + (r() - 0.5) * 0.04), r(), 0, PI * 2); t.fill();
      }
      break;
    }
    case 'dots_s': {
      const sp = u * 0.17;
      for (let j = 0, y = y0 + sp * 0.4; y < y1 + sp; y += sp * 0.87, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        t.beginPath(); t.arc(x + (r() - 0.5) * u * 0.012, y + (r() - 0.5) * u * 0.012, u * (0.034 + r() * 0.008), 0, PI * 2); t.fill();
      }
      break;
    }
    case 'speckle': { // 參考圖 32：不規則的小點
      const n = A * 70;
      for (let i = 0; i < n; i++) { t.beginPath(); t.ellipse(x0 + r() * W, y0 + r() * H, u * (0.012 + r() * 0.012), u * (0.01 + r() * 0.01), r() * 3, 0, PI * 2); t.fill(); }
      break;
    }
    case 'diamond': { // 參考圖 24：白圓點之間露出彩色四角星
      const sp = u * 0.34, pal = cols.slice(1).filter(Boolean);
      // 顏色沿斜線輪替；圓點小一點 → 四角星比較胖、凹得比較淺（和參考圖的商品花紋不同）
      for (let j = 0, y = y0 - sp; y < y1 + sp; y += sp, j++) for (let i = 0, x = x0 - sp; x < x1 + sp; x += sp, i++) {
        t.fillStyle = pal[(i + 2 * j) % pal.length];
        const s = sp * 0.8; t.fillRect(x + sp / 2 - s / 2, y + sp / 2 - s / 2, s, s);
      }
      t.fillStyle = base;
      for (let y = y0; y < y1 + sp; y += sp) for (let x = x0; x < x1 + sp; x += sp) { t.beginPath(); t.arc(x, y, sp * 0.405, 0, PI * 2); t.fill(); }
      break;
    }
    case 'plaid': { // 參考圖 24：米底＋霧綠寬帶＋咖啡色雙細線
      if (u * k < 24) { // 太細（細長條、縮圖）：細線會疊成摩爾紋 → 改用千鳥格的畫法，線距至少 3px
        const P = max(u * 0.3, 6 / k);
        t.globalAlpha = 0.6;
        for (let x = x0; x < x1 + P; x += P) wobBand(t, true, x, P / 2, y0, y1, r, 0);
        for (let y = y0; y < y1 + P; y += P) wobBand(t, false, y, P / 2, x0, x1, r, 0);
        t.globalAlpha = 0.7; t.fillStyle = acc || mix(ink, '#000', 0.4);
        for (let x = x0 + P * 0.75; x < x1 + P; x += P * 2) wobBand(t, true, x, 1 / k, y0, y1, r, 0);
        t.globalAlpha = 1;
        break;
      }
      const P = u * 0.44;
      t.globalAlpha = 0.72;
      for (let x = x0; x < x1 + P; x += P) wobBand(t, true, x, P * 0.42, y0, y1, r, wob);
      for (let y = y0 + P * 0.2; y < y1 + P; y += P) wobBand(t, false, y, P * 0.42, x0, x1, r, wob);
      t.globalAlpha = 0.85; t.fillStyle = acc || mix(ink, '#000', 0.4);
      const lw = max(LW * 0.7, 1 / k);
      for (let x = x0 + P * 0.62; x < x1 + P; x += P) { wobBand(t, true, x, lw, y0, y1, r, wob); wobBand(t, true, x + lw * 3, lw, y0, y1, r, wob); }
      for (let y = y0 + P * 0.82; y < y1 + P; y += P) { wobBand(t, false, y - P, lw, x0, x1, r, wob); wobBand(t, false, y - P + lw * 3, lw, x0, x1, r, wob); }
      t.globalAlpha = 1;
      break;
    }
    case 'gingham': case 'finecheck': { // 兩個方向的半透明帶子，交會處比較深
      const P = kind === 'gingham' ? u * 0.25 : u * 0.085;
      t.globalAlpha = kind === 'gingham' ? 0.5 : 0.55;
      for (let x = x0; x < x1 + P; x += P) wobBand(t, true, x, P / 2, y0, y1, r, wob);
      for (let y = y0; y < y1 + P; y += P) wobBand(t, false, y, P / 2, x0, x1, r, wob);
      t.globalAlpha = 1;
      break;
    }
    case 'checker': {
      const P = u * 0.2;
      for (let j = 0, y = y0; y < y1; y += P, j++) for (let i = 0, x = x0; x < x1 + P; x += P, i++) if ((i + j) % 2 === 0) {
        t.beginPath();
        const q = () => (r() - 0.5) * wob * 2;
        t.moveTo(x + q(), y + q()); t.lineTo(x + P + q(), y + q()); t.lineTo(x + P + q(), y + P + q()); t.lineTo(x + q(), y + P + q()); t.closePath(); t.fill();
      }
      break;
    }
    case 'grid': { // 方格紙；參考圖 32 奶油黃方格紙：直線是花紋色、橫線是輔色
      const P = u * 0.155, lw = max(LW * 0.8, 0.8 / k);
      for (let x = x0 + P * 0.5; x < x1; x += P) wobBand(t, true, x, lw, y0, y1, r, wob * 0.6);
      t.fillStyle = acc || ink;
      for (let y = y0 + P * 0.35; y < y1; y += P) wobBand(t, false, y, lw, x0, x1, r, wob * 0.6);
      break;
    }
    case 'madras': { // 參考圖 25 粉紅格紋：粗細不同的線
      const P = u * 0.5;
      for (const [o, w, a, c] of [[0, 0.1, 0.45, ink], [0.16, 0.025, 0.8, ink], [0.22, 0.025, 0.8, ink], [0.5, 0.02, 0.9, acc || '#fff'], [0.7, 0.05, 0.35, ink]]) {
        t.globalAlpha = a; t.fillStyle = c;
        for (let x = x0 + o * P; x < x1 + P; x += P) wobBand(t, true, x, w * P, y0, y1, r, wob);
        for (let y = y0 + o * P; y < y1 + P; y += P) wobBand(t, false, y - P * 0.3, w * P, x0, x1, r, wob);
      }
      t.globalAlpha = 1;
      break;
    }
    case 'crosshatch': { // 參考圖 32 咖啡色交叉網紋（細線斜織）
      const P = u * 0.075, lw = max(LW * 0.65, 0.8 / k);
      t.lineWidth = lw; t.globalAlpha = 0.85;
      for (const s of [1, -1]) {
        t.beginPath();
        for (let x = x0 - H; x < x1 + H; x += P) { t.moveTo(x + (r() - 0.5) * wob, y0); t.lineTo(x + s * H + (r() - 0.5) * wob * 2, y1); }
        t.stroke();
      }
      t.globalAlpha = 1;
      break;
    }
    case 'stripes': { // 斜條紋
      const P = u * 0.26;
      for (let x = x0 - H; x < x1 + H; x += P) {
        t.beginPath();
        t.moveTo(x, y0); t.lineTo(x + P * 0.48, y0); t.lineTo(x + P * 0.48 + H * 0.9, y1); t.lineTo(x + H * 0.9, y1); t.closePath(); t.fill();
      }
      break;
    }
    case 'vstripe': {
      const P = u * 0.3;
      for (let x = x0; x < x1 + P; x += P) wobBand(t, true, x, P * 0.48, y0, y1, r, wob * 1.5 * wavy);
      break;
    }
    case 'hearts': {
      const sp = u * 0.2;
      for (let j = 0, y = y0 + sp * 0.5; y < y1 + sp; y += sp * 0.9, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        t.save(); t.translate(x, y); t.rotate((r() - 0.5) * 0.4); t.beginPath(); heartPath(t, 0, 0, u * 0.065); t.fill(); t.restore();
      }
      break;
    }
    case 'heartline': { // 一排線條愛心（參考圖 25 鼠尾草綠）
      const sp = u * 0.6;
      t.lineWidth = LW * 1.3; t.lineJoin = 'round';
      for (let x = x0 + sp * 0.5; x < x1 + sp; x += sp) { t.beginPath(); heartPath(t, x + (r() - 0.5) * u * 0.03, 0.02 * u, u * 0.32); t.stroke(); }
      break;
    }
    case 'berry': { // 草莓（單色剪影＋奶油色籽）
      const sp = u * 0.3;
      for (let j = 0, y = y0 + sp * 0.35; y < y1 + sp; y += sp * 0.8, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        const s = u * (0.11 + r() * 0.02);
        t.save(); t.translate(x + (r() - 0.5) * sp * 0.25, y + (r() - 0.5) * sp * 0.2); t.rotate((r() - 0.5) * 1.6);
        t.fillStyle = ink; t.beginPath();
        t.moveTo(0, s * 1.05); t.bezierCurveTo(-s * 1.05, s * 0.2, -s * 0.95, -s * 0.75, 0, -s * 0.62); t.bezierCurveTo(s * 0.95, -s * 0.75, s * 1.05, s * 0.2, 0, s * 1.05); t.fill();
        t.beginPath(); for (let i = 0; i < 5; i++) { const a = -PI / 2 + (i - 2) * 0.55; t.ellipse(cos(a) * s * 0.35, -s * 0.72 + sin(a) * s * 0.18, s * 0.28, s * 0.1, a, 0, PI * 2); } t.fill();
        t.fillStyle = base;
        for (const [a, b] of [[-0.35, -0.2], [0.3, -0.25], [0, 0.1], [-0.4, 0.25], [0.38, 0.22], [0, 0.55], [-0.05, -0.38]]) { t.beginPath(); t.ellipse(a * s, b * s, s * 0.07, s * 0.1, 0, 0, PI * 2); t.fill(); }
        t.restore();
      }
      break;
    }
    case 'stars': {
      const n = A * 6;
      for (let i = 0; i < n; i++) { t.beginPath(); starPath(t, x0 + r() * W, y0 + r() * H, u * (0.05 + r() * 0.05), r()); t.fill(); }
      break;
    }
    case 'argyle': { // 菱格（參考圖 25 黃粉菱格）
      const P = u * 0.25; // 菱形的寬；黑白交錯（像轉 45 度的棋盤）
      for (let j = 0, y = y0; y < y1 + P; y += P / 2, j++) for (let i = 0, x = x0 + (j % 2 ? P / 2 : 0); x < x1 + P; x += P, i++) {
        if (j % 2) continue; // 隔一排上色，整片就是兩色交錯的菱格
        const q = () => (r() - 0.5) * wob * 2;
        t.beginPath(); t.moveTo(x + q(), y - P / 2 + q()); t.lineTo(x + P / 2 + q(), y + q()); t.lineTo(x + q(), y + P / 2 + q()); t.lineTo(x - P / 2 + q(), y + q()); t.closePath(); t.fill();
      }
      break;
    }
    case 'stitch': { // 素色布上一條起伏的虛線縫線
      if (acc) { t.fillStyle = acc; t.globalAlpha = 0.5; const P = u * 0.09; for (let x = x0; x < x1 + P; x += P) wobBand(t, true, x, P * 0.35, y0, y1, r, wob); for (let y = y0; y < y1 + P; y += P) wobBand(t, false, y, P * 0.35, x0, x1, r, wob); t.globalAlpha = 1; }
      t.strokeStyle = ink; t.lineWidth = LW * 1.6; t.lineCap = 'round'; t.setLineDash([u * 0.09, u * 0.07]);
      t.beginPath();
      const a = u * 0.11, b = u * 0.06; // 擺線：b < a 是平緩波浪，不打圈
      for (let th = 0, first = true; x0 + a * th - b < x1 + u; th += 0.08, first = false) {
        const xx = x0 + a * th - b * sin(th), yy = u * 0.04 - b * cos(th) * 0.55 + u * 0.05 * sin(th * 0.21);
        first ? t.moveTo(xx, yy) : t.lineTo(xx, yy);
      }
      t.stroke(); t.setLineDash([]);
      break;
    }
    case 'flowers': { // 小碎花
      const n = A * 22;
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * W, y = y0 + r() * H, s = u * (0.035 + r() * 0.03);
        if (acc && r() < 0.5) { t.fillStyle = acc; t.beginPath(); t.ellipse(x + s * 1.4, y + s * 0.6, s * 0.7, s * 0.3, r() * 3, 0, PI * 2); t.fill(); }
        t.fillStyle = ink;
        for (let k = 0; k < 5; k++) { const a = (k * 2 * PI) / 5 + r(); t.beginPath(); t.arc(x + cos(a) * s * 0.55, y + sin(a) * s * 0.55, s * 0.45, 0, PI * 2); t.fill(); }
        t.fillStyle = mix(base, ink, 0.3); t.beginPath(); t.arc(x, y, s * 0.28, 0, PI * 2); t.fill();
      }
      break;
    }
    case 'kraft': {
      for (let i = 0; i < A * 90; i++) {
        t.globalAlpha = 0.15 + r() * 0.3; t.lineWidth = u * (0.004 + r() * 0.006);
        const x = x0 + r() * W, y = y0 + r() * H, l = u * (0.03 + r() * 0.12), a = (r() - 0.5) * 2;
        t.beginPath(); t.moveTo(x, y); t.lineTo(x + cos(a) * l, y + sin(a) * l); t.stroke();
      }
      t.globalAlpha = 1;
      break;
    }
    case 'rainbow': { // 手畫的直色帶，色帶之間留細細的紙色縫，帶一點顆粒
      const pal = cols, bw = u * 0.3, gp = u * 0.035;
      t.fillStyle = '#f4eee0'; t.fillRect(x0, y0, W, H);
      for (let i = 0, x = x0; x < x1 + bw; x += bw + gp, i++) { t.fillStyle = pal[i % pal.length]; wobBand(t, true, x + (r() - 0.5) * gp * 0.5, bw * (0.94 + r() * 0.1), y0 - 1, y1 + 1, r, wob * 2.5); }
      for (let i = 0; i < A * 160; i++) { t.fillStyle = r() < 0.5 ? 'rgba(60,40,25,.13)' : 'rgba(255,252,240,.22)'; t.fillRect(x0 + r() * W, y0 + r() * H, u * 0.012, u * 0.012); }
      break;
    }
    case 'crayonchk': { // 蠟筆棋盤（圖 31）：格子歪歪的、塗不滿，看得到紙色顆粒和塗出線
      const P = u * 0.24;
      for (let j = 0, y = y0; y < y1; y += P, j++) for (let i = 0, x = x0; x < x1 + P; x += P, i++) if ((i + j) % 2 === 0) {
        const q = () => (r() - 0.5) * P * 0.12;
        t.globalAlpha = 0.86; t.beginPath();
        t.moveTo(x + q(), y + q()); t.lineTo(x + P + q(), y + q()); t.lineTo(x + P + q(), y + P + q()); t.lineTo(x + q(), y + P + q()); t.closePath(); t.fill();
      }
      t.globalAlpha = 1; t.fillStyle = base;
      for (let i = 0; i < A * 220; i++) { const s2 = u * (0.006 + r() * 0.012); t.globalAlpha = 0.35 + r() * 0.5; t.fillRect(x0 + r() * W, y0 + r() * H, s2 * (1 + r() * 2), s2); }
      t.globalAlpha = 1;
      break;
    }
    case 'stitchcheck': { // 細格布＋一條虛線縫線（圖 32）
      const P = u * 0.25;
      t.globalAlpha = 0.5;
      for (let x = x0; x < x1 + P; x += P) wobBand(t, true, x, P / 2, y0, y1, r, wob);
      for (let y = y0; y < y1 + P; y += P) wobBand(t, false, y, P / 2, x0, x1, r, wob);
      t.globalAlpha = 1;
      t.strokeStyle = acc || mix(ink, '#000', 0.5); t.lineWidth = LW * 1.4; t.lineCap = 'round'; t.setLineDash([u * 0.1, u * 0.07]);
      t.beginPath();
      for (let x = x0, f = true; x < x1 + u; x += u * 0.05, f = false) { const yy = (y0 + y1) / 2 + H * 0.06 * sin(x / (u * 0.7)); f ? t.moveTo(x, yy) : t.lineTo(x, yy); }
      t.stroke(); t.setLineDash([]);
      break;
    }
    case 'pindot': { // 稀疏的小灰點（圖 32），位置略亂
      const sp = u * 0.26;
      for (let j = 0, y = y0 + sp * 0.3; y < y1 + sp; y += sp * 0.9, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        t.beginPath(); t.ellipse(x + (r() - 0.5) * sp * 0.5, y + (r() - 0.5) * sp * 0.4, u * (0.03 + r() * 0.012), u * (0.028 + r() * 0.01), r() * 3, 0, PI * 2); t.fill();
      }
      break;
    }
    case 'diag': { // 斜線網（圖 32）：一個方向的細斜線，線有點抖
      const P = u * 0.12;
      t.lineWidth = max(LW * 0.7, 0.8 / k); t.globalAlpha = 0.85; t.beginPath();
      for (let x = x0 - H; x < x1 + H; x += P) { const j = (r() - 0.5) * P * 0.15; t.moveTo(x + j, y0); t.quadraticCurveTo(x + H * 0.5 + j + (r() - 0.5) * P * 0.2, (y0 + y1) / 2, x + H + j, y1); }
      t.stroke(); t.globalAlpha = 1;
      break;
    }
    case 'wave': { // 波浪條紋（橫）
      const P = u * 0.3, amp = P * 0.18, wl = P * 1.6;
      for (let y = y0 - P; y < y1 + P; y += P) {
        t.beginPath();
        for (let x = x0, f = true; x <= x1 + wl / 8; x += wl / 16, f = false) { const yy = y + amp * sin(((x - x0) / wl) * 2 * PI); f ? t.moveTo(x, yy) : t.lineTo(x, yy); }
        for (let x = x1; x >= x0 - wl / 8; x -= wl / 16) t.lineTo(x, y + P * 0.45 + amp * sin(((x - x0) / wl) * 2 * PI));
        t.closePath(); t.fill();
      }
      break;
    }
    case 'dstripe': { // 細雙條紋（圖 25）：兩條細線一組
      const P = u * 0.4, w = max(H * 0.03, 1 / k), g = max(H * 0.04, 1.2 / k);
      for (let x = x0 + P * 0.3; x < x1 + P; x += P) { wobBand(t, true, x, w, y0, y1, r, wob); wobBand(t, true, x + w + g, w, y0, y1, r, wob); }
      break;
    }
    case 'star8': { // 八角星（圖 14 復古繪本）：奶油色八角星，角長短不一
      const sp = u * 0.32 * 2.1;
      for (let j = 0, y = y0 + sp * 0.3; y < y1 + sp; y += sp * 0.8, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        const R = u * 0.16 * (0.85 + r() * 0.3), rot = r() * 0.4;
        t.beginPath();
        for (let i = 0; i < 16; i++) { const a = rot + (i * PI) / 8, rr = i % 2 ? R * 0.45 : R * (0.9 + r() * 0.2); t.lineTo(x + (r() - 0.5) * sp * 0.15 + rr * cos(a), y + rr * sin(a)); }
        t.closePath(); t.fill();
      }
      break;
    }
    case 'radflower': { // 放射小花（圖 28）：中心一點，周圍一圈短線
      const sp = u * 0.32 * 2;
      t.lineCap = 'round';
      for (let j = 0, y = y0 + sp * 0.35; y < y1 + sp; y += sp * 0.78, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        const cx = x + (r() - 0.5) * sp * 0.2, cy = y + (r() - 0.5) * sp * 0.15, R = u * 0.16, n = 8 + floor(r() * 3);
        t.strokeStyle = ink; t.lineWidth = max(LW * 1.1, 1 / k); t.beginPath();
        for (let i = 0; i < n; i++) { const a = (i * 2 * PI) / n + r() * 0.2; t.moveTo(cx + cos(a) * R * 0.38, cy + sin(a) * R * 0.38); t.lineTo(cx + cos(a) * R, cy + sin(a) * R); }
        t.stroke();
        t.fillStyle = acc || ink; t.beginPath(); t.arc(cx, cy, R * 0.22, 0, PI * 2); t.fill();
      }
      break;
    }
    case 'cherry': { // 櫻桃（圖 25）：兩顆一組、細梗＋一片葉
      const sp = u * 0.36 * 1.9;
      for (let j = 0, y = y0 + sp * 0.45; y < y1 + sp; y += sp * 0.8, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        const s2 = u * 0.36 * 0.28, cx = x + (r() - 0.5) * sp * 0.2, cy = y + (r() - 0.5) * sp * 0.15, rot = (r() - 0.5) * 0.8;
        t.save(); t.translate(cx, cy); t.rotate(rot);
        t.strokeStyle = acc || mix(ink, '#3e5b45', 0.7); t.lineWidth = max(LW * 0.9, 0.9 / k); t.lineCap = 'round';
        t.beginPath(); t.moveTo(-s2 * 0.9, s2 * 0.2); t.quadraticCurveTo(-s2 * 0.6, -s2 * 1.2, s2 * 0.1, -s2 * 1.9); t.moveTo(s2 * 0.9, s2 * 0.4); t.quadraticCurveTo(s2 * 0.6, -s2 * 1.0, s2 * 0.1, -s2 * 1.9); t.stroke();
        t.fillStyle = acc || '#6F9A58'; t.beginPath(); t.ellipse(s2 * 0.75, -s2 * 1.85, s2 * 0.55, s2 * 0.22, -0.5, 0, PI * 2); t.fill();
        t.fillStyle = ink; t.beginPath(); t.arc(-s2 * 0.9, s2 * 0.55, s2 * 0.62, 0, PI * 2); t.arc(s2 * 0.9, s2 * 0.75, s2 * 0.62, 0, PI * 2); t.fill();
        t.fillStyle = 'rgba(255,250,240,.6)'; t.beginPath(); t.arc(-s2 * 1.1, s2 * 0.32, s2 * 0.13, 0, PI * 2); t.arc(s2 * 0.7, s2 * 0.52, s2 * 0.13, 0, PI * 2); t.fill();
        t.restore();
      }
      break;
    }
    case 'pencil': { // 色鉛筆平塗（圖 14）：一小塊一小塊來回塗（每塊 8–15 筆、方向 ±10°），塊與塊交錯疊，紙紋留下白色小點
      const pw = hRef * 0.3, ph = hRef * 0.22, lw2 = max(hRef * 0.024, 1 / k), base0 = -0.85;
      t.lineJoin = 'round'; t.lineCap = 'round'; t.lineWidth = lw2;
      for (let j = 0, y = y0 - ph * 0.5; y < y1 + ph; y += ph * 0.62, j++) for (let x = x0 - pw * 0.5 + (j % 2) * pw * 0.45; x < x1 + pw; x += pw * 0.72) {
        const a = base0 + (r() - 0.5) * 0.35, ca = cos(a), sa = sin(a), n = 8 + floor(r() * 8), L = pw * (0.55 + r() * 0.3);
        const cx = x + (r() - 0.5) * pw * 0.2, cy = y + (r() - 0.5) * ph * 0.2;
        t.globalAlpha = 0.42 + r() * 0.2; t.beginPath();
        for (let i = 0; i <= n; i++) { // 來回：一筆往前、一筆往回，慢慢往旁邊移
          const d = (i / n - 0.5) * ph * 1.1, e = (i % 2 ? 1 : -1) * (L / 2) * (0.85 + r() * 0.15);
          const px = cx + ca * e - sa * d, py = cy + sa * e + ca * d;
          i ? t.lineTo(px, py) : t.moveTo(px, py);
        }
        t.stroke();
      }
      t.globalAlpha = 1; t.fillStyle = base; // 紙紋：塗不到的白色小點
      for (let i = 0; i < (W * H) / (hRef * hRef) * 700; i++) { t.globalAlpha = 0.35 + r() * 0.5; const s2 = max(hRef * (0.006 + r() * 0.008), 0.6 / k); t.fillRect(x0 + r() * W, y0 + r() * H, s2 * (1 + r()), s2); }
      t.globalAlpha = 1;
      break;
    }
    case 'watercolor': { // 水彩暈（圖 30）：淡淡的一灘，邊緣積色
      const n = max(2, A * 1.7);
      for (let i = 0; i < n; i++) {
        const cx = x0 + r() * W, cy = y0 + r() * H, R = u * 0.5 * (0.4 + r() * 0.4), pts = [];
        for (let a = 0; a < 12; a++) { const rr = R * (0.75 + r() * 0.45); pts.push([cx + rr * cos((a * PI) / 6), cy + rr * sin((a * PI) / 6) * 0.8]); }
        t.beginPath(); pts.forEach(([x, y], q) => { const nx2 = pts[(q + 1) % 12]; const mx = (x + nx2[0]) / 2, my = (y + nx2[1]) / 2; q ? t.quadraticCurveTo(x, y, mx, my) : t.moveTo(mx, my); }); t.closePath();
        t.globalAlpha = 0.28; t.fill();
        t.strokeStyle = mix(ink, '#000', 0.15); t.globalAlpha = 0.5; t.lineWidth = max(LW * 0.9, 1 / k); t.stroke(); // 邊緣積色（深 15%）
        t.globalAlpha = 0.18; t.lineWidth = max(LW * 2.2, 1.5 / k); t.stroke(); t.strokeStyle = ink;
        t.fillStyle = mix(ink, '#000', 0.2); // 顆粒：顏料沉在紙紋裡的小點
        for (let g = 0; g < 26; g++) { const aa = r() * 2 * PI, rr = R * sqrt(r()) * 0.9; t.globalAlpha = 0.15 + r() * 0.2; t.fillRect(cx + rr * cos(aa), cy + rr * sin(aa) * 0.8, max(u * 0.01, 0.7 / k), max(u * 0.01, 0.7 / k)); }
        t.fillStyle = ink;
      }
      t.globalAlpha = 1;
      break;
    }
    case 'printleaf': { // 版畫葉（圖 11、13 的印法，原創剪影）：整片上墨，葉子挖出紙色，帶顆粒
      t.fillStyle = ink; t.fillRect(x0, y0, W, H);
      const sp = u * 0.42 * 1.8;
      t.fillStyle = base;
      for (let j = 0, y = y0 + sp * 0.4; y < y1 + sp; y += sp * 0.75, j++) for (let x = x0 + (j % 2 ? sp / 2 : 0); x < x1 + sp; x += sp) {
        const L2 = u * 0.42 * (0.85 + r() * 0.3), a = (r() - 0.5) * 1.4 + (j % 2 ? 0.5 : -0.5);
        t.save(); t.translate(x + (r() - 0.5) * sp * 0.2, y); t.rotate(a);
        t.beginPath(); t.moveTo(0, L2 * 0.5); t.quadraticCurveTo(L2 * 0.42, 0, 0, -L2 * 0.5); t.quadraticCurveTo(-L2 * 0.42, 0, 0, L2 * 0.5); t.fill();
        t.strokeStyle = ink; t.lineWidth = max(L2 * 0.05, 0.8 / k); t.beginPath(); t.moveTo(0, L2 * 0.42); t.lineTo(0, -L2 * 0.36); t.stroke();
        t.restore();
      }
      // 印壓不均：大片 ±8% 的亮暗雲，再加細顆粒與毛邊感
      for (let i = 0; i < max(3, A * 2); i++) {
        const cx = x0 + r() * W, cy = y0 + r() * H, R = u * (0.3 + r() * 0.5), g = t.createRadialGradient(cx, cy, 0, cx, cy, R), lt = r() < 0.5;
        g.addColorStop(0, lt ? 'rgba(255,252,240,.16)' : 'rgba(30,25,10,.14)'); g.addColorStop(1, lt ? 'rgba(255,252,240,0)' : 'rgba(30,25,10,0)');
        t.globalAlpha = 1; t.fillStyle = g; t.fillRect(cx - R, cy - R, R * 2, R * 2);
      }
      for (let i = 0; i < A * 260; i++) { t.globalAlpha = 0.25 + r() * 0.4; t.fillStyle = r() < 0.6 ? base : ink; t.fillRect(x0 + r() * W, y0 + r() * H, u * 0.012, u * 0.012); }
      t.globalAlpha = 1;
      break;
    }
    default: break;
  }
  return u;
}
// 給色紙（paper.js）的「包裝紙」用：把膠帶花紋鋪在一塊範圍裡
// x0,y0,W,H：範圍；unit：花紋基準（像膠帶高）；k：每單位幾像素（夾 3px 下限用）
export function drawTapePattern(t, patternId, x0, y0, W, H, { color, color2, unit = H, patScale = 1, k = 4, seed = 1 } = {}) {
  const { p, cols } = resolve({ pattern: patternId, color, color2 });
  drawPattern(t, p.kind, x0, y0, W, H, unit * patScale, cols, rng(seed * 11 + 1), k, 1, unit);
  return p;
}

// =====================================================================
// 形狀與皺褶（高度場）
// =====================================================================
// 一條「層」的幾何：outline（多邊形）、mapTop/mapBot（花紋跟著外形擠壓）、creases（皺褶）、ends（兩端，畫毛邊用）、flap（捲角）
function buildGeom(shape, lw, lh, mat, r, lace, thumb = false) {
  const custom = CUSTOM_SHAPES.has(shape);
  const X = lw / 2, Y = lh / 2, cr = [];
  // a：高度（相對 lh，正＝凸、負＝凹）；w1/w2：兩側寬度；pw：1＝尖折、2＝圓鼓
  const C = (x0, y0, x1, y1, a, w1, w2 = w1, pw = 1, tp = 1, hl = false) => cr.push({ x0, y0, x1, y1, a: a * lh, w1: w1 * lh, w2: w2 * lh, pw, tp, hl });
  let band = null, pinchT = () => 0, pinchB = () => 0, waveT = () => 0, waveB = () => 0, step = null, rough = 1, flap = null;
  let endType = mat.end, chunk = 0.035, tiltL = (r() - 0.5) * 0.28, tiltR = (r() - 0.5) * 0.28;
  // sharp：尖折（窄、pw=1、旁邊一條 1px 亮線），用在揉皺、疊貼上層
  const randCrease = (n, amp, spread = 0.5, sharp = false) => {
    if (thumb >= 2) n = Math.ceil(n / 2); // 面板小縮圖：皺褶少一半
    if (mat.fab) sharp = false; // 布料的皺褶是軟的
    for (let i = 0; i < n; i++) {
      const cx = (r() - 0.5) * lw * 0.9, cy = (r() - 0.5) * lh * 0.6, ang = PI / 2 + (r() - 0.5) * PI * spread, L = lh * (0.7 + r() * 0.9);
      const s = r() < 0.6 ? 1 : -1, p0 = [cx - (cos(ang) * L) / 2, cy - (sin(ang) * L) / 2], p1 = [cx + (cos(ang) * L) / 2, cy + (sin(ang) * L) / 2];
      if (sharp) { const e = 1.5; C(cx + (p0[0] - cx) * e, cy + (p0[1] - cy) * e, cx + (p1[0] - cx) * e, cy + (p1[1] - cy) * e, s * amp * (0.3 + r() * 0.3), 0.03 + r() * 0.03, 0.14 + r() * 0.12, 1, 0.6, true); }
      else C(p0[0], p0[1], p1[0], p1[1], s * amp * (0.5 + r() * 0.7), 0.08 + r() * 0.1, 0.14 + r() * 0.2, 1.25, 1);
    }
  };
  switch (shape) {
    case 'short':
      chunk = 0.07;
      if (r() < 0.65) step = { x: (r() - 0.5) * lw * 0.5, jog: lh * (0.06 + r() * 0.05), top: r() < 0.6 };
      randCrease(3, 0.03, 0.9);
      break;
    case 'slant': {
      endType = 'cut';
      const s = r() < 0.5 ? 1 : -1; tiltL = tiltR = s * (0.45 + r() * 0.2);
      randCrease(1, 0.025);
      break;
    }
    case 'pinch': { // 參考圖 24 紅色：上緣捏得深、下緣淺（不對稱），一條斜斜的折帶，兩側短而尖的放射皺
      const px = (r() - 0.5) * lw * 0.24, g = lw * 0.06 + lh * 0.28, dT = lh * 0.16, dB = lh * 0.05;
      pinchT = (x) => dT * exp(-(((x - px) / g) ** 2));
      pinchB = (x) => dB * exp(-(((x - px) / (g * 1.3)) ** 2));
      waveT = (x) => lh * 0.02 * sin(x / lw * 9 + 1.3);
      waveB = (x) => lh * 0.015 * sin(x / lw * 7 + 4.1);
      band = { x0: px - lh * 0.2, y0: -Y - lh * 0.05, x1: px + lh * 0.3, y1: Y + lh * 0.05, w: lh * 0.08 };
      C(band.x0 - band.w / 2, band.y0, band.x1 - band.w / 2, band.y1, 0.05, 0.02, 0.06, 1, 0.5, true);
      C(band.x0 + band.w / 2, band.y0, band.x1 + band.w / 2, band.y1, -0.04, 0.05, 0.02, 1, 0.5);
      for (const sd of [-1, 1]) for (let j = 0; j < 4; j++) {
        const fromTop = j % 2 === 0, sy = fromTop ? -Y + dT * 0.8 : Y - dB * 0.8;
        const sx = px + sd * lh * (0.05 + r() * 0.08), L = lh * (0.3 + r() * 0.3), ang = (fromTop ? 1 : -1) * (PI / 2 - sd * (0.5 + r() * 0.6));
        C(sx, sy, sx + cos(ang) * L, sy + sin(ang) * L, (j % 2 ? -1 : 1) * (0.03 + r() * 0.014), 0.02 + r() * 0.02, 0.05 + r() * 0.04, 1, 0.8, true);
      }
      randCrease(1, 0.02);
      rough = 1.4;
      break;
    }
    case 'crumple': { // 參考圖 24 藍色、布膠帶：整條都是細細的揉痕
      const p1 = r() * 6, p2 = r() * 6;
      waveT = (x) => lh * 0.035 * sin((x / lw) * 2 * PI * 1.4 + p1);
      waveB = (x) => lh * 0.03 * sin((x / lw) * 2 * PI * 1.7 + p2);
      randCrease(Math.round(6 + (lw / lh) * 2), 0.046, 1.2, true);
      C(-lw * 0.1, -Y * 1.1, lw * 0.15, Y * 1.1, 0.06, 0.04, 0.12, 1, 0.4, true);
      rough = 2;
      break;
    }
    case 'thin':
      if (r() < 0.6) randCrease(1, 0.03);
      break;
    case 'block':
      chunk = 0.05;
      C(-X * 0.8, -Y * 1.05, X * 0.5, Y * 1.05, 0.05, 0.06, 0.1, 1, 0.45);
      randCrease(3, 0.03, 1);
      break;
    case 'twist': { // 疊貼的上層：一道斜斜的大折痕（參考圖 24 黃色）
      const px = (r() - 0.3) * lw * 0.2, g = lw * 0.18;
      pinchT = (x) => lh * 0.12 * exp(-(((x - px) / g) ** 2));
      pinchB = (x) => lh * 0.03 * exp(-(((x - px - lw * 0.05) / g) ** 2));
      waveT = (x) => lh * 0.03 * sin(x / lw * 8 + 2);
      C(px - lh * 0.45, -Y, px + lh * 0.25, Y, 0.1, 0.04, 0.16, 1, 0.3, true);
      C(px + lh * 0.1, -Y, px + lh * 0.55, Y, -0.06, 0.08, 0.04, 1, 0.4);
      randCrease(2, 0.03, 1, true);
      chunk = 0.05; rough = 1.3;
      break;
    }
    case 'curl': {
      randCrease(1, 0.025);
      flap = true;
      break;
    }
    case 'notch': endType = 'notch'; tiltL = tiltR = 0; randCrease(1, 0.025); break;
    case 'pinking': endType = 'cut'; tiltL = tiltR = 0; randCrease(1, 0.025); break;
    case 'fold': randCrease(1, 0.022); break;
    case 'triangle': case 'corner': case 'pennant': case 'dot': case 'heart': case 'shard': case 'chip':
      randCrease(shape === 'dot' || shape === 'chip' ? 0 : 1, 0.022);
      break;
    default: // strip
      randCrease(r() < 0.5 ? 1 : 2, 0.028);
      break;
  }
  if (mat.metal && shape !== 'crumple' && shape !== 'pinch') randCrease(1, 0.04, 1.2); // 布膠帶：一道折痕就好（霧面布，不是鋁箔）
  if (mat.long) for (let i = 0; i < 1 + (r() < 0.5 ? 1 : 0); i++) { const ya = (r() - 0.5) * lh * 0.6, yb = (r() - 0.5) * lh * 0.6; C(-X * (0.5 + r() * 0.4), ya, X * (0.4 + r() * 0.5), yb, 0.012, 0.015, 0.05, 1, 1, true); } // 塑膠：沿長邊的細亮折
  if (mat.wavy) { const wt = waveT, wb = waveB, ph = r() * 6; waveT = (x) => wt(x) + lh * 0.025 * sin((x / lh) * 7 + ph); waveB = (x) => wb(x) + lh * 0.025 * sin((x / lh) * 6.3 + ph * 2); } // 紗布：長邊波浪
  if (custom) { waveT = () => 0; waveB = () => 0; }
  if (lace) { endType = 'cut'; tiltL = tiltR = 0; }
  const scal = lace ? lh * 0.12 : 0, sp = lh * 0.24;
  const scallop = (x) => { if (!lace) return 0; const m = (((x + X) % sp) + sp) % sp - sp / 2, rr = sp / 2; return scal * (1 - sqrt(max(0, 1 - (m / rr) ** 2))); };
  const mapTop = (x) => -Y + pinchT(x) + waveT(x), mapBot = (x) => Y - pinchB(x) + waveB(x);
  const stepOff = (x, top) => (step && step.top === top && x > step.x ? step.jog : 0);
  const zp = lh * 0.11, zig = (x) => (shape === 'pinking' ? lh * 0.06 * (1 - abs(((((x + X) / zp) % 1) + 1) % 1 * 2 - 1)) : 0); // 花邊剪：上下緣鋸齒
  const topE = (x) => mapTop(x) + stepOff(x, true) + scallop(x) + zig(x), botE = (x) => mapBot(x) - stepOff(x, false) - scallop(x) - zig(x + zp / 2);

  // 兩端
  const endPts = (side) => {
    const xc = side * (X - lh * 0.05), tilt = side < 0 ? tiltL : tiltR, yT = topE(xc), yB = botE(xc), pts = [];
    if (endType === 'cut') {
      pts.push([xc + tilt * yT, yT], [xc + tilt * yB, yB]);
      return pts;
    }
    if (endType === 'notch') { // 燕尾剪：V 形缺口
      pts.push([xc, yT], [xc - side * lh * 0.32, (yT + yB) / 2], [xc, yB]);
      return pts;
    }
    if (endType === 'pinked') {
      const n = max(4, round((yB - yT) / (lh * 0.07)));
      for (let i = 0; i <= n; i++) { const y = yT + ((yB - yT) * i) / n; pts.push([xc + tilt * y + side * (i % 2 ? lh * 0.03 : -lh * 0.01), y]); }
      return pts;
    }
    const n = max(10, round((yB - yT) / (lh * 0.016))), ph = r() * 6, ph2 = r() * 6, amp = endType === 'fray' ? mat.frayAmp || 0.25 : 1;
    let walk = 0;
    for (let i = 0; i <= n; i++) {
      const y = yT + ((yB - yT) * i) / n, s = i / n;
      walk += (r() - 0.5) * lh * 0.012 * amp;
      walk *= 0.85;
      const lf = lh * chunk * amp * (sin(s * 4.2 + ph) * 0.7 + sin(s * 9.1 + ph2) * 0.3);
      const hf = (r() - 0.5) * lh * 0.022 * amp + (r() < 0.06 * amp ? side * lh * 0.025 : 0);
      pts.push([xc + tilt * y + lf + walk + hf, y]);
    }
    return pts;
  };
  if (custom) return customGeom(shape, lw, lh, mat, r, cr, endType);
  const L = endPts(-1), R = endPts(1);
  const outline = [];
  const M = shape === 'pinking' ? max(64, ceil(lw / (zp / 6))) : 64, xa = L[0][0], xb = R[0][0];
  const xsT = [];
  for (let i = 0; i <= M; i++) xsT.push(xa + ((xb - xa) * i) / M);
  if (step && step.x > xa && step.x < xb) xsT.push(step.x - 0.001, step.x + 0.001);
  xsT.sort((a, b) => a - b).forEach((x) => outline.push([x, topE(x)]));
  // 撕邊的點要貼著上下緣（在擠壓的地方也是）
  R.forEach((p, i) => outline.push([p[0], i === 0 ? topE(p[0]) : i === R.length - 1 ? botE(p[0]) : p[1]]));
  const xc2 = R[R.length - 1][0], xd = L[L.length - 1][0], xsB = [];
  for (let i = 0; i <= M; i++) xsB.push(xc2 + ((xd - xc2) * i) / M);
  if (step && step.x > xd && step.x < xc2) xsB.push(step.x + 0.001, step.x - 0.001);
  xsB.sort((a, b) => b - a).forEach((x) => outline.push([x, botE(x)]));
  L.slice().reverse().forEach((p, i, A) => outline.push([p[0], i === 0 ? botE(p[0]) : i === A.length - 1 ? topE(p[0]) : p[1]]));

  if (flap) { // 四個角隨機挑一個捲起來
    const f = lh * (0.55 + r() * 0.15), sx = r() < 0.5 ? 1 : -1, sy = r() < 0.5 ? -1 : 1, Xc = X - lh * 0.05;
    const ax = sx * (Xc - f * 1.05), A = [ax, sy < 0 ? topE(ax) : botE(ax)], B = [sx * (Xc + lh * 0.02), sy * (Y - f * 0.95)];
    flap = { A, B, Cc: [sx * Xc, sy * Y], sx, sy };
    // 捲起來的地方是一道圓鼓（往膠帶內側偏一點）
    const ix = -sx * lh * 0.04, iy = -sy * lh * 0.02;
    C(A[0] + ix, A[1] + iy, B[0] + ix, B[1] + iy, 0.06, 0.12, 0.12, 2, 0.3);
  }
  const showEnds = endType === 'torn' || endType === 'fray';
  return { band, outline, mapTop, mapBot, creases: cr, ends: showEnds ? [{ pts: L, nx: -1, ny: 0 }, { pts: R, nx: 1, ny: 0 }] : [], endType, rough, flap, X, Y, fold: shape === 'fold' };
}
// 造型小片：多邊形外框，每條邊可以是剪的（直）、撕的（毛邊）
function customGeom(shape, lw, lh, mat, r, cr, endType0) {
  const X = lw / 2, Y = lh / 2, S = min(X, Y);
  let V, E; // 頂點、每條邊的種類
  if (shape === 'triangle') { const ax = (r() - 0.5) * X * 0.5; V = [[-X, Y], [X, Y], [ax, -Y]]; E = ['torn', 'cut', 'cut']; }
  else if (shape === 'corner') { V = [[-X, -Y], [X, -Y], [-X, Y]]; E = ['cut', 'cut', 'cut']; }
  else if (shape === 'pennant') { V = [[-X, -Y], [X, -Y], [(r() - 0.5) * X * 0.12, Y]]; E = ['cut', 'cut', 'cut']; }
  else if (shape === 'dot') { V = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 2 * PI, w = 1 + (r() - 0.5) * 0.012; return [X * w * cos(a), Y * w * sin(a)]; }); E = V.map(() => 'cut'); }
  else if (shape === 'heart') {
    V = Array.from({ length: 56 }, (_, i) => { const a = (i / 56) * 2 * PI; return [(16 * sin(a) ** 3) / 17 * X, (-(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 17 - 0.12) * Y * 1.12]; });
    E = V.map(() => 'cut');
  } else { // shard（全撕）、chip（小碎塊，剪的）
    const kindR = r(), sq = shape === 'chip' && kindR >= 0.3 && kindR < 0.6, tri = shape === 'chip' && kindR < 0.3;
    const n = tri ? 3 : sq ? 4 : shape === 'chip' ? 5 + floor(r() * 2) : 3 + floor(r() * 4);
    const as = sq ? [0.25, 0.75, 1.25, 1.75].map((v) => v * PI + (r() - 0.5) * 0.12) : Array.from({ length: n }, (_, i) => ((i + 0.2 + r() * 0.6) / n) * 2 * PI).sort((a, b) => a - b);
    V = as.map((a) => { const k = sq ? 1 : 0.78 + r() * 0.22; return [X * k * cos(a), Y * k * sin(a)]; });
    E = V.map(() => (shape === 'chip' ? (sq || tri ? 'cut' : r() < 0.5 ? 'torn' : 'cut') : 'torn')); // 碎紙片：一半的邊是撕的
  }
  const outline = [], ends = [], tornAmp = endType0 === 'fray' ? 0.35 : 1;
  for (let i = 0; i < V.length; i++) {
    const a = V[i], b = V[(i + 1) % V.length], dx = b[0] - a[0], dy = b[1] - a[1], L = hypot(dx, dy) || 1;
    let nx = dy / L, ny = -dx / L;
    if ((a[0] + b[0]) * nx + (a[1] + b[1]) * ny < 0) { nx = -nx; ny = -ny; } // 法線朝外
    if (E[i] === 'cut') { outline.push(a); continue; }
    const n = max(4, round(L / (lh * 0.018))), seg = [];
    let walk = 0;
    for (let j = 0; j < n; j++) {
      const t = j / n; walk = walk * 0.8 + (r() - 0.5) * lh * 0.014 * tornAmp;
      const o = j === 0 ? 0 : (walk + (r() - 0.5) * lh * 0.02 * tornAmp + lh * 0.02 * tornAmp * sin(t * 7 + i)) * min(1, t * 6, (1 - t) * 6);
      seg.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o]);
    }
    outline.push(...seg);
    ends.push({ pts: [...seg, b], nx, ny });
  }
  const endType = endType0 === 'fray' ? 'fray' : 'torn';
  return { band: null, outline, mapTop: () => -Y, mapBot: () => Y, creases: cr, ends, endType, rough: 1, flap: null, X, Y };
}

// 光影：高度場 → 法線 → 漫射＋光澤（＋金屬的環境反射、絨布的掠角柔光）
const LV = (() => { const v = [-0.45, -0.68, 0.58], m = hypot(...v); return v.map((x) => x / m); })();
const HV = (() => { const v = [LV[0], LV[1], LV[2] + 1], m = hypot(...v); return v.map((x) => x / m); })();
function lightCanvas(geom, mat, lh, CW, CH, k, seed, rough, thumb = false) {
  const ds = thumb >= 2 ? min(1, 84 / CW, 34 / CH) : thumb ? min(1, 120 / CW, 50 / CH) : min(1, 440 / CW, 180 / CH), GW = max(2, round(CW * ds)), GH = max(2, round(CH * ds));
  const Hf = new Float32Array(GW * GH), HL = new Float32Array(GW * GH), nz = thumb ? lattice(seed * 13 + 5) : fbm(lattice(seed * 13 + 5)), ns = mat.ns * lh, na = thumb >= 2 && !mat.metal && !mat.pucker ? 0 : mat.noise * lh * rough; // 小縮圖：細皺紋看不到，省掉
  const wx = lattice(seed * 5 + 1, 32), wy = lattice(seed * 5 + 2, 32), ww = thumb ? 0 : lh * (mat.calm ? 0.03 : 0.07), wsc = lh * 0.5, ua = lh * 0.022 * rough; // 皺褶彎彎的、整條有大片的起伏
  const cr = geom.creases.map((c) => {
    const vx = c.x1 - c.x0, vy = c.y1 - c.y0, L2 = vx * vx + vy * vy || 1, L = sqrt(L2);
    const e = max(c.w1, c.w2) + lh * 0.1; // 外框：框外的像素直接跳過（比較快）
    return { ...c, a: c.a * (mat.metal ? 1 : 0.7), vx, vy, L2, nx: -vy / L, ny: vx / L, bx0: min(c.x0, c.x1) - e, bx1: max(c.x0, c.x1) + e, by0: min(c.y0, c.y1) - e, by1: max(c.y0, c.y1) + e };
  });
  const toL = 1 / (ds * k), ox = CW / (2 * k), oy = CH / (2 * k);
  for (let gy = 0; gy < GH; gy++) {
    const y = (gy + 0.5) * toL - oy;
    for (let gx = 0; gx < GW; gx++) {
      const x = (gx + 0.5) * toL - ox;
      let h = (na ? na * (nz(x / ns, y / ns) - 0.5) * 2 : 0) + ua * (wx(x / (wsc * 1.6) + 7, y / (wsc * 1.6)) - 0.5) * 2;
      if (mat.pucker && geom.stripe) { // 泡泡紗：白條上一顆顆直長的小鼓起，色條平平的、略凹
        const S = geom.stripe, f = ((((x - S.x0) % S.P) + S.P) % S.P) / S.P, e = 0.07;
        const wgt = smooth01((f - S.w) / e) * smooth01((1 - f) / e), sc = max(lh * 0.04, toL * 1.6);
        const pu = nz(x / sc + 50, y / (sc * 2.6));
        h += wgt * lh * 0.045 * pu * pu - (1 - wgt) * lh * 0.012;
      }
      const X = ww ? x + ww * (wx(x / wsc, y / wsc) - 0.5) : x, Y = ww ? y + ww * (wy(x / wsc, y / wsc) - 0.5) : y;
      for (const c of cr) {
        if (X < c.bx0 || X > c.bx1 || Y < c.by0 || Y > c.by1) continue;
        const t = ((X - c.x0) * c.vx + (Y - c.y0) * c.vy) / c.L2;
        if (t <= 0 || t >= 1) continue;
        const env = sin(PI * t), d = (X - c.x0) * c.nx + (Y - c.y0) * c.ny, w = (d < 0 ? c.w1 : c.w2) * (0.35 + 0.65 * env), u = abs(d) / w;
        if (u >= 1) continue;
        h += c.a * (c.tp === 1 ? env : pow(env, c.tp)) * (c.pw === 1 ? 1 - u : pow(1 - u, c.pw));
        // 尖折旁邊一條約 1px 的亮線（在凸起那側的折線上）
        if (c.hl && !mat.fab) { const dp = d / toL + (c.a > 0 ? 0.8 : -0.8), q = env * max(0, 1 - abs(dp)); if (q > HL[gy * GW + gx]) HL[gy * GW + gx] = q; }
      }
      Hf[gy * GW + gx] = h;
    }
  }
  const c = newCanvas(GW, GH), g = c.getContext('2d'), id = g.createImageData(GW, GH), px = id.data;
  const spec0 = pow(HV[2], mat.sh);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    const i = gy * GW + gx;
    const dx = (Hf[gy * GW + min(GW - 1, gx + 1)] - Hf[gy * GW + max(0, gx - 1)]) / (2 * toL);
    const dy = (Hf[min(GH - 1, gy + 1) * GW + gx] - Hf[max(0, gy - 1) * GW + gx]) / (2 * toL);
    const m = sqrt(dx * dx + dy * dy + 1), nx = -dx / m, ny = -dy / m, nzv = 1 / m;
    const nl = nx * LV[0] + ny * LV[1] + nzv * LV[2];
    let v = (nl - LV[2]) * mat.kd;
    if (mat.ks) v += max(0, pow(max(0, nx * HV[0] + ny * HV[1] + nzv * HV[2]), mat.sh) - spec0) * mat.ks * 3;
    if (mat.metal) v += sin(nx * 9 + ny * 6 + seed) * min(1, (1 - nzv) * 8) * mat.metal;
    if (mat.sheen) v += pow(1 - nzv, 0.7) * mat.sheen * 0.6 - 0.04;
    if (HL[i]) v += HL[i] * (mat.hl || 0.2);
    const o = i * 4;
    if (v > 0) { px[o] = 255; px[o + 1] = 253; px[o + 2] = 246; px[o + 3] = min(235, v * 255); } else { px[o] = 28; px[o + 1] = 20; px[o + 2] = 14; px[o + 3] = min(170, -v * 170); }
  }
  g.putImageData(id, 0, 0);
  return c;
}

// =====================================================================
// 畫一層膠帶（回傳離屏畫布）
// =====================================================================
// ---------- 布料織紋（參考圖 35、36）：直接在像素畫布上畫一根根的線，實際大小也看得到織紋 ----------
// p＝一條線的間距（像素），至少約 2.5px；source-atop 只畫在布上；紗布、粗麻布在線與線之間挖出透光的孔
// 縮圖（tile=true）：織紋先畫在一張 256×256 的透明圖上快取起來（每種布、每種線距一張），之後只要鋪上去
// → 縮圖不必每次畫幾千條線。top：疊在布上的線；holes：要挖掉的孔（透明度）
const fabCache = new Map();
function fabricTile(fab, lhPx, seed, plainKind) {
  const key = fab + '|' + round(lhPx / 4) + '|' + (plainKind || fab === 'mesh' ? 1 : 0); // 線距約 4px 一階
  let T = fabCache.get(key);
  if (T) return T;
  const S = 256, top = newCanvas(S, S), hc = newCanvas(S, S);
  const used = fabricOps(top.getContext('2d'), hc.getContext('2d'), true, fab, S, S, round(lhPx / 4) * 4 || 4, rng(seed), plainKind);
  T = { top: frozen(top), holes: used.holes ? frozen(hc) : null };
  fabCache.set(key, T);
  if (fabCache.size > 40) fabCache.delete(fabCache.keys().next().value);
  return T;
}
function drawFabric(t, fab, CW, CH, lhPx, r, ts, thumb = 0, kind = 'plain') {
  const plainKind = kind === 'plain' || kind === 'kraft';
  if (thumb) {
    const T = fabricTile(fab, lhPx, 41, plainKind);
    t.save(); t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-atop'; t.fillStyle = t.createPattern(T.top, 'repeat'); t.fillRect(0, 0, CW, CH);
    if (T.holes) { t.globalCompositeOperation = 'destination-out'; t.fillStyle = t.createPattern(T.holes, 'repeat'); t.fillRect(0, 0, CW, CH); }
    t.restore();
  } else fabricOps(t, t, false, fab, CW, CH, lhPx, r, plainKind);
  if (fab === 'cord') { // 絨毛倒向：約 0.6 倍膠帶高的大片雲狀亮暗（參考圖 36）
    overlayTex(t, 'pile', CW, CH, (lhPx * 0.6) / 32, 1);
    t.save(); t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-atop'; t.fillStyle = 'rgba(20,14,6,.05)'; t.fillRect(0, 0, CW, CH);
    t.restore();
  } else if (fab === 'burlap') { // 染色不均的斑塊：淺的地方像沒染到（偏米白），深的地方顏色濃一點
    overlayTex(t, 'pile', CW, CH, (lhPx * 0.7) / 32, 0.55);
    if (!thumb) overlayTex(t, 'cloud', CW, CH, (lhPx * 0.5) / 64, 0.18);
  }
  else if (fab === 'gauze') { // 2–3 道斜斜的軟皺（亮一道、暗一道）
    t.save(); t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-atop';
    const n = 2 + (r() < 0.5 ? 1 : 0), a = (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.4), ux = cos(a), uy = sin(a), D = CW * abs(ux) + CH * abs(uy);
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5 + (r() - 0.5) * 0.5) / n * D - D / 2, wB = lhPx * (0.35 + r() * 0.3), cx = CW / 2 + ux * c, cy = CH / 2 + uy * c;
      const g = t.createLinearGradient(cx - ux * wB, cy - uy * wB, cx + ux * wB, cy + uy * wB);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.4, 'rgba(255,253,245,.2)'); g.addColorStop(0.58, 'rgba(45,35,22,.13)'); g.addColorStop(1, 'rgba(45,35,22,0)');
      t.fillStyle = g; t.fillRect(0, 0, CW, CH);
    }
    t.restore();
  }
}
// tile=false：直接畫在膠帶上（source-atop、destination-out）；tile=true：t、hc 是空白的圖，一律 source-over
function fabricOps(t, hc, tile, fab, CW, CH, lhPx, r, plainKind = true) {
  const used = { holes: false };
  const atop = () => { t.globalCompositeOperation = tile ? 'source-over' : 'source-atop'; };
  t.save(); t.setTransform(1, 0, 0, 1, 0, 0);
  const strokeLines = (vertical, P, color, width, jit, wavy = 0, offset = 0) => {
    t.strokeStyle = color; t.lineWidth = width; t.beginPath();
    const len = vertical ? CH : CW, span = vertical ? CW : CH;
    for (let q = offset + (r() - 0.5) * P * 0.3; q < span + P; q += P * (1 + (r() - 0.5) * jit)) {
      const ph = r() * 6, amp = wavy * P * (0.5 + r());
      const N = wavy ? max(2, ceil(len / (P * 3))) : 1;
      for (let i = 0; i <= N; i++) {
        const s = (len * i) / N, o = q + (wavy ? amp * sin(s / (P * 2.3) + ph) : 0);
        vertical ? (i ? t.lineTo(o, s) : t.moveTo(o, s)) : i ? t.lineTo(s, o) : t.moveTo(s, o);
      }
    }
    t.stroke();
  };
  // 平織：格子輪流是橫線或直線在上面 → 一小段亮的線段；線與線之間是暗縫
  const plain = (P, gapA, hiA, slub) => {
    atop();
    strokeLines(true, P, `rgba(40,28,18,${gapA})`, max(0.7, P * 0.22), slub);
    strokeLines(false, P, `rgba(40,28,18,${gapA})`, max(0.7, P * 0.22), slub);
    t.strokeStyle = `rgba(255,252,242,${hiA})`; t.lineCap = 'round'; t.lineWidth = max(0.6, P * 0.38);
    t.beginPath();
    for (let y = P / 2, j = 0; y < CH; y += P, j++) for (let x = P / 2, i = 0; x < CW; x += P, i++) {
      const a = 0.28 * P;
      if ((i + j) % 2) { t.moveTo(x - a, y); t.lineTo(x + a, y); } else { t.moveTo(x, y - a); t.lineTo(x, y + a); }
    }
    t.stroke();
    t.lineCap = 'butt';
  };
  const holes = (P, size, alpha, jit) => { // 線交叉的縫隙透光
    used.holes = true;
    const h = tile ? hc : t;
    if (!tile) h.globalCompositeOperation = 'destination-out';
    h.fillStyle = `rgba(0,0,0,${alpha})`; h.beginPath();
    for (let y = 0; y < CH + P; y += P) for (let x = 0; x < CW + P; x += P) {
      const s = size * (0.6 + r() * 0.8), dx = (r() - 0.5) * P * jit, dy = (r() - 0.5) * P * jit;
      h.rect(x + dx - s / 2, y + dy - s / 2, s, s);
    }
    h.fill();
  };
  const streaks = (n, len, a) => { // 纖維／絨毛：短短的亮暗細線
    atop(); t.lineWidth = 0.7;
    for (const [c, k] of [['255,252,240', 1], ['30,20,12', 0.8]]) {
      t.strokeStyle = `rgba(${c},${a * k})`; t.beginPath();
      for (let i = 0; i < n; i++) { const x = r() * CW, y = r() * CH, l = len * (0.5 + r()), an = (r() - 0.5) * 0.5; t.moveTo(x, y); t.lineTo(x + cos(an) * l, y + sin(an) * l); }
      t.stroke();
    }
  };
  if (fab === 'linen') { // 亞麻：細密平織、線粗細不均（竹節）
    const P = clamp(lhPx / 26, 2, 4);
    plain(P, 0.07, 0.09, 0.45);
    // 竹節：一段段粗細不一的橫線（比織紋明顯），亮暗都有
    t.lineCap = 'round';
    for (let i = 0; i < (CW * CH) / (P * P * 45); i++) {
      const y = r() * CH, x = r() * CW, L = lhPx * (0.25 + r() * 1.2), w = P * (0.5 + r() * 0.9), dark = r() < 0.6;
      t.strokeStyle = dark ? `rgba(70,50,30,${0.04 + r() * 0.06})` : `rgba(255,252,240,${0.1 + r() * 0.1})`; t.lineWidth = w;
      t.beginPath(); t.moveTo(x, y); t.quadraticCurveTo(x + L / 2, y + (r() - 0.5) * P, x + L, y + (r() - 0.5) * P * 0.6); t.stroke();
    }
    t.lineCap = 'butt';
    streaks((CW * CH) / 220, P * 3, 0.1);
  } else if (fab === 'gauze' || fab === 'mesh') { // 紗布：稀疏、線歪歪的、孔透光；整片很柔
    // 每根線位置偏 ±30% 線距、粗細不一、微微彎；孔＝線與線之間的空隙（所以大小形狀都不一樣，不像紗窗）
    const MS = fab === 'mesh', P = MS ? clamp(lhPx / 6.5, 4, 16) : clamp(lhPx / 10, 3, 9); // 粗紗網：線粗、格子大、線之間全透明
    const mk = (span) => { const a = []; for (let q = -P; q < span + P; q += P) a.push({ q: q + (r() - 0.5) * (MS ? 0.4 : 0.6) * P, w: P * (MS ? 0.3 + r() * 0.22 : 0.22 + r() * 0.34), ph: r() * 6, amp: P * (MS ? 0.08 + r() * 0.2 : 0.06 + r() * 0.16) }); return a; };
    const V = mk(CW), Hz = mk(CH);
    const thread = (g, Lst, vertical, wmul, dx = 0) => {
      const len = vertical ? CH : CW;
      for (const L of Lst) {
        g.lineWidth = max(0.7, L.w * wmul); g.beginPath();
        const N = max(2, ceil(len / (P * 3)));
        for (let i = 0; i <= N; i++) { const s2 = (len * i) / N, o = L.q + dx + L.amp * sin(s2 / (P * 2.7) + L.ph); vertical ? (i ? g.lineTo(o, s2) : g.moveTo(o, s2)) : i ? g.lineTo(s2, o) : g.moveTo(s2, o); }
        g.stroke();
      }
    };
    // 孔的遮罩：整片蓋一層，再把線擦掉 → 剩下的就是孔
    used.holes = true;
    const Mc = tile ? null : newCanvas(CW, CH), m = tile ? hc : Mc.getContext('2d');
    m.globalCompositeOperation = 'source-over'; m.fillStyle = `rgba(0,0,0,${MS ? 0.97 : plainKind ? 0.62 : 0.1})`; m.fillRect(0, 0, CW, CH);
    m.globalCompositeOperation = 'destination-out'; m.strokeStyle = '#000';
    thread(m, V, true, 1); thread(m, Hz, false, 1);
    m.globalCompositeOperation = 'source-over';
    if (!tile) { t.globalCompositeOperation = 'destination-out'; t.drawImage(Mc, 0, 0); Mc.width = 0; }
    // 線的明暗：一側暗、中間亮
    atop();
    t.strokeStyle = `rgba(60,45,25,${MS ? 0.2 : 0.14})`; thread(t, V, true, 1.1, P * 0.08); thread(t, Hz, false, 1.1, P * 0.08);
    t.strokeStyle = 'rgba(255,252,242,.38)'; thread(t, V, true, 0.5); thread(t, Hz, false, 0.5);
  } else if (fab === 'burlap') { // 粗麻布：粗線、顏色深淺不一、大孔、毛刺
    const P = clamp(lhPx / 8, 3.5, 10);
    atop();
    for (const v of [true, false]) {
      for (let i = 0; i < 2; i++) strokeLines(v, P, i ? 'rgba(255,248,230,.3)' : 'rgba(70,45,25,.22)', max(1, P * (i ? 0.3 : 0.55)), 0.4, 0.06, i ? -P * 0.12 : 0);
    }
    plain(P, 0.18, 0.18, 0.4);
    holes(P, P * 0.38, 0.6, 0.3);
    streaks((CW * CH) / 160, P * 1.6, 0.18);
  } else if (fab === 'seer') { // 泡泡紗：細平織＋皺皺的直條（鼓起來的在光影裡）
    const P = clamp(lhPx / 18, 2.2, 5);
    plain(P, 0.05, 0.07, 0.15); // 細格幾乎看不到（重點是白條的鼓起）
  } else if (fab === 'cord') { // 燈芯絨：沿著膠帶長邊的一條條凸條，每條上亮下暗；絨毛方向造成雲狀深淺
    // 細密的凸條：每條寬約膠帶高的 3.5%（約 28 條），平頂微亮、窄窄的暗溝（約 20%），對比不強
    const P = clamp(lhPx * 0.035, 2.2, 14);
    atop();
    const Ph = max(8, round(P * 4)), wc = newCanvas(4, Ph), wg = wc.getContext('2d'); // 一張畫 4 條（小數線距也準）
    for (let i = 0; i < 4; i++) {
      const y0 = (Ph * i) / 4, gr = wg.createLinearGradient(0, y0, 0, y0 + Ph / 4);
      gr.addColorStop(0, 'rgba(20,14,6,.4)'); gr.addColorStop(0.1, 'rgba(20,14,6,.34)'); gr.addColorStop(0.2, 'rgba(255,250,225,.1)');
      gr.addColorStop(0.55, 'rgba(255,250,225,.12)'); gr.addColorStop(0.8, 'rgba(255,250,225,.02)'); gr.addColorStop(0.92, 'rgba(20,14,6,.16)'); gr.addColorStop(1, 'rgba(20,14,6,.4)');
      wg.fillStyle = gr; wg.fillRect(0, y0, 4, Ph / 4);
    }
    t.fillStyle = t.createPattern(wc, 'repeat'); t.fillRect(0, 0, CW, CH);
    // 絨毛：沿著凸條方向的細碎短線
    atop(); t.lineWidth = max(0.5, P * 0.18);
    for (const [c2, a2] of [['255,250,230', 0.09], ['25,18,8', 0.08]]) {
      t.strokeStyle = `rgba(${c2},${a2})`; t.beginPath();
      for (let i = 0; i < (CW * CH) / (P * 8); i++) { const x = r() * CW, y = r() * CH, l = P * (0.6 + r() * 1.2); t.moveTo(x, y); t.lineTo(x + l, y + (r() - 0.5) * P * 0.2); }
      t.stroke();
    }
  }
  t.restore();
  return used;
}
function polyPath(t, pts) { t.beginPath(); pts.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); t.closePath(); }
function renderLayer(L, k) {
  const { lw, lh, shape, matId, cols, kind, seed } = L, mat = MAT[matId] || MAT.washi, r = rng(seed * 7 + 3);
  const lace = kind === 'lace';
  const mg = lh * 0.12 + 3 / k, CW = ceil((lw + 2 * mg) * k), CH = ceil((lh + 2 * mg) * k);
  const geom = buildGeom(shape, lw, lh, mat, r, lace, L.thumb);
  const c = newCanvas(CW, CH), t = c.getContext('2d');
  const toPx = () => t.setTransform(k, 0, 0, k, CW / 2, CH / 2);
  // 1. 花紋畫在攤平的膠帶上，再一欄一欄擠進外形（捏起來的地方花紋跟著擠）
  const P = newCanvas(CW, CH), pt = P.getContext('2d');
  pt.setTransform(k, 0, 0, k, CW / 2, CH / 2);
  const ue = drawPattern(pt, kind, -lw / 2 - mg, -lh / 2, lw + 2 * mg, lh, L.patU || lh, cols, rng(seed * 11 + 1), k, mat.fab === 'seer' ? 2.2 : 1, L.hRef || lh);
  geom.stripe = { x0: -lw / 2 - mg, P: (kind === 'vstripe' ? ue : lh) * 0.3, w: 0.48 }; // 泡泡紗：鼓起的只有白條（和直條紋花紋對齊）
  const warp = geom.creases && (geom.mapTop(0) !== -lh / 2 || geom.mapTop(lw * 0.3) !== -lh / 2 || geom.mapBot(-lw * 0.2) !== lh / 2);
  if (warp) {
    const sy = CH / 2 - (lh / 2) * k, sh = lh * k;
    const cs = L.thumb ? 6 : 2; // 一欄幾像素（縮圖粗一點，比較快）
    for (let cx = 0; cx < CW; cx += cs) {
      const x = (cx + cs / 2) / k - CW / (2 * k), tp = geom.mapTop(x), bt = geom.mapBot(x);
      t.drawImage(P, cx, sy, cs, sh, cx, CH / 2 + tp * k, cs, (bt - tp) * k);
    }
  } else t.drawImage(P, 0, 0);
  // 2. 剪成膠帶的外形
  toPx();
  t.globalCompositeOperation = 'destination-in';
  polyPath(t, geom.outline); t.fill();
  // 蕾絲：挖出小花洞（只在離屏畫布上挖）
  if (lace) {
    t.globalCompositeOperation = 'destination-out';
    const sp = lh * 0.24;
    for (let x = -lw / 2 + sp / 2; x < lw / 2; x += sp) {
      t.beginPath(); t.arc(x, -lh * 0.28, lh * 0.035, 0, PI * 2); t.arc(x, lh * 0.28, lh * 0.035, 0, PI * 2); t.fill();
      t.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * PI) / 3; t.moveTo(x + cos(a) * lh * 0.09 + lh * 0.03, sin(a) * lh * 0.09); t.arc(x + cos(a) * lh * 0.09, sin(a) * lh * 0.09, lh * 0.03, 0, PI * 2); } t.fill();
    }
    t.globalCompositeOperation = 'source-atop';
    t.strokeStyle = 'rgba(120,100,90,.18)'; t.lineWidth = lh * 0.012;
    for (let x = -lw / 2 + sp / 2; x < lw / 2; x += sp) { t.beginPath(); t.arc(x, 0, lh * 0.13, 0, PI * 2); t.stroke(); }
  }
  // 3. 材質紋理
  const ts = clamp((lh * k) / 110, 0.45, 2.2);
  if (mat.tex === 'washi') { overlayTex(t, 'washi', CW, CH, ts, 0.9); if (L.thumb < 2) overlayTex(t, 'grain', CW, CH, ts * 0.6, 0.5); } // 小縮圖：顆粒看不到，省一層
  else if (mat.tex === 'paper') { overlayTex(t, kind === 'kraft' ? 'kraft' : 'paper', CW, CH, ts * 0.8, 1); }
  else if (mat.tex && !mat.fab) overlayTex(t, mat.tex, CW, CH, mat.tex === 'scrim' ? max(0.9, ts * 0.8) : mat.tex === 'linen' || mat.tex === 'cotton' ? ts * 0.75 : ts, mat.tex === 'satin' ? 0.6 : mat.tex === 'scrim' ? 1 : 1);
  if (kind === 'kraft' && mat.tex !== 'paper') overlayTex(t, 'kraft', CW, CH, ts * 0.8, 0.7);
  if (mat.fab) drawFabric(t, mat.fab, CW, CH, lh * k, rng(seed * 17 + 9), ts, L.thumb, kind);
  // 4. 皺褶光影
  const lc = lightCanvas(geom, mat, lh, CW, CH, k, seed, geom.rough, L.thumb);
  t.save(); t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-atop'; t.imageSmoothingEnabled = true; t.drawImage(lc, 0, 0, CW, CH); t.restore();
  // 捏起來的斜折帶：比旁邊暗 15%
  if (geom.band) {
    const { x0, y0, x1, y1, w } = geom.band;
    toPx(); t.globalCompositeOperation = 'source-atop'; t.fillStyle = 'rgba(25,15,10,.15)'; // 折帶
    t.beginPath(); t.moveTo(x0 - w / 2, y0); t.lineTo(x0 + w / 2, y0); t.lineTo(x1 + w / 2, y1); t.lineTo(x1 - w / 2, y1); t.closePath(); t.fill();
  }
  // 對折包邊：下面約 38% 是折到背面的那半（淡一點），折線一暗一亮
  if (geom.fold) {
    const fy = lh * 0.5 - lh * 0.38;
    toPx(); t.globalCompositeOperation = 'source-atop';
    t.fillStyle = 'rgba(255,253,247,.32)'; t.fillRect(-lw, fy, lw * 2, lh);
    t.fillStyle = 'rgba(40,28,18,.22)'; t.fillRect(-lw, fy - lh * 0.012, lw * 2, lh * 0.02);
    t.fillStyle = 'rgba(255,255,255,.45)'; t.fillRect(-lw, fy + lh * 0.01, lw * 2, lh * 0.012);
    const g2 = t.createLinearGradient(0, fy, 0, fy + lh * 0.12); g2.addColorStop(0, 'rgba(40,28,18,.14)'); g2.addColorStop(1, 'rgba(40,28,18,0)');
    t.fillStyle = g2; t.fillRect(-lw, fy, lw * 2, lh * 0.12);
  }
  // 5. 邊：長邊有一點厚度、撕邊的纖維、布的鬚邊
  toPx();
  const base = cols[0], light = mix(base, '#ffffff', 0.55);
  t.globalCompositeOperation = 'source-atop';
  t.lineJoin = 'round';
  if (matId === 'plastic') { t.strokeStyle = 'rgba(255,255,255,.75)'; t.lineWidth = max(lh * 0.02, 1 / k); polyPath(t, geom.outline); t.stroke(); }
  else { t.strokeStyle = rgba(mix(base, '#2a1d14', 0.5), matId === 'washi' ? 0.12 : 0.22); t.lineWidth = max(lh * 0.014, 0.8 / k); polyPath(t, geom.outline); t.stroke(); }
  geom.ends.forEach(({ pts: E, nx: ex, ny: ey }) => {
    if (geom.endType === 'torn') {
      // 撕開的地方：紙變薄、顏色淺（和紙半透明，紙張露出白色紙芯）
      t.globalCompositeOperation = 'source-atop';
      t.strokeStyle = mat.fringe === 'paper' ? 'rgba(255,253,247,.85)' : rgba(light, 0.55);
      t.lineWidth = lh * (mat.fringe === 'paper' ? 0.025 : 0.03);
      t.beginPath(); E.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); t.stroke();
      // 往外岔出的細纖維
      t.globalCompositeOperation = 'source-over';
      t.strokeStyle = mat.fringe === 'paper' ? 'rgba(255,253,247,.8)' : rgba(light, 0.6);
      t.lineWidth = max(lh * 0.005, 0.5 / k);
      t.beginPath();
      E.forEach(([x, y]) => {
        if (r() > (mat.fringe === 'paper' ? 0.35 : 0.7)) return;
        const l = lh * (0.008 + r() * (mat.fringe === 'paper' ? 0.015 : 0.03)), a = (r() - 0.5) * 1.6, ca = cos(a), sa = sin(a);
        t.moveTo(x - ex * l * 0.3, y - ey * l * 0.3); t.quadraticCurveTo(x + ex * l * 0.5 - ey * a * l * 0.3, y + ey * l * 0.5 + ex * a * l * 0.3, x + (ex * ca - ey * sa) * l, y + (ey * ca + ex * sa) * l);
      });
      t.stroke();
    } else { // 鬚邊：一根根線頭
      t.globalCompositeOperation = 'source-over';
      const thread = mix(base, '#ffffff', matId === 'velvet' ? 0.05 : 0.12), fl = mat.fringe || 0.03, coarse = matId === 'burlap';
      t.strokeStyle = rgba(thread, 0.85); t.lineWidth = max(lh * (coarse ? 0.016 : 0.008), 0.6 / k); t.lineCap = 'round';
      t.beginPath();
      for (let i = 0; i < E.length; i++) {
        const [x, y] = E[i];
        for (let j = 0; j < (coarse ? 1 : 2); j++) {
          const jt = (r() - 0.5) * lh * 0.02, xx = x - ey * jt, yy = y + ex * jt, l = lh * fl * (0.4 + r() * (r() < 0.15 ? 1.6 : 0.8)), q1 = (r() - 0.5) * l * 0.4, q2 = (r() - 0.5) * l * 0.6;
          t.moveTo(xx - ex * lh * 0.01, yy - ey * lh * 0.01); t.quadraticCurveTo(xx + ex * l * 0.6 - ey * q1, yy + ey * l * 0.6 + ex * q1, xx + ex * l - ey * q2, yy + ey * l + ex * q2);
        }
      }
      t.stroke();
    }
  });
  if (mat.fuzz) { // 絨布、棉布：整圈邊緣毛毛的（參考圖 32 邊緣微毛）
    t.globalCompositeOperation = 'source-over';
    t.strokeStyle = rgba(mix(base, '#000', matId === 'velvet' ? 0.25 : 0.06), matId === 'velvet' ? 0.6 : 0.45); t.lineWidth = max(lh * 0.005, 0.5 / k);
    t.beginPath();
    const O = geom.outline;
    for (let i = 0; i < O.length; i++) {
      const a = O[i], b = O[(i + 1) % O.length], seg = hypot(b[0] - a[0], b[1] - a[1]), nn = ceil(seg / (lh * 0.012));
      const nx = (b[1] - a[1]) / (seg || 1), ny = -(b[0] - a[0]) / (seg || 1);
      for (let j = 0; j < nn; j++) {
        const s = j / nn, x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s, l = lh * (0.006 + r() * 0.014) * (matId === 'velvet' ? 0.7 : 1);
        t.moveTo(x - nx * l * 0.5, y - ny * l * 0.5); t.lineTo(x + nx * l + (r() - 0.5) * l, y + ny * l + (r() - 0.5) * l);
      }
    }
    t.stroke();
  }
  if (mat.edgeFray) { // 粗麻布、紗布、亞麻：長邊也露出線頭（參考圖 35）
    t.globalCompositeOperation = 'source-over';
    t.strokeStyle = rgba(mix(base, '#ffffff', 0.1), 0.8); t.lineWidth = max(lh * (matId === 'burlap' ? 0.012 : 0.007), 0.5 / k); t.lineCap = 'round';
    t.beginPath();
    const O = geom.outline, step = lh * (matId === 'burlap' ? 0.05 : 0.035);
    for (let i = 0; i < O.length; i++) {
      const a = O[i], b = O[(i + 1) % O.length], seg = hypot(b[0] - a[0], b[1] - a[1]), nn = floor(seg / step + r());
      const nx = (b[1] - a[1]) / (seg || 1), ny = -(b[0] - a[0]) / (seg || 1);
      for (let j = 0; j < nn; j++) {
        if (r() > mat.edgeFray) continue;
        const s2 = (j + r()) / max(1, nn), x = a[0] + (b[0] - a[0]) * s2, y = a[1] + (b[1] - a[1]) * s2, l = lh * (0.015 + r() * 0.035) * (matId === 'burlap' ? 1.3 : 0.8);
        t.moveTo(x - nx * l * 0.3, y - ny * l * 0.3); t.quadraticCurveTo(x + nx * l * 0.5 + (r() - 0.5) * l * 0.3, y + ny * l * 0.5, x + nx * l + (r() - 0.5) * l * 0.4, y + ny * l + (r() - 0.5) * l * 0.4);
      }
    }
    t.stroke();
  }
  // 6. 和紙的厚薄不均：有的地方比較透
  if (mat.cloud) overlayTex(t, 'cloud', CW, CH, ts * 1.4, mat.cloud, 'destination-out');
  // 7. 捲起一角：把角擦掉，畫翻起來的背面
  if (geom.flap) {
    const { A, B, Cc, sx, sy } = geom.flap, big = lh * 2;
    toPx();
    t.globalCompositeOperation = 'destination-out';
    t.beginPath(); t.moveTo(A[0], A[1]); t.lineTo(A[0], sy * big); t.lineTo(sx * big, sy * big); t.lineTo(sx * big, B[1]); t.lineTo(B[0], B[1]); t.closePath(); t.fill();
    const vx = B[0] - A[0], vy = B[1] - A[1], L2 = vx * vx + vy * vy, tt = ((Cc[0] - A[0]) * vx + (Cc[1] - A[1]) * vy) / L2;
    const Mp = [A[0] + vx * tt, A[1] + vy * tt], Cr = [2 * Mp[0] - Cc[0], 2 * Mp[1] - Cc[1]], Cs = [Mp[0] + (Cr[0] - Mp[0]) * 0.72, Mp[1] + (Cr[1] - Mp[1]) * 0.72];
    const under = matId === 'cloth' ? '#d9d4c9' : matId === 'velvet' || matId === 'linen' || matId === 'cotton' ? mix(base, '#cfc8bb', 0.4) : matId === 'plastic' ? base : mix(base, '#ffffff', 0.15);
    const G = [(A[0] + B[0] + Cs[0]) / 3, (A[1] + B[1] + Cs[1]) / 3], bulge = (p, q) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return [m[0] + (m[0] - G[0]) * 0.18, m[1] + (m[1] - G[1]) * 0.18]; };
    const c1 = bulge(A, Cs), c2 = bulge(Cs, B);
    t.globalCompositeOperation = 'source-over';
    t.save();
    t.shadowColor = 'rgba(40,28,20,.35)'; t.shadowBlur = lh * 0.08 * k; t.shadowOffsetX = -lh * 0.02 * k; t.shadowOffsetY = lh * 0.03 * k;
    t.globalAlpha = matId === 'plastic' ? 0.6 : 1;
    t.beginPath(); t.moveTo(A[0], A[1]); t.quadraticCurveTo(c1[0], c1[1], Cs[0], Cs[1]);
    t.quadraticCurveTo(c2[0], c2[1], B[0], B[1]); t.closePath();
    t.fillStyle = under; t.fill();
    t.restore();
    t.save(); t.clip();
    // 背面透出鏡像的花紋（35%）：以折線 AB 為軸翻過去
    if (kind !== 'plain') {
      const L = sqrt(L2), ux = vx / L, uy = vy / L, a = ux * ux - uy * uy, b = 2 * ux * uy, d = -a;
      t.save(); t.globalAlpha = 0.35; t.transform(a, b, b, d, A[0] - (a * A[0] + b * A[1]), A[1] - (b * A[0] + d * A[1]));
      t.drawImage(P, -CW / (2 * k), -CH / (2 * k), CW / k, CH / k); t.restore();
    }
    const g = t.createLinearGradient(Mp[0], Mp[1], Cs[0], Cs[1]);
    g.addColorStop(0, 'rgba(30,20,12,.32)'); g.addColorStop(0.25, 'rgba(255,255,255,.35)'); g.addColorStop(0.6, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(30,20,12,.12)');
    t.fillStyle = g; t.fillRect(-big, -big, big * 2, big * 2);
    t.restore();
    overlayTex(t, matId === 'cloth' ? 'scrim' : 'grain', CW, CH, ts * 0.7, 0.6);
  }
  return { c, W: CW / k, H: CH / k };
}

// =====================================================================
// 對外：drawTape
// =====================================================================
const cache = new Map(), pending = new Set();
function store(key, R) {
  cache.set(key, R);
  // iPhone 的畫布記憶體有限：總像素超過約 2000 萬就丟掉最舊的
  let tot = 0; for (const v of cache.values()) tot += v.c.width * v.c.height;
  while ((cache.size > 80 || tot > 2e7) && cache.size > 1) { const k0 = cache.keys().next().value, v = cache.get(k0); tot -= v.c.width * v.c.height; v.c.width = 0; cache.delete(k0); }
  return R;
}
function resolve(o) {
  const p = typeof o.pattern === 'object' && o.pattern ? tapeOf(o.pattern.id) : tapeOf(o.pattern || 'tp_plain');
  const color = o.color || p.colors[0];
  // 配色：找到和底色、花紋色一樣的那組，拿它的輔色／調色盤
  const cw = p.colorways.find((c) => c[0] === color && (!o.color2 || c[1] === o.color2)) || p.colorways.find((c) => c[0] === color) || p.colors;
  const ink = o.color2 || (cw[0] === color ? cw[1] : p.colors[1]) || color;
  const cols = [color, ink, ...cw.slice(2)];
  if (p.kind === 'rainbow') cols.splice(0, cols.length, ...(cw[0] === color ? cw : p.colors));
  const material = MAT[o.material] ? o.material : 'washi';
  if (MAT[material].sat) cols[0] = saturate(cols[0], MAT[material].sat); // 塑膠：顏色飽和、不要灰霧
  return { p, cols, material };
}
function render(o, w, h, k, thumb = false) {
  const { p, cols, material } = resolve(o);
  const shape = TAPE_SHAPES.some((s) => s.id === o.shape) ? o.shape : 'strip', seed = (o.seed ?? 1) | 0;
  const layers = [];
  if (shape === 'double') { // 下層：選的花紋；上層：一小段素色（顏色 = 第二色，像參考圖 24 黃疊米色）
    const top = o.top || (p.kind === 'plain' ? cols[1] : cols[1] && lum(cols[1]) < 0.85 ? cols[1] : '#f2c230');
    layers.push({ lw: w * 0.97, lh: h * 0.64, cx: 0, cy: h * 0.17, rot: 0.012, shape: 'strip', kind: p.kind, cols, seed });
    layers.push({ lw: w * 0.52, lh: h * 0.42, cx: -w * 0.14, cy: -h * 0.26, rot: -0.035, shape: 'twist', kind: o.pattern2 ? tapeOf(o.pattern2).kind : 'plain', cols: [top, cols[0]], seed: seed + 101, matId: o.material2 });
  } else if (shape === 'confetti') { // 一次散出 3–5 小片
    const rr = rng(seed * 5 + 77), n = 3 + floor(rr() * 3);
    for (let i = 0; i < n; i++) {
      const s2 = h * 0.5 * (0.5 + rr() * 0.7), slot = w / n; // 大小 0.5–1.2 倍
      layers.push({ lw: s2 * (0.9 + rr() * 0.35), lh: s2, cx: -w / 2 + slot * (i + 0.5) + (rr() - 0.5) * slot * 0.3, cy: (rr() - 0.5) * (h - s2) * 0.9, rot: (rr() - 0.5) * 1.4, shape: 'chip', kind: p.kind, cols, seed: seed + i * 13 });
    }
  } else if (shape === 'cross') { // 兩條交叉：第二條半透明疊上去，交疊處比較深
    const a = Math.atan2(h, w) * 0.9, len = hypot(w, h) * 0.86, sh = min(w, h) * 0.3;
    layers.push({ lw: len, lh: sh, cx: 0, cy: 0, rot: a, shape: 'strip', kind: p.kind, cols, seed });
    layers.push({ lw: len, lh: sh, cx: 0, cy: 0, rot: -a, shape: 'strip', kind: p.kind, cols, seed: seed + 7, over: true });
  } else layers.push({ lw: w, lh: h, cx: 0, cy: 0, rot: 0, shape: shape === 'hair' ? 'thin' : shape, kind: p.kind, cols, seed });
  const mg = h * 0.25, CW = ceil((w + 2 * mg) * k), CH = ceil((h + 2 * mg) * k);
  const out = newCanvas(CW, CH), g = out.getContext('2d');
  for (const L of layers) {
    L.matId = MAT[L.matId] ? L.matId : material; L.thumb = thumb;
    L.patU = (o.patU || h) * (L.lh / h); // 花紋基準跟著這一層的高（預設＝層高；有 baseH／patScale 時照它）
    L.hRef = (o.baseU || h) * (L.lh / h); // 夾上下限用「原本的高」→ 改寬度時花紋實際大小不變
    const mat = MAT[L.matId], R = renderLayer(L, k);
    const lift = shape === 'crumple' || shape === 'pinch' || L.shape === 'twist' ? 1.35 : 1;
    g.save();
    g.setTransform(k, 0, 0, k, CW / 2, CH / 2);
    g.translate(L.cx, L.cy); g.rotate(L.rot);
    if (thumb) {
      // 縮圖：陰影不用 shadowBlur（很慢）——把膠帶縮成 1/6 塗黑、再放大回來（放大時的內插就是模糊）
      const q = 4, sw = max(2, ceil(R.c.width / q)), shh = max(2, ceil(R.c.height / q)), sc = newCanvas(sw, shh), sg = sc.getContext('2d');
      sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high'; sg.drawImage(R.c, 0, 0, sw, shh); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = 'rgb(45,32,22)'; sg.fillRect(0, 0, sw, shh);
      g.globalAlpha = mat.shadow * lift * 0.9; g.imageSmoothingEnabled = true;
      const dx = L.lh * 0.008, dy = L.lh * 0.025 * lift, gr = L.lh * 0.03 * lift;
      g.drawImage(sc, -R.W / 2 + dx - gr, -R.H / 2 + dy - gr, R.W + gr * 2, R.H + gr * 2);
    } else {
      g.shadowColor = `rgba(45,32,22,${(mat.shadow * lift).toFixed(3)})`;
      g.shadowBlur = L.lh * 0.07 * k * lift; g.shadowOffsetY = L.lh * 0.025 * k * lift; g.shadowOffsetX = L.lh * 0.008 * k;
    }
    g.globalAlpha = mat.alpha * (p.alpha || 1) * (L.over ? 0.82 : 1);
    g.drawImage(R.c, -R.W / 2, -R.H / 2, R.W, R.H);
    if (L.over) { g.shadowColor = 'transparent'; g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.28; g.drawImage(R.c, -R.W / 2, -R.H / 2, R.W, R.H); }
    g.restore();
  }
  return { c: out, W: CW / k, H: CH / k };
}
// drawTape(ctx, w, h, { shape, pattern, color, color2, material, seed, patScale, baseH, quality })
//   以 (0,0) 為中心、寬 w 高 h。pattern：TAPE_PATTERNS 的 id（或物件）；color：底色；color2：花紋色（兩張疊貼時也是上層的顏色）
//   patScale：花紋大小 0.5–2（預設 1）；baseH：形狀「原本」的高（同 w、h 的單位，預設＝h）。
//     app 改寬度時 h = unit × tapeAspect(shape) × aspect，baseH 傳 unit × tapeAspect(shape) → 花紋大小不變，只是排更多。
//   花紋實際大小另有絕對上下限（相對 h，見 PAT_SIZE），輸出至少 3px；材質紋理、皺褶不受 patScale 影響。
//   另外可選：pattern2（疊貼上層的花紋）、top（疊貼上層顏色）、material2（疊貼上層材質）
// 舊用法：drawTape(ctx, w, h, tapeDef, color, seed, material)
export function drawTape(ctx, w, h, a, color, seed, material) {
  let o;
  if (a && typeof a === 'object' && (a.id || a.kind) && !a.shape && !('color2' in a)) o = { shape: 'strip', pattern: a.id || a.kind, color: color || a.color, seed: seed ?? 1, material: material || 'washi' };
  else o = a || {};
  if (!(w > 0 && h > 0)) return;
  // 解析度：照畫布上實際的像素寬度算，往上取到 2^(1/4) 的階梯（只會縮小、不會放大 → 花紋清楚）。
  // 同一個階梯內（拖曳、雙指縮放）都用同一張快取，畫的時候縮放就好，不會每一格都重畫。
  const m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0 };
  const px = w * (hypot(m.a, m.b) || 1), ratio = h / w;
  let B = pow(2, ceil(Math.log2(max(16, px)) * 4 - 1e-6) / 4);
  B = min(B, 2600, 1500 / ratio);
  // 縮圖等級：0 完整；1 輕量（≤600 裝置像素：小光影圖、粗欄位、小陰影，皺褶位置不變）；2 面板小縮圖（≤360 或 quality:'thumb'：再少一半皺褶）
  const thumb = o.quality === 'full' ? 0 : o.quality === 'thumb' || B <= 360 ? 2 : B <= 600 ? 1 : 0;
  // 花紋大小：以「形狀原本的高」baseH × patScale 為準 → 改寬度（h 變）花紋不跟著放大
  const patScale = clamp(+o.patScale || 1, 0.5, 2), baseH = o.baseH > 0 ? o.baseH : h;
  o = { ...o, patU: baseH * patScale * (B / w), baseU: baseH * (B / w) };
  const key = [patScale.toFixed(2), (baseH / h).toFixed(3), o.shape, typeof o.pattern === 'object' ? o.pattern?.id : o.pattern, o.color, o.color2, o.material, o.seed, o.pattern2, o.top, o.material2, ratio.toFixed(3), round(B), thumb].join('|');
  const base = key.slice(0, key.lastIndexOf('|', key.lastIndexOf('|') - 1));
  let R = cache.get(key);
  if (R) { cache.delete(key); cache.set(key, R); } else {
    // 雙指縮放時：已經有同一條膠帶、解析度相近的圖，就先拿來縮放著畫，新的等空檔再畫（不卡）
    let near = null;
    for (const v of cache.values()) if (v.base === base && v.B >= B * 0.8 && v.B <= B * 2 && (!near || abs(v.B - B) < abs(near.B - B))) near = v;
    if (near && near.B >= B) R = near;
    else if (near && !o.sync) { // 只差一階（約 19%）：先放大著用，等一下補畫清楚的
      R = near;
      if (!pending.has(key)) { pending.add(key); setTimeout(() => { pending.delete(key); if (!cache.has(key)) store(key, Object.assign(render(o, B, B * ratio, 1, thumb), { base, B })); }, 60); }
    } else R = store(key, Object.assign(render(o, B, B * ratio, 1, thumb), { base, B })); // 用像素為單位畫
  }
  const s = w / R.B;
  ctx.drawImage(R.c, (-R.W * s) / 2, (-R.H * s) / 2, R.W * s, R.H * s);
}
