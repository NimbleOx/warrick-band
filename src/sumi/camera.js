// The camera is choreographed in bars, so a seek goes straight to its shot.
// It starts on the flat sheet, moves inside as the first section ends, takes
// a new view at each section, pushes towards the sun as colour arrives with
// the last big entrance, and backs out to the finished sheet in the outro.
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

// Where the camera stands (page units, `z` in front of the sheet) and half
// the height of the sheet it sees. From far away the layers hardly part;
// close in, the banks slide across the mountains.
export const FLAT = { x: 0, y: 0, z: 80, half: 6.75 };
const STILL = { x: 0, y: 0, z: 80, half: 6.2 };
const PUSH = { x: -0.7, y: 0.75, z: 7.5, half: 2.7 };
const VIEWS = [
  { x: -0.9, y: -0.5, z: 19, half: 4.3 }, // the whole valley
  { x: 1.9, y: -1.0, z: 12.5, half: 3.3 }, // the lake, the boat and the pavilion
  { x: -2.7, y: -0.3, z: 11.5, half: 3.5 }, // under the pines
  { x: 0.7, y: 0.8, z: 15, half: 3.7 }, // the far peaks
  { x: 2.5, y: -1.7, z: 10.5, half: 3.1 }, // the bamboo and the willow
  { x: -0.5, y: -1.3, z: 12, half: 3.3 }, // out over the water
];

/** The bars that matter: where we go inside, each cut, the flood and the return. */
export function plan(info, bars) {
  const loop = !info.length;
  const sections = (info.sections ?? []).filter((s) => s.start < bars).sort((a, b) => a.start - b.start);
  const climax = sections.findLast(({ type, start }) => BIG.includes(type) && start >= bars * 0.46 && start <= bars * 0.8);
  const peak = climax ? climax.start : Math.round(bars * 0.65);
  const ending = sections.findLast(({ type, start }) => END.includes(type) && start > peak);
  const outro = loop ? bars - 4 : ending ? ending.start : Math.round(bars * 0.92);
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
    const flood = smoothstep(bar, peak, peak + span);
    const dry = loop ? 0 : smoothstep(bar, outro, bars);
    const damp = loop ? 1 - smoothstep(bar, 0, 3) : 0;
    if (calm) return { ...STILL, page: 1, push: 0, flood, dry, wash, damp };

    // Creep towards the next view through a section, then glide the rest
    // of the way over its last two bars to land on the downbeat.
    let i = 0;
    while (i < cuts.length - 2 && bar >= cuts[i + 1]) i++;
    const from = VIEWS[i % VIEWS.length], to = VIEWS[(i + 1) % VIEWS.length];
    const length = Math.max(1, cuts[i + 1] - cuts[i]);
    const t = clamp((bar - cuts[i]) / length, 0, 1);
    const w = 0.24 * t + 0.76 * smoothstep(t, 1 - Math.min(0.5, 2 / length), 1);
    const push = smoothstep(bar, peak - 2, peak + span) * (1 - smoothstep(bar, outro - 2, outro + 1));
    // A loop is back on the flat sheet before the water crosses it.
    const page = Math.max(1 - smoothstep(bar, intro * 0.3, intro),
      smoothstep(bar, outro, loop ? bars - 2 : Math.min(bars - 0.5, outro + 6)));
    const view = {};
    for (const key of ["x", "y", "half"]) {
      const inside = lerp(lerp(from[key], to[key], w), PUSH[key], 0.72 * push);
      view[key] = lerp(inside, FLAT[key], page);
    }
    // Distance eases in octaves, so the long pull back from the sheet
    // doesn't spend all its speed in the first bar.
    const near = Math.log(lerp(from.z, to.z, w)) + (Math.log(PUSH.z) - Math.log(lerp(from.z, to.z, w))) * 0.72 * push;
    view.z = page >= 1 ? FLAT.z : Math.exp(lerp(near, Math.log(FLAT.z), page));
    return { ...view, page, push, flood, dry, wash, damp };
  };
}

/** Keep the edge of the sheet out of an inside view; widen for a narrow frame. */
export function frame(view, aspect) {
  const half = view.half * Math.max(1, (4 / 3) / aspect);
  const wide = half * aspect;
  const x = clamp(view.x, -Math.max(0, 7.9 - wide), Math.max(0, 7.9 - wide));
  const y = clamp(view.y, -Math.max(0, 5.9 - half), Math.max(0, 5.9 - half));
  return { x, y, z: view.z, half, wide, fov: (360 / Math.PI) * Math.atan(half / view.z) };
}
