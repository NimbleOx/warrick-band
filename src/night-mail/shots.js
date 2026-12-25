// The camera is cut in bars. Each kind of country has its own run of shots,
// and a shot is a function of how far through it we are, so a seek lands in
// the middle of the right move. Positions are given along the line: `at`
// metres ahead of the front buffers (the train stretches back to -length),
// `side` metres to the right of travel and `up` above the rails.
import { BAR } from "./route.js";

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

// Rigs that travel with the train. A pair of values moves from the first
// to the second over the shot. A function takes the length of the train.
function value(v, t, length, zone) {
  if (typeof v === "function") v = v(length, zone);
  return Array.isArray(v) ? lerp(v[0], v[1], ease(t)) : v;
}
function ride({ at, side, up, look, fov, shake = 0.3 }) {
  return (t, { front, length }) => {
    const where = value(at, t, length);
    return {
      eye: { s: front + where, side: value(side, t), up: value(up, t) },
      look: { s: front + (look.follow ? where + look.follow : value(look.at, t, length)),
        side: look.side ?? 0, up: value(look.up ?? 2.4, t) },
      fov: value(fov, t), shake,
    };
  };
}
// Rigs that stand by the line and watch the train go by. `ahead` is how far
// in front of the engine the camera stands when the shot begins.
function stand({ ahead, side, up, look, fov, shake = 0.5 }) {
  return (t, { front, begin, length, zone }) => ({
    eye: { s: begin + value(ahead, t, length, zone), side: value(side, t), up: value(up, t) },
    look: { s: front + value(look.at, t, length), side: look.side ?? 0, up: value(look.up ?? 2.4, t) },
    fov: value(fov, t), shake,
  });
}

export const RIGS = {
  // The station
  platform: stand({ ahead: 44, side: 4.7, up: 1.55, look: { at: -4, up: 2.5 }, fov: 40 }),
  canopy: ride({ at: [-19, -14.5], side: [4.6, 4.1], up: 1.75, look: { at: 2, side: 0.5, up: 2.7 }, fov: 44 }),
  gantry: stand({ ahead: 96, side: -7.5, up: [8.6, 7.4], look: { at: -26, up: 2 }, fov: 36, shake: 0.1 }),
  // The open line
  wheels: ride({ at: [-5.1, -7.4], side: [3.5, 3], up: [0.82, 0.7], look: { at: -9.3, side: 1.2, up: 1.05 }, fov: 47, shake: 1 }),
  quarter: ride({ at: [17.5, 13.5], side: [6.2, 4.6], up: [1.8, 2.7], look: { at: -6, up: 2.5 }, fov: 41 }),
  passing: stand({ ahead: 60, side: 4.4, up: 0.5, look: { at: -3, up: 1.9 }, fov: 52, shake: 1 }),
  carriages: ride({ at: (length) => [18 - length, -32], side: 5.2, up: [3.1, 2.7], look: { follow: 27, side: 1.3, up: 2.6 }, fov: 46 }),
  roof: ride({ at: -24.6, side: [0.7, -0.6], up: [5, 5.5], look: { at: 3, up: 3.5 }, fov: 54, shake: 0.6 }),
  trees: stand({ ahead: 72, side: 16, up: 3.4, look: { at: -5, up: 2.6 }, fov: 37, shake: 0.2 }),
  overhead: stand({ ahead: 58, side: 2.6, up: 12.6, look: { at: -6, up: 3 }, fov: 46, shake: 0.2 }),
  // Underground
  lamp: ride({ at: [19.5, 15], side: [0.6, -0.7], up: [1.45, 1.7], look: { at: 0, up: 2.7 }, fov: 41 }),
  motion: ride({ at: [-5.4, -7.2], side: 2.8, up: 0.78, look: { at: -9.3, side: 1.2, up: 1.05 }, fov: 49, shake: 1 }),
  windows: ride({ at: [-38, -104], side: 2.85, up: 2.5, look: { follow: 30, side: 1.5, up: 2.6 }, fov: 52 }),
  footplate: ride({ at: -22.6, side: [0.35, -0.3], up: 4.25, look: { at: -12.6, up: 2.7 }, fov: 47, shake: 0.6 }),
  // The viaduct
  // These stand by the viaduct itself, however long it is: `zone` is how
  // far its two ends lie ahead of the engine when the shot begins.
  burst: stand({ ahead: (_, zone) => zone.from + Math.min(96, 0.45 * (zone.to - zone.from)), side: [16, 13], up: [6, 8.5], look: { at: -8, up: 4 }, fov: 48, shake: 0.4 }),
  aerial: stand({ ahead: (_, zone) => zone.from + 0.78 * (zone.to - zone.from), side: [78, 64], up: [-24, -16], look: { at: (length) => [-0.2 * length, -0.5 * length], up: 0 }, fov: 45, shake: 0 }),
  below: stand({ ahead: (_, zone) => zone.from + 0.5 * (zone.to - zone.from), side: 260, up: [-12, -6], look: { at: (length) => -0.5 * length, up: -24 }, fov: 44, shake: 0 }),
  drone: ride({ at: (length) => -0.9 * length, side: [40, 30], up: [10, 16], look: { at: 24, up: 1 }, fov: 40, shake: 0 }),
  // Open country
  lake: ride({ at: -64, side: [112, 100], up: [-2.2, -1.8], look: { at: -62, up: 2 }, fov: 45, shake: 0 }),
  astern: ride({ at: (length) => -length - 27, side: [8, -5], up: [12, 17], look: { at: (length) => -length * 0.5, up: 2 }, fov: 41, shake: 0.1 }),
  farewell: stand({ ahead: (length) => 26 - length, side: [6, 9], up: [2, 8], look: { at: (length) => -length - 4, up: [2.6, 5] }, fov: 41, shake: 0.2 }),
  // Reduced motion: ahead of the engine, looking back along the train.
  steady: ride({ at: 15.5, side: 2.7, up: 2.2, look: { at: -6, up: 2.6 }, fov: 43, shake: 0 }),
};

const RUNS = {
  station: ["platform", "canopy", "gantry"],
  forest: ["wheels", "quarter", "passing", "carriages", "roof", "trees"],
  cutting: ["quarter", "wheels", "overhead", "roof", "carriages"],
  tunnel: ["lamp", "motion", "windows", "footplate"],
  moor: ["quarter", "lake", "astern", "carriages", "lake", "wheels"],
  plain: ["astern", "lake", "carriages", "quarter"],
};

/** The cut list: [{ start, end, kind, rig }] in bars, covering the whole song. */
export function storyboard(route, bpm) {
  const beat = bpm > 176 ? 8 : bpm < 74 ? 2 : 4; // bars to a shot
  const turns = {};
  const shots = [];
  route.zones.forEach(({ kind, start, end }, index) => {
    const last = index === route.zones.length - 1;
    const names = [];
    const cuts = Math.max(1, Math.round((end - start) / beat));
    if (kind === "viaduct") {
      // Out of the portal, then the whole train in view, then along its roofs.
      const order = cuts >= 6 ? ["burst", "aerial", "aerial", "below", "drone", "aerial"]
        : cuts >= 4 ? ["burst", "aerial", "aerial", "drone"] : cuts === 3 ? ["burst", "aerial", "drone"]
        : cuts === 2 ? ["burst", "aerial"] : ["aerial"];
      for (let i = 0; i < cuts; i++) names.push(order[i % order.length]);
    } else {
      const run = RUNS[kind];
      for (let i = 0; i < cuts; i++) names.push(run[(turns[kind] = (turns[kind] ?? -1) + 1) % run.length]);
      // A short tunnel before the viaduct ends on the footplate, facing the daylight.
      if (kind === "tunnel" && route.zones[index + 1]?.kind === "viaduct") names[cuts - 1] = "footplate";
      if (kind === "plain" && last && !route.loop) names[cuts - 1] = "farewell";
    }
    names.forEach((rig, i) => {
      const from = start + i * beat, to = i === cuts - 1 ? end : from + beat;
      // Hold one move across neighbouring cuts of the same shot.
      if (shots.at(-1)?.rig === rig && shots.at(-1).kind === kind) shots.at(-1).end = to;
      else shots.push({ start: from, end: to, kind, rig });
    });
  });
  return shots;
}

/** (step, calm) → where the camera is and what it looks at. */
export function direct(route, bpm, length) {
  const shots = storyboard(route, bpm);
  const period = route.bars * 16;
  const metres = BAR / 16;
  return (step, calm) => {
    step = route.loop ? step - Math.floor(step / period) * period : Math.max(0, Math.min(period, step));
    const front = step * metres;
    if (calm) return { rig: "steady", t: 0, cut: 0, ...RIGS.steady(0, { front, begin: front, length }) };
    const country = (bar) => route.zones.find((zone) => bar >= zone.start && bar < zone.end);
    const bar = Math.min(route.bars - 1e-9, step / 16);
    const index = shots.findIndex(({ end }) => bar < end);
    const shot = shots[index];
    const t = (bar - shot.start) / (shot.end - shot.start);
    const { start, end } = country(shot.start);
    const zone = { from: (start - shot.start) * BAR, to: (end - shot.start) * BAR };
    return { rig: shot.rig, kind: shot.kind, t, cut: index,
      ...RIGS[shot.rig](t, { front, begin: shot.start * BAR, length, zone }) };
  };
}
