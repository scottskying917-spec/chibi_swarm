// How the four walk, from parts of their own pictures. Pure: no imports, no clock. All in points of the 480 x 480 square of a pose.
const TAU = 2 * Math.PI;
const mod = (p) => ((p % 1) + 1) % 1;
const soft = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Each in their own way. `step`: how far a foot goes from the middle, sideways (up or down it is half of that, along the
 * ground); `lift`: how high it is carried; `heel` and `toe`: how far it is tipped leaving the ground and coming to it,
 * in radians.
 */
const GAIT = {
  claude: { step: 14, lift: 7, heel: 0.3, toe: 0.1 },
  gemini: { step: 17, lift: 9, heel: 0.2, toe: 0.13 },
  grok: { step: 14, lift: 8, heel: 0.26, toe: 0.2 },
};
/** Where the soles are in the parts as they were cut (the middle of each), how far each is moved to stand right in mid-stride, and half the length of a sole. */
const FEET = {
  claude: {
    dl: { near: [246, 436, 0, 0], far: [208, 436, 0, 0], sole: 17 },
    dr: { near: [236, 436, 0, 0], far: [272, 435, 0, 0], sole: 17 },
    ul: { near: [210, 436, 0, 0], far: [252, 434, 0, 0], sole: 17 },
    ur: { near: [268, 436, 0, 0], far: [226, 436, 0, 0], sole: 17 },
  },
  gemini: {
    dl: { near: [250, 437, 3, 0], far: [198, 436, 0, 0], sole: 18 },
    dr: { near: [231, 437, -13, 0], far: [283, 436, 0, 0], sole: 18 },
    ul: { near: [209, 438, 4, 0], far: [257, 437, -2, -2], sole: 18 },
    ur: { near: [270, 438, -4, 0], far: [215, 435, 2, 0], sole: 18 },
  },
  grok: {
    dl: { near: [259, 437, -4, 0], far: [186, 437, 4, 0], sole: 21 },
    dr: { near: [222, 437, 4, 0], far: [295, 437, -4, 0], sole: 21 },
    ul: { near: [210, 437, 0, 0], far: [280, 437, 0, 0], sole: 18 },
    ur: { near: [270, 437, 0, 0], far: [210, 437, 0, 0], sole: 18 },
  },
};
/**
 * The free arms, each of one piece. `at`: the shoulder it turns about, `with`: the leg on its side (it goes against that one),
 * `to`: how far it is turned from where it is in the drawing, flung back, hanging and forward, `late`: how far it is behind the leg.
 */
const ARMS = {
  claude: {
    dl: { armn: { at: [307, 268], with: 'near', to: [0.01, 0.13, 0.27], late: 0.05 } },
    dr: { armn: { at: [309, 264], with: 'far', to: [0.23, 0.115, 0], late: 0.05 } },
    ul: { armn: { at: [176, 262], with: 'near', to: [-0.12, 0, 0.12], late: 0.05 } },
  },
  gemini: {
    dl: { armf: { at: [164, 282], with: 'far', to: [-0.28, -0.08, 0.12], late: 0.02 }, armn: { at: [304, 284], with: 'near', to: [-0.12, 0.07, 0.26], late: 0.1 } },
    dr: { armn: { at: [176, 284], with: 'near', to: [0.12, -0.07, -0.26], late: 0.1 }, armf: { at: [315, 283], with: 'far', to: [0.28, 0.08, -0.12], late: 0.02 } },
    ul: { armn: { at: [166, 296], with: 'near', to: [-0.2, 0, 0.22], late: 0.02 }, armf: { at: [307, 302], with: 'far', to: [0, 0.14, 0.3], late: 0.1 } },
    ur: { armn: { at: [306, 297], with: 'near', to: [0.2, 0, -0.22], late: 0.02 }, armf: { at: [173, 303], with: 'far', to: [0, -0.14, -0.3], late: 0.1 } },
  },
};
/** How an arm goes from one end (-1) to the other (1), `t` of the way round in radians. Claude evenly, as she was taught. Gemini is flung forward, comes back slower and shakes a little. */
const FLING = {
  claude: (t) => -Math.cos(t),
  gemini: (t) => -(Math.cos(t) + 0.2 * Math.sin(2 * t) - 0.08 * Math.cos(3 * t)) / 1.04,
};
/** To and fro with a little rest at each end. */
const hang = (x) => Math.tanh(1.7 * x) / Math.tanh(1.7);
/**
 * How the figure bears itself, over what the app does with all of it (`gait` in characters.json): `lean` in radians about the
 * feet, `sway` in points sideways, at `t` (the phase in radians). `way`: 1 if it walks to the right; `side`: 1 if the foot that
 * stands on the ground at a quarter is the right one of the picture. The legs stay where they are: everything above them is carried.
 */
const BEARING = {
  // She storms ahead: always well forward, and rocks less than the app has it.
  gemini: (t, way) => ({ lean: 0.055 * way - 0.028 * Math.sin(t), sway: 0 }),
  // A brat who takes their time: leaned back, the weight thrown over the foot that stands, and there it stays a moment.
  grok: (t, way, side) => ({ lean: -0.026 * way + 0.062 * side * hang(Math.sin(t)) - 0.05 * Math.sin(t), sway: 4 * side * hang(Math.sin(t - 0.2)) }),
};
/** A part as it is carried by one who leans and sways: about the middle between the feet. */
function carried(one, { lean, sway }) {
  const [cx, cy] = [240, 440], x = one.px + one.dx - cx, y = one.py + one.dy - cy, C = Math.cos(lean), N = Math.sin(lean);
  return { ...one, dx: cx + x * C - y * N + sway - one.px, dy: cy + x * N + y * C - one.py, turn: one.turn + lean };
}
/** What is in a figure and in which order, the farthest first. `back`, `body` and `front` are the figure itself: they give, and lean and sway where the one who walks does (`carried`). */
const LEGS = ['far', 'near', 'body'], DEEP = ['back', ...LEGS], ARMED = [...LEGS, 'armn', 'front'];
const ORDER = { claude: { dl: ARMED, dr: ARMED, ul: ARMED, ur: LEGS }, gemini: { d: ['back', ...LEGS, 'armf', 'armn', 'front'], u: ['armf', ...LEGS, 'armn', 'front'] }, grok: { d: DEEP, u: DEEP } };

/** One foot, `p` of the way through its own stride: it comes down before the body at 0, leaves the ground behind it at 0.5. */
function foot(g, p) {
  if (p < 0.5) return { along: 1 - 4 * p, up: 0, tip: g.toe * (1 - soft(0, 0.11, p)) - g.heel * 0.55 * soft(0.36, 0.5, p) ** 1.5 };
  const u = (p - 0.5) * 2;
  // It goes on as fast as it went, turns and overtakes the body, and is already on its way back as it comes down.
  const along = -1 - 2 * u + 12 * u * u - 8 * u * u * u;
  const tip = u < 0.25 ? -g.heel * (0.55 + 0.45 * soft(0, 0.25, u)) : -g.heel + (g.heel + g.toe) * soft(0.25, 0.96, u);
  return { along, up: g.lift * Math.sin(Math.PI * u) ** 2 * (1 + 0.35 * Math.cos(Math.PI * u)), tip };
}

// ---- GPT: a walk of her own ----------------------------------------------------------------------------------------
/**
 * Her legs turn at the ankle and her arms bend at the elbow, so there are more parts: `far`, `farsole`, `farfoot` (leg, sole,
 * foot with its anklet), the same for `near`, `bell`, `arm`, `cap` (the wide sleeve, the forearm with the fist, the end of
 * the short sleeve) with `f` for the arm at the left of the picture and `n` for the one at the right, and the `shawl`.
 * Legs: `sole` where the sole is in the drawing, `ankle`, `hip`, `by` how far it is moved to stand right in mid-stride,
 * `out` the side to which the toes point when it is put down. Arms: `s` shoulder, `e` elbow as the cap is drawn, `at` and `is` the elbow
 * and the way to the fist in the drawing of the forearm, `up` and `fore`: the angles of both, flung back, hanging, forward.
 */
const STRIDE = { step: 20, lift: 9, heel: 0.07, toe: 0.16, sole: 5 };
const GPT = {
  dl: {
    order: ['back', 'bellf', 'armf', 'capf', 'shawl', 'far', 'farsole', 'farfoot', 'near', 'nearsole', 'nearfoot', 'body', 'belln', 'armn', 'capn', 'front'],
    far: { sole: [185, 438], ankle: [184.8, 412], hip: [181, 338], by: [-14, -3], out: 1 }, near: { sole: [258, 438], ankle: [257.6, 405], hip: [262, 330], by: [17, 7], out: 1, toe: 0.14, lift: 7 },
    f: { s: [165, 289], e: [158, 301], at: [159, 301], is: 202.6, up: [98, 111, 124], fore: [102, 122, 148], with: 'far' }, n: { s: [297, 284], e: [313.6, 299.6], at: [295, 307], is: 200.8, up: [52, 70, 94], fore: [62, 92, 138], with: 'near' },
    shawl: [166, 338, 'far', -0.0032, 0],
  },
  dr: {
    order: ['back', 'shawl', 'far', 'farsole', 'farfoot', 'near', 'nearsole', 'nearfoot', 'body', 'bellf', 'armf', 'capf', 'belln', 'armn', 'capn', 'front'],
    far: { sole: [278, 437.5], ankle: [277.6, 404.5], hip: [272, 330], by: [15, 4], out: -1, toe: 0.14, lift: 7 }, near: { sole: [205, 437.5], ankle: [204.8, 411.5], hip: [201, 338], by: [-14, 2], out: -1 },
    f: { s: [180, 289], e: [172, 303], at: [295, 307], is: 200.8, up: [128, 110, 86], fore: [118, 88, 42], with: 'near' }, n: { s: [316, 288], e: [329.8, 299.6], at: [326.6, 304.4], is: -39.5, up: [82, 69, 56], fore: [78, 58, 32], with: 'far' },
    shawl: [186, 338, 'near', -0.0032, 0],
  },
  ul: {
    order: ['back', 'armf', 'armn', 'shawl', 'far', 'farsole', 'farfoot', 'near', 'nearsole', 'nearfoot', 'body'], step: 22, heel: 0.2, toe: 0.14, sole: 7, behind: true,
    far: { sole: [280.6, 437], ankle: [280.6, 404], hip: [270, 340], aim: [280.6, 340], by: [-6, -3], out: 1 }, near: { sole: [196.6, 437], ankle: [196.6, 404], hip: [173, 350], aim: [196.6, 350], by: [-10, 0], out: 1 },
    f: { s: [330, 300], at: [305.7, 312], is: -32.6, fore: [48, 72, 96], with: 'far' }, n: { s: [160, 300], at: [160, 300], is: 204.7, fore: [94, 116, 142], with: 'near' },
    shawl: [152, 362, 'near', -0.006, 0.04],
  },
  ur: {
    order: ['back', 'armf', 'armn', 'shawl', 'far', 'farsole', 'farfoot', 'near', 'nearsole', 'nearfoot', 'body'], step: 22, heel: 0.2, toe: 0.14, sole: 7, behind: true,
    far: { sole: [197, 436.8], ankle: [197, 403.8], hip: [208, 340], aim: [197, 340], by: [6, -3], out: -1 }, near: { sole: [283.2, 436.8], ankle: [283.2, 403.8], hip: [307, 350], aim: [283.2, 350], by: [10, 0], out: -1 },
    f: { s: [146, 300], at: [160, 300], is: 204.7, fore: [132, 108, 84], with: 'far' }, n: { s: [320, 300], at: [305.7, 312], is: -32.6, fore: [86, 64, 38], with: 'near' },
    shawl: [327, 360, 'near', -0.006, -0.04],
  },
};
const RAD = Math.PI / 180;
/** Through three values, at -1, 0 and 1. */
const bent = ([a, b, c], x) => b + ((c - a) / 2) * x + ((a + c) / 2 - b) * x * x;
/** Her foot, `p` of the way through its own stride: put down with the toes up at 0, flat at once, off the ground at 0.5 with the heel first. */
function stride(g, p, lift) {
  const u = (p - 0.5) * 2;
  const heel = g.heel * (p < 0.5 ? 0.75 * soft(0.33, 0.5, p) ** 1.4 : (0.75 + 0.25 * soft(0, 0.2, u)) * (1 - soft(0.2, 0.62, u))), toe = g.toe * (p < 0.5 ? 1 - soft(0, 0.13, p) : soft(0.5, 0.92, u));
  if (p < 0.5) return { along: 1 - 4 * p, up: 0, heel, toe };
  return { along: -1 - 2 * u + 12 * u * u - 8 * u * u * u, up: lift * Math.sin(Math.PI * u) ** 2 * (1 + 0.35 * Math.cos(Math.PI * u)), heel, toe };
}
/** To and fro at nearly the same speed all the way, soft at the ends: what goes far does not drop in the middle. */
const evenly = (x) => Math.asin(0.92 * x) / Math.asin(0.92);
const turned = ([x, y], [px, py], a) => [px + (x - px) * Math.cos(a) - (y - py) * Math.sin(a), py + (x - px) * Math.sin(a) + (y - py) * Math.cos(a)];
function gptWalk(view, phase, high) {
  const v = { ...STRIDE, ...GPT[view] }, g = v, way = view[1] === 'l' ? -1 : 1, down = view[0] === 'd' ? 0.5 : -0.5, made = {};
  const put = (part, from, to, turn) => { made[part] = { part, dx: to[0] - from[0], dy: to[1] - from[1], turn, px: from[0], py: from[1] }; };
  const ankle = {};
  for (const [part, p] of [['far', phase], ['near', phase + 0.5]]) {
    const { sole, ankle: joint, hip, aim = hip, by, out, toe: tip = g.toe, lift = g.lift } = v[part], { along, up, heel, toe } = stride({ ...g, toe: tip }, mod(p), lift), turn = way * heel + out * toe, slid = g.sole * (g.behind ? soft(0.15, 1, heel / g.heel) : soft(0.1, 1, toe / tip)), sin = Math.abs(Math.sin(turn)), cos = Math.cos(turn);
    // Tipped, it stands on its heel, on its toe or on the edge of the sole: it is raised by what would be in the ground.
    const raised = Math.max(22 * sin, (slid - 20) * cos + Math.hypot(23 * sin, 20 * cos)), at = [sole[0] + by[0] + way * g.step * along, sole[1] + by[1] + down * g.step * along - up - raised + high];
    const a = turned([at[0] + joint[0] - sole[0], at[1] + joint[1] - sole[1]], at, turn); ankle[part] = a[0] - joint[0];
    put(part + 'foot', sole, at, turn); put(part + 'sole', sole, [at[0] - Math.sin(turn) * slid, at[1] + cos * slid], turn);
    put(part, joint, a, Math.atan2(hip[1] - a[1], hip[0] - a[0]) - Math.atan2(aim[1] - joint[1], aim[0] - joint[0]));
  }
  for (const side of ['f', 'n']) {
    const { s, e, at, is, up, fore, with: leg } = v[side], swung = (late) => -Math.cos(TAU * (phase - late) + (leg === 'near' ? Math.PI : 0)), upper = evenly(swung(0.02)), c = evenly(swung(0.05)), late = swung(0.12);
    if (!e) { put('arm' + side, at, s, (bent(fore, c) - is) * RAD); continue; }
    const rest = Math.atan2(e[1] - s[1], e[0] - s[0]), a = bent(up, upper) * RAD, long = Math.hypot(e[0] - s[0], e[1] - s[1]), elbow = [s[0] + Math.cos(a) * long, s[1] + Math.sin(a) * long];
    put('cap' + side, s, s, a - rest); put('arm' + side, at, elbow, (bent(fore, c) - is) * RAD); put('bell' + side, e, elbow, way * (v[side].trail ?? 0.18) * late);
  }
  const [x, y, leg, much, always] = v.shawl;
  made.shawl = { part: 'shawl', dx: 0, dy: 0, turn: much * ankle[leg] + always, px: x, py: y, gives: true };
  return v.order.map((part) => made[part] ?? { part, dx: 0, dy: 0, turn: 0, px: 240, py: 440, gives: true });
}

/** The parts of a figure at `phase` of its stride (0 to 1, round and round), the farthest first, and how what is loose gives. `high`: how high the whole of it is carried just then; its feet stay on the ground. */
export function walkAt(character, view, phase, high = 0) {
  if (character === 'gpt' && GPT[view]) return { parts: gptWalk(view, phase, high), swing: swingOf(character, view) };
  const g = GAIT[character], f = FEET[character][view], way = view[1] === 'l' ? -1 : 1, down = view[0] === 'd' ? 0.5 : -0.5;
  const leg = (part, p) => {
    const [x, y, mx, my] = f[part], { along, up, tip } = foot(g, mod(p)), step = f.step ?? g.step;
    // Tipped, a foot stands on its heel or on its toe: it is raised by what would be in the ground.
    return { part, dx: mx + way * step * along, dy: my + down * step * along - up - f.sole * Math.abs(Math.sin(tip)) * 0.9 + high, turn: -way * tip, px: x, py: y };
  };
  // An arm goes against the leg of its side, a little after it.
  const arm = (part) => {
    const { at: [px, py], with: side, to, late } = ARMS[character][view][part];
    return { part, dx: 0, dy: 0, turn: bent(to, FLING[character](TAU * (phase - late) + (side === 'near' ? Math.PI : 0))), px, py };
  };
  const bearing = BEARING[character]?.(TAU * phase, way, f.far[0] > f.near[0] ? 1 : -1), above = (one) => (bearing ? carried(one, bearing) : one);
  const still = (part) => ({ part, dx: 0, dy: 0, turn: 0, px: 240, py: 440, gives: true });
  const parts = (ORDER[character][view] ?? ORDER[character][view[0]]).map((part) => (part === 'far' ? leg(part, phase) : part === 'near' ? leg(part, phase + 0.5) : above(part.startsWith('arm') ? arm(part) : still(part))));
  return { parts, swing: swingOf(character, view) };
}

// ---- What is loose -------------------------------------------------------------------------------------------------
/**
 * `hem`: from which height the skirt gives and where it ends, how much at the hem. `loose`: the ends of hair, tails and wings:
 * [x, y, how wide, how high, how much]. The rest of the figure is firm.
 */
const LOOSE = {
  claude: {
    dl: { box: [66, 37, 348, 377], hem: [318, 405, 0.75], loose: [[70, 340, 50, 110, 0.7], [405, 335, 50, 110, 0.7], [400, 222, 45, 60, 0.5]] },
    dr: { box: [66, 37, 348, 377], hem: [318, 405, 0.75], loose: [[80, 340, 60, 110, 0.7], [405, 335, 48, 110, 0.7], [400, 220, 40, 60, 0.5]] },
    ul: { box: [91, 37, 323, 377], hem: [318, 405, 0.75], loose: [[300, 345, 110, 120, 0.65], [405, 330, 60, 110, 0.6], [180, 225, 45, 60, 0.35]] },
    ur: { box: [65, 37, 323, 377], hem: [318, 405, 0.75], loose: [[175, 345, 110, 120, 0.65], [65, 330, 60, 110, 0.6], [70, 218, 45, 60, 0.45]] },
  },
  gpt: {
    dl: { box: [71, 37, 337, 400], hem: [335, 425, 0.9], loose: [[95, 330, 45, 80, 0.35], [385, 310, 50, 90, 0.4], [388, 235, 35, 75, 0.5], [395, 390, 70, 60, 0.7]] },
    dr: { box: [70, 38, 346, 398], hem: [335, 425, 0.9], loose: [[78, 310, 50, 90, 0.4], [385, 310, 45, 90, 0.35], [395, 235, 35, 75, 0.5], [70, 390, 75, 60, 0.7]] },
    ul: { box: [96, 37, 303, 402], hem: [335, 425, 0.9], loose: [[100, 340, 50, 50, 0.3], [205, 245, 35, 80, 0.4], [270, 365, 110, 110, 0.5], [392, 310, 55, 90, 0.45], [395, 385, 80, 60, 0.7]] },
    ur: { box: [72, 37, 317, 401], hem: [335, 425, 0.9], loose: [[380, 340, 50, 50, 0.3], [75, 235, 35, 80, 0.5], [215, 365, 110, 110, 0.5], [75, 310, 55, 90, 0.45], [72, 385, 80, 60, 0.7]] },
  },
  gemini: {
    dl: { box: [77, 36, 327, 391], hem: [325, 385, 0.6], loose: [[80, 345, 48, 110, 0.6], [395, 345, 55, 110, 0.6], [250, 45, 35, 40, 0.3], [130, 420, 60, 60, 0.5]] },
    dr: { box: [76, 35, 328, 393], hem: [325, 385, 0.6], loose: [[75, 345, 50, 110, 0.6], [400, 345, 48, 110, 0.6], [215, 48, 35, 40, 0.3], [360, 420, 60, 60, 0.5]] },
    ul: { box: [95, 36, 307, 386], hem: [325, 385, 0.6], loose: [[270, 312, 140, 90, 0.55], [395, 305, 50, 90, 0.6], [125, 285, 30, 60, 0.3], [208, 45, 35, 40, 0.3], [345, 405, 60, 60, 0.5]] },
    ur: { box: [77, 35, 308, 387], hem: [325, 385, 0.6], loose: [[210, 312, 140, 90, 0.55], [80, 305, 50, 90, 0.6], [345, 290, 30, 60, 0.3], [207, 45, 35, 40, 0.3], [110, 405, 60, 60, 0.5]] },
  },
  grok: {
    dl: { box: [44, 37, 393, 402], hem: [335, 425, 0.6], loose: [[75, 350, 55, 150, 0.8], [405, 350, 65, 150, 0.8], [48, 185, 45, 45, 0.25], [420, 185, 45, 45, 0.25]] },
    dr: { box: [44, 37, 393, 402], hem: [335, 425, 0.6], loose: [[60, 350, 65, 150, 0.8], [425, 350, 60, 150, 0.8], [54, 185, 45, 45, 0.25], [426, 185, 45, 45, 0.25]] },
    ul: { box: [48, 37, 388, 392], hem: [335, 425, 0.6], loose: [[62, 350, 60, 150, 0.8], [410, 350, 70, 150, 0.8], [50, 185, 45, 45, 0.25], [415, 185, 45, 45, 0.25]] },
    ur: { box: [39, 37, 385, 407], hem: [335, 425, 0.6], loose: [[50, 350, 65, 150, 0.8], [410, 350, 70, 150, 0.8], [48, 185, 45, 45, 0.25], [415, 185, 45, 45, 0.25]] },
  },
};
/**
 * Grok has no arm free: the one hand holds up the skirt, the other lies on the hip. So nothing is cut there, the drawing gives:
 * `skirt`: the hand with what it holds goes to and fro about the shoulder, `hip`: the hand stays and the elbow gives a little.
 * `from` the shoulder, `hand` the hand, `at` the elbow and `round` how far about it, `to`: how far it goes forward (and as far
 * back), `with`: the leg on its side, `late`: how far it is behind the leg.
 */
const HELD = {
  grok: {
    dl: { skirt: { from: [288, 285], hand: [348, 322], to: [-4.4, 7], with: 'near', late: 0.07 }, hip: { at: [131, 312], round: [34, 48], to: [-3.6, -0.8], with: 'far', late: 0.1 } },
    dr: { skirt: { from: [324, 285], hand: [384, 322], to: [4.4, -7], with: 'far', late: 0.07 }, hip: { at: [167, 312], round: [34, 48], to: [3.4, 0.8], with: 'near', late: 0.1 } },
    ul: { skirt: { from: [186, 283], hand: [130, 320], to: [-4.2, -6.8], with: 'near', late: 0.07 }, hip: { at: [318, 306], round: [34, 48], to: [-3, -0.8], with: 'far', late: 0.1 } },
    ur: { skirt: { from: [178, 281], hand: [122, 318], to: [4.2, 6.8], with: 'far', late: 0.07 }, hip: { at: [334, 312], round: [36, 50], to: [3.4, 0.8], with: 'near', late: 0.1 } },
  },
};
/** How much a point goes with the hand that holds the skirt: none at the shoulder, all of it at the hand, less towards the hem. */
function withSkirt({ from: [sx, sy], hand: [hx, hy] }, x, y) {
  const along = Math.max(0, Math.min(1, (x - sx) / (hx - sx))), past = Math.abs(hx - sx) + 24;
  return along ** 1.2 * soft(past + 46, past, (x - sx) * Math.sign(hx - sx)) * (y < hy ? soft(sy - 46, sy + 8, y) : 1 - 0.6 * soft(hy + 10, hy + 100, y));
}
const byHip = ({ at: [ex, ey], round: [rx, ry] }, x, y) => soft(1, 0.1, Math.hypot((x - ex) / rx, (y - ey) / ry));
/** How far the ends of what is loose go to each side, in their own way; a hem goes `HEM`. */
const SIDE = { claude: 8, gpt: 10, gemini: 11, grok: 14 }, HEM = 5;
/** The net is finer where arms go with it. A weight holds two things: up to 1 how loose a point is, and in twos on top of it how much of an arm it goes with (`PART` steps for each arm). */
const COLS = 13, ROWS = 17, FINE = [25, 33], PART = 400, made = {};
/** The same for every phase: a grid of points over `box`, `weight` row by row; `side` and `rise` are the most a point of weight 1 goes. */
function swingOf(character, view) {
  return (made[character + view] ??= (() => {
    const { box, hem: [from, to, most], loose } = LOOSE[character][view], [x0, y0, w, h] = box, weight = [], held = HELD[character]?.[view], [cols, rows] = held ? FINE : [COLS, ROWS];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + (w * c) / (cols - 1), y = y0 + (h * r) / (rows - 1); let k = ((most * HEM) / SIDE[character]) * Math.max(0, Math.min(1, (y - from) / (to - from))) ** 1.6;
      for (const [cx, cy, rx, ry, m] of loose) k = Math.max(k, m * soft(1, 0, Math.hypot((x - cx) / rx, (y - cy) / ry)));
      // The hair beside the hand goes its own way: the more a point is loose, the less it goes with an arm.
      const less = (much, { to }) => Math.round((PART - 1) * Math.min(much, Math.max(0, 11 - 1.05 * k * SIDE[character]) / Math.hypot(...to))), [skirt, hip] = held ? [less(withSkirt(held.skirt, x, y), held.skirt), less(byHip(held.hip, x, y), held.hip)] : [0, 0];
      weight.push(Math.round(k * 1000) / 1000 + 2 * (skirt > 0 ? skirt : hip > 0 ? PART + hip : 0));
    }
    return Object.freeze({ cols, rows, box, weight, side: SIDE[character], rise: SIDE[character] * 0.32, lag: 1.1, ...(held && { held: [held.skirt, held.hip] }) });
  })());
}
/** How far a point of that weight has gone at `phase`: sideways once a stride, up and down once a step. */
export function giveAt(swing, weight, phase) {
  const arm = Math.floor(weight / 2), loose = weight - 2 * arm, t = TAU * phase - swing.lag * loose, gone = [loose * swing.side * Math.sin(t), loose * swing.rise * Math.sin(2 * t)];
  if (arm === 0) return gone;
  const { to, with: leg, late } = swing.held[Math.floor(arm / PART)], far = ((arm % PART) / (PART - 1)) * hang(-Math.cos(TAU * (phase - late) + (leg === 'near' ? Math.PI : 0)));
  return [gone[0] + to[0] * far, gone[1] + to[1] * far];
}
