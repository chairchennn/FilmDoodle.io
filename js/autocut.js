// FilmDoodle — 自動去背（不下載模型，全部在裝置上算）
// 做法：照片縮到 384px → 四邊 4% 的像素分群估 1–3 種背景色 → 每個像素和背景色的距離、Otsu 自動門檻
// → 只從邊緣往內 flood fill（主角裡面同色的地方不會被挖掉）→ 開／閉運算清雜點、取最大又最靠中間的一塊
// → 補洞（只剪一個外圈）→ 描輪廓。分幾段做，中間讓出主執行緒（不用 Worker：CSP 不允許 blob: Worker）。
// 也提供「魔術棒」：點一下背景，把相近顏色的一塊去掉。

const tick = () => new Promise((r) => setTimeout(r, 0));

function smallImage(src, maxSide) {
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, w, h);
  return { w, h, data: x.getImageData(0, 0, w, h).data };
}
const d2 = (a, i, c) => { const r = a[i] - c[0], g = a[i + 1] - c[1], b = a[i + 2] - c[2]; return r * r + g * g + b * b; };

// 四邊的顏色分群（k-means，最多 3 群，太少的群丟掉）
// openBottom：主角常常站在照片下緣（人、建築）→ 下緣和兩側下半不當背景
function borderColors(img, openBottom = false) {
  const { w, h, data } = img, band = Math.max(2, Math.round(Math.min(w, h) * 0.04)), s = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    if (x >= band && x < w - band && y >= band && y < h - band) continue;
    if (openBottom && y > h * 0.55) continue;
    const i = (y * w + x) * 4;
    s.push([data[i], data[i + 1], data[i + 2]]);
  }
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const sorted = s.slice().sort((a, b) => lum(a) - lum(b));
  let C = [0.15, 0.5, 0.85].map((q) => sorted[Math.floor(q * (sorted.length - 1))].slice());
  let lab = new Uint8Array(s.length);
  for (let it = 0; it < 8; it++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    s.forEach((p, j) => {
      let best = 0, bd = Infinity;
      C.forEach((c, k) => { const v = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (v < bd) { bd = v; best = k; } });
      lab[j] = best; const t = sum[best]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++;
    });
    C = C.map((c, k) => (sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c));
  }
  const counts = C.map((_, k) => lab.reduce((n, l) => n + (l === k), 0));
  const keep = C.filter((_, k) => counts[k] >= s.length * 0.08);
  // 背景有多雜：每個邊緣像素到最近背景色的平均距離
  let spread = 0;
  for (const p of s) spread += Math.sqrt(Math.min(...keep.map((c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2)));
  return { colors: keep, spread: spread / s.length };
}
function otsu(dist, n) {
  const hist = new Float64Array(256);
  for (let i = 0; i < n; i++) hist[Math.min(255, dist[i] | 0)]++;
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0, wB = 0, best = 0, bt = 0;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; bt = t; }
  }
  return bt;
}
// 從四邊往內灌：只灌「像背景」的像素
function floodFromBorder(w, h, pass, openBottom = false) {
  const seen = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const push = (i) => { if (!seen[i] && pass(i)) { seen[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { push(x); if (!openBottom) push((h - 1) * w + x); }
  for (let y = 0; y < (openBottom ? Math.round(h * 0.55) : h); y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) {
    const i = q[qh++], x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  return seen;
}
function morph(m, w, h, grow) {
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = grow ? 0 : 1;
    for (let dy = -1; dy <= 1 && v === (grow ? 0 : 1); dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy, on = X >= 0 && Y >= 0 && X < w && Y < h ? m[Y * w + X] : 0;
      if (grow && on) { v = 1; break; }
      if (!grow && !on) { v = 0; break; }
    }
    out[y * w + x] = v;
  }
  return out;
}
// 取最大又最靠中間的一塊，補洞（只留外圈）
function mainBlob(m, w, h) {
  const lab = new Int32Array(w * h), q = new Int32Array(w * h);
  let best = -1, bestScore = 0, n = 0;
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || lab[s]) continue;
    n++;
    let qh = 0, qt = 0, area = 0, sx = 0, sy = 0;
    lab[s] = n; q[qt++] = s;
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i / w) | 0;
      area++; sx += x; sy += y;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && m[j] && !lab[j]) { lab[j] = n; q[qt++] = j; }
      }
    }
    const cx = sx / area / w - 0.5, cy = sy / area / h - 0.5, score = area * (1 - Math.min(0.7, Math.hypot(cx, cy)));
    if (score > bestScore) { bestScore = score; best = n; }
  }
  if (best < 0) return null;
  const outside = floodFromBorder(w, h, (i) => lab[i] !== best);
  const out = new Uint8Array(w * h);
  let area = 0;
  for (let i = 0; i < out.length; i++) if (!outside[i]) { out[i] = 1; area++; }
  return { mask: out, area };
}

// 自動找主角：回傳 { mask, w, h, img } 或 { fail: 'busy' | 'size' }
export async function autoMask(src, maxSide = 384) {
  const img = smallImage(src, maxSide);
  const r = await autoMaskOnce(img, false);
  if (!r.fail) return r;
  // 第二次：下緣不當背景（主角站在照片底部時）
  const r2 = await autoMaskOnce(img, true);
  return r2.fail ? r : { ...r2, stats: { ...r2.stats, openBottom: true } };
}
async function autoMaskOnce(img, openBottom) {
  const { w, h, data } = img, N = w * h;
  const bg = borderColors(img, openBottom);
  if (!bg.colors.length || bg.spread > 45) return { fail: 'busy', stats: { spread: Math.round(bg.spread) } };
  await tick();
  const dist = new Float32Array(N);
  for (let p = 0, i = 0; p < N; p++, i += 4) {
    let m = Infinity;
    for (const c of bg.colors) m = Math.min(m, d2(data, i, c));
    dist[p] = Math.sqrt(m);
  }
  // 門檻：先用 Otsu；主角那塊太小（<3%）就降低門檻再試（夜景、主角又亮又小時 Otsu 會切太高）
  const T0 = Math.max(otsu(dist, N), bg.spread * 2.2, 18);
  const tries = [T0, Math.max(bg.spread * 2.2, 18, T0 * 0.6), Math.max(bg.spread * 1.6, 14, T0 * 0.4)].filter((t, i, a) => !i || t < a[i - 1] - 1);
  let r = null;
  for (const T of tries) {
    r = await segment(T);
    if (r.blob && r.blob.area >= N * 0.03) break;
  }
  const { blob, stats } = r;
  if (!blob || blob.area < N * 0.03 || blob.area > N * 0.9) return { fail: 'size', stats };
  // 放寬（第十三版之二）：只要中間附近有一塊夠大的主角，就先給使用者當起點，再拖點修；
  // 真的到處都是碎塊（主角那塊不到 25%）或那塊不在中間附近，才算失敗
  if (stats.share < 0.25 || stats.off > 0.35) return { fail: 'busy', stats };
  return { mask: blob.mask, w, h, img, stats };

  async function segment(T) {
    const bgm = floodFromBorder(w, h, (i) => dist[i] < T, openBottom);
    let edgeBg = 0, edgeN = 0;
    for (let x = 0; x < w; x++) { edgeBg += bgm[x] + bgm[(h - 1) * w + x]; edgeN += 2; }
    for (let y = 0; y < h; y++) { edgeBg += bgm[y * w] + bgm[y * w + w - 1]; edgeN += 2; }
    const st = { spread: Math.round(bg.spread), T: Math.round(T), edge: +(edgeBg / edgeN).toFixed(2), n: bg.colors.length };
    await tick();
    let fg = new Uint8Array(N);
    for (let i = 0; i < N; i++) fg[i] = bgm[i] ? 0 : 1;
    fg = morph(morph(fg, w, h, false), w, h, true); // 開運算：去小雜點
    fg = morph(morph(fg, w, h, true), w, h, false); // 閉運算：補小縫
    await tick();
    const b = mainBlob(fg, w, h);
    // 主角那一塊佔所有「不像背景」的像素多少：很低＝到處都是零碎的東西（背景太花）
    let tot = 0, inMain = 0, sx = 0, sy = 0;
    for (let i = 0; i < N; i++) {
      if (fg[i]) { tot++; if (b?.mask[i]) inMain++; }
      if (b?.mask[i]) { sx += i % w; sy += (i / w) | 0; }
    }
    st.share = +(tot ? inMain / tot : 0).toFixed(2);
    st.area = b ? +(b.area / N).toFixed(2) : 0;
    st.off = b && b.area ? +Math.hypot(sx / b.area / w - 0.5, sy / b.area / h - 0.5).toFixed(2) : 1;
    return { blob: b, stats: st };
  }
}

// 魔術棒：從 (x, y)（0~1）灌出相近顏色的一塊，從前景去掉；tol 10–60
export function wandRemove(info, mask, x, y, tol) {
  const { w, h, img } = info, d = img.data;
  const sx = Math.min(w - 1, Math.max(0, Math.round(x * w - 0.5))), sy = Math.min(h - 1, Math.max(0, Math.round(y * h - 0.5)));
  const s = (sy * w + sx) * 4, seed = [d[s], d[s + 1], d[s + 2]], T = (tol * 1.8) ** 2;
  const seen = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const push = (i) => { if (!seen[i] && d2(d, i * 4, seed) < T) { seen[i] = 1; q[qt++] = i; } };
  push(sy * w + sx);
  while (qh < qt) {
    const i = q[qh++], xx = i % w;
    if (xx > 0) push(i - 1);
    if (xx < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  const m = mask ? mask.slice() : new Uint8Array(w * h).fill(1);
  for (let i = 0; i < m.length; i++) if (seen[i]) m[i] = 0;
  const blob = mainBlob(morph(morph(m, w, h, false), w, h, true), w, h);
  return blob && blob.area >= w * h * 0.01 ? blob.mask : null;
}

// 遮罩 → 外輪廓（Moore 鄰點追蹤），座標 0~1
export function maskOutline(mask, w, h) {
  let start = -1;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { start = i; break; }
  if (start < 0) return null;
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x];
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  let x = start % w, y = (start / w) | 0, s = 7;
  const sx = x, sy = y, out = [];
  for (let guard = 0; guard < mask.length * 2; guard++) {
    out.push([(x + 0.5) / w, (y + 0.5) / h]);
    let moved = false;
    for (let k = 0; k < 8; k++) {
      const d = (s + k) % 8, nx = x + D[d][0], ny = y + D[d][1];
      if (at(nx, ny)) { x = nx; y = ny; s = (d + 6) % 8; moved = true; break; }
    }
    if (!moved || (x === sx && y === sy && out.length > 2)) break;
  }
  return out.length >= 8 ? out : null;
}
