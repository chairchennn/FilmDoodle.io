// FilmDoodle — 主程式（介面、手勢、匯出）
import {
  PRESETS, developBase, applyFx, previewThumb, makeCanvas, LEAK_STYLES, DATE_FORMATS, DATE_COLORS, DATE_SIZES,
  formatDate, dateStampBox, drawDateStamp,
  applySoften, applyHalation, applyLightLeak, applyVignette, applyGrain, applyDust,
} from './film.js';
import { DOODLE_PRESETS, DOODLE_SECTIONS, LAYOUTS, PACKS, COUNT_MIN, COUNT_MAX, OVERLAY_COUNT, generateDoodles, amountsFor } from './doodles.js';
import { drawOverlay } from './overlay.js';
import {
  FRAMES, FRAME_COLORS, FREE_RATIO_FRAMES, cropAspect, computeCrop, layoutFrame, drawFrameBack, drawFrameFront, photoClip,
} from './frames.js';
import { TAPE_SHAPES, TAPE_PATTERNS, TAPE_COLORS, TAPE_MATERIALS, TAPE_MATERIAL_COLORWAYS, TAPE_SHAPE_GROUPS, TAPE_PATTERN_GROUPS, tapeOf, tapeAspect, drawTape } from './tape.js';
import { PAPER_COLORS, PAPER_MATERIALS, PAPER_MATERIAL_DEFAULT_COLOR, PAPER_EDGES, PAPER_DEFAULT, paperColorOf, drawPaper as drawColorPaper, paperOutline } from './paper.js';
import { STICKERS, CATEGORIES, HIDDEN_CATS, HIDDEN_IDS, PALETTE, drawStickerDef, stickerBox, isRecolorable } from './stickers.js';
import { FOUR_LAYOUTS, PAPERS, fourLayout, drawPaper, drawPaperFront, cellCrop } from './fourcut.js';
import { readPhotoDate } from './exif.js';
import { autoMask, wandRemove, maskOutline } from './autocut.js';
import { MARGINS, smoothLoop, polyArea, drawCutPhoto, makeCutSticker, drawCutPreview, hasTransparency, splineLoop, toCtrl, CUT_SHAPES, shapePts, shapeToCtrl, drawShapeIcon } from './cutout.js';
import { XF0, normXf, xfCrop, xfPan, drawXf, ZOOM_MAX, ANGLE_MAX } from './photoxf.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const MAX_SRC_SIDE = 4096, MAX_SRC_AREA = 12.5e6, PREVIEW_SIDE = 1280;
const MAX_OUT_AREA = 15e6, MAX_OUT_SIDE = 5600;
const FOUR_SRC_SIDE = 2400, FOUR_PREVIEW_H = 1300, FOUR_EXPORT_K = 2;

// 濾鏡分頁：常用的直接顯示，其他收進「更多調整」
const MAIN_SLIDERS = [['flash', '閃光燈', 0, 100], ['grain', '顆粒', 0, 100], ['vignette', '暗角', 0, 100], ['leak', '漏光', 0, 100]];
const MORE_SLIDERS = [
  ['exposure', '曝光', -100, 100], ['contrast', '對比', -100, 100], ['saturation', '飽和度', -100, 100],
  ['temp', '色溫', -100, 100], ['tint', '色調', -100, 100], ['fade', '褪色', 0, 100],
  ['halation', '光暈', 0, 100], ['soften', '柔焦', 0, 100], ['dust', '灰塵刮痕', 0, 100],
];
const SLIDERS = [...MAIN_SLIDERS, ...MORE_SLIDERS];
const COLOR_KEYS = new Set(['intensity', 'exposure', 'contrast', 'saturation', 'temp', 'tint', 'fade', 'flash']);
const ROUND_FONT = '"Fredoka", "Chiron GoRound TC", sans-serif';
const HAND_FONT = '"Fredoka", "Chiron GoRound TC", cursive';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const TABS = ['film', 'doodle', 'sticker', 'frame'];            // 主要編輯（左側／手機底部導覽）
const TOOLS = ['add', 'crop', 'tape', 'paper', 'glue'];  // 文具工具列（快速創作）
const PANES = [...TABS, 'crop', 'tape', 'paper', 'glue']; // 「新增」不開面板，改開對話框（第十二版）
const TOOL_INFO = {
  add: { name: '新增', tip: '新增：開新的一張、全部清除重來', icon: 'add' },
  crop: { name: '裁切', tip: '裁切：取景縮放、剪下形狀、剪過的紀錄', icon: 'scissors' },
  tape: { name: '膠帶', tip: '膠帶：選樣式貼一段紙膠帶', icon: 'tape' },
  paper: { name: '色紙', tip: '色紙：選顏色剪出形狀', icon: 'paper' },
  glue: { name: '膠水', tip: '膠水：黏住貼圖、調整上下層', icon: 'glue' },
};
const PANE_INFO = {
  film: ['底片', '選一種底片色調，再調閃光燈與顆粒'],
  doodle: ['塗鴉框', '一鍵在照片邊緣加上手繪塗鴉'],
  sticker: ['貼圖', '點一下貼到照片上'],
  frame: ['相框', '相框樣式、相紙與相機日期'],
  crop: ['裁切', '取景、剪下形狀、剪過的'],
  tape: ['紙膠帶', '① 形狀 → ② 花紋 → ③ 配色，再按「貼到照片上」'],
  paper: ['色紙', '選顏色，點一個形狀就貼上；也可以自己剪'],
  glue: ['膠水・圖層', '上面的在最上層；黏住的不會被拖動'],
};
const FIXED_RATIO = { film35: '3:2', film35neg: '3:2', slide: '3:2', film120: '1:1', polaroid: '1:1', square: '1:1', mini: '約 3:4', wide: '約 16:10' };
// 紙膠帶連續貼時輪流換位置：上、下、四個角（斜貼）
const TAPE_SPOTS = [[0.5, 0.02, 0, 0.42], [0.5, 0.98, 0, 0.42], [0.07, 0.05, -0.75, 0.3], [0.93, 0.05, 0.75, 0.3], [0.07, 0.95, 0.75, 0.3], [0.93, 0.95, -0.75, 0.3]];
// 剪刀的比例（長邊／短邊；0 = 原比例），方向跟著照片
const RATIOS = [[0, '原比例'], [1, '1:1'], [5 / 4, '4:5'], [3 / 2, '2:3'], [16 / 9, '9:16']];
// 貼圖分類（第六版精簡）：新風格在前，舊的可愛系列收成一類；「我的」是這次上傳或剪下的圖
// 貼圖分類＝塗鴉框的名字（每一款塗鴉框裡的圖案都可以單獨當貼圖用）
const OVERLAY_CAT = { stitch: 'stitch', stipple: 'stipple', printgrid: 'printtile' };
let stickerSets = null;
function stickerGroups() {
  if (!stickerSets) {
    stickerSets = new Map();
    for (const p of DOODLE_PRESETS) {
      if (p.id === 'none') continue;
      let ids;
      if (p.pack && PACKS[p.pack]) { const pk = PACKS[p.pack]; ids = new Set([...Object.keys(pk.small || {}), ...Object.keys(pk.medium || {}), ...Object.keys(pk.large || {})]); }
      else if (p.overlay) ids = new Set(STICKERS.filter((d) => d.cat === OVERLAY_CAT[p.overlay]).map((d) => d.id));
      if (p.pack && PACKS[p.pack]?.kao) stickerSets.set(p.id, new Set(['__kao']));
      else if (ids && ids.size) stickerSets.set(p.id, ids);
    }
  }
  return [['all', '全部'], ...DOODLE_PRESETS.filter((p) => stickerSets.has(p.id)).map((p) => [p.id, p.name]), ['mine', '我的']];
}
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const xfHowTo = () => (finePointer() ? '拖曳移動・滾輪縮放照片・Shift＋滾輪轉動（Ctrl＋滾輪是放大畫面）' : '拖曳移動・兩指縮放和轉動');

const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayISO = () => isoOf(new Date());

function presetFx(id) {
  const p = PRESETS.find((x) => x.id === id) || PRESETS[0];
  return {
    grain: Math.round((p.fx?.grain || 0) * 100),
    vignette: Math.round((p.fx?.vignette || 0) * 100),
    halation: Math.round((p.fx?.halation || 0) * 100),
    flash: Math.round((p.fx?.flash || 0) * 100),
    soften: Math.round((p.fx?.soften || 0) * 100),
  };
}
const defaultAdj = (id) => ({
  intensity: 100, exposure: 0, contrast: 0, saturation: 0, temp: 0, tint: 0, fade: 0,
  ...presetFx(id), leak: 0, leakStyle: 'warm', leakSeed: 1, dust: 0, dustSeed: 1,
});

const state = {
  mode: 'single',
  orig: null, full: null, preview: null, thumb: null, srcVersion: 0, rotation: 0, photoDate: null,
  four: { layout: 'strip', paper: 'white', photos: [null, null, null, null], ver: 0 },
  preset: 'flash',
  adj: defaultAdj('flash'),
  doodle: { preset: 'pencil', pack: 'pencil', layout: 'edge', count: 16, countTouched: false, scale: 100, spacing: 1, seed: 1, glow: null, edits: null },
  frame: { id: 'none', color: FRAME_COLORS[0], slideColor: '#f4f1ea', archColor: '#a99bc5', caption: '', filmNo: 12, crop: XF0(), seed: 7, ratio: 0, paper: 'dots' },
  cropCell: 0,
  tools: { order: [...TOOLS], hidden: [] }, cropMode: 'frame', tapeMat: 'washi', tapeShape: 'strip', tapePattern: 'tp_plain', paper: { ...PAPER_DEFAULT }, tapeWay: 0, tapeAspect: 1, tapePatScale: 1, tapeCustom: ['#F4EEDF', '#CB8875'], tapeRecent: [], tapeShapeCat: null, tapePatCat: null, tool: 'crop', zoom: 1, filmCell: -1,
  date: { on: false, value: todayISO(), format: 'yy', color: 'orange', pos: 'br', size: 'md' },
  glow: true,
  stickers: [], stash: { single: [], four: [] }, selected: null,
  compare: false, dragging: false,
  tab: 'doodle', cat: 'all', mine: [],
};

// ---------------------------------------------------------------- prefs
const STORE_KEY = 'filmdoodle:v4';
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(STORE_KEY) || localStorage.getItem('filmdoodle:v3') || 'null');
    if (!p) return;
    if (PRESETS.some((x) => x.id === p.preset)) state.preset = p.preset;
    if (p.adj) for (const k of Object.keys(state.adj)) if (typeof p.adj[k] === typeof state.adj[k]) state.adj[k] = p.adj[k];
    for (const [k, , min, max] of [['intensity', '', 0, 100], ...SLIDERS]) {
      if (typeof state.adj[k] === 'number') state.adj[k] = Math.min(max, Math.max(min, Number.isFinite(state.adj[k]) ? state.adj[k] : 0));
    }
    if (p.frame && FRAMES.some((f) => f.id === p.frame.id)) {
      state.frame.id = p.frame.id;
      if (typeof p.frame.color === 'string') state.frame.color = p.frame.color;
      if (typeof p.frame.slideColor === 'string') state.frame.slideColor = p.frame.slideColor;
      if (typeof p.frame.archColor === 'string') state.frame.archColor = p.frame.archColor;
      if (RATIOS.some(([r]) => r === p.frame.ratio)) state.frame.ratio = p.frame.ratio;
      if (PAPERS.some((x) => x.id === p.frame.paper)) state.frame.paper = p.frame.paper;
    }
    if (p.tools && Array.isArray(p.tools.order)) {
      const order = p.tools.order.filter((t) => TOOLS.includes(t));
      TOOLS.forEach((t, i) => { if (!order.includes(t)) order.splice(Math.min(i, order.length), 0, t); });
      const hidden = [...new Set((Array.isArray(p.tools.hidden) ? p.tools.hidden : []).filter((t) => TOOLS.includes(t) && t !== 'add'))];
      state.tools = { order: [...new Set(order)], hidden };
    }
    if (p.date) for (const k of ['on', 'format', 'color', 'pos', 'size']) if (typeof p.date[k] === typeof state.date[k]) state.date[k] = p.date[k];
    if (!DATE_SIZES.some(([id]) => id === state.date.size)) state.date.size = 'md';
    if (typeof p.glow === 'boolean') state.glow = p.glow;
    if (p.doodle && DOODLE_PRESETS.some((d) => d.id === p.doodle.preset)) {
      for (const k of ['preset', 'pack', 'layout', 'count', 'scale', 'countTouched']) if (typeof p.doodle[k] === typeof state.doodle[k]) state.doodle[k] = p.doodle[k];
      if (typeof p.doodle.glow === 'number' && Number.isFinite(p.doodle.glow)) state.doodle.glow = Math.min(1, Math.max(0, p.doodle.glow));
      if (typeof p.doodle.spacing === 'number' && Number.isFinite(p.doodle.spacing)) state.doodle.spacing = Math.min(1.8, Math.max(0.6, Math.round(p.doodle.spacing * 10) / 10));
      if (!LAYOUTS.some(([id]) => id === state.doodle.layout)) state.doodle.layout = 'edge';
      if (!PACKS[state.doodle.pack]) state.doodle.pack = 'cream';
      state.doodle.count = Math.min(COUNT_MAX, Math.max(COUNT_MIN, state.doodle.count || 20));
      state.doodle.scale = Math.min(150, Math.max(60, state.doodle.scale || 100));
    }
    if (p.four) {
      if (FOUR_LAYOUTS.some(([id]) => id === p.four.layout)) state.four.layout = p.four.layout;
      if (PAPERS.some((x) => x.id === p.four.paper)) state.four.paper = p.four.paper;
    }
    if (p.mode === 'single' || p.mode === 'four') state.mode = p.mode;
    if (TABS.includes(p.tab)) state.tab = p.tab;
    { const dp = DOODLE_PRESETS.find((x) => x.id === state.doodle.preset); if (dp?.pack) state.doodle.pack = dp.pack; }
    if (TAPE_MATERIALS.some(([id]) => id === p.tapeMat)) state.tapeMat = p.tapeMat;
    if (TAPE_SHAPES.some((x) => x.id === p.tapeShape)) state.tapeShape = p.tapeShape;
    if (TAPE_PATTERNS.some((x) => x.id === p.tapePattern)) state.tapePattern = p.tapePattern;
    const hex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    if (Array.isArray(p.tapeCustom) && p.tapeCustom.length === 2 && p.tapeCustom.every(hex)) state.tapeCustom = p.tapeCustom.slice();
    if (Array.isArray(p.tapeRecent)) state.tapeRecent = p.tapeRecent.filter((id) => TAPE_PATTERNS.some((x) => x.id === id)).slice(0, 8);
    if (Number.isInteger(p.tapeWay) && p.tapeWay >= -1 && p.tapeWay < tapeWays().length) state.tapeWay = p.tapeWay;
    if (p.paper && typeof p.paper === 'object') {
      if (PAPER_COLORS.some((c) => c.hex === p.paper.color)) state.paper.color = p.paper.color;
      if (PAPER_MATERIALS.some(([id]) => id === p.paper.material)) state.paper.material = p.paper.material;
      if (PAPER_EDGES.some(([id]) => id === p.paper.edge)) state.paper.edge = p.paper.edge;
    }
    if (typeof p.tapeAspect === 'number' && p.tapeAspect >= 0.6 && p.tapeAspect <= 1.8) state.tapeAspect = Math.round(p.tapeAspect * 10) / 10;
    if (typeof p.tapePatScale === 'number' && p.tapePatScale >= 0.5 && p.tapePatScale <= 2) state.tapePatScale = Math.round(p.tapePatScale * 10) / 10;
    if (p.ver !== 8 && state.doodle.preset === 'none') Object.assign(state.doodle, { preset: 'pencil', pack: 'pencil', layout: 'edge', count: 16 }); // 文具面板不記，下次打開回到主工具
  } catch { /* 無法讀取就用預設值 */ }
}
let saveTimer = 0, savePending = null;
addEventListener('pagehide', () => { if (savePending) { clearTimeout(saveTimer); savePending(); } });
function savePrefs() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(savePending = () => {
    savePending = null;
    try {
      const f = state.frame, d = state.date;
      localStorage.setItem(STORE_KEY, JSON.stringify({
        preset: state.preset, adj: state.adj, mode: state.mode,
        frame: { id: f.id, color: f.color, slideColor: f.slideColor, archColor: f.archColor, ratio: f.ratio, paper: f.paper },
        tools: state.tools, ver: 8, tapeMat: state.tapeMat, tapeShape: state.tapeShape, tapePattern: state.tapePattern, tapeWay: state.tapeWay, tapeAspect: state.tapeAspect, tapePatScale: state.tapePatScale, tapeCustom: state.tapeCustom, tapeRecent: state.tapeRecent, paper: state.paper,
        date: { on: d.on, format: d.format, color: d.color, pos: d.pos, size: d.size },
        glow: state.glow, tab: TABS.includes(state.tab) ? state.tab : 'film',
        doodle: { ...state.doodle, seed: 1, edits: null }, // 個別調整跟著這張照片，不記成偏好
        four: { layout: state.four.layout, paper: state.four.paper },
      }));
    } catch { /* 私密模式等情況寫不進去也沒關係 */ }
  }, 300);
}

// ---------------------------------------------------------------- helpers
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
let toastTimer = 0;
function toast(msg, action) {
  const t = $('#toast');
  // 開著的對話框（剪下視窗等）在最上層：提示要放進對話框裡才看得到、點得到
  const host = document.querySelector('dialog[open]') || document.body;
  if (t.parentElement !== host) host.append(t);
  t.textContent = msg;
  if (action?.label) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
    b.addEventListener('click', () => { t.hidden = true; action.run(); });
    t.append(b);
  }
  t.hidden = false;
  placeToast(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action?.ms || (action?.label ? 5000 : 2400));
}
// 手機：提示不要蓋住照片上緣——放在照片上方或下方的空白；都放不下就蓋在頂列上（只停一下）
function placeToast(t) {
  t.style.top = '';
  if (!matchMedia('(max-width: 899px)').matches) return;
  const v = $('#view');
  if (!v || v.hidden) return;
  const st = $('#stage').getBoundingClientRect(), vr = v.getBoundingClientRect(), tag = $('#adjustTag');
  const top0 = tag && !tag.hidden ? tag.getBoundingClientRect().bottom : st.top, th = t.offsetHeight;
  const topGap = Math.max(0, vr.top) - top0, botGap = st.bottom - Math.min(vr.bottom, st.bottom);
  let y;
  if (topGap >= th + 8) y = top0 + (topGap - th) / 2;
  else if (botGap >= th + 8) y = st.bottom - botGap + (botGap - th) / 2;
  else y = Math.max(4, st.top - th - 2);
  t.style.top = `${Math.round(y)}px`;
}
// ---- 縮圖分批慢慢畫（第十二版效能）：只畫看得到的，一次一點，不卡住手指
// lazyPaint(el, fn)：el 進到畫面裡才排隊畫；同一個 el 再呼叫一次會換成新的畫法（舊的不畫）
const idle = window.requestIdleCallback
  ? (fn) => window.requestIdleCallback(fn, { timeout: 120 })
  : (fn) => setTimeout(() => { const t0 = performance.now(); fn({ timeRemaining: () => Math.max(0, 10 - (performance.now() - t0)) }); }, 16);
const lazy = { q: [], urgent: [], busy: false };
const lazyIO = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => {
  for (const e of ents) {
    if (!e.isIntersecting || !e.target._paint) continue;
    lazyIO.unobserve(e.target);
    lazy.q.push(e.target);
  }
  pumpLazy();
}, { rootMargin: '0px 48px 48px 48px' }) : null;
function lazyPaint(el, fn, urgent = false) {
  el._paint = fn;
  if (urgent) { lazy.urgent.push(el); pumpLazy(); return; }
  if (!lazyIO) { lazy.q.push(el); pumpLazy(); return; }
  lazyIO.unobserve(el); lazyIO.observe(el); // 重新觀察：看得到的會馬上回報一次
}
function pumpLazy() {
  if (lazy.busy || (!lazy.q.length && !lazy.urgent.length)) return;
  lazy.busy = true;
  const run = (dl) => {
    let n = 0;
    while ((lazy.urgent.length || lazy.q.length) && (n === 0 || dl.timeRemaining() > 3)) {
      const el = lazy.urgent.shift() || lazy.q.shift(), fn = el._paint;
      if (!fn) continue;
      el._paint = null;
      try { fn(); } catch (err) { console.error(err); }
      n++;
    }
    lazy.busy = false;
    pumpLazy();
  };
  if (lazy.urgent.length) requestAnimationFrame(() => setTimeout(() => run({ timeRemaining: () => 0 }), 0)); else idle(run);
}

function busy(on, text = '沖洗中…') {
  $('#busyText').textContent = text;
  $('#busy').hidden = !on;
}

function downscale(src, maxSide) {
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  if (k === 1) return src;
  const tw = Math.max(1, Math.round(src.width * k)), th = Math.max(1, Math.round(src.height * k));
  let cur = src, cw = src.width, ch = src.height;
  while (cw / 2 >= tw && ch / 2 >= th) {
    cw = Math.round(cw / 2); ch = Math.round(ch / 2);
    const c = makeCanvas(cw, ch);
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, cw, ch);
    cur = c;
  }
  const out = makeCanvas(tw, th), x = out.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(cur, 0, 0, tw, th);
  return out;
}

function hexLum(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
}
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
// 光暈顏色：底色調亮 40%、稍微更飽和；太暗（亮度 < 0.35）調亮 60%；太灰（飽和度 < 0.3）不發光
function glowColor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return null;
  const v = parseInt(hex.slice(1), 16), r = ((v >> 16) & 255) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.3) return null;
  const lit = mixHex(hex, '#ffffff', hexLum(hex) < 0.35 ? 0.6 : 0.4);
  // 加一點飽和：往自己的最亮色版推 15%
  const p = parseInt(lit.slice(1), 16), ch = [(p >> 16) & 255, (p >> 8) & 255, p & 255], avg = (ch[0] + ch[1] + ch[2]) / 3;
  const sat = ch.map((c) => Math.round(Math.min(255, Math.max(0, avg + (c - avg) * 1.15))));
  return '#' + ((1 << 24) | (sat[0] << 16) | (sat[1] << 8) | sat[2]).toString(16).slice(1);
}
function rrect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function ensureFonts(text, families) {
  if (!document.fonts?.load) return;
  try { await Promise.all(families.map((f) => document.fonts.load(`700 48px ${f}`, text || 'Aa'))); } catch { /* 沒字型就用備用字型 */ }
}
const textFamilies = (style) => (style === 'hand' ? ['"Caveat"', '"LXGW WenKai TC"'] : ['"Fredoka"', '"Chiron GoRound TC"']);

// 預設的範例圖（還沒選照片時，縮圖用它示範色調）
function makeSample() {
  const S = 240, c = makeCanvas(S, S), x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, S * 0.66);
  sky.addColorStop(0, '#3f86d8'); sky.addColorStop(0.7, '#9cc3e6'); sky.addColorStop(1, '#f4c9a1');
  x.fillStyle = sky; x.fillRect(0, 0, S, S);
  x.fillStyle = '#fff3c9'; x.beginPath(); x.arc(S * 0.72, S * 0.36, S * 0.1, 0, 7); x.fill();
  x.fillStyle = '#5e9a4c'; x.beginPath(); x.moveTo(0, S * 0.7); x.quadraticCurveTo(S * 0.3, S * 0.5, S * 0.6, S * 0.68); x.quadraticCurveTo(S * 0.85, S * 0.6, S, S * 0.66); x.lineTo(S, S); x.lineTo(0, S); x.fill();
  x.fillStyle = '#2f5d3a'; x.fillRect(0, S * 0.8, S, S * 0.2);
  x.fillStyle = '#e2493b'; x.fillRect(S * 0.1, S * 0.6, S * 0.34, S * 0.18);
  x.fillStyle = '#f7efe2'; x.fillRect(S * 0.14, S * 0.63, S * 0.1, S * 0.07); x.fillRect(S * 0.28, S * 0.63, S * 0.1, S * 0.07);
  x.fillStyle = '#f2c29c'; x.beginPath(); x.arc(S * 0.66, S * 0.72, S * 0.07, 0, 7); x.fill();
  x.fillStyle = '#ffd23c'; x.fillRect(S * 0.6, S * 0.8, S * 0.13, S * 0.2);
  return c;
}
const SAMPLE = makeSample();

// ---------------------------------------------------------------- stickers: geometry + draw
const FALLBACK_DEF = STICKERS.find((d) => d.id === 'sparkle') || STICKERS[0];
const defOf = (st) => STICKERS.find((d) => d.id === st.id) || FALLBACK_DEF;
const measureCtx = makeCanvas(4, 4).getContext('2d');

function textLayout(st, h) {
  const fs = st.style === 'bubble' ? h * 0.58 : h * 0.82;
  if (st.style === 'kao') {
    const font = `700 ${fs}px ${ROUND_FONT}`;
    measureCtx.font = font;
    return { font, w: Math.max(h * 0.4, measureCtx.measureText(st.text || ' ').width) + h * 0.3 };
  }
  const font = `700 ${fs}px ${st.style === 'hand' ? HAND_FONT : ROUND_FONT}`;
  measureCtx.font = font;
  const tw = Math.max(h * 0.4, measureCtx.measureText(st.text || ' ').width);
  const pad = st.style === 'bubble' ? h * 0.42 : h * 0.18;
  return { font, w: tw + pad * 2 };
}

function stickerGeom(st, L) {
  const S = Math.min(L.pw, L.ph), unit = st.size * S;
  let w, h;
  if (st.kind === 'svg') {
    const [vw, vh] = stickerBox(defOf(st));
    const k = unit / Math.max(vw, vh);
    w = vw * k; h = vh * k;
  } else if (st.kind === 'img') {
    const a = st.img.width / st.img.height;
    if (a >= 1) { w = unit; h = unit / a; } else { h = unit; w = unit * a; }
  } else if (st.kind === 'paper') {
    const a = st.a || 1;
    if (a >= 1) { w = unit; h = unit / a; } else { h = unit; w = unit * a; }
  } else if (st.kind === 'tape') {
    // 第十三版：寬窄倍率 st.aspect（花紋大小不跟著變，跟形狀原本的高綁定）
    w = unit; h = unit * tapeAspect(st.shape || 'strip') * (st.aspect ?? 1);
  } else {
    h = unit * 0.42;
    w = textLayout(st, h).w;
  }
  return { cx: L.x + st.x * L.pw, cy: L.y + st.y * L.ph, w, h, rot: st.rot, flip: st.flip };
}

function bubbleColors(c) {
  const l = hexLum(c);
  if (l > 0.85) return { fill: c, ink: '#2a2433' };
  if (l < 0.25) return { fill: c, ink: '#ffffff' };
  return { fill: mixHex(c, '#ffffff', 0.5), ink: mixHex(c, '#000000', 0.38) };
}

function drawTextSticker(ctx, st, w, h, glow) {
  const { font } = textLayout(st, h);
  const c = st.color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const ty = st.style === 'hand' ? h * 0.04 : h * 0.03;
  // 光暈：用幾層越來越粗、很淡的描邊疊出來（iPhone 舊版 WebKit 的 shadowBlur／filter 不可靠，第十二版改掉）
  const setGlow = (base, k) => {
    if (!glow) return;
    const col = glowColor(base);
    if (!col) return; // 灰、太暗的字不發光（不然像髒髒的咖啡色影子）
    const g = typeof glow === 'number' ? Math.max(0.35, Math.min(1, glow)) : 1;
    ctx.save();
    ctx.strokeStyle = col; ctx.lineJoin = 'round';
    for (let i = 12; i >= 1; i--) { ctx.globalAlpha = 0.06 * g; ctx.lineWidth = h * (0.05 + k * i * 0.2); ctx.strokeText(st.text, 0, ty); }
    // 最裡面一圈亮邊（亮的照片上也看得到）
    ctx.globalAlpha = 0.7 * g; ctx.strokeStyle = mixHex(col, '#ffffff', 0.35); ctx.lineWidth = h * (0.05 + k * 0.35); ctx.strokeText(st.text, 0, ty);
    ctx.restore();
  };
  const clearGlow = () => {};
  switch (st.style) {
    case 'bubble': {
      const { fill, ink } = bubbleColors(c);
      ctx.beginPath(); rrect(ctx, -w / 2, -h / 2, w, h, h * 0.34);
      ctx.fillStyle = fill; ctx.fill();
      ctx.fillStyle = ink; ctx.fillText(st.text, 0, ty);
      break;
    }
    case 'neon':
      setGlow(c, 0.3);
      ctx.strokeStyle = c; ctx.lineWidth = h * 0.13; ctx.strokeText(st.text, 0, ty);
      clearGlow();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = h * 0.035; ctx.strokeText(st.text, 0, ty);
      break;
    case 'outline': {
      const light = hexLum(c) > 0.85;
      setGlow(c, 0.22);
      ctx.strokeStyle = light ? '#2a2433' : c; ctx.lineWidth = h * 0.17; ctx.strokeText(st.text, 0, ty);
      clearGlow();
      ctx.fillStyle = '#ffffff'; ctx.fillText(st.text, 0, ty);
      break;
    }
    case 'kao':
      // 顏文字：白色細邊讓它在照片上看得清楚
      setGlow(c, 0.25); // 光暈在白邊底下，字才清楚
      ctx.strokeStyle = hexLum(c) > 0.85 ? 'rgba(42,36,51,.75)' : 'rgba(255,255,255,.95)';
      ctx.lineWidth = h * 0.16; ctx.strokeText(st.text, 0, ty);
      ctx.fillStyle = c; ctx.fillText(st.text, 0, ty);
      clearGlow();
      break;
    default:
      setGlow(c, 0.18);
      ctx.fillStyle = c; ctx.fillText(st.text, 0, ty);
      clearGlow();
  }
}

// ---- 色紙：剪法（形狀框或點，座標在一整張正方形色紙上）→ 剪下那塊的外框 0~1 點，和寬高比
const paperPtsCache = new Map();
function paperGeom(cut) {
  const key = JSON.stringify([cut?.shape, cut?.ctrl]);
  let r = paperPtsCache.get(key);
  if (!r) {
    let pts = cut?.ctrl?.length >= 3 ? splineLoop(cut.ctrl, 6) : shapePts(cut?.shape || defaultCutShape('circle'), 1, 1);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const bw = x1 - x0 || 1, bh = y1 - y0 || 1;
    pts = pts.map(([x, y]) => [(x - x0) / bw, (y - y0) / bh]);
    r = { pts, a: bw / bh, box: Math.max(bw, bh) };
    paperPtsCache.set(key, r);
    if (paperPtsCache.size > 200) paperPtsCache.delete(paperPtsCache.keys().next().value);
  }
  return r;
}
const paperPts = (cut) => paperGeom(cut).pts;
// 色紙點選：用剪下後實際的外框（paperOutline，含剪刀邊／手撕邊），形狀外面的空白點不到；每片快取一份
const paperOutlineCache = new Map();
function paperHit(st, x, y, g, pad) {
  const key = JSON.stringify([st.cut?.shape, st.cut?.ctrl, st.edge, st.cut?.seed, Math.round(g.w), Math.round(g.h)]);
  let poly = paperOutlineCache.get(key);
  if (!poly) {
    poly = paperOutline(paperPts(st.cut), g.w, g.h, { edge: st.edge || 'scissor', seed: st.cut?.seed ?? st.uid ?? 1, unit: lastL ? Math.min(lastL.pw, lastL.ph) : Math.max(g.w, g.h) * 4 });
    paperOutlineCache.set(key, poly);
    if (paperOutlineCache.size > 120) paperOutlineCache.delete(paperOutlineCache.keys().next().value);
  }
  const u = (st.flip ? -x : x) / g.w + 0.5, v = y / g.h + 0.5, pu = pad / g.w, pv = pad / g.h;
  const inside = (px, py) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  return inside(u, v) || inside(u + pu, v) || inside(u - pu, v) || inside(u, v + pv) || inside(u, v - pv);
}
function drawSticker(ctx, st, L) {
  const g = stickerGeom(st, L);
  ctx.save();
  ctx.translate(g.cx, g.cy);
  ctx.rotate(g.rot);
  if (g.flip) ctx.scale(-1, 1);
  if (st.kind === 'svg') {
    const def = defOf(st), [vw] = stickerBox(def), k = g.w / vw;
    // 塗鴉框的線條粗細跟著照片大小，不跟著貼圖大小（跟參考圖一樣，大小塗鴉的線一樣細）
    const ss = st.lw ? Math.min(2.5, Math.max(0.5, (st.lw * Math.min(L.pw, L.ph)) / (4.5 * k))) : 1;
    ctx.translate(-g.w / 2, -g.h / 2);
    ctx.scale(k, k);
    drawStickerDef(ctx, def, st.color, k, st.glow ?? (state.glow ? 1 : 0), ss, st.seed ?? st.uid ?? 1);
  } else if (st.kind === 'img') {
    ctx.drawImage(st.img, -g.w / 2, -g.h / 2, g.w, g.h);
  } else if (st.kind === 'paper') {
    // 色紙：向量即時畫（匯出也清楚）；unit＝照片短邊，紋理才跟照片大小固定
    drawColorPaper(ctx, paperPts(st.cut), g.w, g.h, { color: st.color, material: st.material, edge: st.edge || 'scissor', seed: st.cut?.seed ?? st.uid ?? 1, unit: Math.min(L.pw, L.ph) });
  } else if (st.kind === 'tape') {
    if (st.shape) drawTape(ctx, g.w, g.h, { shape: st.shape, pattern: st.id, color: st.color, color2: st.color2, material: st.material || 'washi', seed: st.seed ?? st.uid ?? 1, patScale: st.patScale ?? 1, baseH: g.h / (st.aspect ?? 1) });
    else drawTape(ctx, g.w, g.h, tapeOf(st.id), st.color, st.seed ?? st.uid ?? 1, st.material || 'washi');
  } else {
    drawTextSticker(ctx, st, g.w, g.h, st.glow ?? state.glow);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- rendering
const view = $('#view');
// 照片的捲動框（工作畫面放大時用）
{ const vp = document.createElement('div'); vp.className = 'viewport'; vp.id = 'viewport'; view.before(vp); vp.append(view); }
const vctx = view.getContext('2d');
let baseCache = { key: '', canvas: null };
let fxCache = { key: '', canvas: null };
let preCache = { key: '', canvas: null }; // 底片＋柔焦、光暈、漏光（不含塗鴉）：換塗鴉框時不用重算
let fourCache = { key: '', canvas: null };
const cellCache = new Map();
let doodleCache = { key: '', items: [] };
// v14 逐個調整：開關（不存）、選中的塗鴉 index、單張／四格各自的調整、等確認的重新產生
let doodleEdit = false, doodleSel = null, pendingRegen = null;
const doodleEditStash = { single: null, four: null };
let fontsVersion = 0;
// 字型載入只影響有字的東西（顏文字塗鴉、文字貼圖）；其他時候不要因為面板載入字型就整張重算
const usesText = () => !!PACKS[state.doodle.pack]?.kao && state.doodle.preset !== 'none' && !overlayKind();
const textFontsKey = () => (usesText() ? fontsVersion : 0);
let lastL = null;
const COLOR_ADJ = ['intensity', 'exposure', 'contrast', 'saturation', 'temp', 'tint', 'fade', 'flash'];
const resetPhotoCache = () => { preCache.key = ''; baseCache.key = ''; fxCache.key = ''; fourCache.key = ''; devCache.key = ''; wholeFxCache.key = ''; layerCache.key = ''; };
const hasFour = () => state.four.photos.some(Boolean);
const hasContent = () => (state.mode === 'four' ? hasFour() : !!state.preview);
// 第十二版「先調底圖、再加貼圖」：裁切面板開著＝調底圖（只能動照片／格子，貼圖淡掉不能選）
const adjusting = () => state.tool === 'crop' && isOpen('tool') && hasContent();
// 四格：底片面板正在改某一格
const filmCellOn = () => state.mode === 'four' && state.filmCell >= 0 && !!state.four.photos[state.filmCell];
// 四格的日期印在最後一張有照片的格子
const fourDateCell = () => state.four.photos.reduce((last, ph, i) => (ph ? i : last), -1);

// 塗鴉框用「原圖比例」產生，預覽和匯出才會一模一樣
function photoAspect() {
  if (state.mode === 'four') { const L = fourLayout(state.four.layout); return L.W / L.H; }
  const f = state.full;
  return cropAspect(state.frame.id, f.width, f.height, state.frame.ratio) || f.width / f.height;
}
// 日期戳記實際範圍（照片座標 0~1），給塗鴉和貼圖避開
function dateBoxNorm() {
  if (!state.date.on) return null;
  const text = formatDate(state.date.value, state.date.format), d = state.date;
  if (state.mode === 'four') {
    const i = fourDateCell();
    if (i < 0) return null;
    const L = fourLayout(state.four.layout), c = L.cells[i], b = dateStampBox(c.w, c.h, text, d.pos, d.size);
    return b && { x0: (c.x + b.x0) / L.W, x1: (c.x + b.x1) / L.W, y0: (c.y + b.y0) / L.H, y1: (c.y + b.y1) / L.H };
  }
  if (!state.full) return null;
  const a = photoAspect(), w = a >= 1 ? 1000 * a : 1000, h = a >= 1 ? 1000 : 1000 / a, b = dateStampBox(w, h, text, d.pos, d.size);
  return b && { x0: b.x0 / w, x1: b.x1 / w, y0: b.y0 / h, y1: b.y1 / h };
}
function rawDoodleItems() {
  const d = state.doodle;
  if (d.preset === 'none' || !hasContent()) return [];
  const aspect = photoAspect(), avoid = dateBoxNorm();
  const lum = photoLum();
  const key = JSON.stringify([{ ...d, edits: undefined }, aspect, avoid, lum.key]); // 個別調整不重算排列（拖曳時才快）
  if (doodleCache.key !== key) doodleCache = { key, items: generateDoodles(d, aspect, avoid, lum.at) };
  return doodleCache.items;
}
// v14：塗鴉框每個圖案個別調整（state.doodle.edits = { key, items: { [index]: { dx, dy, ds, dr, hidden, glyph, color } } }）
// index＝generateDoodles 輸出的順序；dx/dy 是畫布寬的比例，ds 倍數，dr 弧度。key 不符就當作沒有調整。
// 在 generateDoodles 之後、繪製之前統一套用：預覽、快速拖曳、四格、匯出都走 doodleItems()。
const doodleEditKey = () => { const d = state.doodle; return [d.preset, d.pack, d.layout, d.seed, d.count, state.mode, photoAspect().toFixed(3)].join('|'); };
function doodleEdits() {
  const e = state.doodle.edits;
  if (!e || !e.items || typeof e.items !== 'object' || !hasContent() || overlayKind()) return null;
  return e.key === doodleEditKey() ? e.items : null;
}
const doodleEditCount = () => Object.keys(doodleEdits() || {}).length;
let editedCache = { raw: null, json: '', out: [] };
// 全部（含隱藏的，hidden: true）——點選要用原本的 index
function editedDoodles() {
  const raw = rawDoodleItems(), ed = doodleEdits();
  if (!ed || !raw.length) return raw;
  const json = JSON.stringify(ed) + photoAspect();
  if (editedCache.raw === raw && editedCache.json === json) return editedCache.out;
  const a = photoAspect();
  const out = raw.map((it, i) => {
    const e = ed[i];
    if (!e) return it;
    const o = { ...it };
    if (e.glyph != null) { if (o.kind === 'svg') o.id = e.glyph; else o.text = e.glyph; }
    if (e.color) o.color = e.color;
    o.x += +e.dx || 0; o.y += (+e.dy || 0) * a;
    o.size *= +e.ds || 1; o.rot = (o.rot || 0) + (+e.dr || 0);
    if (e.hidden) o.hidden = true;
    return o;
  });
  editedCache = { raw, json, out };
  return out;
}
const doodleItems = () => editedDoodles().filter((it) => !it.hidden);
// 第十三版：照片縮到 32×32 的亮度，給塗鴉框挑看得清楚的顏色（lumAt(x, y)，x、y 是照片 0~1）
let lumCache = { key: '', at: null };
function photoLum() {
  const four = state.mode === 'four';
  const key = four ? JSON.stringify(['4', state.four.ver, state.four.layout, state.four.photos.map((p) => p?.t || 0)])
    : JSON.stringify(['1', state.srcVersion, state.frame.id, state.frame.ratio, state.frame.crop]);
  if (lumCache.key === key) return lumCache;
  const N = 32, c = makeCanvas(N, N), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#f4eedf'; x.fillRect(0, 0, N, N);
  try {
    if (four) {
      const L = fourLayout(state.four.layout);
      L.cells.forEach((cell, i) => {
        const ph = state.four.photos[i], img = ph?.thumb;
        if (!img) return;
        const cr = xfCrop(img.width, img.height, L.aspect, ph.t), dx = (cell.x / L.W) * N, dy = (cell.y / L.H) * N, dw = (cell.w / L.W) * N, dh = (cell.h / L.H) * N;
        x.save(); x.translate(dx, dy);
        if (cr.xf) drawXf(x, img, dw, dh, cr.xf); else x.drawImage(img, cr.x, cr.y, cr.w, cr.h, 0, 0, dw, dh);
        x.restore();
      });
    } else if (state.thumb) {
      const img = state.thumb, cr = xfCrop(img.width, img.height, cropAspect(state.frame.id, img.width, img.height, state.frame.ratio), state.frame.crop);
      if (cr.xf) drawXf(x, img, N, N, cr.xf); else x.drawImage(img, cr.x, cr.y, cr.w, cr.h, 0, 0, N, N);
    }
  } catch { /* 算不出來就當作淺色背景 */ }
  const d = x.getImageData(0, 0, N, N).data, g = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) g[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
  const at = (px, py) => g[Math.min(N - 1, Math.max(0, Math.floor(py * N))) * N + Math.min(N - 1, Math.max(0, Math.floor(px * N)))];
  lumCache = { key, at };
  return lumCache;
}
const overlayKind = () => DOODLE_PRESETS.find((p) => p.id === state.doodle.preset)?.overlay || null;
function doodleOverlay() {
  const kind = overlayKind();
  if (kind && hasContent()) {
    const d = { ...state.doodle }, date = dateBoxNorm();
    return (ctx, w, h) => drawOverlay(kind, ctx, w, h, d, date);
  }
  const items = doodleItems();
  if (!items.length) return null;
  return (ctx, w, h) => {
    const L = { x: 0, y: 0, pw: w, ph: h, W: w, H: h };
    for (const it of items) drawSticker(ctx, it, L);
  };
}
let pendingDateClear = false;
const queueDateClear = () => { if (state.date.on && state.stickers.length) { pendingDateClear = true; requestRender(); } };
let raf = 0;
// 先讓按鈕的選中狀態畫出來，下一格才重畫照片（手機上點了馬上有回饋）
const requestRenderSoon = () => requestAnimationFrame(() => setTimeout(requestRender, 0));
const requestRender = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); noteChange(); }); };

function frameOpts() {
  const f = state.frame, [Y, M] = (state.date.value || todayISO()).split('-');
  return {
    color: f.color, slideColor: f.slideColor, archColor: f.archColor, caption: '', filmNo: f.filmNo, seed: f.seed, paper: f.paper,
    cut: f.id === 'paper' ? f.cut : null,
    dateText: `${MONTHS[(+M || 1) - 1]} ${Y}`,
  };
}

// 拖照片時：整張照片先沖洗一次存起來，之後每次移動只重新裁切（不用每一格都重算色調）
let devCache = { key: '', canvas: null };
function developedWhole(src) {
  const key = JSON.stringify([state.srcVersion, state.preset, COLOR_ADJ.map((k) => state.adj[k]), state.compare]);
  if (devCache.key !== key) {
    if (devCache.canvas) devCache.canvas.width = 0;
    devCache = { key, canvas: developBase(src, { x: 0, y: 0, w: src.width, h: src.height }, src.width, src.height, { preset: state.preset, adj: state.adj, original: state.compare, lutN: 17 }) };
  }
  return devCache.canvas;
}
// 拖照片時更快：整張照片的顆粒、暗角等也先做好，塗鴉另外畫成一層，每次移動只要裁切再疊上去
let wholeFxCache = { key: '', canvas: null }, layerCache = { key: '', canvas: null };
function wholeFx(src) {
  const dev = developedWhole(src), key = JSON.stringify([devCache.key, state.adj]);
  if (wholeFxCache.key !== key) {
    if (wholeFxCache.canvas) wholeFxCache.canvas.width = 0;
    wholeFxCache = { key, canvas: applyFx(dev, { adj: state.adj, date: null, original: state.compare }, null) };
  }
  return wholeFxCache.canvas;
}
function doodleLayer(w, h) {
  const overlay = doodleOverlay();
  if (!overlay) return null;
  // 包含塗鴉框的全部設定與日期：整體畫面款式不會經過 doodleItems，只看 doodleCache 會拿到舊的一層
  const key = JSON.stringify([state.doodle, state.date, state.mode, w, h, state.glow, textFontsKey(), photoLum().key]);
  if (layerCache.key !== key) {
    if (layerCache.canvas) layerCache.canvas.width = 0;
    const c = makeCanvas(w, h);
    overlay(c.getContext('2d'), w, h);
    layerCache = { key, canvas: c };
  }
  return layerCache.canvas;
}
function fastPreview(src, crop) {
  const z = state.frame.crop.zoom || 1, ow = Math.round(crop.w * z), oh = Math.round(crop.h * z);
  const c = makeCanvas(ow, oh), cx = c.getContext('2d');
  cx.imageSmoothingQuality = 'high';
  const whole = wholeFx(src);
  if (crop.xf) drawXf(cx, whole, ow, oh, crop.xf); else cx.drawImage(whole, crop.x, crop.y, crop.w, crop.h, 0, 0, ow, oh);
  if (!state.compare) {
    const layer = doodleLayer(ow, oh);
    if (layer) cx.drawImage(layer, 0, 0);
    const d = state.date;
  }
  return c;
}
function getPreviewPhoto() {
  const src = state.preview;
  const crop = xfCrop(src.width, src.height, cropAspect(state.frame.id, src.width, src.height, state.frame.ratio), state.frame.crop);
  // 只有手指／滑桿／滾輪真的還在動時才用快速預覽；不然就回到完整品質（避免卡在快速模式）
  if (state.dragging === 'photo' && !pointers.size && !sliderActive && !wheelTimer) state.dragging = false;
  const lutN = state.dragging ? 17 : 33, fast = state.dragging === 'photo';
  if (fast) {
    if (fxCache.canvas) fxCache.canvas.width = 0;
    fxCache = { key: 'fast', canvas: fastPreview(src, crop) };
    return fxCache.canvas;
  }
  const baseKey = JSON.stringify([state.srcVersion, state.preset, COLOR_ADJ.map((k) => state.adj[k]),
    Math.round(crop.x), Math.round(crop.y), Math.round(crop.w), Math.round(crop.h), crop.xf || 0, state.compare, lutN, fast]);
  if (baseCache.key !== baseKey) {
    if (baseCache.canvas) baseCache.canvas.width = 0;
    const z = state.frame.crop.zoom || 1, ow = Math.round(crop.w * z), oh = Math.round(crop.h * z);
    let canvas;
    if (fast) {
      const dev = developedWhole(src);
      canvas = makeCanvas(ow, oh);
      const cx = canvas.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      if (crop.xf) drawXf(cx, dev, ow, oh, crop.xf); else cx.drawImage(dev, crop.x, crop.y, crop.w, crop.h, 0, 0, ow, oh);
    } else {
      canvas = developBase(src, crop, ow, oh, { preset: state.preset, adj: state.adj, original: state.compare, lutN });
    }
    baseCache = { key: baseKey, canvas };
  }
  // 和 applyFx 同一個順序，但拆成兩段：柔焦／光暈／漏光（慢）先存起來，塗鴉、暗角、顆粒、灰塵（快）每次換塗鴉才重畫
  const a = state.adj, copyOf = (src) => { const c = makeCanvas(src.width, src.height); c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0); return c; };
  const preKey = JSON.stringify([baseKey, a.soften, a.halation, a.leak, a.leakStyle, a.leakSeed]);
  if (preCache.key !== preKey) {
    if (preCache.canvas) preCache.canvas.width = 0;
    const c = copyOf(baseCache.canvas), x = c.getContext('2d', { willReadFrequently: true });
    if (!state.compare) {
      applySoften(x, c.width, c.height, (a.soften || 0) / 100);
      applyHalation(x, c.width, c.height, (a.halation || 0) / 100);
      applyLightLeak(x, c.width, c.height, (a.leak || 0) / 100, a.leakStyle || 'warm', a.leakSeed || 1);
    }
    preCache = { key: preKey, canvas: c };
  }
  const fxKey = JSON.stringify([preKey, a.vignette, a.grain, a.dust, a.dustSeed, state.date, state.doodle, state.glow, textFontsKey()]);
  if (fxCache.key !== fxKey) {
    if (fxCache.canvas) fxCache.canvas.width = 0;
    const c = copyOf(preCache.canvas), x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
    if (!state.compare) {
      const overlay = doodleOverlay();
      if (overlay) { x.save(); overlay(x, w, h); x.restore(); }
      applyVignette(x, w, h, (a.vignette || 0) / 100);
      applyGrain(x, w, h, (a.grain || 0) / 100);
      applyDust(x, w, h, (a.dust || 0) / 100, a.dustSeed || 1);
    }
    fxCache = { key: fxKey, canvas: c };
  }
  return fxCache.canvas;
}

// ---- 四格：每一格各自沖洗（色調、閃光、顆粒），再放到相紙上；塗鴉框畫在整張上面
const cellFilm = (ph) => ph?.film || { preset: state.preset, adj: state.adj };
function developCell(i, k, scaleKey, lutN) {
  const ph = state.four.photos[i];
  if (!ph) return null;
  const L = fourLayout(state.four.layout), c = L.cells[i];
  const w = Math.round(c.w * k), h = Math.round(c.h * k);
  const withDate = false; // 日期改在 compose 最後畫（最上層）
  const f = cellFilm(ph); // 這一格自己的底片（沒有就跟著全部）
  const key = JSON.stringify([ph.ver, ph.t, scaleKey, w, h, f.preset, f.adj, withDate ? state.date : 0, state.compare, lutN]);
  if (scaleKey !== 'export') { const hit = cellCache.get(i); if (hit && hit.key === key) return hit.canvas; }
  const src = scaleKey === 'export' ? ph.full : ph.preview;
  const base = developBase(src, xfCrop(src.width, src.height, L.aspect, ph.t), w, h, { preset: f.preset, adj: f.adj, original: state.compare, lutN });
  const out = applyFx(base, { adj: f.adj, date: withDate ? state.date : null, original: state.compare }, null, true);
  if (scaleKey !== 'export') {
    const old = cellCache.get(i);
    if (old?.canvas && old.canvas !== out) old.canvas.width = 0;
    cellCache.set(i, { key, canvas: out });
  }
  return out;
}
function buildFour(k, scaleKey) {
  const L = fourLayout(state.four.layout), lutN = scaleKey === 'export' ? 33 : state.dragging ? 17 : 33;
  const c = makeCanvas(L.W * k, L.H * k), ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  drawPaper(ctx, L, state.four.paper, k);
  L.cells.forEach((cell, i) => {
    const img = developCell(i, k, scaleKey, lutN);
    if (img) { ctx.drawImage(img, cell.x * k, cell.y * k, cell.w * k, cell.h * k); if (scaleKey === 'export') img.width = 0; return; }
    // 還沒放照片的格子
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(cell.x * k, cell.y * k, cell.w * k, cell.h * k);
    ctx.fillStyle = 'rgba(120,110,140,.55)';
    ctx.font = `700 ${40 * k}px ${ROUND_FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('＋', (cell.x + cell.w / 2) * k, (cell.y + cell.h / 2) * k);
  });
  drawPaperFront(ctx, L, state.four.paper, k);
  const overlay = doodleOverlay();
  if (overlay) { ctx.save(); overlay(ctx, c.width, c.height); ctx.restore(); }
  return c;
}
function getFourPreview() {
  const L = fourLayout(state.four.layout), k = FOUR_PREVIEW_H / L.H;
  const key = JSON.stringify([state.four.ver, state.four.photos.map((x) => x?.t), state.four.photos.map((x) => x?.film || 0), state.four.layout, state.four.paper, state.preset, state.adj, state.date,
    state.doodle, state.glow, textFontsKey(), state.compare, state.dragging]);
  if (fourCache.key !== key) {
    if (fourCache.canvas) fourCache.canvas.width = 0;
    fourCache = { key, canvas: buildFour(k, 'preview') };
  }
  return fourCache.canvas;
}

function compose(ctx, photo, L, o, preview = false) {
  if (state.mode === 'four') {
    ctx.drawImage(photo, 0, 0);
  } else {
    const id = state.frame.id;
    drawFrameBack(ctx, L, id, o);
    if (o?.cut) drawCutPhoto(ctx, photo, L.x, L.y, L.pw, L.ph, o.cut);
    else {
      ctx.save();
      photoClip(ctx, L, id);
      ctx.drawImage(photo, L.x, L.y, L.pw, L.ph);
      ctx.restore();
    }
    drawFrameFront(ctx, L, id, o);
  }
  const dim = preview && adjusting(); // 調底圖時貼圖和膠帶畫 40%（只在畫面上，匯出不受影響）
  if (dim) { ctx.save(); ctx.globalAlpha = 0.4; }
  for (const st of state.stickers) drawSticker(ctx, st, L);
  if (dim) ctx.restore();
  drawDateTop(ctx, L);
}
// 相機日期：永遠在最上層，印在照片（四格是最後一張有照片的那一格）的角落
function drawDateTop(ctx, L) {
  const d = state.date;
  if (!d.on || state.compare) return;
  let x = L.x, y = L.y, w = L.pw, h = L.ph;
  if (state.mode === 'four') {
    const i = fourDateCell();
    if (i < 0) return;
    const FL = fourLayout(state.four.layout), k = L.pw / FL.W, c = FL.cells[i];
    x = c.x * k; y = c.y * k; w = c.w * k; h = c.h * k;
  }
  ctx.save();
  ctx.translate(x, y);
  drawDateStamp(ctx, w, h, formatDate(d.value, d.format), d.color, d.pos, d.size);
  ctx.restore();
}

function render() {
  if (!hasContent()) return;
  let photo, L, o;
  if (state.mode === 'four') {
    photo = getFourPreview();
    L = { x: 0, y: 0, pw: photo.width, ph: photo.height, W: photo.width, H: photo.height };
  } else {
    photo = getPreviewPhoto();
    o = frameOpts();
    L = layoutFrame(state.frame.id, photo.width, photo.height, o);
  }
  const W = Math.round(L.W), H = Math.round(L.H);
  if (view.width !== W || view.height !== H) { view.width = W; view.height = H; fitView(); }
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.clearRect(0, 0, W, H);
  lastL = L;
  if (pendingDateClear) { pendingDateClear = false; clearDateArea(); }
  compose(vctx, photo, L, o, true);
  const sel = selectedSticker();
  if (sel) drawSelection(vctx, sel, L);
  drawDoodleEditMarks(vctx, L);
  if (state.mode === 'four') {
    if (adjusting() || gesture?.tgt) drawCellOutline(vctx, state.cropCell);
    else if (filmCellOn() && state.tab === 'film' && isOpen('main')) drawCellOutline(vctx, state.filmCell);
  }
}

function fitView() {
  if (view.hidden) return;
  const st = $('#stage'), cs = getComputedStyle(st);
  // 電腦：打開的小視窗蓋到畫布內容區時，照片往旁邊讓（只讓蓋到的部分）
  let insL = 0, insR = 0;
  if (!isPhone()) {
    const sr = st.getBoundingClientRect(), cl = sr.left + parseFloat(cs.paddingLeft), cr = sr.right - parseFloat(cs.paddingRight), mid = (sr.left + sr.right) / 2;
    for (const w of Object.keys(WINS)) {
      if (!isOpen(w)) continue;
      const pr = $(WINS[w].id).getBoundingClientRect();
      if (!pr.width) continue;
      if (pr.left > mid) insR = Math.max(insR, cr - pr.left + 12);
      else if (pr.right < mid) insL = Math.max(insL, pr.right - cl + 12);
    }
    const room = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    insL = Math.max(0, insL); insR = Math.max(0, insR);
    if (room - insL - insR < room * 0.45) { insL = 0; insR = 0; } // 讓太多就不讓（視窗很寬時照片太小）
  }
  const aw = Math.max(50, st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - insL - insR);
  const ah = Math.max(50, st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  // 照片放在自己的捲動框裡（放大時可以捲），工具列和按鈕不會跟著捲走
  const vp = $('#viewport');
  Object.assign(vp.style, { top: cs.paddingTop, right: `${parseFloat(cs.paddingRight) + insR}px`, bottom: cs.paddingBottom, left: `${parseFloat(cs.paddingLeft) + insL}px` });
  const k0 = Math.min(aw / view.width, ah / view.height), cz = cellFocus(k0, aw, ah);
  const zz = cz ? cz.z : (state.zoom || 1), k = k0 * zz;
  view.style.width = Math.floor(view.width * k) + 'px';
  view.style.height = Math.floor(view.height * k) + 'px';
  $('#app').dataset.zoomed = String(zz > 1.01);
  // 手機四格調某一格：自動放大到那一格，捲到正中間
  if (cz) requestAnimationFrame(() => { vp.scrollLeft = cz.cx * k - vp.clientWidth / 2; vp.scrollTop = cz.cy * k - vp.clientHeight / 2; });
  const z = $('#zoomOut');
  if (z) z.textContent = `${Math.round((state.zoom || 1) * 100)}%`;
}
// 手機＋四格＋調底圖：格子太小（長條一格只有 100 多 px），自動放大到選中的那一格
function cellFocus(k0, aw, ah) {
  if (!isPhone() || state.mode !== 'four' || !adjusting() || !state.four.photos[state.cropCell]) return null;
  const L = fourLayout(state.four.layout), kv = view.width / L.W, c = L.cells[state.cropCell];
  const z = Math.min(3, (Math.min(aw / (c.w * kv), ah / (c.h * kv)) * 0.9) / k0);
  if (z <= 1.05) return null;
  return { z, cx: (c.x + c.w / 2) * kv, cy: (c.y + c.h / 2) * kv };
}
// 工作畫面縮放：50%–300%（只是看的大小，不影響匯出）
// 縮放中心固定在畫面正中間：記住「畫面中心對到照片的哪個比例位置」，縮放後把同一點捲回正中間
// （照片比畫面小時 margin:auto 會自動置中；舊寫法沒扣掉 margin，所以放大後會偏一邊）
function setZoom(z) {
  const st = $('#viewport'), vr = st.getBoundingClientRect(), r0 = view.getBoundingClientRect();
  const fx = r0.width ? Math.min(1, Math.max(0, (vr.left + st.clientWidth / 2 - r0.left) / r0.width)) : 0.5;
  const fy = r0.height ? Math.min(1, Math.max(0, (vr.top + st.clientHeight / 2 - r0.top) / r0.height)) : 0.5;
  state.zoom = Math.min(3, Math.max(0.5, Math.round(z * 20) / 20));
  fitView();
  st.scrollLeft = fx * view.offsetWidth - st.clientWidth / 2;
  st.scrollTop = fy * view.offsetHeight - st.clientHeight / 2;
}
$('#btnZoomIn').addEventListener('click', () => setZoom((state.zoom || 1) * 1.25));
$('#btnZoomOutBtn').addEventListener('click', () => setZoom((state.zoom || 1) / 1.25));
$('#zoomOut').addEventListener('click', () => setZoom(1));
$('#stage').addEventListener('wheel', (e) => {
  // v14 人機互動：畫布上滾輪一律縮放畫面（中心固定在正中間）；只有「正在調的照片／選中的貼圖」被滑到時才讓給它們（view 的 wheel 會 preventDefault）
  if (e.defaultPrevented || state.dragging || $('#app').dataset.hasPhoto !== 'true') return;
  if (e.target.closest('.zoom-bar, .pane, .window, dialog, button, input')) return;
  e.preventDefault();
  // 觸控板雙指橫向捲動（沒按 Ctrl）＝放大後平移
  if (!(e.ctrlKey || e.metaKey) && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const vp = $('#viewport'); vp.scrollLeft += e.deltaX; return; }
  const z0 = state.zoom || 1;
  setZoom(z0 * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  if (!zoomTipShown && state.zoom > 1.01) { zoomTipShown = true; toast('滾輪縮放畫面・拖曳移動・點「100%」還原'); }
}, { passive: false });
let zoomTipShown = false;
// 放大後拖空白處（或沒在調整、沒點到東西的照片）＝移動畫面
{
  const vp = $('#viewport'); let pan = null;
  const canPan = () => (state.zoom || 1) > 1.01 && (vp.scrollWidth > vp.clientWidth || vp.scrollHeight > vp.clientHeight);
  $('#stage').addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !canPan() || e.target.closest('.zoom-bar, .pane, .window, dialog, button, input, #empty')) return;
    if (e.target === view && (adjusting() || hitSticker(toCanvas(e)) || state.selected || (doodleEditing() && (doodleSel != null || doodleHit(toCanvas(e)) != null)))) return;
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop };
    $('#stage').dataset.panning = 'true';
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!pan || e.pointerId !== pan.id) return;
    vp.scrollLeft = pan.sl - (e.clientX - pan.x); vp.scrollTop = pan.st - (e.clientY - pan.y);
  });
  const end = () => { pan = null; delete $('#stage').dataset.panning; };
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
}

const pxPerCss = () => {
  const r = view.getBoundingClientRect();
  return r.width ? view.width / r.width : 1;
};

function drawSelection(ctx, st, L, noDel = false) {
  const g = stickerGeom(st, L), k = pxPerCss(), pad = 6 * k;
  const x0 = -g.w / 2 - pad, y0 = -g.h / 2 - pad, x1 = g.w / 2 + pad, y1 = g.h / 2 + pad;
  ctx.save();
  ctx.translate(g.cx, g.cy);
  ctx.rotate(g.rot);
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 4 * k;
  ctx.setLineDash([6 * k, 5 * k]);
  ctx.lineWidth = 1.8 * k;
  ctx.strokeStyle = 'rgba(255,255,255,.95)';
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.setLineDash([]);
  const r = 13 * k;
  // 刪除（塗鴉逐個調整不畫：小圖案上容易誤按，刪除放在動作列）
  if (!noDel) {
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath(); ctx.arc(x0, y0, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4 * k; ctx.lineCap = 'round';
    const q = r * 0.4;
    ctx.beginPath(); ctx.moveTo(x0 - q, y0 - q); ctx.lineTo(x0 + q, y0 + q); ctx.moveTo(x0 + q, y0 - q); ctx.lineTo(x0 - q, y0 + q); ctx.stroke();
  }
  // 膠帶：長邊中點的寬度把手（拖上下改寬窄）
  if (st.kind === 'tape') {
    ctx.save();
    ctx.shadowBlur = 3 * k;
    ctx.fillStyle = '#fffdf6'; ctx.strokeStyle = '#3d302a'; ctx.lineWidth = 1.6 * k;
    ctx.beginPath(); rrect(ctx, -11 * k, y0 - 5 * k, 22 * k, 10 * k, 5 * k); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5 * k, y0); ctx.lineTo(5 * k, y0); ctx.stroke();
    ctx.restore();
  }
  // 旋轉 / 縮放：白色圓鈕＋一個繞 3/4 圈的箭頭
  ctx.shadowBlur = 4 * k;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(x1, y1, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#3d302a'; ctx.lineWidth = 2 * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const rr = r * 0.48, a0 = -Math.PI * 0.35, a1 = Math.PI * 1.15;
  ctx.beginPath(); ctx.arc(x1, y1, rr, a0, a1); ctx.stroke();
  // 箭頭（在弧線起點，沿切線方向）
  const ex = x1 + rr * Math.cos(a0), ey = y1 + rr * Math.sin(a0), tx = -Math.sin(a0), ty = Math.cos(a0), al = r * 0.34;
  ctx.beginPath();
  ctx.moveTo(ex + tx * al + ty * al * 0.55, ey + ty * al - tx * al * 0.55);
  ctx.lineTo(ex, ey);
  ctx.lineTo(ex + tx * al - ty * al * 0.55, ey + ty * al + tx * al * 0.55);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- sticker selection / editing
let uid = 1;
const selectedSticker = () => state.stickers.find((s) => s.uid === state.selected) || null;

function select(id) {
  state.selected = id;
  if (id != null) doodleSel = null;
  const sk = state.stickers.find((s) => s.uid === id);
  // 第十三版：選著的膠帶／色紙＝面板改的對象（剛貼上的也一樣）；「貼到照片上」和形狀格子永遠貼新的
  tapeEditUid = sk?.kind === 'tape' ? id : null;
  paperEditUid = sk?.kind === 'paper' ? id : null;
  if (sk && isPhone() && !barHinted) { barHinted = true; setTimeout(() => toast('按完成回到文具', { ms: 2600 }), 900); }
  if (state.tool === 'tape') buildTapeUI();
  if (state.tool === 'paper' && isOpen('tool')) buildColorPaperUI();
  updateStickerBar();
  syncGlueUI();
  renderLayers();
  requestRender();
}

function addSticker(obj) {
  if (!hasContent()) { toast('先選照片，再來貼貼圖'); return; }
  if (adjusting()) setPanel(false, 'tool'); // 調完底圖才貼貼圖
  const st = {
    uid: uid++, seed: 1 + Math.floor(Math.random() * 99999), x: 0.5 + (Math.random() - 0.5) * 0.36, y: 0.5 + (Math.random() - 0.5) * 0.36,
    size: state.mode === 'four' ? (state.four.layout === 'strip' ? 0.5 : 0.32) : 0.26,
    rot: (Math.random() - 0.5) * 0.4, flip: false, ...obj,
  };
  state.stickers.push(st);
  select(st.uid);
  if (!hintShown) {
    hintShown = true;
    toast(window.innerWidth < 900 ? '拖曳移動・兩指縮放旋轉' : '拖曳移動・拖右下角圓鈕縮放旋轉');
  }
}
let hintShown = false;
let showColors = false;

function removeSticker(st) {
  state.stickers = state.stickers.filter((s) => s !== st);
  if (state.selected === st.uid) select(null); else { syncGlueUI(); renderLayers(); requestRender(); }
}

function syncAdjustUI() {
  const on = adjusting();
  $('#adjustTag').hidden = !on;
  const was = $('#app').dataset.adjusting === 'true';
  $('#app').dataset.adjusting = String(on);
  if (on && !was) { $('#toast').hidden = true; clearTimeout(toastTimer); } // 剩下的提示不要蓋住「好了」
  if (on && state.selected) select(null);
  else updateStickerBar();
}
function updateStickerBar() {
  const st = adjusting() || brush ? null : selectedSticker(), bar = $('#stickerBar');
  bar.hidden = !st;
  const dsel = !st && doodleSel != null && doodleEditing();
  $('#doodleBar').hidden = !dsel;
  $('#app').dataset.selected = String(!!st || dsel);
  $('#stageTools').hidden = !!st || dsel || !hasContent();
  if (dsel) syncDoodleBar();
  if (!st) { showColors = false; return; }
  const colorable = st.kind === 'text' || st.kind === 'tape' || st.kind === 'paper' || (st.kind === 'svg' && isRecolorable(defOf(st)));
  $('#actRecut').hidden = st.kind !== 'img' && st.kind !== 'paper'; // 剪下的圖：第一格「再剪」（img 沒有「顏色」，一樣 8 顆）
  const brushable = st.kind === 'tape' || st.kind === 'paper';
  $('#actBrush').hidden = !brushable; $('#actFlip').hidden = brushable;
  $('#actDup').hidden = st.kind === 'paper'; // 色紙：「複製」換成「樣式刷」（維持 8 顆） // 膠帶：「翻轉」換成「樣式刷」；色紙沒有翻轉（維持 8 顆）
  const sw = $('#stickerColors');
  $('#actColor').hidden = !colorable;
  $('#actColorDot').style.background = st.color || '#fff';
  sw.hidden = !colorable || !showColors || st.kind === 'tape' || st.kind === 'paper';
  $('#actColor').querySelector('span:last-child')?.replaceChildren(st.kind === 'tape' ? '改樣式' : '顏色');
  if (colorable && showColors && st.kind !== 'tape' && st.kind !== 'paper') {
    buildSwatches(sw, paletteFor(st), st.color, (c) => { st.color = c; updateStickerBar(); requestRender(); });
  }
}

// 有些貼圖換成某些顏色會看不清楚：表情臉不給深色、棋盤格愛心不給白色
function paletteFor(st) {
  if (st.kind === 'tape') return TAPE_COLORS;
  if (st.kind !== 'svg') return PALETTE;
  const def = defOf(st);
  if (def.cat === 'emoji') return PALETTE.filter((c) => hexLum(c) > 0.55);
  if (def.id === 'y2k_checkheart') return PALETTE.filter((c) => hexLum(c) < 0.92);
  return PALETTE;
}

function buildSwatches(box, colors, current, onPick) {
  box.innerHTML = '';
  for (const c of colors) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(c.toLowerCase() === (current || '').toLowerCase()));
    b.setAttribute('aria-label', c);
    b.addEventListener('click', () => onPick(c));
    box.append(b);
  }
}

$('#stickerBar').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  const st = selectedSticker();
  if (!btn || !st) return;
  switch (btn.dataset.act) {
    case 'layers': togglePane('glue'); break;
    case 'recut': recutSticker(st); break;
    case 'brush': startBrush(st); break;
    case 'color':
      if (st.kind === 'paper') { // 色紙的「顏色」＝打開色紙面板改這一張
        paperEditUid = st.uid;
        if (!(state.tool === 'paper' && isOpen('tool'))) togglePane('paper'); else buildColorPaperUI();
        break;
      }
      if (st.kind === 'tape') {
        tapeEditUid = st.uid;
        if (!(state.tool === 'tape' && isOpen('tool'))) togglePane('tape'); else buildTapeUI();
        break;
      }
      showColors = !showColors; updateStickerBar(); break;
    case 'flip': st.flip = !st.flip; requestRender(); break;
    case 'dup': {
      const copy = { ...st, uid: uid++, x: st.x + 0.05, y: st.y + 0.05 };
      state.stickers.push(copy); select(copy.uid); break;
    }
    case 'front':
      state.stickers = state.stickers.filter((s) => s !== st).concat(st); renderLayers(); requestRender(); break;
    case 'back':
      state.stickers = [st, ...state.stickers.filter((s) => s !== st)]; renderLayers(); requestRender(); toast('移到最下層（在其他貼圖下面）'); break;
    case 'del': removeSticker(st); break;
    case 'done': select(null); break;
  }
});

// ---------------------------------------------------------------- gestures on the canvas
const pointers = new Map();
let gesture = null;

function toCanvas(e) {
  const r = view.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * view.width) / r.width, y: ((e.clientY - r.top) * view.height) / r.height };
}
function toLocal(st, p) {
  const g = stickerGeom(st, lastL), dx = p.x - g.cx, dy = p.y - g.cy, c = Math.cos(-g.rot), s = Math.sin(-g.rot);
  return { x: dx * c - dy * s, y: dx * s + dy * c, g };
}
let coarse = false; // 這次是手指（觸控）按的
// ---- 樣式刷：把一條膠帶的樣式（形狀、花紋、配色、材質、寬度、花紋大小）刷到別條；位置大小角度不變
let brush = null;
const BRUSH_KEYS = { tape: ['shape', 'id', 'color', 'color2', 'material', 'aspect', 'patScale'], paper: ['color', 'material', 'edge'] };
function startBrush(st) {
  const keys = BRUSH_KEYS[st.kind];
  if (!keys) return;
  brush = { kind: st.kind, from: st.uid, style: Object.fromEntries(keys.map((k) => [k, st[k]])) };
  select(null);
  syncBrushUI();
  toast(st.kind === 'tape' ? '點其他膠帶就會換成這個樣式' : '點其他色紙就會換成這個顏色', { ms: 2600 });
}
function endBrush() { brush = null; syncBrushUI(); }
function syncBrushUI() {
  $('#brushTag').hidden = !brush;
  if (brush) $('#brushTag span').textContent = brush.kind === 'tape' ? '樣式刷：點其他膠帶套用・可以連點' : '樣式刷：點其他色紙套用・可以連點';
  $('#app').dataset.brush = String(!!brush);
  updateStickerBar();
}
function brushAt(p) {
  let hit = null;
  for (let i = state.stickers.length - 1; i >= 0 && !hit; i--) {
    const st = state.stickers[i];
    if (st.kind !== brush.kind || st.uid === brush.from) continue;
    const { x, y, g } = toLocal(st, p), pad = (coarse ? 12 : 6) * pxPerCss();
    if (Math.abs(x) <= g.w / 2 + pad && Math.abs(y) <= g.h / 2 + pad && (st.kind !== 'paper' || paperHit(st, x, y, g, pad))) hit = st;
  }
  if (!hit) { toast(brush.kind === 'tape' ? '沒點到膠帶；按「好了」結束' : '沒點到色紙；按「好了」結束'); return; } // 點偏了不會結束
  commitHistory();
  Object.assign(hit, brush.style);
  requestRender(); renderLayers();
  commitHistory();
  toast('已套用樣式', { label: '復原', run: undo });
}
function hitSticker(p, glued = false) {
  if (adjusting()) return null; // 調底圖時貼圖先不能動
  const pad = (coarse ? 12 : 6) * pxPerCss();
  for (let i = state.stickers.length - 1; i >= 0; i--) {
    const st = state.stickers[i];
    if (!!st.glued !== glued) continue;
    const { x, y, g } = toLocal(st, p);
    if (Math.abs(x) <= g.w / 2 + pad && Math.abs(y) <= g.h / 2 + pad && (st.kind !== 'paper' || paperHit(st, x, y, g, pad))) return st;
  }
  return null;
}
function hitHandle(st, p) {
  const { x, y, g } = toLocal(st, p), k = pxPerCss(), pad = 6 * k, r = 20 * k;
  if (Math.hypot(x + g.w / 2 + pad, y + g.h / 2 + pad) <= r) return 'del';
  if (Math.hypot(x - g.w / 2 - pad, y - g.h / 2 - pad) <= r) return 'rot';
  if (st.kind === 'tape' && Math.abs(x) <= 22 * k && Math.abs(y + g.h / 2 + pad) <= 22 * k) return 'tw'; // 可點範圍 44px
  return null;
}
const clampSize = (s) => Math.min(3, Math.max(0.04, s));
function snapRot(a) {
  const q = Math.PI / 2, n = Math.round(a / q);
  return Math.abs(a - n * q) < 0.05 ? n * q : a;
}
function clampPos(st) {
  const L = lastL;
  st.x = Math.min((L.W - L.x) / L.pw, Math.max(-L.x / L.pw, st.x));
  st.y = Math.min((L.H - L.y) / L.ph, Math.max(-L.y / L.ph, st.y));
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

view.addEventListener('pointerdown', (e) => {
  if (!lastL) return;
  e.preventDefault();
  try { view.setPointerCapture(e.pointerId); } catch { /* 不支援就算了 */ }
  const p = toCanvas(e);
  pointers.set(e.pointerId, p);
  coarse = e.pointerType === 'touch' || e.pointerType === 'pen';
  if (doodleEditing() && !brush) { doodleDown(p); return; }
  const sel = selectedSticker();
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    if (sel) {
      gesture = { type: 'pinch', d0: dist(a, b) || 1, a0: ang(a, b), m0: mid(a, b), size0: sel.size, rot0: sel.rot, x0: sel.x, y0: sel.y };
    } else {
      cancelLongPress();
      const tgt = gesture?.type === 'photo' ? gesture.tgt : photoTargetAt(mid(a, b));
      if (tgt) gesture = { type: 'photoPinch', tgt, t0: { ...tgt.t }, d0: dist(a, b) || 1, a0: ang(a, b), m0: mid(a, b) };
    }
    return;
  }
  if (pointers.size > 2) return;
  if (brush) { brushAt(p); return; }
  if (sel) {
    const h = hitHandle(sel, p);
    if (h === 'del') { removeSticker(sel); gesture = null; return; }
    if (h === 'tw') {
      const g = stickerGeom(sel, lastL), l = toLocal(sel, p);
      gesture = { type: 'tw', a0: sel.aspect ?? 1, y0: Math.max(4, Math.abs(l.y)), h0: g.h };
      return;
    }
    if (h === 'rot') {
      const g = stickerGeom(sel, lastL);
      gesture = { type: 'rot', cx: g.cx, cy: g.cy, d0: Math.hypot(p.x - g.cx, p.y - g.cy) || 1, a0: Math.atan2(p.y - g.cy, p.x - g.cx), size0: sel.size, rot0: sel.rot };
      return;
    }
  }
  const hit = hitSticker(p);
  if (hit) {
    if (state.selected !== hit.uid) select(hit.uid);
    const g = stickerGeom(hit, lastL);
    gesture = { type: 'move', ox: p.x - g.cx, oy: p.y - g.cy };
  } else {
    gesture = null;
    // 選中貼圖時沒按中：只取消選取，不要順便拖到底下的照片
    if (state.selected) { select(null); return; }
    const glued = hitSticker(p, true);
    if (glued) {
      // 黏住的貼圖：點一下提示，長按只撕下這一張
      toast('黏住了・長按可以撕下來');
      const id = e.pointerId, sx = e.clientX, sy = e.clientY;
      longPress = {
        id, sx, sy,
        timer: setTimeout(() => {
          longPress = null;
          glued.glued = false;
          select(glued.uid);
          syncGlueUI();
          const pp = pointers.get(id), g = stickerGeom(glued, lastL);
          if (pp) gesture = { type: 'move', ox: pp.x - g.cx, oy: pp.y - g.cy };
          toast('撕下來了，可以移動');
          navigator.vibrate?.(15);
        }, 550),
      };
    } else {
      const tgt = photoTargetAt(p);
      if (tgt) {
        if (tgt.cell != null && tgt.cell !== state.cropCell) { state.cropCell = tgt.cell; syncCropUI(); }
        gesture = { type: 'photo', tgt, t0: { ...tgt.t }, p0: p, moved: false };
      } else if (state.mode === 'four' && state.tab === 'film' && isOpen('main')) {
        // 四格＋底片面板：點一格就改那一格的底片
        const i = fourCellAt(p);
        if (i >= 0 && state.four.photos[i]) setFilmCell(i === state.filmCell ? -1 : i);
      } else if (hasContent()) gesture = { type: 'hint', p0: p };
    }
  }
});
// 照片（或四格的某一格）在畫面上的位置與大小
function photoTargetAt(p) {
  if (!adjusting()) return null; // 要移動照片，先按「裁切」
  if (state.mode === 'four') {
    const i = fourCellAt(p), ph = state.four.photos[i];
    if (i < 0 || !ph) return null;
    const L = fourLayout(state.four.layout), k = view.width / L.W, c = L.cells[i];
    return { cell: i, t: ph.t, w: c.w * k, h: c.h * k, iw: ph.preview.width, ih: ph.preview.height };
  }
  const L = lastL;
  if (state.frame.id === 'paper' && state.frame.cut && state.preview && L) {
    return { cut: state.frame.cut, t: state.frame.cut, w: L.pw, h: L.ph };
  }
  if (!state.preview || !L || p.x < L.x || p.y < L.y || p.x > L.x + L.pw || p.y > L.y + L.ph) return null;
  return { t: state.frame.crop, w: L.pw, h: L.ph, iw: state.preview.width, ih: state.preview.height };
}
const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(1, z));
const clampAngle = (a) => Math.min(ANGLE_MAX, Math.max(-ANGLE_MAX, a));
const xfHintShown = { single: false, four: false }; // 單張、四格各提示一次
let wheelTimer = 0;
let longPress = null;
const cancelLongPress = () => { if (longPress) { clearTimeout(longPress.timer); longPress = null; } };
let moveHintAt = 0;
function moveHint() {
  if (Date.now() - moveHintAt < 5000) return;
  moveHintAt = Date.now();
  toast('要移動照片，先按「裁切」', { label: '裁切', run: () => { if (!adjusting()) togglePane('crop'); } });
}

view.addEventListener('pointermove', (e) => {
  if (!lastL) return;
  const p = toCanvas(e);
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === 'mouse' && doodleEditing()) {
      const it = doodleSelItem(), h = it && hitHandle(it, p);
      view.style.cursor = h === 'rot' ? 'nwse-resize' : doodleHit(p) != null ? 'move' : 'default';
      return;
    }
    if (e.pointerType === 'mouse') {
      const sel = selectedSticker(), h = sel && hitHandle(sel, p);
      view.style.cursor = h === 'rot' ? 'nwse-resize' : h === 'del' ? 'pointer' : hitSticker(p) ? 'move' : (!sel && photoTargetAt(p)) ? 'grab' : 'default';
    }
    return;
  }
  pointers.set(e.pointerId, p);
  if (gesture?.doodle) { doodleMove(p); return; }
  if (longPress && Math.hypot(e.clientX - longPress.sx, e.clientY - longPress.sy) > 8) cancelLongPress();
  if (gesture?.type === 'hint') {
    if (Math.hypot(p.x - gesture.p0.x, p.y - gesture.p0.y) > 10 * pxPerCss()) { gesture = null; moveHint(); }
    return;
  }
  if (gesture?.type === 'photo' && pointers.size === 1) {
    const g = gesture, dx = p.x - g.p0.x, dy = p.y - g.p0.y;
    if (!g.moved && Math.hypot(dx, dy) < 4 * pxPerCss()) return;
    g.moved = true;
    if (g.tgt.cut) {
      g.tgt.cut.dx = (g.t0.dx || 0) + dx / g.tgt.w;
      g.tgt.cut.dy = (g.t0.dy || 0) + dy / g.tgt.h;
      requestRender();
      return;
    }
    state.dragging = 'photo';
    xfPan(g.tgt.t, g.t0, dx, dy, g.tgt.w, g.tgt.h, g.tgt.iw, g.tgt.ih);
    syncXfOutputs();
    requestRender();
    return;
  }
  if (gesture?.type === 'photoPinch' && pointers.size >= 2) {
    const g = gesture, [a, b] = [...pointers.values()], m = mid(a, b), t = g.tgt.t;
    if (g.tgt.cut) {
      t.s = Math.min(2.5, Math.max(0.4, ((g.t0.s || 1) * dist(a, b)) / g.d0));
      t.dx = (g.t0.dx || 0) + (m.x - g.m0.x) / g.tgt.w;
      t.dy = (g.t0.dy || 0) + (m.y - g.m0.y) / g.tgt.h;
      requestRender();
      return;
    }
    t.zoom = clampZoom((g.t0.zoom * dist(a, b)) / g.d0);
    t.angle = clampAngle(g.t0.angle + ((ang(a, b) - g.a0) * 180) / Math.PI);
    if (Math.abs(t.angle) < 1.5) t.angle = 0;
    xfPan(t, g.t0, m.x - g.m0.x, m.y - g.m0.y, g.tgt.w, g.tgt.h, g.tgt.iw, g.tgt.ih);
    state.dragging = 'photo';
    syncXfOutputs();
    requestRender();
    return;
  }
  const sel = selectedSticker();
  if (!sel || !gesture) return;
  if (gesture.type === 'move' && pointers.size === 1) {
    sel.x = (p.x - gesture.ox - lastL.x) / lastL.pw;
    sel.y = (p.y - gesture.oy - lastL.y) / lastL.ph;
    clampPos(sel);
  } else if (gesture.type === 'tw') {
    const l = toLocal(sel, p), pad = 6 * pxPerCss();
    const want = Math.max(2, Math.abs(l.y) - pad) / Math.max(2, gesture.y0 - pad);
    sel.aspect = Math.round(Math.min(1.8, Math.max(0.6, gesture.a0 * want)) * 20) / 20;
    if (tapeEditing() === sel) { state.tapeAspect = sel.aspect; syncTapeSliders(); }
  } else if (gesture.type === 'rot') {
    sel.size = clampSize((gesture.size0 * Math.hypot(p.x - gesture.cx, p.y - gesture.cy)) / gesture.d0);
    sel.rot = snapRot(gesture.rot0 + Math.atan2(p.y - gesture.cy, p.x - gesture.cx) - gesture.a0);
  } else if (gesture.type === 'pinch' && pointers.size >= 2) {
    const [a, b] = [...pointers.values()], m = mid(a, b);
    sel.size = clampSize((gesture.size0 * dist(a, b)) / gesture.d0);
    sel.rot = snapRot(gesture.rot0 + ang(a, b) - gesture.a0);
    sel.x = gesture.x0 + (m.x - gesture.m0.x) / lastL.pw;
    sel.y = gesture.y0 + (m.y - gesture.m0.y) / lastL.ph;
    clampPos(sel);
  }
  requestRender();
});

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (gesture?.doodle) { doodleUp(); return; }
  cancelLongPress();
  // 膠帶拖動／縮放時先用快取的近似圖，放開後背景畫好清楚版，再畫一次
  if (!pointers.size) { requestRender(); setTimeout(requestRender, 120); }
  if (gesture?.type === 'photo' || gesture?.type === 'photoPinch') {
    if (!pointers.size) { state.dragging = false; requestRender(); }
    else if (gesture.type === 'photoPinch') {
      const rest = [...pointers.values()][0];
      gesture = { type: 'photo', tgt: gesture.tgt, t0: { ...gesture.tgt.t }, p0: rest, moved: true };
    }
  }
  if (gesture?.type === 'pinch' && pointers.size < 2) {
    // 放開一指後，剩下那隻手指可以繼續拖曳
    const sel = selectedSticker(), rest = [...pointers.values()][0];
    if (sel && rest) {
      const g = stickerGeom(sel, lastL);
      gesture = { type: 'move', ox: rest.x - g.cx, oy: rest.y - g.cy };
    } else gesture = null;
  }
  if (!pointers.size) gesture = null;
}
view.addEventListener('pointerup', endPointer);
view.addEventListener('pointercancel', endPointer);
view.addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.metaKey) return; // 交給工作畫面縮放
  if (doodleWheel(e)) return; // 逐個調整：滑鼠在選中的塗鴉上 → 縮放／Shift 旋轉（preventDefault 讓 #stage 不縮放畫面）
  const sel0 = selectedSticker(), hit = sel0 && hitSticker(toCanvas(e));
  const sel = hit && (hit.uid ?? hit) === sel0.uid ? sel0 : null; // 只有滑鼠在選中的貼圖上才調它
  if (!sel) {
    const tgt = lastL && adjusting() && photoTargetAt(toCanvas(e));
    if (!tgt) return;
    e.preventDefault();
    if (tgt.cell != null && tgt.cell !== state.cropCell) { state.cropCell = tgt.cell; syncCropUI(); }
    if (tgt.cut) { tgt.cut.s = Math.min(2.5, Math.max(0.4, (tgt.cut.s || 1) * Math.exp(-e.deltaY * 0.0015))); requestRender(); return; }
    if (e.shiftKey) tgt.t.angle = clampAngle(tgt.t.angle + e.deltaY * 0.05);
    else tgt.t.zoom = clampZoom(tgt.t.zoom * Math.exp(-e.deltaY * 0.0015));
    state.dragging = 'photo';
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelTimer = 0; state.dragging = false; requestRender(); }, 250);
    syncXfOutputs();
    requestRender();
    return;
  }
  e.preventDefault();
  if (e.shiftKey) sel.rot = snapRot(sel.rot + e.deltaY * 0.004);
  else sel.size = clampSize(sel.size * Math.exp(-e.deltaY * 0.0015));
  requestRender();
}, { passive: false });

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, dialog')) return;
  if (brush && e.key === 'Escape') { endBrush(); return; }
  if (doodleSel != null && doodleEditing()) {
    if (e.key === 'Escape') { e.preventDefault(); selectDoodleItem(null); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); doodleAct('hide'); }
    return;
  }
  const sel = selectedSticker();
  if (!sel) return;
  const step = e.shiftKey ? 0.05 : 0.01;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSticker(sel); }
  else if (e.key === 'Escape') select(null);
  else if (e.key === 'ArrowLeft') { sel.x -= step; requestRender(); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { sel.x += step; requestRender(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { sel.y -= step; requestRender(); e.preventDefault(); }
  else if (e.key === 'ArrowDown') { sel.y += step; requestRender(); e.preventDefault(); }
});

// ---------------------------------------------------------------- v14：塗鴉框逐個調整
// 只有「一個一個圖案」的塗鴉框可以（整體畫面款式：十字繡、點描、版畫方格不行）；塗鴉框面板開著才算
const doodleTweakable = () => hasContent() && state.doodle.preset !== 'none' && !overlayKind();
const doodleEditing = () => doodleEdit && doodleTweakable() && state.tab === 'doodle' && isOpen('main') && !adjusting();
const doodleSelItem = () => (doodleSel != null && doodleEditing() ? editedDoodles()[doodleSel] || null : null);
function setDoodleEdit(on, quiet = false) {
  if (on && !doodleTweakable()) { if (!quiet) toast(hasContent() ? '這一款是整張畫面的效果，不能逐個調整' : '先選照片'); on = false; }
  if (doodleEdit === on && (on || doodleSel == null)) { syncDoodleEditUI(); return; }
  doodleEdit = on;
  if (!on) doodleSel = null;
  else { if (state.selected) select(null); if (!quiet) toast(isPhone() ? '點一個塗鴉：拖曳移動・兩指縮放旋轉' : '點一個塗鴉：拖曳移動・拖右下角圓鈕或滾輪縮放・Shift＋滾輪旋轉'); }
  syncDoodleEditUI();
  requestRender();
}
function selectDoodleItem(i) {
  doodleSel = i;
  if (i != null && state.selected) select(null);
  updateStickerBar();
  requestRender();
}
// 這一步的調整（沒有就建一個）；key 不一樣＝舊的調整作廢，重新開始
function editOf(i) {
  const key = doodleEditKey();
  let e = state.doodle.edits;
  if (!e || e.key !== key || !e.items) e = state.doodle.edits = { key, items: {} };
  return (e.items[i] ||= {});
}
function cleanEdit(i) {
  const e = state.doodle.edits?.items?.[i];
  if (!e) return;
  if (!e.dx) delete e.dx; if (!e.dy) delete e.dy; if (!e.dr) delete e.dr; if (!e.ds || e.ds === 1) delete e.ds;
  if (!e.hidden) delete e.hidden;
  if (!Object.keys(e).length) delete state.doodle.edits.items[i];
}
function syncDoodleEditUI() {
  const ok = doodleTweakable(), on = doodleEditing(), n = doodleEditCount();
  const tb = $('#btnDoodleTweak');
  if (tb) {
    tb.hidden = !!overlayKind() || state.doodle.preset === 'none';
    tb.setAttribute('aria-pressed', String(doodleEdit && ok));
  }
  const row = $('#doodleTweakInfo');
  if (row) { row.hidden = !n || !ok; $('#doodleTweakCount').textContent = `已個別調整 ${n} 個`; }
  const h = $('#panel .panel-head h2');
  if (state.tab === 'doodle') h.textContent = on ? `${PANE_INFO.doodle[0]}・逐個調整中` : PANE_INFO.doodle[0];
  $('#app').dataset.doodleEdit = String(on);
  updateStickerBar();
}
// 點：選最上面的那個（畫的順序最後的）；至少 44px 見方的可點範圍
function doodleHit(p) {
  if (!lastL || !doodleEditing()) return null;
  const all = editedDoodles(), k = pxPerCss(), pad = (coarse ? 10 : 4) * k, min = 22 * k;
  for (let i = all.length - 1; i >= 0; i--) {
    const it = all[i];
    if (it.hidden) continue;
    const { x, y, g } = toLocal(it, p);
    if (Math.abs(x) <= Math.max(min, g.w / 2 + pad) && Math.abs(y) <= Math.max(min, g.h / 2 + pad)) return i;
  }
  return null;
}
function drawDoodleEditMarks(ctx, L) {
  if (!doodleEditing()) { if (doodleSel != null) { doodleSel = null; updateStickerBar(); } return; }
  const all = editedDoodles(), k = pxPerCss();
  ctx.save();
  ctx.setLineDash([4 * k, 4 * k]);
  ctx.lineWidth = 1.2 * k;
  all.forEach((it, i) => {
    if (it.hidden || i === doodleSel) return;
    const g = stickerGeom(it, L);
    ctx.save(); ctx.translate(g.cx, g.cy); ctx.rotate(g.rot);
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.strokeRect(-g.w / 2 - 3 * k, -g.h / 2 - 3 * k, g.w + 6 * k, g.h + 6 * k);
    ctx.lineDashOffset = 4 * k; ctx.strokeStyle = 'rgba(61,48,42,.45)'; ctx.strokeRect(-g.w / 2 - 3 * k, -g.h / 2 - 3 * k, g.w + 6 * k, g.h + 6 * k);
    ctx.restore();
  });
  ctx.restore();
  const it = all[doodleSel];
  if (it && !it.hidden) drawSelection(ctx, it, L, true);
}
// 拖曳中：單張用「快速預覽」那條路（整張先沖好，塗鴉另一層，每格只重畫那一層）
const doodleDragOn = () => { if (state.mode === 'single') state.dragging = 'photo'; };
function doodleDown(p) {
  if (pointers.size > 2) return;
  const it = doodleSelItem();
  if (pointers.size === 2) {
    if (!it) return;
    const [a, b] = [...pointers.values()], e = editOf(doodleSel);
    gesture = { doodle: true, type: 'pinch', d0: dist(a, b) || 1, a0: ang(a, b), m0: mid(a, b), e0: { ...e } };
    return;
  }
  if (it) {
    if (hitHandle(it, p) === 'rot') {
      const g = stickerGeom(it, lastL);
      gesture = { doodle: true, type: 'rot', cx: g.cx, cy: g.cy, d0: Math.hypot(p.x - g.cx, p.y - g.cy) || 1, a0: Math.atan2(p.y - g.cy, p.x - g.cx), e0: { ...editOf(doodleSel) }, size0: it.size };
      return;
    }
  }
  const i = doodleHit(p);
  if (i == null) { gesture = null; if (doodleSel != null) selectDoodleItem(null); return; } // 點空白＝取消選取（不拖照片）
  if (i !== doodleSel) selectDoodleItem(i);
  gesture = { doodle: true, type: 'move', p0: p, e0: { ...(doodleEdits()?.[i] || {}) }, moved: false };
}
function doodleMove(p) {
  const g = gesture, i = doodleSel;
  if (i == null || !lastL) return;
  const W = lastL.pw;
  if (g.type === 'move' && pointers.size === 1) {
    const dx = p.x - g.p0.x, dy = p.y - g.p0.y;
    if (!g.moved && Math.hypot(dx, dy) < 3 * pxPerCss()) return;
    g.moved = true;
    const e = editOf(i);
    e.dx = (g.e0.dx || 0) + dx / W; e.dy = (g.e0.dy || 0) + dy / W;
  } else if (g.type === 'rot') {
    const e = editOf(i), r = Math.hypot(p.x - g.cx, p.y - g.cy) / g.d0;
    e.ds = Math.min(4, Math.max(0.25, (g.e0.ds || 1) * r));
    e.dr = snapRot((g.e0.dr || 0) + Math.atan2(p.y - g.cy, p.x - g.cx) - g.a0);
  } else if (g.type === 'pinch' && pointers.size >= 2) {
    const [a, b] = [...pointers.values()], m = mid(a, b), e = editOf(i);
    e.ds = Math.min(4, Math.max(0.25, (g.e0.ds || 1) * dist(a, b) / g.d0));
    e.dr = (g.e0.dr || 0) + ang(a, b) - g.a0;
    e.dx = (g.e0.dx || 0) + (m.x - g.m0.x) / W; e.dy = (g.e0.dy || 0) + (m.y - g.m0.y) / W;
  } else return;
  doodleDragOn();
  requestRender();
}
function doodleUp() {
  if (gesture.type === 'pinch' && pointers.size === 1 && doodleSel != null) {
    // 放開一指：剩下那隻手指繼續拖
    gesture = { doodle: true, type: 'move', p0: [...pointers.values()][0], e0: { ...editOf(doodleSel) }, moved: true };
    return;
  }
  if (pointers.size) return;
  if (doodleSel != null) cleanEdit(doodleSel);
  gesture = null;
  state.dragging = false; // 回到完整品質；一次拖曳＝一步（render 之後 noteChange → commitHistory）
  syncDoodleEditUI();
  requestRender();
}
function doodleWheel(e) {
  if (!lastL || !doodleEditing() || doodleSel == null) return false;
  const p = toCanvas(e);
  if (doodleHit(p) !== doodleSel) return false;
  e.preventDefault();
  const ed = editOf(doodleSel);
  if (e.shiftKey) ed.dr = snapRot((ed.dr || 0) + (e.deltaY || e.deltaX) * 0.004);
  else ed.ds = Math.min(4, Math.max(0.25, (ed.ds || 1) * Math.exp(-e.deltaY * 0.0015)));
  cleanEdit(doodleSel);
  doodleDragOn();
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => { wheelTimer = 0; state.dragging = false; syncDoodleEditUI(); requestRender(); }, 250);
  requestRender();
  return true;
}
// 同一套裡的圖案、配色（換圖案／換顏色輪流換）
function packGlyphs(it) {
  const pk = PACKS[state.doodle.pack] || {};
  const ids = [...new Set([...Object.keys(pk.small || {}), ...Object.keys(pk.medium || {}), ...Object.keys(pk.large || {})])];
  return it.kind === 'text' ? ids : ids.filter((id) => STICKERS.some((d) => d.id === id));
}
function packColors(it) {
  const pk = PACKS[state.doodle.pack] || {};
  if (it.kind === 'text') return pk.colors || [];
  const def = defOf(it);
  if (pk.keepColor?.includes(it.id) || !isRecolorable(def)) return [];
  const list = pk.fixed?.[it.id] || pk.colors || [];
  return list.filter((c) => !pk.avoid?.[it.id]?.includes(c));
}
function syncDoodleBar() {
  const it = doodleSelItem();
  if (!it) return;
  $('#dactGlyph').disabled = packGlyphs(it).length < 2;
  $('#dactColor').disabled = packColors(it).length < 2;
  $('#dactColor').title = $('#dactColor').disabled ? '這一款只有一種顏色' : '';
  $('#dactColorDot').style.background = it.color || '#fff';
  $('#dactReset').disabled = !doodleEdits()?.[doodleSel];
}
function doodleAct(act) {
  const i = doodleSel, it = doodleSelItem();
  if (act === 'done') { selectDoodleItem(null); setDoodleEdit(false); return; }
  if (i == null || !it) return;
  commitHistory();
  if (act === 'glyph') {
    const list = packGlyphs(it), cur = it.kind === 'text' ? it.text : it.id;
    if (list.length < 2) return;
    editOf(i).glyph = list[(list.indexOf(cur) + 1) % list.length];
  } else if (act === 'color') {
    const list = packColors(it);
    if (list.length < 2) { toast('這個圖案不能換顏色'); return; }
    const k = list.findIndex((c) => c.toLowerCase() === (it.color || '').toLowerCase());
    editOf(i).color = list[(k + 1) % list.length];
  } else if (act === 'hide') {
    editOf(i).hidden = true;
    doodleSel = null;
    toast('已刪除這個圖案', { label: '復原', run: undo });
  } else if (act === 'reset') {
    if (state.doodle.edits?.items) delete state.doodle.edits.items[i];
  }
  commitHistory();
  syncDoodleEditUI();
  requestRender();
}
// 換款式／重新洗牌／改數量／改排列：會產生全新的一組 → 有個別調整就先確認（之後可以復原）
function guardRegen(run) {
  const n = doodleEditCount();
  if (!n) { doRegen(run, false); return; }
  pendingRegen = run;
  $('#regenText').textContent = `重新產生會清掉你個別調整過的 ${n} 個圖案。`;
  $('#regenDialog').showModal();
}
function doRegen(run, hadEdits) {
  if (hadEdits) commitHistory();
  state.doodle.edits = null; doodleSel = null;
  run();
  syncDoodleEditUI();
  if (hadEdits) { requestRender(); commitHistory(); toast('已重新產生', { label: '復原', run: undo }); }
}

// ---------------------------------------------------------------- loading photos
async function loadFile(file, fresh = false) {
  if (!file) return;
  if (file.type && !file.type.startsWith('image/')) { toast('請選擇圖片檔'); return; }
  busy(true, '讀取照片…');
  await nextFrame();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('empty image');
    const k = Math.min(1, MAX_SRC_SIDE / Math.max(w, h), Math.sqrt(MAX_SRC_AREA / (w * h)));
    const c = makeCanvas(w * k, h * k), ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const first = !state.orig;
    if (fresh && !first) beginNewWork(); // 換新照片＝開新的一張：貼圖和編輯清掉（可以還原）
    else if (state.full && state.full !== state.orig) state.full.width = 0;
    state.orig = c;
    state.full = null;
    state.rotation = 0;
    state.frame.crop = XF0();
    state.frame.cut = null;
    const d = (await readPhotoDate(file)) || (file.lastModified ? isoOf(new Date(file.lastModified)) : todayISO());
    state.photoDate = d;
    state.date.value = d;
    syncDateUI();
    buildSources();
    syncCropUI();
    if (lastWork && fresh) afterNewWork();
    refreshWorkspace();
    queueDateClear();
    if (first || fresh) { resetHistory(); markClean(); }
    if (fresh && !first) newWorkToast();
    else if (first && !xfHintShown.single) { xfHintShown.single = true; setTimeout(() => toast('要移動、放大或轉照片，先按「裁切」', { ms: 5000 }), 600); }
  } catch (err) {
    console.error(err);
    toast('這張照片打不開，換成 JPG 或 PNG 試試看');
  } finally {
    URL.revokeObjectURL(url);
    busy(false);
  }
}

function buildSources() {
  const o = state.orig, r = state.rotation;
  let full = o;
  if (r) {
    const sw = r % 180 ? o.height : o.width, sh = r % 180 ? o.width : o.height;
    full = makeCanvas(sw, sh);
    const x = full.getContext('2d');
    x.translate(sw / 2, sh / 2);
    x.rotate((r * Math.PI) / 180);
    x.drawImage(o, -o.width / 2, -o.height / 2);
  }
  if (state.full && state.full !== o && state.full !== full) state.full.width = 0;
  state.full = full;
  state.preview = downscale(full, PREVIEW_SIDE);
  state.thumb = downscale(state.preview, 240);
  state.srcVersion++;
  resetPhotoCache();
  refreshPresetThumbs();
  refreshFrameThumbs();
  refreshDoodleThumbs();
  updateFrameOpts();
}

// 有沒有照片、在哪個模式 → 顯示空白頁或預覽
function refreshWorkspace() {
  const has = hasContent();
  $('#app').dataset.hasPhoto = String(has);
  $('#empty').hidden = has;
  view.hidden = !has;
  $('#btnSave').disabled = !has;
  syncAdjustUI();
  if (has) { fitView(); requestRender(); } else { lastL = null; drawDeco(); }
}

const fileInput = $('#fileInput'), fourInput = $('#fourInput'), slotInput = $('#slotInput');
const pickPhoto = () => (state.mode === 'four' ? fourInput : fileInput).click();
$('#btnPick').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => { loadFile(fileInput.files[0], !!state.orig); fileInput.value = ''; });

// ---------------------------------------------------------------- 新增：開新的一張／全部清除（第十二版）
let cleanSnap = null, lastWork = null, lastWorkTimer = 0, reopenNew = false;
const markClean = () => { cleanSnap = snapshot(); };
function isDirty() {
  if (!cleanSnap) return true;
  const s = snapshot();
  return cleanSnap.mode !== s.mode || cleanSnap.json !== s.json || !samePhotos(cleanSnap, s);
}
function openNew() {
  if (!hasContent()) { pickPhoto(); return; }
  const dirty = isDirty();
  $$('#newDialog [data-dirty]').forEach((b) => { b.hidden = !dirty; });
  $('#newDialog').showModal();
}
// 換照片之前：把目前這張整個收起來（8 秒內可以還原），偏好（底片種類、塗鴉框款式、相框、日期格式…）留著
function beginNewWork() {
  releaseLastWork();
  const m = state.mode;
  lastWork = {
    mode: m, orig: state.orig, full: state.full, rotation: state.rotation, photoDate: state.photoDate, photos: state.four.photos.slice(),
    stickers: state.stickers, stash: { ...state.stash }, crop: state.frame.crop, cut: state.frame.cut, ratio: state.frame.ratio,
    adj: state.adj, seed: state.doodle.seed, doodleEdits: state.doodle.edits || null, dateValue: state.date.value, history: histories[m], clean: cleanSnap,
    cropCell: state.cropCell, filmCell: state.filmCell,
  };
  state.stickers = []; state.stash = { single: [], four: [] }; state.selected = null; tapeEditUid = null;
  state.frame.crop = XF0(); state.frame.cut = null; state.frame.ratio = 0; state.rotation = 0;
  state.adj = defaultAdj(state.preset);
  state.doodle.seed = 1 + Math.floor(Math.random() * 99999);
  state.doodle.edits = null; doodleSel = null;
  state.cropCell = 0; state.filmCell = -1;
  if (m === 'four') state.four.photos = [null, null, null, null];
  histories[m] = newHistory(); history = histories[m];
}
function afterNewWork() {
  doodleCache.key = ''; cellCache.clear(); resetPhotoCache();
  syncSliders(); syncPresetCards(); syncFilmTarget(); updateFrameOpts(); syncCropUI(); syncCutUI(); syncGlueUI(); renderLayers(); updateStickerBar();
  if (state.tool === 'tape') buildTapeUI();
}
function newWorkToast() {
  const w = lastWork;
  toast('已開新的一張', { label: '還原剛才那張', run: restoreLastWork, ms: 8000 });
  clearTimeout(lastWorkTimer);
  lastWorkTimer = setTimeout(() => { if (lastWork === w) releaseLastWork(); }, 8300);
}
// 不再需要的舊照片：立刻釋放畫布（iPhone 記憶體少）
function releaseLastWork() {
  const w = lastWork;
  if (!w) return;
  lastWork = null;
  const keep = new Set([state.orig, state.full, ...state.four.photos].filter(Boolean)), gone = new Set();
  const add = (ph) => { if (ph && !keep.has(ph)) gone.add(ph); };
  if (w.full && w.full !== w.orig) add(w.full);
  add(w.orig); w.photos.forEach(add);
  for (const h of [...w.history.undo, ...w.history.redo]) [...h.before.photos, ...h.after.photos].forEach(add);
  (w.history.cur?.photos || []).forEach(add);
  gone.forEach((ph) => { if (ph.full) ph.full.width = 0; else ph.width = 0; });
}
function restoreLastWork() {
  const w = lastWork;
  if (!w || w.mode !== state.mode) { toast('剛才那張已經收起來了'); return; }
  lastWork = null; clearTimeout(lastWorkTimer);
  if (w.mode === 'single') {
    if (state.full && state.full !== state.orig) state.full.width = 0;
    if (state.orig && state.orig !== w.orig) state.orig.width = 0;
    state.orig = w.orig; state.full = null; state.rotation = w.rotation; state.photoDate = w.photoDate;
    if (w.full && w.full !== w.orig) w.full.width = 0;
  } else {
    state.four.photos.forEach((ph) => { if (ph && !w.photos.includes(ph)) freePhoto(ph); });
    state.four.photos = w.photos.slice(); state.four.ver++; state.photoDate = w.photoDate;
  }
  Object.assign(state, { stickers: w.stickers, stash: w.stash, adj: w.adj, cropCell: w.cropCell, filmCell: w.filmCell, selected: null });
  Object.assign(state.frame, { crop: w.crop, cut: w.cut, ratio: w.ratio });
  state.doodle.seed = w.seed; state.doodle.edits = w.doodleEdits || null; state.date.value = w.dateValue;
  histories[w.mode] = w.history; history = w.history;
  if (w.mode === 'single') buildSources(); else { refreshFourSlots(); refreshPresetThumbs(); refreshDoodleThumbs(); }
  afterNewWork(); syncDateUI(); syncDoodleUI();
  refreshWorkspace();
  rebaseHistory();
  cleanSnap = w.clean;
  toast('已還原剛才那張');
}
// 全部清除，重來：照片留著，其他回到剛放進來的樣子（可以復原）
function clearEdits() {
  commitHistory();
  state.stickers = []; state.selected = null; tapeEditUid = null;
  if (state.mode === 'single') {
    state.frame.crop = XF0(); state.frame.cut = null; state.frame.ratio = 0;
    if (state.rotation) { state.rotation = 0; buildSources(); }
  } else {
    state.four.photos.forEach((ph) => { if (ph) { ph.t = XF0(); ph.film = null; } });
    state.four.ver++;
  }
  state.adj = defaultAdj(state.preset); // 塗鴉框（含排列）、相框款式保留
  if (state.photoDate) state.date.value = state.photoDate;
  state.filmCell = -1;
  afterNewWork(); syncDateUI();
  refreshWorkspace();
  commitHistory();
  toast('已全部清除', { label: '復原', run: undo });
}
$('#btnNewWork').addEventListener('click', () => { $('#newDialog').close(); pickPhoto(); }); // 同一次點擊開選檔（iOS 才能開）
$('#btnClearAll').addEventListener('click', () => { $('#newDialog').close(); clearEdits(); });
$('#btnNewSave').addEventListener('click', () => { $('#newDialog').close(); reopenNew = true; exportImage(); });
$('#btnNewCancel').addEventListener('click', () => $('#newDialog').close());
$('#newDialog').addEventListener('click', (e) => { if (e.target === $('#newDialog')) $('#newDialog').close(); });
$('#resultDialog').addEventListener('close', () => { if (reopenNew) { reopenNew = false; openNew(); } });

// ---------------------------------------------------------------- four-cut（四格拍貼）
async function decodeToCanvas(file, maxSide) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('empty image');
    const k = Math.min(1, maxSide / Math.max(w, h));
    const c = makeCanvas(w * k, h * k), ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
let fourVer = 0, pendingSlot = 0;
// fresh：開新的一張（四張全部換掉，舊的這組 8 秒內可以還原）
async function loadFourFiles(files, startSlot = 0, fresh = false) {
  const list = [...files].filter((f) => !f.type || f.type.startsWith('image/')).slice(0, 4);
  if (!list.length) return;
  busy(true, '讀取照片…');
  await nextFrame();
  let failed = 0, date = null;
  const got = [];
  for (const file of list) {
    try {
      const full = await decodeToCanvas(file, FOUR_SRC_SIDE);
      got.push({ full, preview: downscale(full, 900), thumb: downscale(full, 240), ver: ++fourVer, t: XF0(), film: null });
      if (!date) date = (await readPhotoDate(file)) || (file.lastModified ? isoOf(new Date(file.lastModified)) : todayISO());
    } catch (err) { console.error(err); failed++; }
  }
  busy(false);
  if (!got.length) { toast(`有 ${failed} 張照片打不開，換成 JPG 或 PNG 試試看`); return; }
  const firstFour = !hasFour();
  fresh = fresh && !firstFour;
  if (fresh) { beginNewWork(); startSlot = 0; }
  let slot = startSlot;
  for (const ph of got) { state.four.photos[slot] = ph; slot = (slot + 1) % 4; }
  state.photoDate = date; state.date.value = date;
  state.four.ver++;
  syncDateUI();
  refreshFourSlots();
  refreshPresetThumbs(); refreshDoodleThumbs();
  if (fresh) afterNewWork();
  refreshWorkspace();
  queueDateClear();
  syncCropUI(); syncFilmTarget();
  if (firstFour || fresh) { resetHistory(); markClean(); }
  if (fresh) newWorkToast();
  else if (!xfHintShown.four && !failed) { xfHintShown.four = true; setTimeout(() => toast('每一格都可以調整：先按「裁切」，再點那一格', { ms: 5000 }), 300); }
  if (failed) toast(`有 ${failed} 張照片打不開，換成 JPG 或 PNG 試試看`);
}
// 裁切面板的「第1格…第4格」：點有照片的格子＝選它來調整；空的格子＝放照片
function refreshFourSlots() {
  const box = $('#fourSlots');
  box.innerHTML = '';
  state.four.photos.forEach((ph, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'slot'; b.dataset.i = String(i);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(!!ph && i === state.cropCell));
    b.setAttribute('aria-label', ph ? `調整第 ${i + 1} 格` : `放第 ${i + 1} 格的照片`);
    if (ph) { const c = makeCanvas(ph.thumb.width, ph.thumb.height); c.getContext('2d').drawImage(ph.thumb, 0, 0); b.append(c); }
    else { const plus = document.createElement('span'); plus.className = 'slot-plus'; plus.textContent = '＋'; b.append(plus); }
    const n = document.createElement('span'); n.className = 'slot-no'; n.textContent = String(i + 1); b.append(n);
    b.addEventListener('click', () => {
      if (!state.four.photos[i]) { pendingSlot = i; slotInput.click(); return; }
      state.cropCell = i; syncCropUI(); fitView(); requestRender();
    });
    box.append(b);
  });
}
function syncFourUI() {
  $$('#fourLayouts .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === state.four.layout)));
  $('#app').dataset.layout = state.four.layout; // 手機：縮放鈕只在四格長條出現
  if (isPhone() && (state.mode !== 'four' || state.four.layout !== 'strip') && (state.zoom || 1) !== 1) setZoom(1);
  syncPaperUI();
}
function buildFourUI() {
  for (const [id, name] of FOUR_LAYOUTS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.addEventListener('click', () => { state.four.layout = id; cellCache.clear(); resetPhotoCache(); syncFourUI(); refreshWorkspace(); queueDateClear(); savePrefs(); });
    $('#fourLayouts').append(b);
  }
  $('#btnSlotReplace').addEventListener('click', () => { pendingSlot = state.four.photos[state.cropCell] ? state.cropCell : Math.max(0, state.four.photos.findIndex((x) => !x)); slotInput.click(); });
  $('#btnPickFour').addEventListener('click', () => fourInput.click());
  fourInput.addEventListener('change', () => { loadFourFiles(fourInput.files, 0, hasFour()); fourInput.value = ''; });
  slotInput.addEventListener('change', () => { loadFourFiles(slotInput.files, pendingSlot); slotInput.value = ''; });
  refreshFourSlots();
  syncFourUI();
}

// ---------------------------------------------------------------- 模式：單張／四格
function setMode(m, initial = false) {
  if (!initial && m === state.mode) return;
  if (!initial) releaseLastWork();
  if (!initial) {
    state.stash[state.mode] = state.stickers;
    state.stickers = state.stash[m] || [];
    state.selected = null;
    // 個別調整：單張、四格各自存（key 也含模式，保險）
    doodleEditStash[state.mode] = state.doodle.edits || null;
    state.doodle.edits = doodleEditStash[m] || null;
    doodleSel = null;
  }
  state.mode = m;
  $('#app').dataset.mode = m;
  $$('.mode-switch button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
  $$('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== m; });
  doodleCache.key = '';
  resetPhotoCache();
  if (!initial) { refreshPresetThumbs(); refreshDoodleThumbs(); }
  refreshWorkspace();
  syncPaperUI();
  syncCropUI();
  syncFourUI();
  if (!initial) { syncCutUI(); syncFilmTarget(); syncPresetCards(); syncSliders(); }
  if (!initial) queueDateClear();
  history = histories[m];
  rebaseHistory();
  savePrefs();
}
$$('.mode-switch button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
const thumbSrc = () => (state.mode === 'four' ? state.four.photos.find(Boolean)?.thumb : state.thumb);

// 拖放 / 貼上
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('#empty').classList.add('drag'); } });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#empty').classList.remove('drag'); } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#empty').classList.remove('drag');
  const files = [...(e.dataTransfer?.files || [])].filter((x) => x.type.startsWith('image/'));
  if (!files.length) return;
  if (state.mode === 'four') loadFourFiles(files, 0, hasFour()); else loadFile(files[0], !!state.orig);
});
window.addEventListener('paste', (e) => {
  if (e.target.closest?.('input, textarea')) return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (!item) return;
  if (state.mode === 'four') loadFourFiles([item.getAsFile()], Math.max(0, state.four.photos.findIndex((x) => !x)));
  else loadFile(item.getAsFile(), !!state.orig);
});

$('#btnRotate').addEventListener('click', () => {
  if (state.mode === 'four') {
    const t = xfTarget();
    if (t) { t.r90 = (t.r90 + 1) % 4; t.x = 0.5; t.y = 0.5; requestRender(); }
    return;
  }
  if (!state.orig) return;
  state.rotation = (state.rotation + 90) % 360;
  buildSources();
  requestRender();
  queueDateClear();
});

const cmp = $('#btnCompare');
const setCompare = (on) => { if (state.compare === on) return; state.compare = on; cmp.classList.toggle('on', on); requestRender(); };
cmp.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cmp.setPointerCapture(e.pointerId); } catch { /* ignore */ } setCompare(true); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => cmp.addEventListener(t, () => setCompare(false)));
cmp.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- 兩個視窗：主要編輯（底片、塗鴉框、貼圖、相框）和文具（新增、裁切、膠帶、膠水）各自一個，不共用
const TOOL_PANES = new Set(['add', 'crop', 'tape', 'paper', 'glue']);
const WINS = {
  main: { id: '#panel', attr: 'panel', key: 'filmdoodle:win', side: 'left' },
  tool: { id: '#panel2', attr: 'panel2', key: 'filmdoodle:win2', side: 'right' },
};
const winOf = (t) => (TOOL_PANES.has(t) ? 'tool' : 'main');
const isOpen = (w) => $('#app').dataset[WINS[w].attr] !== 'closed';
const isPhone = () => matchMedia('(max-width: 899px)').matches;
function markSelected() {
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(isOpen('main') && b.dataset.tab === state.tab)));
  $$('#stationery .tool[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(isOpen('tool') && b.dataset.tool === state.tool)));
}
function setTab(t) {
  if (!PANES.includes(t)) t = 'film';
  const w = winOf(t), el = $(WINS[w].id);
  if (w === 'tool') state.tool = t; else state.tab = t;
  if (w === 'main' && t !== 'doodle') setDoodleEdit(false, true);
  el.querySelectorAll('.pane').forEach((p) => { p.hidden = p.dataset.pane !== t; });
  const [title, hint] = PANE_INFO[t];
  el.querySelector('.panel-head h2').textContent = title;
  el.querySelector('.panel-head p').textContent = hint;
  el.dataset.pane = t;
  el.querySelector('.tab-body').scrollTop = 0;
  if (t === 'crop') { $('#xfHint').textContent = `直接在照片上${xfHowTo()}；也可以用下面的滑桿。`; syncCropUI(); }
  if (t === 'glue') renderLayers();
  if (t === 'film') { syncFilmTarget(); syncPresetCards(); syncSliders(); }
  markSelected();
  syncAdjustUI();
  requestRender();
  savePrefs();
}
// 電腦：視窗浮在畫布上，點底部工具才出現；拖標題移動、拖右下角改大小，位置各自記住
function loadWin(w) {
  try { const v = JSON.parse(localStorage.getItem(WINS[w].key) || 'null'); if (v && [v.x, v.y, v.w, v.h].every(Number.isFinite)) return v; } catch { /* ignore */ }
  return null;
}
// 視窗下緣不能超過底部工具（工具永遠點得到）
function winBottom() {
  const ws = $('.workspace').getBoundingClientRect(), dock = $('.stationery-dock').getBoundingClientRect();
  const tray = [...$('.stationery-dock').querySelectorAll('.tabs button, .tool')].map((c) => c.getBoundingClientRect()).filter((r) => r.height);
  const top = tray.length ? Math.min(...tray.map((r) => r.top)) : dock.top;
  return Math.max(200, top - ws.top - 10);
}
function placeWin(w) {
  const p = $(WINS[w].id), ws = $('.workspace');
  if (isPhone()) { p.style.left = p.style.top = p.style.width = p.style.height = ''; return; }
  const W = ws.clientWidth, B = winBottom(), saved = loadWin(w);
  let ww = saved?.w ?? 360, h = saved?.h ?? Math.min(600, B - 16);
  ww = Math.min(Math.max(280, ww), W - 24); h = Math.min(Math.max(220, h), B - 16);
  let x = saved?.x, y = saved?.y ?? 16;
  if (x == null) {
    // 第一次：主要編輯放照片左邊的空白，文具放右邊
    const wr = ws.getBoundingClientRect(), vr = view.hidden ? null : view.getBoundingClientRect();
    if (vr && vr.width) {
      x = WINS[w].side === 'left' ? Math.max(8, Math.min(16, vr.left - wr.left - ww - 16)) : Math.max(vr.right - wr.left + 16, W - ww - 16);
      if (WINS[w].side === 'right' && wr.right - vr.right < ww + 24) x = W - ww - 16;
    } else x = WINS[w].side === 'left' ? 24 : W - ww - 24;
  }
  x = Math.min(Math.max(8, x), W - ww - 8); y = Math.min(Math.max(8, y), B - h);
  Object.assign(p.style, { left: x + 'px', top: y + 'px', width: ww + 'px', height: h + 'px' });
}
function saveWin(w) {
  const p = $(WINS[w].id);
  try { localStorage.setItem(WINS[w].key, JSON.stringify({ x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight })); } catch { /* ignore */ }
}
for (const w of Object.keys(WINS)) {
  const p = $(WINS[w].id), head = p.querySelector('.panel-head');
  let drag = null;
  head.addEventListener('pointerdown', (e) => {
    if (isPhone() || e.target.closest('button')) return;
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: p.offsetLeft, y: p.offsetTop };
    head.setPointerCapture(e.pointerId);
    head.classList.add('dragging');
    p.style.zIndex = 22; $(WINS[w === 'main' ? 'tool' : 'main'].id).style.zIndex = 20; // 拖的那個在上面
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const ws = $('.workspace');
    p.style.left = Math.min(Math.max(0, drag.x + e.clientX - drag.sx), ws.clientWidth - 80) + 'px';
    p.style.top = Math.min(Math.max(0, drag.y + e.clientY - drag.sy), winBottom() - p.offsetHeight) + 'px';
  });
  const end = () => { if (drag) { drag = null; head.classList.remove('dragging'); saveWin(w); placeZoomBar(); fitView(); } };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);
  new ResizeObserver(() => {
    if (isPhone() || !isOpen(w)) return;
    const B = winBottom();
    if (p.offsetTop + p.offsetHeight > B) p.style.height = Math.max(220, B - p.offsetTop) + 'px';
    saveWin(w);
    placeZoomBar();
  }).observe(p);
}
addEventListener('resize', () => { for (const w of Object.keys(WINS)) if (isOpen(w)) placeWin(w); placeZoomBar(); });
// 電腦：縮放鈕不能蓋住打開的小視窗或工具列——依序試右上、右下、左上、左下，都不行就放到擋住它的視窗下面
function placeZoomBar() {
  const zb = $('#zoomBar');
  Object.assign(zb.style, { top: '', bottom: '', left: '', right: '' });
  if (isPhone() || view.hidden) return;
  const st = $('#stage').getBoundingClientRect(), w = zb.offsetWidth, h = zb.offsetHeight;
  const avoid = [...Object.keys(WINS).filter(isOpen).map((k) => $(WINS[k].id).getBoundingClientRect()),
    ...$$('.stationery-dock .rail button, .tool, #stageTools:not([hidden]), #adjustTag:not([hidden])').map((e) => e.getBoundingClientRect())].filter((r) => r.width);
  const hits = (x, y) => avoid.find((r) => x < r.right + 6 && x + w > r.left - 6 && y < r.bottom + 6 && y + h > r.top - 6);
  const cands = [{ right: 16, top: 14 }, { right: 18, bottom: 22 }, { left: 70, top: 14 }, { left: 16, bottom: 22 }];
  for (const c of cands) {
    const x = st.left + (c.left ?? st.width - c.right - w), y = st.top + (c.top ?? st.height - c.bottom - h);
    if (!hits(x, y)) { for (const k of ['top', 'bottom', 'left', 'right']) zb.style[k] = c[k] == null ? 'auto' : c[k] + 'px'; return; }
  }
  const r = hits(st.right - 16 - w, st.top + 14);
  Object.assign(zb.style, { top: `${Math.min(st.height - h - 8, r.bottom - st.top + 8)}px`, bottom: 'auto', right: '16px', left: 'auto' });
}
function setPanel(open, w = 'main') {
  $('#app').dataset[WINS[w].attr] = open ? 'open' : 'closed';
  // 手機一次只開一個（底部面板）
  if (open && isPhone()) $('#app').dataset[WINS[w === 'main' ? 'tool' : 'main'].attr] = 'closed';
  if (!isOpen('main')) setDoodleEdit(false, true); // 關掉塗鴉框面板（或手機換到文具抽屜）＝結束逐個調整
  markSelected();
  if (open) { placeWin(w); raiseWin(w); if (w === 'tool' && state.tool === 'glue') renderLayers(); if (w === 'tool' && state.tool === 'tape') buildTapeUI(); if (w === 'tool' && state.tool === 'paper') buildColorPaperUI(); }
  $(WINS[w].id).dataset.min = 'false';
  fitView();
  syncAdjustUI();
  placeZoomBar();
  requestRender();
}
// 手機：抽屜「收起」＝只留 48px 標題列，點標題再展開
function setDrawerMin(w, min) {
  $(WINS[w].id).dataset.min = String(min);
  fitView();
}
function raiseWin(w) {
  $(WINS[w].id).style.zIndex = 22;
  $(WINS[w === 'main' ? 'tool' : 'main'].id).style.zIndex = 20;
}
for (const w of Object.keys(WINS)) $(WINS[w].id).addEventListener('pointerdown', () => raiseWin(w), true);
$('#btnCutPaper')?.addEventListener('click', () => togglePane('paper'));
function togglePane(t) {
  const w = winOf(t), cur = w === 'tool' ? state.tool : state.tab;
  if (t === cur && isOpen(w)) {
    // 手機：再點一次同一個工具＝抽屜收成標題列／再展開（不整個關掉）
    if (isPhone()) setDrawerMin(w, $(WINS[w].id).dataset.min !== 'true');
    else setPanel(false, w);
    return;
  }
  setTab(t);
  setPanel(true, w);
  if (isPhone()) setDrawerMin(w, false); // 切換工具時抽屜一律展開
  $(WINS[w].id).querySelector('.tab-body').scrollTop = 0; // 抽屜顯示出來之後再捲回最上面
}
$('#btnPanelClose').addEventListener('click', (e) => { e.stopPropagation(); if (isPhone()) setDrawerMin('main', true); else setPanel(false, 'main'); });
$('#btnPanelClose2').addEventListener('click', (e) => { e.stopPropagation(); if (isPhone()) setDrawerMin('tool', true); else setPanel(false, 'tool'); });
for (const w of Object.keys(WINS)) $(WINS[w].id).querySelector('.panel-head').addEventListener('click', () => { if (isPhone() && $(WINS[w].id).dataset.min === 'true') setDrawerMin(w, false); });
$('#btnAdjustDone').addEventListener('click', () => setPanel(false, 'tool'));
$('#btnBrushDone').addEventListener('click', () => endBrush());
$$('.tabs button').forEach((b) => b.addEventListener('click', () => togglePane(b.dataset.tab)));
$$('[data-goto]').forEach((b) => b.addEventListener('click', () => togglePane(b.dataset.goto)));

// ---------------------------------------------------------------- film presets
function buildPresetCards() {
  const box = $('#presetList');
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    b.dataset.id = p.id;
    b.setAttribute('aria-pressed', String(p.id === state.preset));
    const c = makeCanvas(160, 160);
    const n = document.createElement('span'); n.className = 'c-name'; n.textContent = p.name;
    const s = document.createElement('span'); s.className = 'c-sub'; s.textContent = p.sub;
    b.append(c, n, s);
    b.addEventListener('click', () => selectPreset(p.id));
    box.append(b);
  }
}
function refreshPresetThumbs() {
  const src = (filmCellOn() && state.four.photos[state.filmCell].thumb) || thumbSrc() || SAMPLE;
  for (const b of $$('#presetList .card')) {
    const p = PRESETS.find((x) => x.id === b.dataset.id), c = b.querySelector('canvas');
    lazyPaint(c, () => { const t = previewThumb(src, p, {}, 160); c.getContext('2d').drawImage(t, 0, 0); });
  }
}
function selectPreset(id) {
  if (filmCellOn()) {
    // 只換這一格
    const ph = state.four.photos[state.filmCell], prev = ph.film?.adj || state.adj;
    ph.film = { preset: id, adj: { ...prev, ...presetFx(id) } };
  } else {
    const hadCells = state.mode === 'four' && state.four.photos.some((ph) => ph?.film);
    if (hadCells) { commitHistory(); state.four.photos.forEach((ph) => { if (ph) ph.film = null; }); }
    state.preset = id;
    Object.assign(state.adj, presetFx(id));
    if (hadCells) toast(`4 格都換成「${PRESETS.find((x) => x.id === id)?.name || ''}」`, { label: '復原', run: undo });
  }
  syncPresetCards();
  syncSliders();
  requestRenderSoon();
  savePrefs();
}
function syncPresetCards() {
  const id = targetFilm().preset;
  $$('#presetList .card').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
}
// 底片面板改的對象：單張／四格「全部」＝整體；四格選了某一格＝那一格（第一次改才複製一份）
function targetFilm() {
  return filmCellOn() ? cellFilm(state.four.photos[state.filmCell]) : { preset: state.preset, adj: state.adj };
}
function writableAdj() {
  if (!filmCellOn()) return state.adj;
  const ph = state.four.photos[state.filmCell];
  if (!ph.film) ph.film = { preset: state.preset, adj: { ...state.adj } };
  return ph.film.adj;
}
function buildFilmTarget() {
  const box = $('#filmTarget');
  [['全部', -1], ...[0, 1, 2, 3].map((i) => [`第${i + 1}格`, i])].forEach(([name, i]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.i = String(i); b.textContent = name;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => setFilmCell(i));
    box.append(b);
  });
  const lab = document.createElement('span'); lab.className = 'sub-label'; lab.textContent = '套用到';
  box.prepend(lab);
}
function setFilmCell(i) {
  state.filmCell = i >= 0 && state.four.photos[i] ? i : -1;
  syncFilmTarget(); syncPresetCards(); syncSliders(); refreshPresetThumbs(); requestRender();
}
function syncFilmTarget() {
  if (!filmCellOn()) state.filmCell = -1;
  $$('#filmTarget .chip').forEach((b) => {
    const i = +b.dataset.i;
    b.setAttribute('aria-checked', String(i === state.filmCell));
    b.disabled = i >= 0 && !state.four.photos[i];
  });
}

// ---------------------------------------------------------------- adjust sliders
function buildSliders() {
  for (const [list, box] of [[MAIN_SLIDERS, $('#sliderMain')], [MORE_SLIDERS, $('#sliderMore')]]) {
    for (const [key, label, min, max] of list) {
      const l = document.createElement('label');
      l.className = 'slider';
      l.innerHTML = `<span class="s-label"></span><input type="range" min="${min}" max="${max}" step="1"><output></output>`;
      l.querySelector('.s-label').textContent = label;
      l.querySelector('input').dataset.adj = key;
      box.append(l);
    }
  }
  $$('input[data-adj]').forEach((input) => {
    const key = input.dataset.adj, out = input.parentElement.querySelector('output');
    input.addEventListener('input', () => {
      writableAdj()[key] = +input.value;
      out.textContent = input.value;
      state.dragging = COLOR_KEYS.has(key);
      requestRender();
      savePrefs();
    });
    input.addEventListener('change', () => { state.dragging = false; requestRender(); });
    input.parentElement.querySelector('.s-label').addEventListener('dblclick', () => {
      writableAdj()[key] = defaultAdj(targetFilm().preset)[key]; syncSliders(); requestRender(); savePrefs();
    });
  });
  // 漏光樣式 + 隨機
  const ls = $('#leakStyles');
  for (const [id, name] of LEAK_STYLES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.addEventListener('click', () => {
      const A = writableAdj();
      A.leakStyle = id;
      if (!A.leak) A.leak = 60;
      syncSliders(); requestRender(); savePrefs();
    });
    ls.append(b);
  }
  const dice = document.createElement('button');
  dice.type = 'button'; dice.className = 'chip'; dice.textContent = '換位置';
  dice.addEventListener('click', () => {
    const A = writableAdj();
    A.leakSeed = 1 + Math.floor(Math.random() * 9999);
    A.dustSeed = 1 + Math.floor(Math.random() * 9999);
    requestRender(); savePrefs();
  });
  ls.append(dice);
}
function syncSliders() {
  const A = targetFilm().adj;
  $$('input[data-adj]').forEach((i) => {
    i.value = A[i.dataset.adj];
    i.parentElement.querySelector('output').textContent = i.value;
  });
  $$('#leakStyles .chip[data-id]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === A.leakStyle)));
}
$('#btnResetAdj').addEventListener('click', () => {
  if (filmCellOn()) { const ph = state.four.photos[state.filmCell], f = cellFilm(ph); ph.film = { preset: f.preset, adj: defaultAdj(f.preset) }; syncSliders(); requestRender(); return; }
  state.adj = defaultAdj(state.preset);
  syncSliders(); requestRender(); savePrefs();
});

// ---------------------------------------------------------------- frames
function buildFrameCards() {
  const box = $('#frameList');
  for (const f of FRAMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    b.dataset.id = f.id;
    b.setAttribute('aria-pressed', String(f.id === state.frame.id));
    const c = makeCanvas(208, 184);
    const n = document.createElement('span'); n.className = 'c-name'; n.textContent = f.name;
    b.append(c, n);
    b.addEventListener('click', () => selectFrame(f.id));
    box.append(b);
  }
}
function renderFrameThumb(c, id, src) {
  const cr = computeCrop(src.width, src.height, cropAspect(id, src.width, src.height, state.frame.ratio), 0.5);
  const k = Math.min(1, 150 / Math.max(cr.w, cr.h));
  const pw = Math.max(1, Math.round(cr.w * k)), ph = Math.max(1, Math.round(cr.h * k));
  const photo = makeCanvas(pw, ph);
  photo.getContext('2d').drawImage(src, cr.x, cr.y, cr.w, cr.h, 0, 0, pw, ph);
  const o = { color: FRAME_COLORS[0], slideColor: '#f4f1ea', archColor: state.frame.archColor, caption: '', filmNo: 12, seed: 7, dateText: '', paper: state.frame.paper };
  const L = layoutFrame(id, pw, ph, o);
  const tmp = makeCanvas(L.W, L.H), t = tmp.getContext('2d');
  drawFrameBack(t, L, id, o);
  t.save(); photoClip(t, L, id); t.drawImage(photo, L.x, L.y, L.pw, L.ph); t.restore();
  drawFrameFront(t, L, id, o);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  const s = Math.min((c.width - 16) / tmp.width, (c.height - 16) / tmp.height);
  const dw = tmp.width * s, dh = tmp.height * s;
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.drawImage(tmp, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
}
function refreshFrameThumbs() {
  const src = state.thumb || SAMPLE;
  $$('#frameList .card').forEach((b) => { const c = b.querySelector('canvas'); lazyPaint(c, () => renderFrameThumb(c, b.dataset.id, src)); });
}
function selectFrame(id, inStep = false) {
  if (!inStep) commitHistory(); // 從「貼在手帳紙上」呼叫時已經存過，避免拆成兩步
  if (state.frame.cut && id !== 'paper') {
    state.frame.cut = null;
    setTimeout(() => toast('剪下的形狀只能用在手帳紙，已恢復方形照片', { label: '復原', run: undo }), 0);
  }
  state.frame.id = id;
  state.frame.crop.x = 0.5; state.frame.crop.y = 0.5;
  $$('#frameList .card').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  updateFrameOpts();
  syncPaperUI();
  requestRender();
  queueDateClear();
  savePrefs();
}
function updateFrameOpts() {
  const f = FRAMES.find((x) => x.id === state.frame.id) || FRAMES[0];
  const src = state.preview;
  const axis = src ? computeCrop(src.width, src.height, cropAspect(f.id, src.width, src.height, state.frame.ratio), 0.5).axis : null;
  $('#optCropLink').hidden = !src;
  syncPaperUI();
  syncCropUI();
  $('#optColor').hidden = !f.colors;
  if (f.colors) {
    const slide = f.id === 'slide';
    const key = f.colorKey || (slide ? 'slideColor' : 'color');
    buildSwatches($('#frameColors'), Array.isArray(f.colors) ? f.colors : FRAME_COLORS, state.frame[key], (c) => {
      state.frame[key] = c;
      if (f.colorKey) refreshFrameThumbs();
      updateFrameOpts(); requestRender(); savePrefs();
    });
  }
}

// ---------------------------------------------------------------- 剪刀：比例、取景、旋轉；四格每一格的取景
function buildCropUI() {
  for (const [r, name] of RATIOS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.r = String(r); b.textContent = name;
    b.addEventListener('click', () => {
      if (!FREE_RATIO_FRAMES.has(state.frame.id)) return;
      state.frame.ratio = r; state.frame.crop.x = 0.5; state.frame.crop.y = 0.5;
      updateFrameOpts(); refreshFrameThumbs(); requestRender(); queueDateClear(); savePrefs();
    });
    $('#cropRatios').append(b);
  }
  $('#xfZoom').addEventListener('input', (e) => {
    const t = xfTarget();
    if (!t) return;
    t.zoom = +e.target.value / 100;
    state.dragging = 'photo'; syncXfOutputs(); requestRender();
  });
  $('#xfAngle').addEventListener('input', (e) => {
    const t = xfTarget();
    if (!t) return;
    t.angle = +e.target.value;
    state.dragging = 'photo'; syncXfOutputs(); requestRender();
  });
  ['#xfZoom', '#xfAngle'].forEach((id) => $(id).addEventListener('change', () => { state.dragging = false; requestRender(); }));
  $('#btnXfReset').addEventListener('click', () => {
    const t = xfTarget();
    if (!t) return;
    Object.assign(t, XF0(), state.mode === 'four' ? {} : { r90: 0 });
    syncCropUI(); requestRender();
  });
}
// 目前裁切的對象：單張＝整張照片，四格＝選中的那一格
function xfTarget() {
  if (state.mode === 'four') return state.four.photos[state.cropCell]?.t || null;
  return state.preview ? state.frame.crop : null;
}
function syncXfOutputs() {
  const t = xfTarget() || XF0();
  $('#xfZoom').value = Math.round(t.zoom * 100);
  $('#xfZoom').parentElement.querySelector('output').textContent = `${Math.round(t.zoom * 100)}%`;
  $('#xfAngle').value = Math.round(t.angle);
  $('#xfAngle').parentElement.querySelector('output').textContent = `${Math.round(t.angle)}°`;
}
function syncCropUI() {
  // 單張
  const f = state.frame, free = FREE_RATIO_FRAMES.has(f.id), src = state.preview;
  $$('#cropRatios .chip').forEach((b) => {
    b.setAttribute('aria-pressed', String(free && +b.dataset.r === f.ratio));
    b.disabled = !free;
  });
  const note = $('#ratioNote');
  note.hidden = free;
  if (!free) note.textContent = `「${(FRAMES.find((x) => x.id === f.id) || FRAMES[0]).name}」固定 ${FIXED_RATIO[f.id] || '比例'}；想自由裁切，先到「相框」選無邊框、白邊相紙、粗糙黑邊或手帳紙。`;
  // 四格：在照片上直接點／拖一格（選中的格子有外框）
  if (!state.four.photos[state.cropCell]) state.cropCell = Math.max(0, state.four.photos.findIndex(Boolean));
  $('#xfTarget').textContent = state.four.photos[state.cropCell] ? `正在調整：第 ${state.cropCell + 1} 格` : '先放照片';
  $$('#fourSlots .slot').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.i === state.cropCell && !!state.four.photos[state.cropCell])));
  $('#cutCellLabel').textContent = `剪第 ${state.cropCell + 1} 格`;
  $('#btnSlotReplace').textContent = state.four.photos[state.cropCell] ? `換第 ${state.cropCell + 1} 格照片` : '放照片';
  const has = !!xfTarget();
  ['#xfZoom', '#xfAngle', '#btnXfReset'].forEach((id) => { $(id).disabled = !has; });
  $('#btnRotate').disabled = !has;
  syncXfOutputs();
}
// 四格＋裁切：點到的是哪一格
function fourCellAt(p) {
  const L = fourLayout(state.four.layout), k = view.width / L.W;
  return L.cells.findIndex((c) => p.x >= c.x * k && p.x <= (c.x + c.w) * k && p.y >= c.y * k && p.y <= (c.y + c.h) * k);
}
function drawCellOutline(ctx, i = state.cropCell) {
  const L = fourLayout(state.four.layout), k = view.width / L.W, c = L.cells[i], px = pxPerCss();
  if (!c || !state.four.photos[i]) return;
  ctx.save();
  ctx.lineWidth = 3 * px;
  ctx.strokeStyle = '#ff6f91';
  ctx.setLineDash([8 * px, 6 * px]);
  ctx.strokeRect(c.x * k + 2 * px, c.y * k + 2 * px, c.w * k - 4 * px, c.h * k - 4 * px);
  ctx.restore();
}

// ---------------------------------------------------------------- 相紙（四格）／手帳紙（單張）：都在「相框」
function buildPaperUI() {
  for (const pp of PAPERS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'swatch paper'; b.dataset.id = pp.id;
    b.style.background = pp.swatch;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', pp.name); b.title = pp.name;
    b.addEventListener('click', () => {
      if (state.mode === 'four') state.four.paper = pp.id;
      else { state.frame.paper = pp.id; refreshFrameThumbs(); }
      syncPaperUI(); requestRender(); savePrefs();
    });
    $('#paperList').append(b);
  }
}
function syncPaperUI() {
  const four = state.mode === 'four';
  $('#optPaper').hidden = !four && state.frame.id !== 'paper';
  const cur = four ? state.four.paper : state.frame.paper;
  $$('#paperList .swatch').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === cur)));
  $('#paperLabel').textContent = four ? '相紙' : '紙張';
}

// ---------------------------------------------------------------- doodle frames（塗鴉框）
function buildDoodlePane() {
  const box = $('#doodleList');
  // 依分區排：無 → 手繪 → 印刷 → 實驗媒材 → 貼紙 → 線描（每區一條小標題，不用另外點開）
  const ordered = [DOODLE_PRESETS.find((p) => p.id === 'none')];
  for (const [sec, label] of DOODLE_SECTIONS) {
    const list = DOODLE_PRESETS.filter((p) => p.section === sec);
    if (list.length) ordered.push({ divider: label }, ...list);
  }
  const rest = DOODLE_PRESETS.filter((p) => p.id !== 'none' && !DOODLE_SECTIONS.some(([s2]) => s2 === p.section));
  if (rest.length) ordered.push({ divider: '其他' }, ...rest);
  for (const p of ordered) {
    if (p.divider) {
      const h = document.createElement('p');
      h.className = 'cards-divider';
      h.textContent = p.divider;
      box.append(h);
      continue;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    b.dataset.id = p.id;
    const c = makeCanvas(160, 160);
    const n = document.createElement('span'); n.className = 'c-name'; n.textContent = p.name;
    b.append(c, n);
    b.addEventListener('click', () => selectDoodle(p.id));
    box.append(b);
  }
  const chipRow = (el, list, key) => {
    for (const item of list) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'chip'; btn.dataset.id = item[0]; btn.textContent = item[1];
      btn.addEventListener('click', () => { if (state.doodle[key] === item[0]) return; guardRegen(() => { state.doodle[key] = item[0]; syncDoodleUI(); requestRender(); savePrefs(); }); });
      el.append(btn);
    }
  };
  chipRow($('#doodleLayouts'), LAYOUTS, 'layout');
  for (const [id, name] of [['few', '少'], ['mid', '中'], ['many', '多']]) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => {
      if (state.doodle.count === amountOf(id)) return;
      guardRegen(() => {
        state.doodle.count = amountOf(id);
        state.doodle.countTouched = true;
        syncDoodleUI(); requestRender(); savePrefs();
      });
    });
    $('#doodleAmounts').append(b);
  }
  $('#doodleScale').addEventListener('input', (e) => { state.doodle.scale = +e.target.value; syncDoodleUI(); requestRender(); savePrefs(); });
  // 間距（第十二版）：圖案之間的距離倍數 0.6–1.8，塗鴉框和整體畫面款式都吃 o.spacing
  $('#doodleSpacing').addEventListener('input', (e) => { state.doodle.spacing = +e.target.value / 100; syncDoodleUI(); requestRender(); savePrefs(); });
  const stepCount = (d) => {
    const [mn, mx] = countRange();
    const n = Math.min(mx, Math.max(mn, state.doodle.count + (overlayKind() ? Math.sign(d) : d)));
    if (n === state.doodle.count) return;
    guardRegen(() => {
      state.doodle.count = n;
      state.doodle.countTouched = true;
      syncDoodleUI(); requestRender(); savePrefs();
    });
  };
  $('#doodleLess').addEventListener('click', () => stepCount(-2));
  $('#doodleMore').addEventListener('click', () => stepCount(2));
  $('#doodleGlow').addEventListener('input', (e) => { state.doodle.glow = +e.target.value / 100; syncDoodleUI(); requestRender(); savePrefs(); });
  $('#btnDoodleShuffle').addEventListener('click', () => guardRegen(() => {
    state.doodle.seed = 1 + Math.floor(Math.random() * 99999);
    requestRenderSoon();
    refreshDoodleThumbs();
  }));
  $('#btnDoodleTweak').addEventListener('click', () => setDoodleEdit(!doodleEdit));
  $('#btnDoodleRestoreAll').addEventListener('click', () => {
    const n = doodleEditCount();
    if (!n) return;
    commitHistory();
    state.doodle.edits = null; doodleSel = null;
    syncDoodleEditUI(); requestRender(); commitHistory();
    toast(`已恢復 ${n} 個圖案`, { label: '復原', run: undo });
  });
  $('#btnRegenCancel').addEventListener('click', () => { pendingRegen = null; $('#regenDialog').close(); });
  $('#btnRegenOk').addEventListener('click', () => { const run = pendingRegen; pendingRegen = null; $('#regenDialog').close(); if (run) doRegen(run, true); });
  $('#regenDialog').addEventListener('close', () => { pendingRegen = null; });
  $('#doodleBar').addEventListener('click', (e) => { const b = e.target.closest('button[data-dact]'); if (b) doodleAct(b.dataset.dact); });
  $('#btnDoodleEdit').addEventListener('click', () => {
    if (!hasContent()) { toast('先選照片'); return; }
    const items = doodleItems();
    if (!items.length) return;
    const converted = items.map((it) => ({ ...it, uid: uid++ }));
    state.stickers = converted.concat(state.stickers);
    state.doodle.preset = 'none';
    syncDoodleUI();
    select(null);
    toast('已轉成貼圖：點一下塗鴉就能移動、縮放或刪除');
  });
}

// 數量的範圍與「少／中／多」：一般塗鴉 4–30；整體畫面款式各自的範圍
function countRange() {
  const ov = overlayKind();
  return ov ? OVERLAY_COUNT[ov] : [COUNT_MIN, COUNT_MAX];
}
// 少／中／多：每一款塗鴉框自己的數字（doodles.js 的 amountsFor），夾在可調範圍裡
function amountOf(id) {
  const [mn, mx] = countRange(), a = amountsFor(state.doodle.preset);
  const v = a[{ few: 0, mid: 1, many: 2 }[id]] ?? a[1];
  return Math.min(mx, Math.max(mn, v));
}
function selectDoodle(id) {
  if (id !== state.doodle.preset && doodleEditCount()) { guardRegen(() => selectDoodle(id)); return; }
  if (id !== state.doodle.preset) state.doodle.edits = null;
  const p = DOODLE_PRESETS.find((x) => x.id === id);
  state.doodle.preset = id;
  state.doodle.glow = null; // 換款式時光暈回到這一款的預設
  if (p.pack) {
    Object.assign(state.doodle, { pack: p.pack, layout: p.layout });
    // 使用者自己調過數量就保留那個數字，沒調過就用這一款的預設
    if (!state.doodle.countTouched) state.doodle.count = p.count;
  }
  // 整體畫面款式一律用自己的預設數量（主角才會留白）；版畫方格的分布從「四周」開始
  if (p.overlay) { state.doodle.count = p.count; state.doodle.layout = p.layout || 'edge'; }
  syncDoodleUI();
  requestRenderSoon();
  savePrefs();
  if (id !== 'none' && !hasContent()) toast('先選照片，就能看到塗鴉框');
  if (PACKS[state.doodle.pack]?.kao) ensureKao();
}
// 顏文字用到的字要先載入，不然第一次會用備用字型
async function ensureKao() {
  const pk = PACKS.kao, all = [...Object.keys(pk.small), ...Object.keys(pk.medium), ...Object.keys(pk.large)].join('');
  await ensureFonts(all, ['"Fredoka"', '"Chiron GoRound TC"']);
  fontsVersion++;
  requestRender();
}

function syncDoodleUI() {
  const d = state.doodle;
  queueMicrotask(syncDoodleEditUI);
  $$('#doodleList .card, #doodleCute .card').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === d.preset)));
  $('#doodleOpts').hidden = d.preset === 'none';
  // 整體畫面款式：沒有排列、風格包、光暈、轉成貼圖；數量是圖案多少
  const ov = overlayKind();
  $('#doodleOpts').dataset.overlay = String(!!ov);
  $('#doodleLayoutRow').hidden = !!ov && ov !== 'printgrid'; // 版畫方格也可以選分布
  $('#btnDoodleEdit').hidden = !!ov;
  if (ov) { const [mn, mx] = OVERLAY_COUNT[ov]; d.count = Math.min(mx, Math.max(mn, d.count)); }
  $('#doodleCountOut').textContent = `${d.count} 個`;
  $$('#doodleLayouts .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === d.layout)));
  $('#doodleCountOut').textContent = `${d.count} 個`;
  const [cmn, cmx] = countRange();
  $('#doodleLess').disabled = d.count <= cmn;
  $('#doodleMore').disabled = d.count >= cmx;
  $$('#doodleAmounts .chip').forEach((b) => b.setAttribute('aria-checked', String(amountOf(b.dataset.id) === d.count)));
  $('#doodleScale').value = d.scale;
  $('#doodleScale').parentElement.querySelector('output').textContent = `${d.scale}%`;
  const sp = Math.round((d.spacing || 1) * 100);
  $('#doodleSpacing').value = sp;
  $('#doodleSpacing').parentElement.querySelector('output').textContent = sp <= 80 ? '緊' : sp >= 130 ? '鬆' : '標準';
  $('#doodleGlow').closest('.slider').hidden = !!PACKS[d.pack]?.noGlow;
  const g = Math.round((d.glow ?? PACKS[d.pack]?.glow ?? 0) * 100);
  $('#doodleGlow').value = g;
  $('#doodleGlow').parentElement.querySelector('output').textContent = g;
}

function refreshDoodleThumbs() {
  const src = thumbSrc() || SAMPLE, seed = state.doodle.seed;
  for (const b of $$('#doodleList .card')) {
    const p = DOODLE_PRESETS.find((x) => x.id === b.dataset.id), c = b.querySelector('canvas');
    lazyPaint(c, () => paintDoodleThumb(c, p, src, seed));
  }
}
function paintDoodleThumb(c, p, src, seed) {
  {
    const ctx = c.getContext('2d');
    const S = Math.min(src.width, src.height);
    ctx.drawImage(src, (src.width - S) / 2, (src.height - S) / 2, S, S, 0, 0, c.width, c.height);
    if (p.pack) {
      const items = generateDoodles({ ...p, preset: p.id, seed, scale: 115 }, 1);
      const L = { x: 0, y: 0, pw: c.width, ph: c.height, W: c.width, H: c.height };
      for (const it of items) drawSticker(ctx, { ...it, lw: it.lw * 2.2 }, L);
    } else if (p.overlay) {
      drawOverlay(p.overlay, ctx, c.width, c.height, { count: p.count, scale: 100, seed }, null);
    }
  }
}

// ---------------------------------------------------------------- sticker panel
function buildStickerPanel() {
  const cats = $('#stickerCats');
  for (const [id, name] of stickerGroups()) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.setAttribute('aria-pressed', String(id === state.cat));
    b.addEventListener('click', () => {
      state.cat = id;
      $$('#stickerCats .chip').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.id === id)));
      renderStickerGrid();
    });
    cats.append(b);
  }
  renderStickerGrid();
}
function renderStickerGrid() {
  const grid = $('#stickerGrid');
  grid.innerHTML = '';
  if (state.cat === 'mine') { renderMine(grid); return; }
  stickerGroups();
  if (state.cat !== 'all' && !stickerSets.has(state.cat)) state.cat = 'all';
  if (stickerSets.get(state.cat)?.has('__kao')) {
    const pk = PACKS[DOODLE_PRESETS.find((x) => x.id === state.cat).pack];
    const texts = [...new Set([...Object.keys(pk.small || {}), ...Object.keys(pk.medium || {}), ...Object.keys(pk.large || {})])];
    ensureKao();
    texts.forEach((text, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kao-btn'; b.textContent = text; b.setAttribute('aria-label', `顏文字 ${text}`);
      const color = pk.colors[i % pk.colors.length];
      b.style.borderLeft = `6px solid ${color}`;
      b.addEventListener('click', () => addSticker({ kind: 'text', text, style: 'kao', color, size: 0.3 }));
      grid.append(b);
    });
    return;
  }
  const set = state.cat === 'all' ? null : stickerSets.get(state.cat);
  const list = STICKERS.filter((def) => !HIDDEN_CATS.has(def.cat) && !HIDDEN_IDS.has(def.id) && (!set || set.has(def.id)));
  if (!set) { // 全部：照塗鴉框的順序排，其他的放最後
    const rank = new Map();
    let k = 0;
    for (const ids of stickerSets.values()) for (const id of ids) if (!rank.has(id)) rank.set(id, k++);
    list.sort((a, b) => (rank.get(a.id) ?? 1e6) - (rank.get(b.id) ?? 1e6));
  }
  const darkIds = new Set([...(stickerSets.get('neon') || []), ...(stickerSets.get('neonkao') || [])]);
  for (const def of list) {
    const b = document.createElement('button');
    b.type = 'button';
    if (darkIds.has(def.id)) b.className = 'dark'; // 螢光、霓虹的細線放在深色底上才看得到
    b.setAttribute('aria-label', def.name);
    b.title = def.name;
    const c = makeCanvas(112, 112), ctx = c.getContext('2d');
    const [vw, vh] = stickerBox(def), k = 100 / Math.max(vw, vh);
    ctx.translate(56 - (vw * k) / 2, 56 - (vh * k) / 2);
    ctx.scale(k, k);
    drawStickerDef(ctx, def, def.color, k, 0.5);
    b.append(c);
    b.addEventListener('click', () => addSticker({ kind: 'svg', id: def.id, color: def.color }));
    grid.append(b);
  }
}
// 「我的」：這次上傳或剪下的圖（只存在這次打開的頁面，不會存到任何地方）
function renderMine(grid) {
  if (!state.mine.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = '還沒有。按上面的「剪這張照片」或「匯入圖片來剪」，剪好的會出現在這裡（只保留在這次打開的頁面）。';
    grid.append(p);
    return;
  }
  state.mine.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `我的貼圖 ${i + 1}`);
    const c = makeCanvas(112, 112), ctx = c.getContext('2d'), k = 100 / Math.max(m.img.width, m.img.height);
    ctx.drawImage(m.img, 56 - (m.img.width * k) / 2, 56 - (m.img.height * k) / 2, m.img.width * k, m.img.height * k);
    b.append(c);
    b.addEventListener('click', () => addSticker({ kind: 'img', img: m.img, size: m.size || 0.32, ...(m.cut ? { cut: m.cut } : {}) }));
    grid.append(b);
  });
}
function addMine(img, size, cutInfo = null) {
  state.mine.unshift({ img, size, cut: cutInfo });
  if (state.mine.length > 12) state.mine.length = 12;
  if (state.cat === 'mine') renderStickerGrid();
  renderCutHistory();
}
$('#glow').addEventListener('change', (e) => { state.glow = e.target.checked; requestRender(); savePrefs(); });
$('#btnClearStickers').addEventListener('click', () => {
  if (!state.stickers.length) { toast('照片上還沒有貼圖'); return; }
  state.stickers = []; select(null);
  toast('已清除所有貼圖', { label: '復原', run: undo });
});
const stickerInput = $('#stickerInput');
$('#btnUploadSticker').addEventListener('click', () => {
  if (!hasContent()) { toast('先選照片，再來剪貼'); return; }
  stickerInput.click();
});
stickerInput.addEventListener('change', async () => {
  const f = stickerInput.files[0];
  stickerInput.value = '';
  if (!f) return;
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = makeCanvas(img.naturalWidth, img.naturalHeight);
    c.getContext('2d').drawImage(img, 0, 0);
    const up = downscale(c, CUT_SRC_MAX);
    if (hasTransparency(up)) { addMine(up, 0.32); addSticker({ kind: 'img', img: up, size: 0.32 }); }
    else openCut({ img: up });
  } catch {
    toast('這個貼圖檔打不開，請用 PNG');
  } finally {
    URL.revokeObjectURL(url);
  }
});

// ---------------------------------------------------------------- 剪下：剪紙台
// 一指沿著主體畫一圈 → 自動平滑、白紙邊、剪刀折線；兩指只放大檢視（不改照片取景）
// 第十三版：剪下的貼圖記住原圖和剪法（cut: { src, ctrl, shape, mode, margin, seed, box }），之後可以「再剪」
const CUT_SRC_MAX = 2048; // 原圖長邊上限；複製出來的貼圖共用同一份
const cut = { src: null, cell: -1, replaceUid: null, recut: false, ctrl: [], shape: null, closed: false, hist: [], mode: 'draw', dragPt: -1, drawing: null, view: { k: 1, x: 0, y: 0 }, margin: 'thin', seed: 1, pts: new Map(), pinch: null };
function cutSourceImage() {
  // 剪的是「已經套好色調」的照片，貼上去才和畫面一致；不含塗鴉框的小圖案（剪主角才不會一起剪進去）
  if (cut.src) return cut.src;
  if (state.mode === 'four') {
    const ph = state.four.photos[cut.cell];
    if (!ph) return null;
    const src = ph.full || ph.preview;
    const L = fourLayout(state.four.layout), c = L.cells[cut.cell], k = Math.min(CUT_SRC_MAX, Math.max(src.width, src.height)) / Math.max(c.w, c.h), f = cellFilm(ph);
    const w = Math.round(c.w * k), h = Math.round(c.h * k);
    return applyFx(developBase(src, xfCrop(src.width, src.height, L.aspect, ph.t), w, h, { preset: f.preset, adj: f.adj, lutN: 33 }), { adj: f.adj, date: null }, null, true);
  }
  const src = state.full || state.preview;
  const crop = xfCrop(src.width, src.height, cropAspect(state.frame.id, src.width, src.height, state.frame.ratio), state.frame.crop);
  const z = state.frame.crop.zoom || 1, k = Math.min(1, CUT_SRC_MAX / Math.max(crop.w * z, crop.h * z));
  const w = Math.max(1, Math.round(crop.w * z * k)), h = Math.max(1, Math.round(crop.h * z * k));
  return applyFx(developBase(src, crop, w, h, { preset: state.preset, adj: state.adj, lutN: 33 }), { adj: state.adj, date: null }, null, true);
}
// 形狀框：短邊 70%，放在正中央
function defaultCutShape(type = 'circle', prev = null) {
  const d = CUT_SHAPES.find((s) => s.id === type) || CUT_SHAPES[2];
  const k = prev ? Math.max(prev.w, prev.h) / Math.max(...d.box) : 1;
  return { type: d.id, cx: prev?.cx ?? 0.5, cy: prev?.cy ?? 0.5, w: d.box[0] * k, h: d.box[1] * k, rot: prev?.rot || 0 };
}
// 再剪：打開剪下視窗並載入原本的點／形狀；舊的剪貼（沒有原圖）用貼圖本身當原圖
let oldCutHinted = false;
function recutSticker(st) {
  if (st.kind === 'paper') {
    const c = st.cut || {};
    openCut({ paper: { color: st.color, material: st.material, edge: st.edge }, recut: { src: paperSheet(st.color, st.material), ctrl: c.ctrl || [], shape: c.shape || null, mode: c.shape ? 'shape' : 'points', margin: 'none', seed: c.seed || 1 }, replaceUid: st.uid });
    return;
  }
  if (st.kind !== 'img') return;
  if (st.cut?.src) {
    openCut({ recut: st.cut, replaceUid: st.uid });
  } else {
    openCut({ recut: { src: st.img, ctrl: [], shape: null, mode: 'draw', margin: 'none', seed: 1 + Math.floor(Math.random() * 9999) }, replaceUid: st.uid, legacy: true });
    if (!oldCutHinted) { oldCutHinted = true; setTimeout(() => toast('這張是以前剪的，只能再剪小一點', { ms: 4000 }), 300); }
  }
}
function openCut(opt = {}) {
  const rc = opt.recut || null;
  if (!opt.img && !rc && !hasContent()) { toast('先選照片'); return; }
  cut.recut = !!rc;
  cut.paper = opt.paper || null; // 色紙：剪的是一整張色紙，剪好變成向量的色紙貼圖
  if (cut.paper && !rc) opt.img = paperSheet(cut.paper.color, cut.paper.material);
  cut.src = opt.img || rc?.src || null;
  cut.replaceUid = opt.replaceUid ?? null;
  cut.cell = state.mode === 'four' ? (state.four.photos[state.cropCell] ? state.cropCell : state.four.photos.findIndex(Boolean)) : -1;
  cut.ctrl = rc?.ctrl ? rc.ctrl.map((p) => p.slice()) : [];
  cut.shape = rc?.shape ? { ...rc.shape } : null;
  cut.closed = cut.ctrl.length >= 3; cut.hist = []; cut.shapeTipped = false; cut.mask = null;
  cut.view = { k: 1, x: 0, y: 0 };
  cut.mode = rc ? (rc.shape ? 'shape' : rc.mode === 'points' ? 'points' : cut.ctrl.length ? 'points' : 'draw') : (opt.mode || 'draw');
  cut.margin = rc?.margin || state.frame.cut?.margin || 'thin';
  cut.seed = rc?.seed || 1 + Math.floor(Math.random() * 9999);
  cut.image = cutSourceImage();
  if (cut.mode === 'shape' && !cut.shape) cut.shape = defaultCutShape(opt.shapeType || 'circle');
  if (cut.paper) { cut.margin = 'none'; if (!rc) { cut.mode = 'shape'; cut.shape = defaultCutShape(opt.shapeType || 'heart'); } }
  $('[data-cutmode="auto"]').hidden = !!cut.paper;
  $('#cutMargins').closest('.sub').hidden = !!cut.paper;
  $('#cutNote').hidden = !rc || !!opt.legacy || !!cut.paper;
  $('#cutTitle').textContent = rc ? '再剪' : '剪下';
  $('#btnCutSticker').textContent = rc ? '改好了' : '做成貼圖';
  const cells = $('#cutCells');
  cells.hidden = !(state.mode === 'four' && !cut.src);
  if (!cells.hidden) {
    cells.innerHTML = '';
    state.four.photos.forEach((ph, i) => {
      if (!ph) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = `第 ${i + 1} 格`;
      b.setAttribute('aria-pressed', String(i === cut.cell));
      b.addEventListener('click', () => { cut.cell = i; cut.ctrl = []; cut.closed = false; cut.hist = []; cut.image = cutSourceImage(); openCutSync(); $$('#cutCells .chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
      cells.append(b);
    });
  }
  const pasteOk = state.mode === 'single' && !cut.src;
  $('#btnCutPaste').hidden = !pasteOk;
  $('#btnCutWhole').hidden = !cut.src || cut.recut;
  $('#btnCutSticker').className = pasteOk ? 'ghost-btn' : 'primary-btn';
  $('#cutTip').textContent = finePointer() ? '沿著要留的地方拖曳畫一圈・滾輪放大檢視' : '用手指沿著要留的地方畫一圈・兩指放大檢視';
  $('#cutDialog').showModal();
  requestAnimationFrame(() => { fitCutCanvas(); openCutSync(); });
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));
function pushCutHist() { cut.hist.push({ ctrl: cut.ctrl.map((p) => p.slice()), closed: cut.closed, shape: cut.shape && { ...cut.shape }, mode: cut.mode, mask: cut.mask }); if (cut.hist.length > 40) cut.hist.shift(); }
function popCutHist() {
  const h = cut.hist.pop();
  if (!h) return;
  Object.assign(cut, { ctrl: h.ctrl, closed: h.closed, shape: h.shape, mode: h.mode, mask: h.mask });
}
function openCutSync() {
  const shapeMode = cut.mode === 'shape';
  const has = shapeMode ? !!cut.shape : cut.closed && cut.ctrl.length >= 3;
  $('#cutShapeRow').hidden = !shapeMode;
  $('#cutAutoRow').hidden = cut.mode !== 'auto';
  $('#btnShapeToPts').hidden = !shapeMode;
  $('#cutStage').dataset.mode = cut.mode;
  $$('#cutShapes button').forEach((b) => b.setAttribute('aria-checked', String(shapeMode && b.dataset.id === cut.shape?.type)));
  $('#btnCutPaste').disabled = !has;
  $('#btnCutSticker').disabled = !has;
  $('#btnCutUndo').disabled = !cut.hist.length;
  $('#btnCutClose').hidden = !(cut.mode === 'points' && !cut.closed && cut.ctrl.length >= 3);
  $$('[data-cutmode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.cutmode === cut.mode)));
  $('#cutTip').hidden = cut.autoBusy ? false : shapeMode ? !!cut.shapeTipped : cut.ctrl.length > 0;
  $('#cutTip').textContent = cut.autoBusy ? '找主角中…' : cut.mode === 'auto' ? '點背景去掉一塊・拖白色的點修形狀'
    : shapeMode ? '拖形狀移動・拖角放大縮小・拖邊拉長・上面的圓鈕轉動'
    : cut.mode === 'points' ? '沿著主角一點一點點下去，點回第一個點就連成形狀'
      : (finePointer() ? '沿著要留的地方拖曳畫一圈・滾輪放大檢視' : '用手指沿著要留的地方畫一圈・兩指放大檢視');
  $$('#cutMargins .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === cut.margin)));
  drawCut();
}
// 自動找主角（全部在裝置上算）；找不到就改成手繪
let autoJob = 0;
async function runAutoCut() {
  const job = ++autoJob, img = cut.image;
  if (!img) return;
  cut.autoBusy = true; cut.ctrl = []; cut.closed = false; openCutSync();
  const t0 = performance.now();
  let res;
  try { res = await autoMask(img); } catch (err) { console.error(err); res = { fail: 'error' }; }
  if (job !== autoJob || cut.image !== img || cut.mode !== 'auto') return;
  cut.autoBusy = false;
  cut.lastAutoMs = Math.round(performance.now() - t0);
  $('#cutStage').dataset.auto = JSON.stringify({ ms: cut.lastAutoMs, fail: res.fail || '', ...(res.stats || {}) }); // 給 QA 看的數字
  const loop = !res.fail && maskOutline(res.mask, res.w, res.h), sm = loop && smoothLoop(loop);
  if (!sm) {
    cut.mode = 'draw'; cut.auto = null; cut.mask = null;
    toast('背景太花，自動找不到；請沿著主角畫一圈', { ms: 4500 });
    openCutSync();
    $('#cutTip').hidden = false; $('#cutTip').textContent = '背景太花，自動找不到；請沿著主角畫一圈';
    return;
  }
  cut.auto = res; cut.mask = res.mask;
  cut.ctrl = toCtrl(sm, 18); cut.closed = true;
  openCutSync();
  toast('自動圈好了；不準就拖白點修，或點背景去掉一塊', { ms: 4000 });
}
function applyWand(p) {
  if (!cut.auto) return;
  const m = wandRemove(cut.auto, cut.mask, p.x, p.y, +$('#wandTol').value);
  const loop = m && maskOutline(m, cut.auto.w, cut.auto.h), sm = loop && smoothLoop(loop);
  if (!sm) { toast('這裡去掉就沒有主角了；調低「相近程度」再試試'); return; }
  pushCutHist();
  cut.mask = m; cut.ctrl = toCtrl(sm, 18); cut.closed = true;
  openCutSync();
}
function setCutMode(m) {
  if (cut.mode === m) return;
  const had = (cut.closed && cut.ctrl.length >= 3) || (cut.mode === 'shape' && cut.shape);
  pushCutHist();
  if (had) toast(`換成「${{ auto: '自動', draw: '手繪', points: '點點', shape: '形狀' }[m]}」了`, { label: '復原', run: () => { popCutHist(); openCutSync(); } });
  if (m !== 'shape' && cut.mode !== 'shape' && cut.ctrl.length) { cut.ctrl = []; cut.closed = false; }
  if (m === 'shape') { cut.ctrl = []; cut.closed = false; if (!cut.shape) cut.shape = defaultCutShape('circle'); }
  cut.mode = m;
  if (m === 'auto' && typeof runAutoCut === 'function') runAutoCut();
  openCutSync();
}
function fitCutCanvas() {
  const c = $('#cutCanvas'), st = $('#cutStage'), dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(st.clientWidth * dpr); c.height = Math.round(st.clientHeight * dpr);
  c.style.width = st.clientWidth + 'px'; c.style.height = st.clientHeight + 'px';
}
// 照片在剪紙台畫布上的位置（含放大檢視）
function cutRect() {
  const c = $('#cutCanvas'), img = cut.image, pad = 18 * Math.min(2, window.devicePixelRatio || 1);
  const k0 = Math.min((c.width - pad * 2) / img.width, (c.height - pad * 2) / img.height), k = k0 * cut.view.k;
  const w = img.width * k, h = img.height * k;
  return { x: (c.width - w) / 2 + cut.view.x, y: (c.height - h) / 2 + cut.view.y, w, h };
}
const curCut = () => {
  if (cut.mode === 'shape') return cut.shape && cut.image ? { pts: shapePts(cut.shape, cut.image.width, cut.image.height), margin: cut.margin, seed: cut.seed } : null;
  return cut.closed && cut.ctrl.length >= 3 ? { pts: splineLoop(cut.ctrl), margin: cut.margin, seed: cut.seed } : null;
};
// 形狀框在剪紙台畫布上的位置：中心、半寬半高、角度、把手
function shapeFrame() {
  const R = cutRect(), sh = cut.shape, S = Math.min(cut.image.width, cut.image.height) * (R.w / cut.image.width);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return { cx: R.x + sh.cx * R.w, cy: R.y + sh.cy * R.h, hw: (sh.w * S) / 2, hh: (sh.h * S) / 2, rot: sh.rot || 0, S, R, knob: 30 * dpr, hit: 22 * dpr };
}
function shapeLocal(f, px, py) {
  const dx = px - f.cx, dy = py - f.cy, c = Math.cos(-f.rot), s = Math.sin(-f.rot);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}
function shapeHandle(p) {
  if (!cut.shape) return null;
  const f = shapeFrame(), l = shapeLocal(f, p.px, p.py), near = (x, y) => Math.hypot(l.x - x, l.y - y) < f.hit;
  if (near(0, -f.hh - f.knob)) return 'rot';
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) if (near(sx * f.hw, sy * f.hh)) return 'corner';
  if (near(f.hw, 0) || near(-f.hw, 0)) return 'ex';
  if (near(0, f.hh) || near(0, -f.hh)) return 'ey';
  if (Math.abs(l.x) <= f.hw && Math.abs(l.y) <= f.hh) return 'move';
  return null;
}
function drawShapeFrame(ctx) {
  const f = shapeFrame(), dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.save();
  ctx.translate(f.cx, f.cy); ctx.rotate(f.rot);
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([6 * dpr, 5 * dpr]);
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 3;
  ctx.strokeRect(-f.hw, -f.hh, f.hw * 2, f.hh * 2);
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(0, -f.hh); ctx.lineTo(0, -f.hh - f.knob); ctx.stroke();
  const dot = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.4 * dpr; ctx.strokeStyle = '#655047'; ctx.stroke(); };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) dot(sx * f.hw, sy * f.hh, 7 * dpr, '#fffdf6');
  for (const [x, y] of [[f.hw, 0], [-f.hw, 0], [0, f.hh], [0, -f.hh]]) dot(x, y, 5 * dpr, '#fffdf6');
  dot(0, -f.hh - f.knob, 9 * dpr, '#e9d79a');
  ctx.restore();
}
function drawCut() {
  const c = $('#cutCanvas'), ctx = c.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  if (!cut.image) return;
  const R = cutRect();
  ctx.drawImage(cut.image, R.x, R.y, R.w, R.h);
  const cc = curCut();
  if (cc) { ctx.save(); ctx.translate(R.x, R.y); drawCutPreview(ctx, R.w, R.h, cc); ctx.restore(); }
  if (cut.mode === 'shape' && cut.shape) { drawShapeFrame(ctx); return; }
  // 控制點：可以拖來修（形狀還沒連起來時，顯示點和連線）
  if (cut.ctrl.length) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.save();
    if (!cut.closed) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * dpr; ctx.setLineDash([7, 5]);
      ctx.beginPath();
      cut.ctrl.forEach(([x, y], i) => { const X = R.x + x * R.w, Y = R.y + y * R.h; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    cut.ctrl.forEach(([x, y], i) => {
      const X = R.x + x * R.w, Y = R.y + y * R.h, r = (i === 0 && !cut.closed ? 9 : 6.5) * dpr;
      ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2);
      ctx.fillStyle = i === cut.dragPt ? '#cb8875' : '#fffdf6';
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 4;
      ctx.fill();
      ctx.shadowBlur = 0; ctx.lineWidth = 1.6 * dpr; ctx.strokeStyle = '#655047'; ctx.stroke();
    });
    ctx.restore();
  }
  if (cut.drawing && cut.drawing.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3 * Math.min(2, window.devicePixelRatio || 1);
    ctx.setLineDash([8, 6]);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 4;
    ctx.beginPath();
    cut.drawing.forEach(([x, y], i) => { const X = R.x + x * R.w, Y = R.y + y * R.h; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.stroke();
    ctx.restore();
  }
}
function cutPoint(e) {
  const c = $('#cutCanvas'), r = c.getBoundingClientRect(), R = cutRect();
  const px = ((e.clientX - r.left) * c.width) / r.width, py = ((e.clientY - r.top) * c.height) / r.height;
  return { px, py, x: (px - R.x) / R.w, y: (py - R.y) / R.h };
}
function buildCutUI() {
  for (const [id, name] of MARGINS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.addEventListener('click', () => { cut.margin = id; openCutSync(); });
    $('#cutMargins').append(b);
  }
  const c = $('#cutCanvas');
  c.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { c.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const p = cutPoint(e);
    cut.pts.set(e.pointerId, p);
    if (cut.pts.size === 2) {
      cut.drawing = null; cut.dragPt = -1;
      const [a, b] = [...cut.pts.values()];
      cut.pinch = { d0: Math.hypot(a.px - b.px, a.py - b.py) || 1, k0: cut.view.k, x0: cut.view.x, y0: cut.view.y, m0: { x: (a.px + b.px) / 2, y: (a.py + b.py) / 2 } };
      if (cut.mode === 'shape' && cut.shape) { pushCutHist(); cut.shapeDrag = null; cut.pinch.shape = { ...cut.shape }; cut.pinch.a0 = Math.atan2(b.py - a.py, b.px - a.px); }
    } else if (cut.pts.size === 1 && cut.mode === 'shape' && cut.shape) {
      // 形狀框：拖內部移動、拖角等比縮放、拖邊中點單向拉伸、上方圓鈕旋轉
      const h = shapeHandle(p);
      if (h) {
        pushCutHist();
        const f = shapeFrame();
        cut.shapeDrag = { h, p0: p, s0: { ...cut.shape }, d0: Math.hypot(p.px - f.cx, p.py - f.cy) || 1, a0: Math.atan2(p.py - f.cy, p.px - f.cx) };
        cut.shapeTipped = true; $('#cutTip').hidden = true;
      }
    } else if (cut.pts.size === 1) {
      const R = cutRect(), hitR = 22 * Math.min(2, window.devicePixelRatio || 1);
      const near = cut.ctrl.findIndex(([x, y]) => Math.hypot(R.x + x * R.w - p.px, R.y + y * R.h - p.py) < hitR);
      if (cut.mode === 'points' && !cut.closed && near === 0 && cut.ctrl.length >= 3) { pushCutHist(); cut.closed = true; openCutSync(); return; }
      if (near >= 0) { pushCutHist(); cut.dragPt = near; }
      else if (cut.mode === 'auto') { if (!cut.autoBusy && p.x >= 0 && p.y >= 0 && p.x <= 1 && p.y <= 1) applyWand(p); return; }
      else if (cut.mode === 'points') { if (!cut.closed) { pushCutHist(); cut.ctrl.push([clamp01(p.x), clamp01(p.y)]); openCutSync(); } }
      else cut.drawing = [[p.x, p.y]];
    }
    drawCut();
  });
  c.addEventListener('pointermove', (e) => {
    if (!cut.pts.has(e.pointerId)) return;
    const p = cutPoint(e);
    cut.pts.set(e.pointerId, p);
    if (cut.pinch?.shape && cut.pts.size >= 2) {
      const [a, b] = [...cut.pts.values()], k = Math.hypot(a.px - b.px, a.py - b.py) / cut.pinch.d0, s0 = cut.pinch.shape;
      cut.shape = { ...s0, w: Math.max(0.05, s0.w * k), h: Math.max(0.05, s0.h * k), rot: s0.rot + Math.atan2(b.py - a.py, b.px - a.px) - cut.pinch.a0 };
    } else if (cut.shapeDrag) {
      const g = cut.shapeDrag, f = shapeFrame(), s0 = g.s0;
      if (g.h === 'move') cut.shape = { ...s0, cx: clamp01(s0.cx + (p.px - g.p0.px) / f.R.w), cy: clamp01(s0.cy + (p.py - g.p0.py) / f.R.h) };
      else if (g.h === 'corner') { const k = Math.hypot(p.px - f.cx, p.py - f.cy) / g.d0; cut.shape = { ...s0, w: Math.max(0.05, s0.w * k), h: Math.max(0.05, s0.h * k) }; }
      else if (g.h === 'ex' || g.h === 'ey') { const l = shapeLocal(f, p.px, p.py), v = Math.max(0.05, (2 * Math.abs(g.h === 'ex' ? l.x : l.y)) / f.S); cut.shape = { ...s0, [g.h === 'ex' ? 'w' : 'h']: v }; }
      else if (g.h === 'rot') { let r = s0.rot + Math.atan2(p.py - f.cy, p.px - f.cx) - g.a0; const q = Math.PI / 2, n = Math.round(r / q); if (Math.abs(r - n * q) < 0.06) r = n * q; cut.shape = { ...s0, rot: r }; }
    } else if (cut.pinch && cut.pts.size >= 2) {
      const [a, b] = [...cut.pts.values()], m = { x: (a.px + b.px) / 2, y: (a.py + b.py) / 2 };
      cut.view.k = Math.min(5, Math.max(1, (cut.pinch.k0 * Math.hypot(a.px - b.px, a.py - b.py)) / cut.pinch.d0));
      cut.view.x = cut.pinch.x0 + m.x - cut.pinch.m0.x;
      cut.view.y = cut.pinch.y0 + m.y - cut.pinch.m0.y;
    } else if (cut.dragPt >= 0) cut.ctrl[cut.dragPt] = [clamp01(p.x), clamp01(p.y)];
    else if (cut.drawing) cut.drawing.push([p.x, p.y]);
    drawCut();
  });
  const end = (e) => {
    cut.pts.delete(e.pointerId);
    if (cut.pts.size) return;
    if (cut.pinch) { cut.pinch = null; drawCut(); return; }
    if (cut.shapeDrag) { cut.shapeDrag = null; openCutSync(); return; }
    if (cut.dragPt >= 0) { cut.dragPt = -1; openCutSync(); return; }
    const raw = cut.drawing;
    cut.drawing = null;
    if (!raw) return;
    const clamped = raw.map(([x, y]) => [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]);
    // 容錯：沒有畫回起點也會自動連起來；太小才請使用者重畫
    const loop = smoothLoop(clamped);
    if (!loop || Math.abs(polyArea(loop)) < 0.004) { toast('再畫大一點，繞著主角畫一圈'); drawCut(); return; }
    pushCutHist();
    cut.ctrl = toCtrl(loop, 18); cut.closed = true;
    toast('可以拖白色的點來修形狀', { ms: 2600 });
    openCutSync();
  };
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    cut.view.k = Math.min(5, Math.max(1, cut.view.k * Math.exp(-e.deltaY * 0.0015)));
    if (cut.view.k === 1) { cut.view.x = 0; cut.view.y = 0; }
    drawCut();
  }, { passive: false });
  $('#btnCutUndo').addEventListener('click', () => { popCutHist(); openCutSync(); });
  $('#btnCutRedo').addEventListener('click', () => {
    pushCutHist(); cut.ctrl = []; cut.closed = false; cut.view = { k: 1, x: 0, y: 0 };
    if (cut.mode === 'shape') cut.shape = defaultCutShape(cut.shape?.type);
    if (cut.mode === 'auto') { runAutoCut(); return; }
    openCutSync();
  });
  $('#wandTol').addEventListener('input', (e) => { e.target.parentElement.querySelector('output').textContent = e.target.value; });
  $$('[data-cutmode]').forEach((b) => b.addEventListener('click', () => setCutMode(b.dataset.cutmode)));
  // 形狀：12 種（線稿圖示＋名稱）
  for (const s of CUT_SHAPES) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = s.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', s.name);
    const c = makeCanvas(56, 56);
    drawShapeIcon(c.getContext('2d'), s.id, 28, 28, 44, { stroke: '#5a4840', lw: 2.2 });
    const n = document.createElement('span'); n.textContent = s.name;
    b.append(c, n);
    b.addEventListener('click', () => { pushCutHist(); cut.shape = defaultCutShape(s.id, cut.shape); openCutSync(); });
    $('#cutShapes').append(b);
  }
  // 改成點點修：形狀 → 24 個可以拖的點（單向；「上一步」可以退回形狀）
  $('#btnShapeToPts').addEventListener('click', () => {
    if (!cut.shape) return;
    pushCutHist();
    cut.ctrl = shapeToCtrl(cut.shape, cut.image.width, cut.image.height, 24); cut.closed = true; cut.mode = 'points';
    toast('可以拖白色的點來修形狀', { ms: 2600 });
    openCutSync();
  });
  $('#btnCutClose').addEventListener('click', () => { if (cut.ctrl.length >= 3) { pushCutHist(); cut.closed = true; openCutSync(); } });
  $('#btnCutWhole').addEventListener('click', () => {
    const img = cut.src;
    $('#cutDialog').close();
    if (!img) return;
    addMine(img, 0.32);
    addSticker({ kind: 'img', img, size: 0.32 });
  });
  $('#btnCutCancel').addEventListener('click', () => $('#cutDialog').close());
  $('#btnCutPaste').addEventListener('click', () => {
    const cc = curCut();
    if (!cc) return;
    commitHistory();
    const was = state.frame.id;
    state.frame.cut = cc;
    $('#cutDialog').close();
    if (was !== 'paper') { selectFrame('paper', true); state.frame.cut = cc; toast('已換成「手帳紙」相框', { label: '復原', run: undo }); }
    syncCutUI(); syncPaperUI(); requestRender(); savePrefs();
  });
  $('#btnCutSticker').addEventListener('click', () => {
    const cc = curCut();
    if (!cc) return;
    commitHistory();
    if (cut.paper) { finishPaperCut(); return; }
    const img = makeCutSticker(cut.image, cc);
    const info = { src: cut.image, ctrl: cut.shape && cut.mode === 'shape' ? null : cut.ctrl.map((p) => p.slice()), shape: cut.mode === 'shape' && cut.shape ? { ...cut.shape } : null, mode: cut.mode, margin: cut.margin, seed: cut.seed, box: img.cutBox || 1 };
    $('#cutDialog').close();
    const old = cut.replaceUid != null ? state.stickers.find((s) => s.uid === cut.replaceUid) : null;
    if (old && cut.recut) {
      // 再剪：位置、旋轉、翻轉不變；大小跟著新外框（內容的比例不變）
      const oldBox = old.cut?.box || 1;
      old.img = img; old.cut = info; old.size = clampSize(old.size * (info.box / oldBox));
      addMine(img, old.size, info);
      select(old.uid); requestRender(); commitHistory();
      toast('已重剪', { label: '復原', run: undo });
      return;
    }
    if (cut.replaceUid != null) state.stickers = state.stickers.filter((s) => s.uid !== cut.replaceUid);
    if (cut.src) state.mine = state.mine.filter((m) => m.img !== cut.src); // 剪好的取代方形原圖
    addMine(img, 0.4, info);
    addSticker({ kind: 'img', img, size: 0.4, cut: info });
    toast('剪好了；「貼圖 → 我的」裡也找得到');
  });
  window.addEventListener('resize', () => { if ($('#cutDialog').open) { fitCutCanvas(); drawCut(); } });
  // 下方區高度會變（形狀那一排）：剪的區域跟著重新算
  new ResizeObserver(() => { if ($('#cutDialog').open) { fitCutCanvas(); drawCut(); } }).observe($('#cutStage'));
  // 裁切面板：取景／剪下形狀
  $('#btnCutStart').addEventListener('click', () => openCut());
  $('#btnCutCell').addEventListener('click', () => openCut());
  $('#btnCutClear').addEventListener('click', () => { commitHistory(); state.frame.cut = null; syncCutUI(); requestRender(); toast('已恢復方形照片', { label: '復原', run: undo }); });
}
function syncCutUI() {
  $('#btnCutClear').hidden = !(state.mode === 'single' && state.frame.cut);
  renderCutHistory();
}
// 剪過的紀錄（這次打開的頁面裡剪下或匯入的圖），點一下再貼一次
function renderCutHistory() {
  const box = $('#cutHistory');
  if (!box) return;
  box.innerHTML = '';
  renderMine(box);
}

// ---------------------------------------------------------------- 文具：紙膠帶
// 流程：① 先選貼法與形狀 → ② 選花紋 → ③ 選配色（每種花紋有幾組搭好的顏色）→ 材質 → 按「貼上」。
// 照片上選著一條膠帶時，改的就是那一條（不會多貼一條）。
// 縮圖第一次畫比較慢（擬真皺褶），所以排隊慢慢畫、畫好的留著。
// 第十二版：只畫看得到的（lazyPaint），手機高解析度螢幕用 devicePixelRatio 倍的畫布（CSS 大小不變）
const tapeThumbs = new Map();
// 畫布像素＝實際顯示大小（約 100px 寬，預覽約 190px）× devicePixelRatio，不多畫（多畫在 iPhone 上很慢）
function tapeThumb(key, w, h, opts, urgent = false, onDone = null) {
  const dpr = (Math.min(3, Math.max(1, window.devicePixelRatio || 1)) * (urgent ? 190 : 100)) / w;
  let c = tapeThumbs.get(key);
  if (c) { if (onDone) { if (c._done) onDone(c); else c._after = onDone; } return c; }
  c = makeCanvas(Math.round(w * dpr), Math.round(h * dpr));
  tapeThumbs.set(key, c);
  if (tapeThumbs.size > 160) { const k0 = tapeThumbs.keys().next().value, old = tapeThumbs.get(k0); tapeThumbs.delete(k0); if (old && !old.isConnected) old.width = 0; }
  c._after = onDone;
  lazyPaint(c, () => {
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.scale(dpr, dpr);
    const a = tapeAspect(opts.shape) * (opts.aspect || 1), tw = Math.min(w * 0.86, (h * 0.8) / a);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.05);
    drawTape(ctx, tw, tw * a, { ...opts, baseH: (tw * a) / (opts.aspect || 1) });
    c._done = true;
    if (c._after) { const f = c._after; c._after = null; f(c); }
  }, urgent);
  return c;
}
// ③ 配色＝這個材質搭好的顏色（燈芯絨、泡泡紗、粗麻布…，排前面）＋這個花紋搭好的顏色
function tapeWays(pid = state.tapePattern, mat = state.tapeMat) { return [...(TAPE_MATERIAL_COLORWAYS?.[mat] || []), ...tapeOf(pid).colorways]; }
// k = -1：「＋自己配」的顏色
const tapeWayOf = (pid, k, mat = state.tapeMat) => { if (k === -1) return state.tapeCustom; const ways = tapeWays(pid, mat); return ways[Math.min(k, ways.length - 1)] || ways[0]; };
let tapeWayManual = false; // 使用者自己點過配色：換材質時不要改掉
// 換材質：有自己配色的材質→跳到它的第一組（除非自己選過配色）；其他時候盡量留著同一組顏色
function setTapeMat(id) {
  const cur = tapeWayOf(state.tapePattern, state.tapeWay), had = state.tapeMat;
  state.tapeMat = id;
  if (id === had) return;
  const ways = tapeWays(), same = ways.findIndex((w) => w[0] === cur[0] && (w[1] || w[0]) === (cur[1] || cur[0]));
  if (state.tapeWay === -1) return; // 自己配的顏色留著
  if (TAPE_MATERIAL_COLORWAYS?.[id] && !tapeWayManual) state.tapeWay = 0;
  else state.tapeWay = Math.max(0, same);
}
function tapeOpts(shape = state.tapeShape, pid = state.tapePattern, way = state.tapeWay, mat = state.tapeMat) {
  const cw = tapeWayOf(pid, way, mat);
  return { shape, pattern: pid, color: cw[0], color2: cw[1] || cw[0], material: mat, seed: 5, aspect: state.tapeAspect, patScale: state.tapePatScale };
}
// 膠帶寬度、花紋大小（素色沒有花紋 → 停用）
const tapeWidthWord = (v) => (v <= 80 ? '細' : v >= 130 ? '寬' : '標準');
const tapePatWord = (v) => (v <= 80 ? '小' : v >= 130 ? '大' : '標準');
function syncTapeSliders() {
  const w = $('#tapeWidth'), ps = $('#tapePatScale');
  if (!w) return;
  w.value = Math.round(state.tapeAspect * 100); w.parentElement.querySelector('output').textContent = tapeWidthWord(+w.value);
  ps.value = Math.round(state.tapePatScale * 100); ps.parentElement.querySelector('output').textContent = tapePatWord(+ps.value);
  const plain = tapeOf(state.tapePattern).group === 'plain' || tapeOf(state.tapePattern).kind === 'plain';
  ps.disabled = plain; ps.closest('.slider').classList.toggle('off', plain);
}
$('#tapeWidth')?.addEventListener('input', (e) => { state.tapeAspect = +e.target.value / 100; syncTapeSliders(); applyTapeToSelected(); savePrefs(); });
$('#tapePatScale')?.addEventListener('input', (e) => { state.tapePatScale = +e.target.value / 100; syncTapeSliders(); applyTapeToSelected(); savePrefs(); });
$('#tapeWidth')?.addEventListener('change', () => buildTapeUI());
$('#tapePatScale')?.addEventListener('change', () => buildTapeUI());
// 修改模式：在照片上點了某一條膠帶 → 面板改的是那一條；剛貼上去的不算（避免想貼第二條時改到第一條）
let tapeEditUid = null, addingTape = false;
function tapeEditing() {
  const st = selectedSticker();
  return st?.kind === 'tape' && st.uid === tapeEditUid ? st : null;
}
function applyTapeToSelected() {
  const st = tapeEditing();
  if (!st) return;
  const o = tapeOpts();
  Object.assign(st, { shape: o.shape, id: o.pattern, color: o.color, color2: o.color2, material: o.material, aspect: o.aspect, patScale: o.patScale });
  updateStickerBar();
  requestRender();
}
// 點到一條膠帶時，面板也顯示它的設定
function syncTapeFromSticker(st) {
  if (st?.kind !== 'tape') return;
  const p = tapeOf(st.id);
  state.tapeShape = st.shape || 'strip';
  state.tapePattern = p.id;
  state.tapeAspect = st.aspect ?? 1; state.tapePatScale = st.patScale ?? 1;
  if (st.material) state.tapeMat = st.material;
  const ways = tapeWays(p.id, state.tapeMat);
  let k = ways.findIndex((w) => w[0] === st.color && (w[1] || w[0]) === (st.color2 || st.color));
  if (k < 0) k = ways.findIndex((w) => w[0] === st.color);
  if (k < 0) { state.tapeCustom = [st.color, st.color2 || st.color]; k = -1; } // 自己配的
  state.tapeWay = k;
}
function catChips(box, groups, cur, onPick) {
  box.innerHTML = '';
  box.hidden = groups.length < 2;
  for (const [id, name] of groups) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = name; b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(id === cur));
    b.addEventListener('click', () => onPick(id));
    box.append(b);
  }
}
function tapeBtn(label, canvas, checked, onClick, extraClass = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = extraClass;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(checked));
  b.setAttribute('aria-label', label);
  b.title = label;
  const n = document.createElement('span'); n.textContent = label;
  if (canvas) b.append(canvas);
  b.append(n);
  b.addEventListener('click', onClick);
  return b;
}
function buildTapeUI() {
  if (!$('#tapeShapes')) return;
  const sel = tapeEditing();
  if (sel) syncTapeFromSticker(sel);
  const pick = (fn) => () => { fn(); applyTapeToSelected(); buildTapeUI(); savePrefs(); };
  // ① 形狀：分類（長條／造型）＋一排；縮圖只畫目前分類（用目前選的花紋和顏色畫）
  const groupOf = (list, id) => list.find((x) => x.id === id)?.group;
  const shapeGroups = TAPE_SHAPE_GROUPS || [['strip', '長條']];
  if (!state.tapeShapeCat || !shapeGroups.some(([g]) => g === state.tapeShapeCat)) state.tapeShapeCat = groupOf(TAPE_SHAPES, state.tapeShape) || shapeGroups[0][0];
  catChips($('#tapeShapeCats'), shapeGroups, state.tapeShapeCat, (g) => { state.tapeShapeCat = g; buildTapeUI(); });
  const shapes = $('#tapeShapes');
  shapes.innerHTML = '';
  for (const sh of TAPE_SHAPES.filter((x) => (x.group || 'strip') === state.tapeShapeCat)) {
    const o = tapeOpts(sh.id);
    const c = tapeThumb(['s', sh.id, o.pattern, o.color, o.color2, o.material].join('|'), 200, 96, o);
    shapes.append(tapeBtn(sh.name, c, sh.id === state.tapeShape, pick(() => { state.tapeShape = sh.id; })));
  }
  // ② 花紋：最近用過、素色、格紋、條紋點點、圖案、布與紙
  const patGroups = [...(state.tapeRecent.length ? [['recent', '最近用過']] : []), ...(TAPE_PATTERN_GROUPS || [])];
  if (!state.tapePatCat || !patGroups.some(([g]) => g === state.tapePatCat)) state.tapePatCat = groupOf(TAPE_PATTERNS, state.tapePattern) || patGroups[0]?.[0];
  catChips($('#tapePatCats'), patGroups, state.tapePatCat, (g) => { state.tapePatCat = g; buildTapeUI(); });
  const grid = $('#tapeGrid');
  grid.innerHTML = '';
  const patList = state.tapePatCat === 'recent' ? state.tapeRecent.map((id) => TAPE_PATTERNS.find((x) => x.id === id)).filter(Boolean)
    : TAPE_PATTERNS.filter((x) => !TAPE_PATTERN_GROUPS || (x.group || 'plain') === state.tapePatCat);
  for (const p of patList) {
    const pm = p.material || state.tapeMat, o = tapeOpts('strip', p.id, (TAPE_MATERIAL_COLORWAYS?.[pm] || []).length, pm); // 花紋縮圖用花紋自己的第一組顏色
    const c = tapeThumb(['p', p.id, o.material].join('|'), 200, 72, o);
    grid.append(tapeBtn(p.name, c, p.id === state.tapePattern, pick(() => {
      state.tapePattern = p.id; if (state.tapeWay !== -1) state.tapeWay = 0; tapeWayManual = false;
      state.tapeRecent = [p.id, ...state.tapeRecent.filter((x) => x !== p.id)].slice(0, 8);
      if (p.material) setTapeMat(p.material);
    })));
  }
  // ③ 配色：這個花紋搭好的幾組顏色
  const ways = $('#tapeWays');
  ways.innerHTML = '';
  const allWays = tapeWays();
  allWays.forEach((cw, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tape-way';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k === Math.min(state.tapeWay, allWays.length - 1)));
    b.setAttribute('aria-label', `配色 ${k + 1}`);
    b.style.background = `linear-gradient(135deg, ${cw[0]} 0 50%, ${cw[1] || cw[0]} 50% 100%)`;
    b.addEventListener('click', pick(() => { state.tapeWay = k; tapeWayManual = true; }));
    ways.append(b);
  });
  // 最後一格「＋自己配」：底色／花紋色兩排（色紙同一組 24 色）
  const own = document.createElement('button');
  own.type = 'button'; own.className = 'tape-way own';
  own.setAttribute('role', 'radio'); own.setAttribute('aria-checked', String(state.tapeWay === -1)); own.setAttribute('aria-label', '自己配顏色');
  own.textContent = '＋';
  if (state.tapeWay === -1) own.style.background = `linear-gradient(135deg, ${state.tapeCustom[0]} 0 50%, ${state.tapeCustom[1]} 50% 100%)`;
  own.addEventListener('click', () => { state.tapeWay = -1; tapeWayManual = true; applyTapeToSelected(); buildTapeUI(); savePrefs(); });
  ways.append(own);
  const custom = $('#tapeCustom');
  custom.hidden = state.tapeWay !== -1;
  if (!custom.hidden) {
    const cols = PAPER_COLORS.map((c) => c.hex);
    const set = (i) => (c) => { state.tapeCustom = i ? [state.tapeCustom[0], c] : [c, state.tapeCustom[1]]; applyTapeToSelected(); buildTapeUI(); savePrefs(); };
    buildSwatches($('#tapeCustomBase'), cols, state.tapeCustom[0], set(0));
    buildSwatches($('#tapeCustomInk'), cols, state.tapeCustom[1], set(1));
    $$('#tapeCustom .swatch').forEach((b) => { const pc = PAPER_COLORS.find((c) => c.hex.toLowerCase() === b.getAttribute('aria-label').toLowerCase()); if (pc) b.setAttribute('aria-label', pc.name); });
  }
  // 材質
  const mats = $('#tapeMats');
  if (!mats.children.length) {
    for (const [id, name] of TAPE_MATERIALS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
      b.setAttribute('role', 'radio');
      b.addEventListener('click', () => { setTapeMat(id); applyTapeToSelected(); buildTapeUI(); savePrefs(); });
      mats.append(b);
    }
  }
  $$('#tapeMats .chip').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === state.tapeMat)));
  syncTapeSliders();
  // 預覽＋貼上
  const o = tapeOpts();
  const pv = $('#tapePreview'), pc = pv.getContext('2d'), pdpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  if (pv.width !== Math.round(190 * pdpr)) { pv.width = Math.round(190 * pdpr); pv.height = Math.round((190 * pdpr * 15) / 32); }
  tapeThumb(['v', o.shape, o.pattern, o.color, o.color2, o.material].join('|'), 320, 150, o, true, (prev) => {
    pc.clearRect(0, 0, pv.width, pv.height); pc.drawImage(prev, 0, 0, pv.width, pv.height);
  });
  const editing = !!sel;
  $('#tapeGo').dataset.editing = String(editing);
  $('#tapeEditNote').textContent = editing ? '正在修改照片上選著的這條膠帶' : '';
  $('#btnTapeNew').hidden = true;
  $('#btnTapeAdd').textContent = editing ? '再貼一條' : '貼到照片上';
}
function addTape() {
  const o = tapeOpts();
  // 第一條貼在照片上緣中間（像把照片貼在手帳上），之後輪流換到下緣、四個角
  const n = state.stickers.filter((x) => x.kind === 'tape').length, db = dateBoxNorm();
  const near = ([sx, sy]) => db && sx > db.x0 - 0.15 && sx < db.x1 + 0.15 && sy > db.y0 - 0.15 && sy < db.y1 + 0.15;
  let k = n;
  while (k < n + TAPE_SPOTS.length && near(TAPE_SPOTS[k % TAPE_SPOTS.length])) k++;
  const [x, y, rot, size] = TAPE_SPOTS[k % TAPE_SPOTS.length];
  const sz = o.shape === 'dot' ? 0.08 : o.shape === 'block' ? size * 0.7 : o.shape === 'short' ? size * 0.8 : TAPE_SHAPES.find((x) => x.id === o.shape)?.group === 'shape' ? size * 0.45 : size; // 圓點貼小小的
  addingTape = true;
  addSticker({ kind: 'tape', id: o.pattern, shape: o.shape, color: o.color, color2: o.color2, material: o.material, aspect: o.aspect, patScale: o.patScale,
    size: state.mode === 'four' ? sz * 1.15 : sz, x, y, rot: rot + (Math.random() - 0.5) * 0.16 });
  addingTape = false;
  buildTapeUI();
}
$('#btnTapeAdd')?.addEventListener('click', () => addTape());
$('#btnTapeNew')?.addEventListener('click', () => { tapeEditUid = null; select(null); buildTapeUI(); });

// ---------------------------------------------------------------- 文具：色紙（第十三版）
// 選顏色、紙材 → 點一個形狀就貼一片到照片上；「自己剪…」打開剪下視窗剪一整張色紙
let paperEditUid = null, addingPaper = false, barHinted = false;
function paperEditing() { const st = selectedSticker(); return st?.kind === 'paper' && st.uid === paperEditUid ? st : null; }
const paperSheetCache = new Map();
function paperSheet(color, material) {
  const key = color + '|' + material;
  if (!paperSheetCache.has(key)) {
    const S = 900, c = makeCanvas(S, S), x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    drawColorPaper(x, [[0, 0], [1, 0], [1, 1], [0, 1]], S * 0.96, S * 0.96, { color, material, seed: 2, unit: S, edge: 'scissor' });
    paperSheetCache.set(key, c);
    if (paperSheetCache.size > 6) { const k0 = paperSheetCache.keys().next().value; paperSheetCache.get(k0).width = 0; paperSheetCache.delete(k0); }
  }
  return paperSheetCache.get(key);
}
function addPaper(cutInfo) {
  const g = paperGeom(cutInfo);
  addingPaper = true;
  addSticker({ kind: 'paper', color: state.paper.color, material: state.paper.material, edge: state.paper.edge, cut: cutInfo, a: g.a, size: 0.3, rot: (Math.random() - 0.5) * 0.2 });
  addingPaper = false;
}
// 剪下視窗「做成貼圖／改好了」：色紙
function finishPaperCut() {
  const info = { shape: cut.mode === 'shape' && cut.shape ? { ...cut.shape } : null, ctrl: cut.mode === 'shape' ? null : cut.ctrl.map((p) => p.slice()), seed: cut.seed };
  const g = paperGeom(info);
  $('#cutDialog').close();
  const old = cut.replaceUid != null ? state.stickers.find((s) => s.uid === cut.replaceUid) : null;
  if (old && cut.recut) {
    const oldBox = paperGeom(old.cut).box || 1;
    Object.assign(old, { cut: info, a: g.a, size: clampSize(old.size * (g.box / oldBox)) });
    select(old.uid); requestRender(); commitHistory();
    toast('已重剪', { label: '復原', run: undo });
    return;
  }
  addSticker({ kind: 'paper', color: cut.paper.color, material: cut.paper.material, edge: cut.paper.edge, cut: info, a: g.a, size: Math.max(0.12, Math.min(0.6, 0.45 * g.box)) });
}
function buildColorPaperUI() {
  if (!$('#paperColors')) return;
  const ed = paperEditing();
  if (ed) Object.assign(state.paper, { color: ed.color, material: ed.material, edge: ed.edge || 'scissor' });
  const apply = () => { const st = paperEditing(); if (st) { Object.assign(st, { color: state.paper.color, material: state.paper.material, edge: state.paper.edge }); renderLayers(); requestRender(); } buildColorPaperUI(); savePrefs(); };
  buildSwatches($('#paperColors'), PAPER_COLORS.map((c) => c.hex), state.paper.color, (c) => { state.paper.color = c; apply(); });
  $$('#paperColors .swatch').forEach((b) => { const pc = paperColorOf(b.getAttribute('aria-label')); b.setAttribute('aria-label', pc.name); b.title = pc.name; });
  const chipsOf = (box, list, cur, onPick) => {
    box.innerHTML = '';
    for (const [id, name] of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = name; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === cur));
      b.addEventListener('click', () => onPick(id));
      box.append(b);
    }
  };
  chipsOf($('#paperMats'), PAPER_MATERIALS, state.paper.material, (id) => {
    state.paper.material = id;
    if (PAPER_MATERIAL_DEFAULT_COLOR[id]) state.paper.color = PAPER_MATERIAL_DEFAULT_COLOR[id];
    apply();
  });
  chipsOf($('#paperEdges'), PAPER_EDGES, state.paper.edge, (id) => { state.paper.edge = id; apply(); });
  // 形狀縮圖：用目前的顏色、紙材畫；點一下就貼一片
  const box = $('#paperShapes');
  box.innerHTML = '';
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  for (const s of CUT_SHAPES) {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', `${s.name}色紙`); b.title = s.name;
    const c = makeCanvas(Math.round(56 * dpr), Math.round(56 * dpr));
    const n = document.createElement('span'); n.textContent = s.name;
    b.append(c, n);
    const { color, material, edge } = state.paper;
    lazyPaint(c, () => {
      const x = c.getContext('2d'), g = paperGeom({ shape: defaultCutShape(s.id) }), S = c.width * 0.78;
      const w = g.a >= 1 ? S : S * g.a, h = g.a >= 1 ? S / g.a : S;
      x.clearRect(0, 0, c.width, c.height); x.translate(c.width / 2, c.height / 2);
      drawColorPaper(x, g.pts, w, h, { color, material, edge, seed: 4, unit: c.width * 2.2 });
    });
    b.addEventListener('click', () => { addPaper({ shape: defaultCutShape(s.id), seed: 1 + Math.floor(Math.random() * 9999) }); });
    box.append(b);
  }
  $('#paperEdit').hidden = !ed;
}
$('#btnPaperCut')?.addEventListener('click', () => {
  if (!hasContent()) { toast('先選照片'); return; }
  openCut({ paper: { ...state.paper } });
});
$('#btnPaperBrush')?.addEventListener('click', () => { const st = paperEditing(); if (st) startBrush(st); });
$('#btnPaperNew')?.addEventListener('click', () => { paperEditUid = null; select(null); buildColorPaperUI(); });

// ---------------------------------------------------------------- 膠水：把貼圖黏好（點照片不會再選到、拖動）
function glueState() {
  const n = state.stickers.length, glued = state.stickers.filter((s) => s.glued).length;
  return { n, glued, all: n > 0 && glued === n };
}
function useGlue() {
  const g = glueState();
  if (!g.n) { toast('還沒有貼圖可以黏；先加一些貼圖或紙膠帶'); return; }
  if (g.all) {
    state.stickers.forEach((s) => { s.glued = false; });
    toast('撕開了，貼圖可以再移動');
  } else {
    state.stickers.forEach((s) => { s.glued = true; });
    select(null);
    toast(`${g.n} 個貼圖都黏好了，不會再被拖動`);
  }
  syncGlueUI();
  requestRender();
}
function syncGlueUI() {
  const b = $('#stationery .tool[data-tool="glue"]');
  if (!b) return;
  const g = glueState();
  b.classList.toggle('glued', g.all);
  b.querySelector('.tool-name').textContent = g.all ? '已黏' : TOOL_INFO.glue.name;
  const label = g.all ? '膠水：全部已黏好（打開可以選擇要撕開哪些）' : TOOL_INFO.glue.tip;
  b.setAttribute('aria-label', label);
  b.dataset.tip = label;
}

// ---------------------------------------------------------------- 膠水・圖層：一個清單，上面的在最上層；每一列可以選取、黏住／撕開、上下移、刪除
const stickerName = (st) => (st.kind === 'paper' ? `${paperColorOf(st.color).name}色紙` : st.kind === 'tape' ? `${tapeOf(st.id).name}紙膠帶` : st.kind === 'img' ? '我的圖' : st.kind === 'svg' ? defOf(st).name : '貼圖');
function renderLayers() {
  const list = $('#layerList');
  if (!list || state.tool !== 'glue' || !isOpen('tool')) return;
  list.innerHTML = '';
  const n = state.stickers.length;
  $('#layerEmpty').hidden = n > 0;
  [...state.stickers].reverse().forEach((st, ri) => {
    const i = n - 1 - ri, li = document.createElement('li');
    li.className = 'layer' + (st.uid === state.selected ? ' on' : '') + (st.glued ? ' glued' : '');
    const c = makeCanvas(56, 56), cx = c.getContext('2d'), g0 = stickerGeom({ ...st, x: 0.5, y: 0.5, rot: 0 }, { x: 0, y: 0, pw: 100, ph: 100 });
    const k = 48 / Math.max(g0.w, g0.h);
    drawSticker(cx, { ...st, x: 0.5, y: 0.5, rot: 0, size: st.size * k }, { x: 0, y: 0, pw: 56, ph: 56, W: 56, H: 56 });
    c.className = 'l-thumb';
    const name = document.createElement('button');
    name.type = 'button'; name.className = 'l-name'; name.textContent = stickerName(st);
    name.addEventListener('click', () => { if (st.glued) { toast('先撕開才能移動'); } else select(st.uid); renderLayers(); });
    const mk = (label, txt, fn, dis = false, pressed) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'round-btn'; b.textContent = txt; b.setAttribute('aria-label', label); b.disabled = dis;
      if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', () => { commitHistory(); fn(); syncGlueUI(); renderLayers(); requestRender(); });
      return b;
    };
    const up = mk('往上一層', '↑', () => { const a = state.stickers; [a[i], a[i + 1]] = [a[i + 1], a[i]]; }, i === n - 1);
    const down = mk('往下一層', '↓', () => { const a = state.stickers; [a[i], a[i - 1]] = [a[i - 1], a[i]]; }, i === 0);
    const glue = mk(st.glued ? '撕開（現在已黏住）' : '黏住', st.glued ? '撕開' : '黏住', () => {
      st.glued = !st.glued;
      if (st.glued && state.selected === st.uid) select(null);
      toast(st.glued ? `「${stickerName(st)}」黏住了，不會被拖動` : `「${stickerName(st)}」撕開了，可以移動`);
    });
    glue.classList.add('l-glue');
    const del = mk('刪除', '×', () => removeSticker(st));
    li.append(c, name, up, down, glue, del);
    list.append(li);
  });
}
$('#btnGlueAll').addEventListener('click', () => { commitHistory(); state.stickers.forEach((s) => { s.glued = true; }); select(null); syncGlueUI(); renderLayers(); toast('全部黏好了'); });
$('#btnUnglueAll').addEventListener('click', () => { commitHistory(); state.stickers.forEach((s) => { s.glued = false; }); syncGlueUI(); renderLayers(); toast('全部撕開了'); });

// ---------------------------------------------------------------- 文具工具列（順序可以自己調）
// 文具：用色鉛筆筆刷畫在 canvas 上（和貼圖同一種質感），一根一根橫躺
function toolArt(id) {
  const def = STICKERS.find((d) => d.id === id), c = document.createElement('canvas');
  c.className = 'tool-art';
  c.setAttribute('aria-hidden', 'true');
  if (!def) { if (id === 'tl_paper') drawPaperToolArt(c); return c; }
  const [vw, vh] = stickerBox(def), dpr = Math.min(3, window.devicePixelRatio || 1), cssW = 76, cssH = (cssW * vh) / vw;
  c.width = Math.round(cssW * dpr); c.height = Math.round(cssH * dpr);
  const ctx = c.getContext('2d'), k = c.width / vw;
  ctx.scale(k, k);
  drawStickerDef(ctx, def, def.color, k, 0, 1, 5);
  return c;
}
// 色紙文具的暫時圖示（網頁美感的 tl_paper 還沒來時）：一疊扇開的色紙，最上面一張折一角
function drawPaperToolArt(c) {
  const dpr = Math.min(3, window.devicePixelRatio || 1), cssW = 76, cssH = (cssW * 56) / 160;
  c.width = Math.round(cssW * dpr); c.height = Math.round(cssH * dpr);
  const x = c.getContext('2d'), u = c.height;
  x.scale(1, 1);
  const sheets = [['#A6B58A', -0.32], ['#9CB9D0', -0.12], ['#CB8875', 0.08], ['#E9D79A', 0.26]];
  sheets.forEach(([col, r], i) => {
    const w = u * 0.95, h = u * 0.72;
    x.save(); x.translate(c.width / 2 + (i - 1.5) * u * 0.16, c.height * 0.55); x.rotate(r);
    drawColorPaper(x, i === 3 ? [[0, 0], [0.78, 0], [1, 0.26], [1, 1], [0, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]], w, h, { color: col, material: 'matte', seed: 3 + i, unit: u * 6 });
    if (i === 3) { x.fillStyle = '#f6f1e4'; x.beginPath(); x.moveTo(w * 0.28, -h / 2); x.lineTo(w / 2, -h / 2 + h * 0.26); x.lineTo(w * 0.3, -h / 2 + h * 0.22); x.closePath(); x.fill(); }
    x.restore();
  });
}
function buildStationery() {
  const bar = $('#stationery');
  bar.innerHTML = '';
  for (const t of state.tools.order) {
    if (state.tools.hidden.includes(t)) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool';
    b.dataset.tool = t;
    b.dataset.tip = TOOL_INFO[t].tip;
    b.setAttribute('aria-label', TOOL_INFO[t].tip);
    b.setAttribute('aria-pressed', String(isOpen('tool') && state.tool === t));
    const n = document.createElement('span'); n.className = 'tool-name'; n.textContent = TOOL_INFO[t].name;
    b.append(toolArt(`tl_${t}`), n);
    b.addEventListener('click', () => useTool(t));
    bar.append(b);
  }
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'tool tool-edit';
  edit.dataset.tip = '整理：調整工具順序、收起不常用的';
  edit.setAttribute('aria-label', '整理文具工具列（收起來的工具也在這裡）');
  edit.append(toolArt('tl_more'));
  edit.insertAdjacentHTML('beforeend', '<span class="tool-name">整理</span>');
  edit.addEventListener('click', openToolsDialog);
  bar.append(edit);
  syncGlueUI();
}
function useTool(t) {
  if (t === 'add') { openNew(); return; } // 新增＝開新的一張／全部清除
  togglePane(t);
}
function openToolsDialog() {
  renderToolOrder();
  $('#toolsDialog').showModal();
}
function renderToolOrder() {
  const list = $('#toolOrder');
  list.innerHTML = '';
  const order = state.tools.order;
  order.forEach((t, i) => {
    const li = document.createElement('li');
    const shown = !state.tools.hidden.includes(t);
    li.className = shown ? '' : 'off';
    li.innerHTML = `<span class="t-art"></span><span class="t-name"></span>
      <button type="button" class="round-btn" data-move="-1" aria-label="往前移">↑</button>
      <button type="button" class="round-btn" data-move="1" aria-label="往後移">↓</button>
      <label class="toggle"><input type="checkbox" ${shown ? 'checked' : ''}><span>顯示</span></label>
      <button type="button" class="chip use-btn">用</button>`;
    li.querySelector('.t-name').textContent = TOOL_INFO[t].name;
    li.querySelector('.t-art').append(toolArt(`tl_${t}`));
    const use = li.querySelector('.use-btn');
    use.hidden = shown;
    use.setAttribute('aria-label', `使用${TOOL_INFO[t].name}`);
    use.addEventListener('click', () => { $('#toolsDialog').close(); useTool(t); });
    if (t === 'add') { const cb = li.querySelector('input'); cb.disabled = true; cb.title = '「新增」不能收起來'; }
    li.querySelector('[data-move="-1"]').disabled = i === 0;
    li.querySelector('[data-move="1"]').disabled = i === order.length - 1;
    li.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => {
      const j = i + +b.dataset.move;
      [order[i], order[j]] = [order[j], order[i]];
      buildStationery(); renderToolOrder(); savePrefs();
      $(`#toolOrder li:nth-child(${j + 1}) [data-move="${b.dataset.move}"]`)?.focus();
    }));
    li.querySelector('input').addEventListener('change', (e) => {
      const hidden = new Set(state.tools.hidden);
      if (e.target.checked) hidden.delete(t);
      else if (TOOLS.length - hidden.size > 1) hidden.add(t);
      else { e.target.checked = true; toast('至少留一個工具'); }
      state.tools.hidden = [...hidden];
      buildStationery(); renderToolOrder(); savePrefs();
    });
    list.append(li);
  });
}
$('#btnToolsReset').addEventListener('click', () => {
  state.tools = { order: [...TOOLS], hidden: [] };
  buildStationery(); renderToolOrder(); savePrefs();
});
$('#btnToolsDone').addEventListener('click', () => $('#toolsDialog').close());

// ---------------------------------------------------------------- 復原／重做
// 每次畫面更新後（手指放開、滑桿停下）比對一次設定，有變就記一筆。換照片、換模式時清空。
const newHistory = () => ({ undo: [], redo: [], cur: null });
const histories = { single: newHistory(), four: newHistory() };
let history = histories.single, historyTimer = 0, restoring = false, sliderActive = false;
const HISTORY_MAX = 60;
// 每一步只記「這一步改了哪幾項」：復原時只退回那幾項，單張和四格互不影響。
// 單張記：相框（含縮放角度）、方向、照片；四格記：排法、相紙、每一格的照片與縮放角度；兩邊都記：色調、塗鴉、日期、貼圖。
const SHARED_KEYS = ['preset', 'adj', 'doodle', 'date', 'glow', 'stickers'];
const MODE_KEYS = { single: ['frame', 'rotation', 'photoDate'], four: ['four'] };
function snapshot() {
  const imgs = [];
  const ref = (img) => { if (!img) return -1; let i = imgs.indexOf(img); if (i < 0) { imgs.push(img); i = imgs.length - 1; } return i; };
  const f = state.frame, single = state.mode === 'single';
  const all = {
    preset: state.preset, adj: state.adj, doodle: state.doodle, date: state.date, glow: state.glow,
    stickers: state.stickers.map((st) => (st.img || st.cut?.src ? { ...st, img: st.img ? ref(st.img) : st.img, cut: st.cut?.src ? { ...st.cut, src: ref(st.cut.src) } : st.cut } : st)),
    frame: { id: f.id, color: f.color, slideColor: f.slideColor, archColor: f.archColor, crop: f.crop, ratio: f.ratio, paper: f.paper, cut: f.cut || null },
    rotation: state.rotation, photoDate: state.photoDate,
    four: { layout: state.four.layout, paper: state.four.paper, xf: state.four.photos.map((x) => x?.t || null), film: state.four.photos.map((x) => x?.film || null) },
  };
  const parts = {};
  for (const k of [...SHARED_KEYS, ...MODE_KEYS[state.mode]]) parts[k] = JSON.stringify(all[k]);
  return { mode: state.mode, parts, json: JSON.stringify(parts), photos: single ? [state.orig] : state.four.photos.slice(), imgs };
}
const samePhotos = (a, b) => a.photos.length === b.photos.length && a.photos.every((ph, i) => ph === b.photos[i]);
function changedKeys(a, b) {
  const keys = Object.keys(b.parts).filter((k) => a.parts[k] !== b.parts[k]);
  if (!samePhotos(a, b)) keys.push('photos');
  return keys;
}
function noteChange() {
  if (restoring) return;
  clearTimeout(historyTimer);
  historyTimer = setTimeout(commitHistory, 300);
}
function commitHistory() {
  if (restoring) return;
  if (pointers.size || state.dragging || sliderActive || longPress) { noteChange(); return; }
  const snap = snapshot();
  if (!history.cur || history.cur.mode !== snap.mode) { history.cur = snap; return; }
  const keys = changedKeys(history.cur, snap);
  if (!keys.length) return;
  history.undo.push({ before: history.cur, after: snap, keys });
  if (history.undo.length > HISTORY_MAX) history.undo.shift();
  history.redo = [];
  history.cur = snap;
  // 照片很佔記憶體：最多只留「上一次換照片之前」的照片可以復原
  const prev = [...history.undo].reverse().find((h) => h.keys.includes('photos'))?.before;
  const keep = new Set([...snap.photos, ...(prev?.photos || [])]);
  const gone = new Set();
  const ok = (h) => [...h.before.photos, ...h.after.photos].every((ph) => !ph || keep.has(ph));
  history.undo = history.undo.filter((h) => {
    if (ok(h)) return true;
    [...h.before.photos, ...h.after.photos].forEach((ph) => { if (ph && !keep.has(ph)) gone.add(ph); });
    return false;
  });
  gone.forEach(freePhoto);
  syncHistoryUI();
}
// 不會再用到的照片：立刻釋放畫布記憶體（iPhone Safari 記憶體很少）
function freePhoto(ph) {
  if (!ph) return;
  if (ph.full) { ph.full.width = 0; return; }
  if (ph !== state.orig) ph.width = 0;
}
function resetHistory() {
  clearTimeout(historyTimer);
  history.undo = []; history.redo = [];
  history.cur = snapshot();
  syncHistoryUI();
}
// 換模式：這個模式的紀錄還在，只把「現在」更新成眼前的狀態
function rebaseHistory() {
  clearTimeout(historyTimer);
  history.cur = snapshot();
  syncHistoryUI();
}
function syncHistoryUI() {
  $('#btnUndo').disabled = !history.undo.length;
  $('#btnRedo').disabled = !history.redo.length;
}
// 把 snap 裡的 keys 這幾項套回目前的狀態（其他項目不動）
function applySnapshot(snap, keys) {
  restoring = true;
  clearTimeout(historyTimer);
  const get = (k) => JSON.parse(snap.parts[k]);
  const has = (k) => keys.includes(k) && k in snap.parts;
  if (has('preset')) state.preset = get('preset');
  if (has('adj')) state.adj = get('adj');
  if (has('doodle')) { state.doodle = get('doodle'); if (!('edits' in state.doodle)) state.doodle.edits = null; }
  if (has('date')) state.date = get('date');
  if (has('glow')) state.glow = get('glow');
  if (has('stickers')) state.stickers = get('stickers').map((st) => {
    const o = typeof st.img === 'number' ? { ...st, img: snap.imgs[st.img] } : st;
    if (typeof o.cut?.src === 'number') o.cut = { ...o.cut, src: snap.imgs[o.cut.src] };
    return o;
  });
  if (has('frame')) { Object.assign(state.frame, get('frame')); state.frame.crop = normXf(state.frame.crop); }
  if (snap.mode === 'four') {
    if (keys.includes('photos')) { state.four.photos = snap.photos.slice(); state.four.ver++; refreshFourSlots(); }
    if (has('four') || keys.includes('photos')) {
      const fo = get('four');
      state.four.layout = fo.layout; state.four.paper = fo.paper;
      state.four.photos.forEach((ph, i) => { if (ph) { ph.t = normXf(fo.xf[i]); ph.film = fo.film?.[i] || null; } });
    }
  } else if (keys.includes('photos') || has('rotation')) {
    const photo = snap.photos[0], rot = get('rotation');
    if (photo && (photo !== state.orig || rot !== state.rotation)) {
      if (state.full && state.full !== state.orig) state.full.width = 0;
      state.orig = photo; state.full = null; state.rotation = rot;
      if ('photoDate' in snap.parts) state.photoDate = get('photoDate');
      buildSources();
    }
  }
  state.selected = null;
  if (doodleSel != null && !editedDoodles()[doodleSel]) doodleSel = null;
  tapeEditUid = null; if (state.tool === 'tape') buildTapeUI(); // 復原後膠帶面板回到「貼新的」
  doodleCache.key = ''; cellCache.clear(); resetPhotoCache();
  syncPresetCards();
  $$('#frameList .card').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === state.frame.id)));
  $('#glow').checked = state.glow;
  syncFilmTarget();
  syncSliders(); syncDoodleUI(); updateFrameOpts(); syncDateUI(); syncFourUI(); syncCropUI(); syncGlueUI(); syncCutUI(); renderLayers();
  refreshFrameThumbs();
  refreshWorkspace();
  savePrefs();
  history.cur = snapshot();
  syncHistoryUI();
  requestAnimationFrame(() => requestAnimationFrame(() => { restoring = false; }));
}
function undo() {
  commitHistory();
  const h = history.undo.pop();
  if (!h) return;
  history.redo.push(h);
  applySnapshot(h.before, h.keys);
}
function redo() {
  const h = history.redo.pop();
  if (!h) return;
  history.undo.push(h);
  applySnapshot(h.after, h.keys);
}
// 拖滑桿的過程不算，放開才算一步
document.addEventListener('pointerdown', (e) => { if (e.target.matches?.('input[type="range"]')) sliderActive = true; }, true);
['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { if (sliderActive) { sliderActive = false; noteChange(); } }, true));
$('#btnUndo').addEventListener('click', undo);
$('#btnRedo').addEventListener('click', redo);
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.target.closest('input[type="date"], textarea, dialog')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
});

// ---------------------------------------------------------------- date stamp
function buildDateUI() {
  for (const [id, name] of DATE_SIZES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.addEventListener('click', () => { state.date.size = id; state.date.on = true; syncDateUI(); queueDateClear(); savePrefs(); });
    $('#dateSizes').append(b);
  }
  const fm = $('#dateFormats');
  for (const [id] of DATE_FORMATS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip date-chip'; b.dataset.id = id;
    b.addEventListener('click', () => { state.date.format = id; state.date.on = true; syncDateUI(); queueDateClear(); savePrefs(); });
    fm.append(b);
  }
  const names = { orange: '橘', red: '紅', yellow: '黃', white: '白' };
  const cl = $('#dateColors');
  for (const [id, col] of DATE_COLORS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id;
    const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = col; dot.style.color = col;
    b.append(dot, document.createTextNode(names[id]));
    b.addEventListener('click', () => { const was = state.date.on; state.date.color = id; state.date.on = true; if (!was) clearDateArea(); syncDateUI(); requestRender(); savePrefs(); });
    cl.append(b);
  }
  const ps = $('#datePos');
  for (const [id, name] of [['br', '右下'], ['bl', '左下']]) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = name;
    b.addEventListener('click', () => { const changed = !state.date.on || state.date.pos !== id; state.date.pos = id; state.date.on = true; if (changed) clearDateArea(); syncDateUI(); requestRender(); savePrefs(); });
    ps.append(b);
  }
  $('#dateOn').addEventListener('change', (e) => { state.date.on = e.target.checked; if (state.date.on) clearDateArea(); requestRender(); savePrefs(); });
  $('#dateValue').addEventListener('change', (e) => {
    if (!e.target.value) return;
    state.date.value = e.target.value; state.date.on = true; syncDateUI(); requestRender();
  });
  $('#btnDatePhoto').addEventListener('click', () => {
    state.date.value = state.photoDate || todayISO(); state.date.on = true; syncDateUI(); requestRender();
  });
}
// 開日期或換角落時，把蓋住日期戳記的貼圖移開（只看日期實際的範圍）
function clearDateArea() {
  const b = dateBoxNorm();
  if (!b || !lastL || !state.stickers.length) return;
  const L = lastL, pad = Math.min(L.pw, L.ph) * 0.015;
  const R = { x0: L.x + b.x0 * L.pw, x1: L.x + b.x1 * L.pw, y0: L.y + b.y0 * L.ph, y1: L.y + b.y1 * L.ph };
  const left = (R.x0 + R.x1) / 2 < L.x + L.pw / 2;
  let moved = 0;
  for (const st of state.stickers) {
    if (st.glued) continue; // 使用者用膠水黏好的不動
    const g = stickerGeom(st, L), rad = Math.hypot(g.w, g.h) / 2; // 用完整對角線，轉過的貼圖角落也不會壓到
    const nx = Math.max(R.x0, Math.min(g.cx, R.x1)), ny = Math.max(R.y0, Math.min(g.cy, R.y1));
    if (Math.hypot(g.cx - nx, g.cy - ny) >= rad) continue;
    // 往上移或往旁邊移，選移動距離比較短的那個
    const upY = R.y0 - rad - pad, sideX = left ? R.x1 + rad + pad : R.x0 - rad - pad;
    if (Math.abs(g.cy - upY) <= Math.abs(g.cx - sideX)) st.y = (upY - L.y) / L.ph;
    else st.x = (sideX - L.x) / L.pw;
    moved++;
  }
  if (moved) toast(`已把 ${moved} 個蓋住日期的貼圖移開`);
}

function syncDateUI() {
  $('#dateOn').checked = state.date.on;
  $('#dateValue').value = state.date.value;
  $$('#dateFormats .chip').forEach((b) => {
    b.textContent = formatDate(state.date.value, b.dataset.id);
    b.setAttribute('aria-pressed', String(b.dataset.id === state.date.format));
  });
  $$('#dateColors .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === state.date.color)));
  $$('#datePos .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === state.date.pos)));
  $$('#dateSizes .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === state.date.size)));
}

// ---------------------------------------------------------------- export
let resultURL = null, resultFile = null;
const stamp = () => {
  const d = new Date();
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
};

async function exportImage() {
  if (!hasContent()) return;
  select(null);
  busy(true, '沖洗中…');
  await nextFrame(); await nextFrame();
  let photo = null, out = null;
  try {
    const texts = state.stickers.filter((s) => s.kind === 'text').concat(doodleItems().filter((s) => s.kind === 'text'));
    await Promise.all(texts.map((s) => ensureFonts(s.text, ['"Fredoka"', '"Chiron GoRound TC"'])));
    if (state.mode === 'four') {
      photo = buildFour(FOUR_EXPORT_K, 'export');
      const L = { x: 0, y: 0, pw: photo.width, ph: photo.height, W: photo.width, H: photo.height };
      out = makeCanvas(L.W, L.H);
      compose(out.getContext('2d'), photo, L);
      const blob4 = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92));
      if (!blob4) throw new Error('toBlob failed');
      if (!state.four.photos.every(Boolean)) toast('還有空的格子，可以到「相框」補照片');
      showResult(blob4, out.width, out.height);
      return;
    }
    const src = state.full, id = state.frame.id, o = frameOpts();
    const crop = xfCrop(src.width, src.height, cropAspect(id, src.width, src.height, state.frame.ratio), state.frame.crop);
    // 放大取景時，輸出尺寸維持和沒放大一樣（不會因為放大而變小張）
    const z = state.frame.crop.zoom || 1;
    let L = layoutFrame(id, crop.w * z, crop.h * z, o);
    const f = Math.min(1, Math.sqrt(MAX_OUT_AREA / (L.W * L.H)), MAX_OUT_SIDE / Math.max(L.W, L.H));
    const pw = Math.round(crop.w * z * f), ph = Math.round(crop.h * z * f);
    photo = applyFx(developBase(src, crop, pw, ph, { preset: state.preset, adj: state.adj, lutN: 33 }),
      { adj: state.adj, date: null }, doodleOverlay(), true);
    L = layoutFrame(id, pw, ph, o);
    out = makeCanvas(L.W, L.H);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    compose(ctx, photo, L, o);
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) throw new Error('toBlob failed');
    showResult(blob, out.width, out.height);
  } catch (err) {
    console.error(err);
    toast('匯出失敗了，請再試一次');
    if (reopenNew) { reopenNew = false; setTimeout(openNew, 0); }
  } finally {
    if (photo) photo.width = 0;
    if (out) out.width = 0;
    busy(false);
  }
}

function showResult(blob, w, h) {
  if (resultURL) URL.revokeObjectURL(resultURL);
  resultURL = URL.createObjectURL(blob);
  const name = `filmdoodle-${stamp()}.jpg`;
  resultFile = new File([blob], name, { type: 'image/jpeg' });
  $('#resultImg').src = resultURL;
  const dl = $('#btnDownload');
  dl.href = resultURL;
  dl.download = name;
  $('#resultInfo').textContent = `${w} × ${h} px · ${(blob.size / 1024 / 1024).toFixed(1)} MB`;
  let canShare = false;
  try { canShare = !!(navigator.canShare && navigator.canShare({ files: [resultFile] })); } catch { canShare = false; }
  $('#btnShare').hidden = !canShare;
  $('#resultDialog').showModal();
  markClean(); // 存過了：沒再改就不用問「先儲存」
}
$('#btnSave').addEventListener('click', exportImage);
$('#btnShare').addEventListener('click', async () => {
  try { await navigator.share({ files: [resultFile], title: 'FilmDoodle' }); } catch { /* 使用者取消 */ }
});
$('#btnCloseResult').addEventListener('click', () => $('#resultDialog').close());
['#btnInfo', '#btnAbout', '#btnAbout2'].forEach((id) => $(id).addEventListener('click', () => $('#infoDialog').showModal()));
$('#btnCloseInfo').addEventListener('click', () => $('#infoDialog').close());
// 點對話框外面的背景就關閉
$$('dialog.sheet').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close('cancel'); }));

// ---------------------------------------------------------------- empty-state decoration
function drawDeco() {
  const c = $('#decoCanvas');
  if ($('#empty').hidden) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = c.getBoundingClientRect();
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const W = r.width, H = r.height, S = Math.min(W, H);
  // 只放在小視窗上下兩條帶子的正中間（手機上中間是小視窗，放中間會被擋住）
  const card = $('.empty-card').getBoundingClientRect();
  const topBand = Math.max(0, card.top - r.top), botBand = Math.max(0, r.bottom - card.bottom - 7);
  const bands = { t: { y: topBand / 2, h: topBand }, b: { y: H - botBand / 2, h: botBand } };
  const items = [
    ['pc_star8', 0.1, 't', 0.1, -0.1], ['pc_cherry', 0.37, 't', 0.11, 0.05], ['pc_teacup', 0.63, 't', 0.13, 0.05],
    ['pc_moon', 0.9, 't', 0.1, 0.2], ['pr_clover', 0.1, 'b', 0.12, 0.1], ['pc_bow', 0.37, 'b', 0.11, -0.1],
    ['pc_flower', 0.63, 'b', 0.12, -0.1], ['pr_wheat', 0.9, 'b', 0.13, 0],
  ];
  for (const [id, x, band, s, rot] of items) {
    const def = STICKERS.find((d) => d.id === id), bd = bands[band];
    if (!def || bd.h < 30) continue;
    const [vw, vh] = stickerBox(def), size = Math.min(Math.max(44, S * s), bd.h - 12), k = size / Math.max(vw, vh);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.translate(x * W, bd.y);
    ctx.rotate(rot);
    ctx.translate((-vw * k) / 2, (-vh * k) / 2);
    ctx.scale(k, k);
    drawStickerDef(ctx, def, def.color, k * dpr, 0.6);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- init
// 電腦：主要編輯（底片、塗鴉框、貼圖、相框）放進底部的文具托盤，和文具在同一條；手機維持底部導覽
const deskMQ = matchMedia('(min-width: 900px)');
// 第十二版：電腦＝主要 4＋文具 5 放在畫布底部；手機＝同一列橫捲的工具列（#toolrow，畫布和抽屜之間），
// 選中貼圖時貼圖動作列放在工具列的位置（不多佔一列）
function placeRail() {
  const rail = $('.rail'), dock = $('.stationery-dock'), bar = $('#stickerBar'), stage = $('#stage'), row = $('#toolrow');
  if (rail.parentElement !== dock) dock.prepend(rail);
  const home = deskMQ.matches ? stage : row;
  if (bar.parentElement !== home) home.append(bar);
  if ($('#doodleBar').parentElement !== home) home.append($('#doodleBar'));
  if (dock.parentElement !== home) home.append(dock);
  fitView();
}
deskMQ.addEventListener?.('change', placeRail);
// 手機長按工具 450ms：顯示說明 1.5 秒（不觸發點擊）；移動超過 8px 就取消
function bindLongTips() {
  const pop = $('#tipPop');
  let lp = null, swallow = false, hideT = 0;
  const cancel = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
  const row = $('#app');
  row.addEventListener('pointerdown', (e) => {
    swallow = false;
    if (e.pointerType === 'mouse') return;
    const b = e.target.closest('.rail button[data-tip], .tool[data-tip]');
    if (!b) return;
    cancel();
    lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => {
      lp = null; swallow = true;
      pop.textContent = b.dataset.tip; pop.hidden = false;
      const r = b.getBoundingClientRect(), w = pop.offsetWidth;
      pop.style.left = Math.min(innerWidth - w / 2 - 8, Math.max(w / 2 + 8, r.left + r.width / 2)) + 'px';
      pop.style.top = Math.max(8, r.top - pop.offsetHeight - 8) + 'px';
      navigator.vibrate?.(8);
      clearTimeout(hideT); hideT = setTimeout(() => { pop.hidden = true; }, 1500);
    }, 450) };
  }, true);
  row.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) cancel(); }, true);
  ['pointerup', 'pointercancel'].forEach((t) => row.addEventListener(t, cancel, true));
  row.addEventListener('click', (e) => { if (swallow && e.target.closest('.rail button, .tool')) { e.preventDefault(); e.stopPropagation(); } swallow = false; }, true);
  $('#toolrow').addEventListener('contextmenu', (e) => e.preventDefault());
}
// iOS 15.4 以前沒有 dvh：用 visualViewport 的高度寫進 --vh
function vhFallback() {
  if (window.CSS?.supports?.('height', '100dvh')) return;
  const set = () => document.documentElement.style.setProperty('--vh', `${(window.visualViewport?.height || innerHeight) / 100}px`);
  set();
  window.visualViewport?.addEventListener('resize', set);
  addEventListener('resize', set);
}
function init() {
  vhFallback();
  loadPrefs();
  buildPresetCards();
  buildSliders();
  buildFrameCards();
  buildDoodlePane();
  buildStickerPanel();
  buildFourUI();
  buildPaperUI();
  buildFilmTarget();
  buildCropUI();
  buildTapeUI();
  buildCutUI();
  syncCutUI();
  buildStationery();
  // 主要編輯也畫成實物文具（和右邊的文具同一種畫法）：底片、蠟筆、貼紙、拍立得
  for (const btn of $$('.tabs button')) {
    const art = toolArt(`tl_${btn.dataset.tab}`);
    const icon = btn.querySelector('svg');
    if (icon && art.width) icon.replaceWith(art);
  }
  placeRail();
  bindLongTips();
  // 兩個視窗的面板搬到各自的位置
  for (const id of ['crop', 'tape', 'paper', 'glue']) $('#panel2 .tab-body').append($(`.pane[data-pane="${id}"]`));
  setTab(state.tool);
  setTab(state.tab);
  if (!isPhone()) { setPanel(false, 'main'); setPanel(false, 'tool'); } else setPanel(false, 'tool');
  buildDateUI();
  syncSliders();
  syncDateUI();
  updateFrameOpts();
  $('#glow').checked = state.glow;
  syncDoodleUI();
  setTab(state.tab);
  setMode(state.mode, true);
  resetHistory();
  refreshPresetThumbs();
  refreshFrameThumbs();
  refreshDoodleThumbs();
  drawDeco();
  // 版面排好、字型載入後才拿掉載入畫面（避免一開始看到歪掉的版面）
  const unboot = () => requestAnimationFrame(() => { document.body.classList.remove('booting'); $('#boot')?.remove(); });
  Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]).then(unboot);
  const ro = new ResizeObserver(() => { fitView(); drawDeco(); });
  ro.observe($('#stage'));
  document.fonts?.addEventListener?.('loadingdone', () => { fontsVersion++; if (usesText() || state.stickers.some((s) => s.kind === 'text')) requestRender(); });
  // 讓已選中的卡片捲到看得到的位置
  requestAnimationFrame(() => {
    $('#presetList .card[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    $('#frameList .card[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 離線功能不是必要的 */ });
  }
}
init();
