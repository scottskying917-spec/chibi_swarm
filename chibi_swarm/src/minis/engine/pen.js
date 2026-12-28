// What every part is drawn with. All forms are written in the space of the owner's picture 8.jpeg (1932 wide): the middle of the feet is at 959,1606,
// the top of the hair at y 218. S turns that space into points (a figure is 300 points high).
import { K } from '../../maker/engine/kit.js';
export { K };
export const BK = '#020202'; // the black of the owner's pictures
export const MID = 959, GROUND = 1606, S = 300 / 1388, LW = 31;
const num = (v) => Math.round(v * 100) / 100;
/** Every point of a curve written as words sent through f(x, y). */
export const map = (str, f) => str.trim().split(/\s+/).map((t) => { const m = /^(-?[\d.]+),(-?[\d.]+)(.*)$/.exec(t), [x, y] = f(+m[1], +m[2]); return `${num(x)},${num(y)}${m[3]}`; }).join(' ');
export const flip = (str) => map(str, (x, y) => [2 * MID - x, y]);
export const move = (str, dx, dy = 0) => map(str, (x, y) => [x + dx, y + dy]);
/** The brush: g is a canvas already in the space above. */
export const pen = (g) => {
  const p = {
    g,
    fill: (s, c) => { g.fillStyle = c; g.fill(K.path(s)); },
    line: (s, c = BK, w = LW, closed = false) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(K.path(s, closed)); },
    lines: (l, c, w) => { for (const s of l) p.line(s, c, w); },
    form: (s, { fill, line = BK, w = LW, inside }) => { if (fill) p.fill(s, fill); if (inside) p.clip(s, inside); if (line) p.line(s, line, w, true); },
    clip: (s, f) => { g.save(); g.clip(K.path(s)); f(p); g.restore(); },
    ink: (s, c) => K.ink(g, s, c), inks: (l, c) => { for (const s of l) K.ink(g, s, c); },
    dots: (l, c) => K.dots(g, l, c),
    dash: (s, c, w = 8, on = 17, off = 15) => { g.save(); g.setLineDash([on - w, off + w]); p.line(s, c, w); g.restore(); },
    at: (x, y, turn, sx, sy, f) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(sx, sy); f(p); g.restore(); },
    alpha: (a, f) => { g.save(); g.globalAlpha *= a; f(p); g.restore(); },
  };
  return p;
};
// ---------- colours ----------
export const SKIN = { base: '#fff0e8', shade: '#fdb9b6', blush: '#fdbdb1', stripe: '#f98a87', mouth: '#ff9693', deep: '#a8434e' };
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const good = (c, d) => (typeof c === 'string' && /^#([\da-f]{3}|[\da-f]{6})$/i.test(c) ? (c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c.toLowerCase()) : d);
export const colour = good;
/** The tones of hair, as the owner's pictures have them: black hair black lines and grey lights, any other colour a dark tone of its own for the lines. Only dark hair has rim, the light along an edge that parts it from what is dark beside it, and sheen, the broad soft light on its strands from behind. */
export const hairTones = (hex) => once('h' + hex, () => {
  const [L, C, H] = K.lch(hex), dark = 1 - K.smooth(0.3, 0.44, L), mix = (a, b) => (dark <= 0 ? a : dark >= 1 ? b : K.mixHex(a, b, dark));
  const cool = C < 0.03 ? K.hex([L * 0.72, Math.max(C, 0.024), 262]) : K.hex([L * (0.6 + 0.12 * K.smooth(0.7, 0.9, L)), Math.min(0.085, C * (0.92 + 0.28 * K.smooth(0.75, 0.88, L))), H > 20 && H < 100 ? H - 10 : H]);
  const base = L < 0.24 ? K.hex([0.24, C, H]) : hex, b = Math.max(L, 0.24);
  return { base, dark, line: mix(cool, BK), stroke: mix(K.mixHex(hex, cool, 0.62), K.hex([b * 0.7, C * 0.8, H])), shade: mix(K.hex([L * 0.84, C < 0.03 ? 0.03 : C * 1.05, C < 0.03 ? 262 : H > 20 && H < 100 ? H - 8 : H]), K.hex([b * 0.78, C * 0.8, H])), glow: mix(K.hex([L + (1 - L) * 0.72, C * 0.42, H]), K.hex([b + 0.34, C * 0.5, H])), tie: '#38334f', rim: dark > 0.5 ? K.hex([b + 0.27, C * 0.55, H]) : null, sheen: dark > 0.5 ? K.hex([b + 0.09, C * 0.9, H]) : null };
});
/** Cloth so dark that its black outline is lost in it: from behind it gets a light along its edges, and what lies on it as a band is drawn in its lighter tone. */
export const isDark = (t) => t.L < 0.47;
/** The tones of cloth: base, shade (one flat shadow), line (drawn on it), soft (a faint line), light. */
export const cloth = (hex) => once('c' + hex, () => {
  const t = K.tones(hex), [L, C, H] = K.lch(hex), pale = K.smooth(0.88, 0.96, L);
  // near white has a warm grey shadow when it is warm itself (the shirt of 8.jpeg), else a cool one (the shirts of 4.jpeg)
  if (L > 0.93 && C < 0.05) { const warm = C > 0.004 && H > 20 && H < 110; return warm ? { base: hex, shade: '#d8c9c2', line: '#6e5f59', soft: '#c6b8b0', light: '#ffffff', L } : { base: hex, shade: '#d3d5e4', line: '#8b8fae', soft: '#b9bdd4', light: '#ffffff', L }; }
  return { base: hex, shade: K.mixHex(K.hex([L * 0.8, C * 1.02, H]), t.shade, 0.35 + 0.4 * pale), line: K.hex([L > 0.42 ? L * (0.62 - 0.1 * pale) : Math.max(0.12, L * 0.6), Math.min(0.1, L > 0.42 ? C * 0.9 + 0.01 : C * 0.62), H]), soft: K.hex([L > 0.42 ? L * 0.79 : Math.max(0.16, L * 0.72), C * 0.95 + 0.005, H]), light: K.hex([L + (1 - L) * (0.2 + 0.4 * K.smooth(0.35, 0.8, L)), C * 0.6, H]), L };
});
