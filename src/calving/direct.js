// The shot list. Everything here is counted in bars, so a seek (even with
// Play off) lands on the right shot, the right hour and the right state of
// the ice. A looping song comes back round to its opening composition.
import { clamp, hash, lerp, ramp } from "./shape.js";

const BIG = /^(drop\d?|chorus|peak|storm|final|climax|triumph|hook|thaw|boss|victory|theme2|ride|heat|gold|mended)$/;
const QUIET = /^(intro|outro|breakdown|bridge|break|interlude|verse|coda|alone|prologue|lament|ebb|pre|hints)$/;
const OUT = /^(outro|coda|credits|lastcall|tag|dawn)$/;

// Each shot is a slow move from t = 0 to 1. `s` mirrors it left to right.
const SHOTS = {
  // Far out and low: the shelf runs away into the mist under a big sky.
  establish: (t, s) => ({ pos: [s * (-150 + 14 * t), 3.5, 215 - 8 * t], look: [s * 22, 56, 0], fov: 33 }),
  // Tracking close along the wall, where cracks race away in perspective.
  along: (t, s) => {
    const x = -112 + 46 * t;
    return { pos: [s * x, 4.5 + t, 36], look: [s * (x + 78), 29, -4], fov: 48 };
  },
  // Square on to the bay, pushing in on whatever is inside.
  tower: (t, s) => ({ pos: [s * (-18 + 11 * t), 3.6, 132 - 16 * t], look: [0, 31, -14], fov: 36 }),
  // The whole sky and its reflection.
  wide: (t, s) => ({ pos: [s * (52 - 34 * t), 8, 318 - 10 * t], look: [s * 4, 30, 0], fov: 35 }),
  // Skimming the water through the brash ice.
  skim: (t, s) => ({ pos: [s * (64 - 38 * t), 1.5, 98 - 10 * t], look: [s * -12, 31, 0], fov: 44 }),
  // Low on the water with a wide lens: the wall below, the sky above it.
  up: (t, s) => ({ pos: [s * (-72 + 26 * t), 1.8, 126 - 6 * t], look: [s * -18, 58, 0], fov: 52 }),
  // The great calving, then the lighthouse standing clear.
  reveal: (t, s) => ({ pos: [s * (15 - 9 * t), 5, 116 - 22 * t], look: [0, 27, -12], fov: 38 }),
  beam: (t, s) => ({ pos: [s * (-58 + 20 * t), 2.2, 74 - 6 * t], look: [s * 6, 33, -14], fov: 42 }),
  // Pulling back and up for the end.
  high: (t, s) => ({ pos: [s * (-36 + 16 * t), 10 + 6 * t, 380 + 60 * t], look: [0, 22 + 6 * t, -10], fov: 40 }),
};
const POOLS = {
  quiet: ["skim", "wide", "up"],
  build: ["tower", "along", "up"],
  big: ["along", "wide", "tower", "up"],
  after: ["beam", "wide", "reveal", "high"],
};

/** The bar of the great calving: the last big entrance that leaves time to see inside. */
export function climaxOf(info, bars) {
  const inRange = ({ start }) => start >= bars * 0.4 && start <= bars * 0.86;
  const sections = info.sections ?? [];
  const big = sections.findLast((s) => BIG.test(s.type) && inRange(s))
    ?? sections.findLast((s) => !QUIET.test(s.type) && s.type !== "build" && inRange(s));
  if (big) return big.start;
  return Math.round(bars * (info.length ? 0.65 : 0.75) / 4) * 4;
}

export function direct(info, bars) {
  const loop = !info.length;
  const peak = climaxOf(info, bars);
  const sections = (info.sections ?? []).filter((s) => s.start < bars);
  const marks = sections.length && sections[0].start === 0 ? sections : [{ type: "intro", start: 0 }, ...sections];
  const last = marks.at(-1);
  // The outro is the last section if the song names one, else its last bars.
  const named = marks.length > 1 && OUT.test(last.type) && last.start > peak;
  const outro = loop ? Infinity : named ? last.start : Math.max(peak + 8, Math.round(bars * 0.93));

  // Cut on every section, and inside long ones about every sixteen bars.
  const cuts = [];
  const edges = [...new Set([...marks.map((m) => m.start), peak, Math.min(outro, bars)])].sort((a, b) => a - b);
  edges.forEach((from, i) => {
    const to = edges[i + 1] ?? bars;
    if (to <= from) return;
    const type = marks.findLast((m) => m.start <= from).type;
    const pieces = Math.max(1, Math.round((to - from) / 16));
    for (let k = 0; k < pieces; k++) {
      cuts.push({ from: from + (to - from) * k / pieces, to: from + (to - from) * (k + 1) / pieces, type });
    }
  });
  const turn = { quiet: 0, build: 0, big: 0, after: 0 };
  cuts.forEach((cut, i) => {
    cut.flip = hash(i, 91) < 0.5 ? -1 : 1;
    if (i === 0) cut.kind = "establish";
    else if (cut.from >= outro) cut.kind = "high";
    else if (cut.from === peak) cut.kind = "reveal";
    else {
      const mood = cut.from > peak ? "after" : cut.type === "build" ? "build" : QUIET.test(cut.type) ? "quiet" : "big";
      const pool = POOLS[mood];
      cut.kind = pool[turn[mood]++ % pool.length];
      if (cut.kind === cuts[i - 1].kind) cut.kind = pool[turn[mood]++ % pool.length];
    }
    // The bay stays in the same half of the frame across the reveal.
    if (cut.kind === "reveal" || cut.kind === "establish") cut.flip = 1;
  });
  // Push in on the bay over the last bars before it opens.
  const before = cuts.findLast((cut) => cut.to === peak);
  const k = cuts.indexOf(before);
  if (before && before.to - before.from <= 16 && k > 0) {
    before.kind = "tower";
    // Whatever came before it steps aside rather than repeat the shot.
    const prior = cuts[k - 1];
    if (prior.kind === "tower" && k > 1) prior.kind = ["along", "skim", "wide"].find((kind) => kind !== cuts[k - 2].kind);
  }

  const period = bars * 16;
  function at(step, calm = false) {
    let bar = step / 16;
    bar = loop ? bar - Math.floor(bar / bars) * bars : clamp(bar, 0, bars);
    const p = bar / bars;
    const cut = cuts.findLast((c) => c.from <= bar) ?? cuts[0];
    const t = clamp((bar - cut.from) / (cut.to - cut.from));
    const shot = calm ? SHOTS.wide(0.5, 1) : SHOTS[cut.kind](t, cut.flip);
    // Where the middle of the picture meets the wall, and how much of the
    // wall is in view either side of it.
    const [px, , pz] = shot.pos, [lx, , lz] = shot.look;
    const reach = pz / Math.max(1, pz - lz);
    const x = px + (lx - px) * reach;
    const range = Math.hypot(x - px, pz);
    const half = range * Math.tan(shot.fov * Math.PI / 360) * 1.1;
    return {
      bar, p, shot, kind: calm ? "wide" : cut.kind, t,
      focus: { x, half },
      // Blue hour at the top of the song, full night two thirds through.
      night: loop ? 0.2 + 0.8 * Math.sin(Math.PI * p) ** 2 : ramp(p, 0.03, 0.62),
      // Sixteenths since the face broke open (negative before).
      open: bar * 16 - peak * 16,
      // The outro: the water stills and the whole sky is lit.
      still: loop ? 0 : ramp(bar, outro, lerp(outro, bars, 0.35)),
    };
  }
  return { at, peak, outro, cuts, period, loop };
}

/** Aim a camera described as plain arrays. `drift` is seconds of idle motion. */
export function frameShot(shot, drift = 0, swell = 0, aspect = 4 / 3) {
  const [x, y, z] = shot.pos;
  const sway = 0.55 * Math.sin(drift * 0.21) + 0.3 * Math.sin(drift * 0.13 + 2);
  const bob = 0.22 * Math.sin(drift * 0.37) + 0.3 * swell;
  // A narrow picture keeps the same height of wall by widening the lens.
  const fit = Math.max(1, (4 / 3) / aspect);
  const fov = 360 / Math.PI * Math.atan(Math.tan(shot.fov * Math.PI / 360) * Math.min(fit, 1.5));
  return {
    pos: [x + sway, Math.max(0.9, y + bob), z + 0.4 * Math.cos(drift * 0.17)],
    look: [shot.look[0] + 0.5 * sway, shot.look[1] + 0.4 * Math.sin(drift * 0.11), shot.look[2]],
    fov,
    roll: 0.004 * Math.sin(drift * 0.26),
  };
}
