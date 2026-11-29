// FilmDoodle — 第十二版：霓虹筆筆刷（style: 'neonpen'）
// 參考圖 37：細細的螢光筆線，中間比較亮（像發光的筆芯），外面一圈柔光。
// 這裡只畫「線本身」；外面的光暈由 stickers.js 的 drawGlowUnder 畫（只用 drawImage，iPhone 也有效，
// 不用 ctx.filter，也不靠 shadowBlur）。
// parts：{ d, s: 'M' | '#hex', w }＝線，{ d, f }＝小實心點／星星

const hexRgb = (hex) => { const v = parseInt(hex.replace('#', ''), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const lighten = (hex, t) => { const c = hexRgb(hex); return `rgb(${c.map((x) => Math.round(x + (255 - x) * t)).join(',')})`; };
const cache = new WeakMap();

export function drawNeonPenDef(ctx, def, color, strokeScale = 1, seed = 1) {
  let paths = cache.get(def);
  if (!paths) { paths = def.parts.map((p) => new Path2D(p.d)); cache.set(def, paths); }
  const ga = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  def.parts.forEach((p, i) => {
    const c = p.s === 'M' || p.f === 'M' ? color : (p.s || p.f);
    const hex = typeof c === 'string' && c[0] === '#' ? c : '#ffffff';
    if (p.f) {
      ctx.globalAlpha = ga;
      ctx.fillStyle = hex;
      ctx.fill(paths[i]);
      ctx.globalAlpha = ga * 0.5; // 中間亮一點
      ctx.fillStyle = lighten(hex, 0.6);
      ctx.fill(paths[i]);
      return;
    }
    const w = (p.w || 1.6) * strokeScale;
    // 外層：顏色本身（稍微透一點，像墨水在玻璃上）
    ctx.globalAlpha = ga * 0.9;
    ctx.strokeStyle = hex;
    ctx.lineWidth = w;
    ctx.stroke(paths[i]);
    // 筆芯：很亮、很細
    ctx.globalAlpha = ga;
    ctx.strokeStyle = lighten(hex, 0.7);
    ctx.lineWidth = w * 0.42;
    ctx.stroke(paths[i]);
  });
  ctx.globalAlpha = ga;
}
