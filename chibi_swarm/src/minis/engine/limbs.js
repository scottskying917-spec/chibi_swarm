// Arms and legs. An arm is written along its own way: x from the shoulder outwards, y across it (plus: the side of the thumb, below), and laid in its direction.
import { pen, K, BK, LW, SKIN, cloth, isDark } from './pen.js';
const D = Math.PI / 180;
/** Where the shoulders are (left and right in the picture) and which way an arm hangs when nothing moves. */
export const shoulders = (view) => { const c = 959 + (view[1] === 'l' ? -6 : 6); return { l: [c - 211, 1158], r: [c + 211, 1158] }; };
export const REST = { l: 137 * D, r: 43 * D };
export const POINT = { dl: ['l', 191 * D], dr: ['r', -11 * D], ul: ['l', 190 * D], ur: ['r', -10 * D] };
const NONE = { len: 0 };
/** What a sleeve is: { len, w, c, cuff?, puff?, fold? }; colours are already tones. */
function sleeve(p, s, pose) {
  if (!s || !s.len) return; const t = s.t, L = s.len, w = s.w, a = s.a ?? 51, pf = s.puff || 0;
  const mid = L * 0.55, wm = (a + w) / 2 + pf, round = s.cuff ? 8 : 11;
  const top = `-30,${-a + 8}:8 0,${-a}:${LW} ${mid},${-wm}:${LW} ${L},${-w}:${LW}`, end = `${L},${-w}! ${L + round},0 ${L - 4},${w + 2}!`, low = `36,${a - 2}:9 ${mid},${wm}:${LW * 0.92} ${L - 4},${w + 2}:${LW}`;
  const all = `-4,${-a}! ${mid},${-wm} ${L},${-w}! ${L + round},0 ${L - 4},${w + 2}! ${mid},${wm} 4,${a}! -28,30 -38,0 -28,-26 -4,-34!`;
  p.fill(all, t.base);
  p.clip(all, () => { p.fill(`${L * 0.3},${w + 40}! ${L * 0.42},${w * 0.62}! ${L * 0.8},${w * 0.42} ${L + 30},${w * 0.5}! ${L + 30},${w + 40}!`, t.shade);
    if (s.stripe) { p.line(`-20,-22 ${L},-20`, s.stripe.base, 15); }
    if (s.band) { p.fill(`${L - s.band},${-w - 30}! ${L - s.band + round},0 ${L - s.band - 4},${w + 30}! ${L + 40},${w + 30}! ${L + 40},${-w - 30}!`, s.bt.base); p.fill(`${L - s.band},${w * 0.42}! ${L + 40},${w * 0.42}! ${L + 40},${w + 30}! ${L - s.band},${w + 30}!`, s.bt.shade); } });
  if (pose === 'back' && isDark(t)) p.ink(`6,${-a + 30}:4 ${mid},${-wm + 30}:26 ${L - (s.band || 24) - 14},${-w + 28}:5`, t.light); // dark cloth: a light along the upper edge
  if (s.seam !== false) p.line(`${L - (s.band || 24)},${-w + 6} ${L - (s.band || 24) + round},0 ${L - (s.band || 24) - 4},${w - 4}`, s.band ? s.bt.line : t.soft, s.band ? 14 : 9);
  p.ink(top, BK); p.ink(low, BK); p.line(end); if (s.hole) p.line(`0,${-a} -28,-36 -38,0 -28,34 6,${a} 46,${a}`, BK, 27);
}
// the hand at the end of an arm that hangs: a round fist with a small thumb below, as in 8.jpeg
const HAND = '196,-41 214,-46 243,-45 264,-22 264,8 244,32 222,40! 219,64! 200,50 186,40';
const FIST = { up: '204,-46 232,-55 262,-52', down: '196,41' };
const straight = (p, sl, view, bare) => {
  const skin = `60,-48! 130,-44 ${HAND} 130,45 60,49!`; p.fill(skin, SKIN.base);
  p.clip(skin, () => shadeUnder(p, sl)); p.line(skin); if (!bare) sleeve(p, sl, view[0] === 'u' && 'back');
};
export function drawArm(g, side, sl = NONE, view) { const p = pen(g); p.at(0, 0, REST[side], 1, side === 'l' ? -1 : 1, () => straight(p, sl, view)); }
// The same arm in two, for when it bends: from the shoulder to the elbow and from there to the finger tips, each written along x from its own joint. Of a long sleeve the lower half lies over the
// upper one, which is round at the elbow; out of a short sleeve the lower half comes from below it
export const ELBOW = 126, isShort = (sl) => sl?.len > 0 && sl.len <= ELBOW + 10;
const half = (g, from, to, f) => { g.save(); g.beginPath(); g.rect(from, -140, to - from, 280); g.clip(); f(); g.restore(); };
/** Half as wide as a sleeve is at x: the curve through its three points. */
const wideAt = (sl, x = ELBOW) => { if (!sl?.len) return 45; const L = sl.len, m = L * 0.55, a = sl.a ?? 51, w = sl.w, b = (a + w) / 2 + (sl.puff || 0); return a * (x - m) * (x - L) / (m * L) + b * x * (x - L) / (m * (m - L)) + w * x * (x - m) / (L * (L - m)); };
export function drawUpper(g, sl = NONE, view) {
  const p = pen(g); if (isShort(sl)) return sleeve(p, sl, view[0] === 'u' && 'back');
  const r = wideAt(sl), cap = () => { g.beginPath(); g.arc(ELBOW - 2, 0, r, -Math.PI / 2, Math.PI / 2); }; half(g, -90, ELBOW, () => (sl?.len ? sleeve(p, sl, view[0] === 'u' && 'back') : straight(p, sl, view)));
  cap(); g.fillStyle = sl?.len ? sl.t.base : SKIN.base; g.fill(); if (sl?.len) { g.save(); g.clip(); g.fillStyle = sl.t.shade; g.fillRect(ELBOW - 3, sl.w * 0.48, 200, 200); g.restore(); } cap(); g.strokeStyle = BK; g.lineWidth = LW; g.lineCap = 'butt'; g.stroke();
}
export function drawLower(g, sl = NONE, view) {
  const p = pen(g), r = wideAt(sl);
  if (isShort(sl)) { g.beginPath(); g.arc(1, 0, 45, Math.PI / 2, -Math.PI / 2); g.fillStyle = SKIN.shade; g.fill(); g.strokeStyle = BK; g.lineWidth = LW; g.lineCap = 'butt'; g.stroke(); return half(g, -4, 180, () => { g.translate(-ELBOW, 0); straight(p, sl, view, true); }); }
  // where the elbow folds (it opens to y minus when the hand goes up) the line begins thin, or its end would lie as a bar across the sleeve; on the other side it goes on from the round of the elbow
  const fold = 30; p.dots([[0, r, LW / 2, LW / 2]], BK); g.save(); g.beginPath(); g.rect(-4, -r + LW / 2, fold + 4, 200); g.rect(fold, -140, 180, 340 - r); g.clip(); g.translate(-ELBOW, 0); straight(p, sl, view); g.restore();
  g.fillStyle = sl?.len ? sl.t.base : SKIN.base; g.fillRect(-4, -r, fold + 5, LW / 2 + 1); const e = wideAt(sl, ELBOW + fold + 2); p.ink(`2,${-r + 2}:7 ${fold * 0.5},${-(r + e) / 2}:21 ${fold + 2},${-e}:${LW}`, BK);
}
const shadeUnder = (p, sl) => { const L = sl?.len || 0; p.fill(`${L - 30},-80! ${L + 34},-60! ${L + 44},0 ${L + 28},60! ${L - 30},80!`, SKIN.shade); };
/** The arm stretched out with ONE forefinger. It is the arm that hangs (264 from the shoulder to the finger tips), only the forefinger goes a little farther: 288. A small round fist, no larger than the one that hangs, and straight out of its upper half the finger. */
export function drawPoint(g, view, sl = NONE) {
  const p = pen(g), [side, a] = POINT[view], s1 = sl?.len ? { ...sl, len: Math.min(sl.len, 126) } : sl;
  p.at(0, 0, a, 1, side === 'l' ? -1 : 1, () => {
    const skin = '60,-48! 110,-45 130,-42! 142,-52 162,-55 184,-54! 260,-54 281,-46 289,-28 281,-10 260,-2 210,-2! 219,16 215,38 197,52 170,56 146,50 130,41! 110,45 60,49!';
    p.fill(skin, SKIN.base); p.clip(skin, () => { p.fill(`${(s1?.len || 0) - 30},-80! ${(s1?.len || 0) + 20},-60! ${(s1?.len || 0) + 29},0 ${(s1?.len || 0) + 18},60! ${(s1?.len || 0) - 30},80!`, SKIN.shade); p.fill('130,50! 160,40 192,36 222,8! 250,90! 130,90!', SKIN.shade); });
    p.line(skin, BK, 28); p.line('210,-2 190,0', BK, 24); sleeve(p, s1, view[0] === 'u' && 'back');
    if (s1?.len) p.line(`4,${(s1.a ?? 51) + 1} ${s1.len * 0.55},${((s1.a ?? 51) + s1.w) / 2 + (s1.puff || 0)} ${s1.len - 4},${s1.w + 2}`); // held out level, its under side runs into the side of the body with no gap in the line
  });
}
/** The hand on the hip: written outwards from the shoulder (x to the outside), y down. The arm that hangs, bent in the middle: 122 from the shoulder to the elbow, 146 from there to the finger tips. So short an arm leaves no hole between itself and the body, only a fold in the bend of the elbow. */
export function drawHip(g, side, sl = NONE, view) {
  const p = pen(g), s = side === 'l' ? -1 : 1; p.at(0, 0, 0, s, 1, () => {
    const L = sl?.len || 0, long = L > 150, short = L > 0 && !long;
    const lower = '144,74 128,97 88,127 46,160 16,168 -12,155 -24,126 -10,98 38,70', fold = '2,52 38,70';
    const all = '-14,-50! 32,-42 84,-6 132,34 146,56 144,74 128,97 88,127 46,160 16,168 -12,155 -24,126 -10,98 38,70! 2,52! -42,10 -36,-30';
    p.fill(all, long ? sl.t.base : SKIN.base);
    p.clip(all, () => {
      if (long) { p.fill('10,66! 60,86 110,70 160,50! 170,130! 40,190!', sl.t.shade); if (sl.band) p.fill('96,140! 58,72! 24,84! 62,170!', sl.bt.base); if (sl.band) p.line('92,136 58,74', sl.bt.line, 12); p.fill('66,162! 28,62! -80,60! -80,220! 40,220!', SKIN.base); }
      else if (short) { p.fill('152,30! 124,72 84,82 30,74! 30,110! 110,104 160,60!', SKIN.shade); p.fill('128,20! 108,56 40,72! 20,72! -70,60! -70,-90! 120,-90!', sl.t.base); p.fill('4,50! 56,44 100,30! 124,34! 104,62 40,78!', sl.t.shade); if (sl.band) { p.line('120,8 98,42 42,58', sl.bt.base, 30); p.line('106,-4 84,30 34,42', sl.bt.line, 10); } }
      if (sl?.stripe) p.line('-20,-22 32,-16 82,22 118,58 116,74 76,104', sl.stripe.base, 15);
      p.fill('-60,150! -20,140 20,148 60,128! 60,220! -60,220!', SKIN.shade);
      if (L && view[0] === 'u' && isDark(sl.t)) p.ink(long ? '-8,-20:4 28,-12:24 74,20:24 120,58:5' : '-8,-20:4 28,-12:22 70,16:18 90,32:4', sl.t.light);
    });
    p.ink('-44,-42:8 -14,-50:31 32,-42:31 84,-6:31 132,34:31 146,56:31 144,74:31', BK); p.line(lower); p.line(fold, BK, 25);
    if (long) p.line('72,140 38,72', BK, 27);
    if (short) p.line('126,28 106,58 44,72', BK, 27);
    if (sl?.hole) p.line('-10,-50 -32,-26 -34,8 -12,38 26,56', BK, 27);
  });
}
/** A leg: 0,0 is the middle of its sole on the ground. kind: { bare | sock | trousers, shoe } as tones. */
export function drawLeg(g, side, view, l) {
  const p = pen(g), toe = view[1] === 'l' ? -1 : 1, back = view[0] === 'u', X = (s) => s.replace(/(-?[\d.]+),/g, (m, a) => `${toe * -a},`); // written with the toe to the left
  const w = l.w ?? 58;
  if (l.shoe) { const s = back ? '-54,-80! -70,-60 -72,-38 -54,-19 0,-15 54,-19 72,-38 70,-60 54,-80!' : '-52,-80! -76,-62 -82,-40 -66,-21 -26,-15 22,-15 54,-22 68,-42 66,-64 54,-80!'; p.form(X(s), { fill: l.shoe.base, inside: () => { p.fill(X('-80,-24! 0,-30 80,-38! 80,20! -80,20!'), l.shoe.shade); if (l.sole) p.fill(X('-80,-30! 0,-32 80,-36! 80,20! -80,20!'), l.sole.base); if (back && isDark(l.shoe)) p.ink('-52,-46:5 0,-50:15 52,-46:5', l.shoe.light); } }); if (l.tie && !back) p.lines([X('-36,-46 -14,-44')], l.tie.base, 11); }
  if (l.trousers) { const y = l.shoe ? -76 : -40, s = `${-w - 6},-262! ${w + 6},-262! ${w},${y - 4}! 0,${y + 5} ${-w},${y - 4}!`; p.fill(X(s), l.trousers.base); p.clip(X(s), () => { p.fill('-100,-272! 100,-272! 100,-117! 0,-106 -100,-117!', l.trousers.shade); p.fill('30,-272! 100,-272! 100,0! 40,0!', l.trousers.shade); if (l.cuff) { p.fill(`-100,${y - 22}! 0,${y - 13} 100,${y - 22}! 100,0! -100,0!`, l.cuff.base); } if (l.cuffLine !== false) p.line(`-100,${y - 24} 0,${y - 15} 100,${y - 24}`, l.trousers.line, 9); }); p.line(X(`${-w - 6},-262 ${-w},${y - 4}! 0,${y + 5} ${w},${y - 4}! ${w + 6},-262`)); }
  else if (l.shoe) { const s = `${-w + 8},-262! ${w - 8},-262! ${w - 10},-74! 0,-68 ${-w + 10},-74!`; p.fill(X(s), l.sock ? l.sock.base : SKIN.base); p.clip(X(s), () => { p.fill('-100,-272! 100,-272! 100,-112! 0,-100 -100,-112!', l.sock && !l.low ? l.sock.shade : SKIN.shade); if (l.low) { p.fill('-100,-96! 0,-90 100,-96! 100,0! -100,0!', l.sock.base); } }); p.line(X(`${-w + 8},-262 ${-w + 10},-74! 0,-68 ${w - 10},-74! ${w - 8},-262`), BK, 27); }
  else { // the bare foot of 7.jpeg: round, no more
    const s = `${-w - 2},-262! ${-w - 2},-112 ${-w + 4},-62 -34,-24 2,-15 36,-25 ${w - 4},-64 ${w + 2},-112 ${w + 2},-262!`; p.fill(X(s), SKIN.base); p.clip(X(s), () => p.fill('-100,-272! 100,-272! 100,-96! 0,-84 -100,-98!', SKIN.shade)); p.line(X(s.replace(/!/g, ''))); }
}
