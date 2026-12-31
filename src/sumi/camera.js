// The camera is choreographed in bars, so a seek goes straight to its shot.
// It starts on bare paper, moves inside as the first section ends, takes a
// new view at each section, goes in to the sun as the light breaks with the
// last big entrance, opens out to the whole picture and, in the outro, steps
// back to see it framed on the wall.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
function smoothstep(x, lo, hi) {
  if (hi <= lo) return x >= hi ? 1 : 0;
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}

const BIG = ["drop", "drop1", "drop2", "chorus", "peak", "storm", "final", "climax", "triumph", "hook", "boss",
  "victory", "clash", "drive", "gold", "dawn", "thaw", "theme2", "double", "speed"];
const END = ["outro", "coda", "credits", "tag", "lastcall", "mended", "ebb"];

// A view is a centre on the page and half the height of page it takes in.
// `x` runs towards the great peak. WHOLE fills the frame with the picture;
// WALL stands far enough back to see it framed.
export const PAPER = { x: 0, y: 0, half: 5.3 };
export const WHOLE = { x: 0, y: 0, half: 5.75 };
export const WALL = { x: 0, y: -0.1, half: 8.35 };
const LIGHT = { x: -0.4, y: 1.5, half: 3.3 };
const VIEWS = [
  { x: -0.3, y: 0.3, half: 5.0 }, // the whole valley
  { x: 2.7, y: 1.3, half: 3.5 }, // the great peak and its fall
  { x: -3.0, y: 0.1, half: 3.9 }, // under the great tree
  { x: 2.9, y: -1.2, half: 3.1 }, // the village
  { x: -0.7, y: -1.5, half: 3.4 }, // the boat on the lake
  { x: -1.6, y: 1.6, half: 3.7 }, // the far ranges and the cranes
];

/** The bars that matter: where we go inside, each cut, the flood and the return. */
export function plan(info, bars) {
  const loop = !info.length;
  const sections = (info.sections ?? []).filter((s) => s.start < bars).sort((a, b) => a.start - b.start);
  const climax = sections.findLast(({ type, start }) => BIG.includes(type) && start >= bars * 0.46 && start <= bars * 0.8);
  const peak = climax ? climax.start : Math.round(bars * 0.65);
  const ending = sections.findLast(({ type, start }) => END.includes(type) && start > peak);
  const outro = loop ? bars - 5 : ending ? ending.start : Math.round(bars * 0.92);
  const intro = clamp(sections[1]?.start ?? 8, 4, Math.max(4, Math.min(16, bars * 0.2)));
  let cuts = sections.map((s) => s.start).filter((bar) => bar > intro && bar < outro - 2);
  if (cuts.length < 2) {
    cuts = [];
    for (let bar = intro + 16; bar < outro - 4; bar += 16) cuts.push(bar);
  }
  return { loop, bars, intro, peak, outro, cuts: [intro, ...cuts, outro], flood: peak * 16 };
}

export function direct(info, bars) {
  const { loop, intro, peak, outro, cuts } = plan(info, bars);
  const span = Math.max(2, Math.min(8, bars * 0.07));
  return (step, calm = false) => {
    const pos = step / 16;
    const bar = loop ? pos - Math.floor(pos / bars) * bars : clamp(pos, 0, bars);
    const wash = loop ? smoothstep(bar, bars - 2, bars) : 0;
    const damp = loop ? 1 - smoothstep(bar, 0, 3) : 0;
    const flood = smoothstep(bar, peak - 0.25, peak + span * 0.6);
    const dry = loop ? 0 : smoothstep(bar, outro, bars);
    // The seal goes on in the last bars, once the picture is done.
    const stamp = smoothstep(bar, bars - (loop ? 3.2 : Math.min(3, (bars - outro) * 0.4)), bars - (loop ? 2.9 : Math.min(2.6, (bars - outro) * 0.34)));
    const rest = { flood, dry, wash, damp, stamp };
    if (calm) return { ...WHOLE, inside: 0, wall: 0, ...rest };

    // Creep towards the next view through a section, then glide the rest
    // of the way over its last bars to land on the downbeat.
    let i = 0;
    while (i < cuts.length - 2 && bar >= cuts[i + 1]) i++;
    const from = VIEWS[i % VIEWS.length], to = VIEWS[(i + 1) % VIEWS.length];
    const length = Math.max(1, cuts[i + 1] - cuts[i]), t = clamp((bar - cuts[i]) / length, 0, 1);
    const w = 0.3 * t + 0.7 * smoothstep(t, 1 - Math.min(0.55, 3 / length), 1);
    // In to the light as it breaks, then slowly back until the whole
    // picture is in view; the outro steps away from the wall.
    const near = smoothstep(bar, peak - 3, peak), open = smoothstep(bar, peak + span * 0.5, lerp(peak, outro, 0.8));
    const start = 1 - smoothstep(bar, intro * 0.35, intro);
    const wall = loop ? 0 : smoothstep(bar, outro - 1, Math.min(bars - 1, outro + Math.max(3, (bars - outro) * 0.6)));
    const view = {};
    for (const key of ["x", "y", "half"]) {
      let value = lerp(lerp(from[key], to[key], w), PAPER[key], start);
      value = lerp(value, lerp(LIGHT[key], WHOLE[key], open), near);
      if (loop) value = lerp(value, PAPER[key], smoothstep(bar, bars - 4, bars - 1.5));
      view[key] = value;
    }
    return { ...view, inside: clamp((WHOLE.half - view.half) / 2.6, 0, 1), wall, ...rest };
  };
}

/**
 * The view fitted to the window. In front of the picture its edge stays out
 * of the frame at any shape of window; stepping away, the whole of the
 * mount comes in.
 */
export function frame(view, aspect, side = 1) {
  const hold = (v, room) => clamp(v, -Math.max(0, room), Math.max(0, room));
  const close = Math.min(view.half, 5.95, 7.95 / aspect);
  const x = hold(view.x * side, 7.95 - close * aspect), y = hold(view.y, 5.95 - close);
  const half = lerp(close, WALL.half * Math.max(1, (4 / 3) / aspect), view.wall ?? 0);
  return { x: lerp(x, WALL.x, view.wall ?? 0), y: lerp(y, WALL.y, view.wall ?? 0), half, wide: half * aspect };
}
