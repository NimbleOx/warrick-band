// The camera is choreographed in bars, so a seek (even with Play off) goes
// straight to the right shot. Each section of the song gets a shot by its
// type; the last big entrance gets the great pull-back: up the river and down
// near the water, under the whole sky the song has written. A song with no marked sections follows the same
// arc by proportion, and a loop comes home to its first frame.
import { mix, unit } from "./plan.js";

const BIG = ["drop", "chorus", "peak", "storm", "final", "hook", "climax", "triumph", "victory", "drop1", "drop2", "gold"];
const KINDS = [
  [/intro|prologue|title|hints|dawn/, "quay"],
  [/build|pre|rising|approach|swell|gathering|ignition|muster|standoff/, "roofs"],
  [/break|bridge|interlude|alone|half|dub|deep|lament|ebb|silt|rain|watch/, "water"],
  [/outro|coda|credits|tag|lastcall|thaw|mended/, "stars"],
];

// Each shot travels from one pose to another over its section:
// [eye, aim, field of view] at the start and at the end.
const SHOTS = {
  quay: [[[-37, 4.1, 29.4], [10, 9, 8], 50, 10, 4], [[-26, 4.6, 28.7], [26, 16, 4], 52, 38, 2.5]],
  river: [[[-88, 2.1, -6.5], [38, 12, 0], 44, 26, 3.5], [[-42, 3.5, 2.5], [46, 17, 0], 46, 40, 3]],
  bridge: [[[38.4, 8.4, 13.6], [-60, 22, 3], 54, 34, 3.5], [[38.4, 8.3, 16], [-80, 32, 5], 54, 50, 3]],
  axis: [[[-98, 21, 0], [60, 25, 0], 48], [[-72, 30, 0], [92, 30, 0], 48]],
  roofs: [[[-70, 6.5, 30.5], [20, 14, -4], 48, 32, 3.5], [[-96, 31, 43], [30, 27, -8], 48, 60, 2]],
  wide: [[[-112, 34, 37], [30, 30, -6], 48], [[-134, 44, 41], [34, 36, -6], 48]],
  pull: [[[-134, 44, 41], [34, 36, -6], 48], [[-222, 15, 4], [20, 50, -2], 64]],
  aloft: [[[-222, 15, 4], [20, 50, -2], 64], [[-236, 16, 1], [10, 58, -1], 64]],
  water: [[[-32, 1.25, 8], [40, 25, -2], 56, 38, 3], [[-8, 1.5, 3], [72, 35, -4], 56, 46, 3]],
  stars: [[[-236, 16, 1], [10, 58, -1], 64], [[-242, 18, 0], [-120, 190, -2], 60]],
};
// With reduced motion the camera stays on the far side of the upstream bend,
// where the quays, the bridge and most of the sky are in frame.
export const STILL = { eye: [-118, 36, 37], aim: [40, 33, -6], fov: 50, shot: "still" };

const ease = (x) => {
  x = unit(x);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

function along(shot, t) {
  const [a, b] = SHOTS[shot];
  // Run on a little past either end, so a shot is still moving while the
  // next one takes over.
  t = Math.max(-0.15, Math.min(1.15, t));
  const s = t < 0 || t > 1 ? t : t * t * (3 - 2 * t) * 0.6 + t * 0.4;
  return {
    eye: a[0].map((v, i) => mix(v, b[0][i], s)),
    aim: a[1].map((v, i) => mix(v, b[1][i], s)),
    fov: mix(a[2], b[2], s),
    focus: mix(a[3] ?? 60, b[3] ?? 60, s),
    aperture: mix(a[4] ?? 0, b[4] ?? 0, s),
  };
}

function blend(a, b, w) {
  return {
    eye: a.eye.map((v, i) => mix(v, b.eye[i], w)),
    aim: a.aim.map((v, i) => mix(v, b.aim[i], w)),
    fov: mix(a.fov, b.fov, w),
    focus: mix(a.focus, b.focus, w),
    aperture: mix(a.aperture, b.aperture, w),
  };
}

// Where each shot starts, in bars. Exported for the tests and the README.
export function storyboard(info, bars) {
  let sections = (info.sections ?? []).filter((s) => s.start < bars).map(({ type = "", start }) => ({ type, start }));
  if (!sections.length) {
    const at = (fraction) => Math.round(bars * fraction);
    sections = [
      { type: "intro", start: 0 }, { type: "verse", start: at(0.12) }, { type: "build", start: at(0.3) },
      { type: "verse", start: at(0.44) }, { type: "drop", start: at(0.65) },
      ...(info.length ? [{ type: "outro", start: at(0.9) }] : []),
    ];
  }
  if (sections[0].start > 0) sections.unshift({ type: "intro", start: 0 });
  // Leave the pull-back room to happen and room to be looked at afterwards.
  const big = (s) => BIG.includes(s.type);
  let climax = sections.findLast((s) => big(s) && s.start >= bars * 0.46 && s.start <= bars * 0.82);
  climax ??= sections.findLast((s) => big(s) && s.start >= bars * 0.3) ?? sections.findLast((s) => s.start >= bars * 0.5 && s.start <= bars * 0.8);
  climax ??= sections.at(-1);
  let turn = 0, wides = 0;
  let passed = false;
  return sections.map((section, i) => {
    const length = (sections[i + 1]?.start ?? bars) - section.start;
    let shot = KINDS.find(([pattern]) => pattern.test(section.type))?.[1];
    if (section === climax) {
      shot = "pull";
      passed = true;
    } else if (shot === "stars" && info.length) shot = "stars";
    else if (passed) shot = "aloft";
    else if (i === 0) shot = "quay";
    else if (big(section)) shot = ["wide", "axis"][wides++ % 2];
    else if (!shot || shot === "stars") shot = ["river", "bridge"][turn++ % 2];
    return { ...section, length, shot };
  });
}

export function direct(info, bars) {
  const board = storyboard(info, bars);
  const loop = !info.length;
  const first = board[0];
  const last = board.at(-1);
  const pose = (scene, bar) => along(scene.shot, (bar - scene.start) / scene.length);
  return (step, calm = false) => {
    let bar = step / 16;
    bar = loop ? bar % bars : Math.min(bar, bars);
    let i = board.length - 1;
    while (i > 0 && board[i].start > bar) i--;
    const scene = board[i];
    // The outro lets go of the whole sky.
    const outro = scene.shot === "stars" ? ease((bar - scene.start) / scene.length) : 0;
    if (calm) return { ...STILL, outro, bar };
    let view = pose(scene, bar);
    // Glide in from the shot before over the first few bars.
    const glide = Math.max(1.5, Math.min(4, scene.length / 3));
    if (i > 0 && bar - scene.start < glide) {
      view = blend(pose(board[i - 1], bar), view, ease((bar - scene.start) / glide));
    }
    if (loop && scene === last) {
      const home = Math.max(2, Math.min(6, bars * 0.08));
      if (bars - bar < home) view = blend(view, pose(first, bar - bars), ease(1 - (bars - bar) / home));
    }
    return { ...view, shot: scene.shot, outro, bar };
  };
}
