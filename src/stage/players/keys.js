// Keyboard players: a grand piano, an electric piano, an organ, a harmonium,
// and synthesizers of a few kinds.
//
// Every key is there, and the ones being played light up. The hands share
// the notes by pitch (low notes to the left hand), travel to each chord
// before it's due, come down on it, and stay down for as long as it's held.
import * as THREE from "three";
import { ACCENT, BLACK, BLUE, BRASS, CHROME, V, WOOD, box, clamp, cylinder, gloss, group, lerp, lit, matte, mesh, metal, rod, slab, smooth, sphere } from "../parts.js";
import { Line, Sounding, chords, idle, loudness, strike } from "../score.js";
import { flash, groove, lookAt, makePlayer, stool, sway } from "./common.js";

const isBlack = (midi) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
const KEY = 0.0236; // how wide a white key is

/**
 * A keyboard from note `lo` to `hi`, the low notes on the player's left
 * (+x), the front edge of the keys at z = 0 and their tops at y = 0.
 * Returns { group, wide, x(midi), light(notes) }.
 */
function keyboard(lo, hi, { lights = 14 } = {}) {
  const made = group([], { name: "keys" });
  const whites = [];
  const blacks = [];
  for (let midi = lo; midi <= hi; midi++) (isBlack(midi) ? blacks : whites).push(midi);
  const wide = whites.length * KEY;
  const place = new Map();
  whites.forEach((midi, i) => place.set(midi, wide / 2 - (i + 0.5) * KEY));
  for (const midi of blacks) place.set(midi, ((place.get(midi - 1) ?? wide / 2) + (place.get(midi + 1) ?? -wide / 2)) / 2);
  const matrix = new THREE.Matrix4();
  const ivory = new THREE.InstancedMesh(box(KEY - 0.0022, 0.02, 0.145, 0.003, 2), matte(0xb9b4aa, 0.55), whites.length);
  whites.forEach((midi, i) => ivory.setMatrixAt(i, matrix.makeTranslation(place.get(midi), -0.01, 0.0725)));
  const ebony = new THREE.InstancedMesh(box(KEY * 0.56, 0.022, 0.092, 0.003, 2), gloss(0x0e0e11, 0.3), blacks.length);
  blacks.forEach((midi, i) => ebony.setMatrixAt(i, matrix.makeTranslation(place.get(midi), 0.002, 0.099)));
  for (const keys of [ivory, ebony]) {
    keys.castShadow = false;
    keys.receiveShadow = true;
    made.add(keys);
  }
  // Lights to lay over the keys that are down
  const lamps = [...Array(lights)].map(() => {
    const lamp = mesh(box(KEY - 0.002, 0.005, 0.143, 0.001, 1), lit(ACCENT, { base: 0xf2a65a, strength: 7 }), { shadow: false, receive: false });
    lamp.visible = false;
    made.add(lamp);
    return lamp;
  });
  // A note off either end is played an octave in
  const fold = (midi) => {
    while (midi < lo) midi += 12;
    while (midi > hi) midi -= 12;
    return midi;
  };
  return {
    group: made,
    wide,
    x: (midi) => place.get(fold(Math.round(midi))) ?? 0,
    /** Lights the keys in `down`: a list of [midi, brightness]. */
    light(down) {
      lamps.forEach((lamp, i) => {
        const key = down[i];
        lamp.visible = Boolean(key);
        if (!key) return;
        const midi = fold(key[0]);
        const black = isBlack(midi);
        lamp.position.set(place.get(midi), black ? 0.015 : 0.0025, black ? 0.099 : 0.0725);
        lamp.scale.set(black ? 0.56 : 1, 1, black ? 0.64 : 1);
        lamp.material.glow = key[1];
      });
    },
  };
}

// ── The instruments ─────────────────────────────────────────
// Each is built round its keyboard: the player is at the origin facing +z,
// and `keys` says where the keyboard goes ([x, y, z] of the middle of its
// front edge).

const pianoBlack = () => gloss(0x0b0b0e, 0.12);

// A point list round the case of a grand, seen from above: the straight side
// (the bass) on +x, the curve on -x. `long` is from the keys to the tail.
function caseOutline(half, long) {
  const points = [[half, 0], [half, long - 0.16], [half - 0.07, long - 0.04], [half - 0.22, long]];
  // The bent side: a curve from the tail in to the treble end
  const from = [half - 0.42, long - 0.03];
  const to = [-half, long * 0.4];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const bulge = Math.sin(t * Math.PI) * 0.16;
    points.push([lerp(from[0], to[0], t ** 0.8) + bulge * 0.35, lerp(from[1], to[1], t ** 1.5) - bulge]);
  }
  points.push([-half, 0]);
  return points;
}

function grand({ long = 1.5, color = pianoBlack(), inside = gloss(0x7d5c2a, 0.55), harpsichord = false } = {}) {
  const made = group([], { name: "piano" });
  const half = harpsichord ? 0.5 : 0.73;
  const top = harpsichord ? 0.86 : 0.98; // the height of the rim
  const deep = harpsichord ? 0.22 : 0.3;
  const front = 0.44; // where the case starts, beyond the keys
  const outline = caseOutline(half, long);
  const flat = (thick, shape = outline) => {
    const body = mesh(slab(shape, thick, { bevel: 0.006, curved: false }), color);
    body.rotation.x = Math.PI / 2;
    return body;
  };
  const rim = flat(deep);
  rim.position.set(0, top - deep / 2, front);
  made.add(rim);
  // The iron frame, seen under the open lid
  const plate = mesh(slab(outline.map(([x, z]) => [x * 0.93, 0.03 + z * 0.95]), 0.02, { bevel: 0, curved: false }), inside, { at: [0, top + 0.004, front], turn: [Math.PI / 2, 0, 0], shadow: false });
  made.add(plate);
  // The lid, hinged along the straight side and propped open
  const lid = group([flat(0.022, outline.map(([x, z]) => [x - half, z]))], { at: [half, top + 0.02, front] });
  lid.rotation.z = harpsichord ? -0.5 : -0.62;
  made.add(lid);
  made.add(rod([-half * 0.25, top + 0.01, front + long * 0.5], [-half * 0.56, top + (harpsichord ? 0.52 : 0.72), front + long * 0.5], 0.008, color));
  // The key bed, the cheeks at each end of the keys, and the fall board behind them
  made.add(mesh(box(half * 2, 0.09, front + 0.02, 0.01), color, { at: [0, top - deep + 0.045, front / 2] }));
  for (const side of [-1, 1]) made.add(mesh(box(0.06, 0.14, front, 0.012), color, { at: [side * (half - 0.03), top - deep + 0.13, front / 2] }));
  made.add(mesh(box(half * 2 - 0.1, 0.17, 0.03, 0.006), color, { at: [0, top - deep + 0.2, front - 0.03] }));
  // The music desk
  if (!harpsichord) made.add(mesh(box(0.62, 0.2, 0.012, 0.004), color, { at: [0, top + 0.12, front + 0.1], turn: [-0.25, 0, 0] }));
  // Legs, and the pedals
  const leg = harpsichord ? cylinder(0.022, 0.016, top - deep, 10) : cylinder(0.05, 0.034, top - deep, 12);
  for (const [x, z] of [[half - 0.12, front - 0.1], [-half + 0.12, front - 0.1], [half - 0.3, front + long - 0.3]]) {
    made.add(mesh(leg, color, { at: [x, (top - deep) / 2, z] }));
    if (!harpsichord) made.add(mesh(sphere(0.03, 10), metal(BRASS, 0.3), { at: [x, 0.03, z] }));
  }
  if (!harpsichord) {
    made.add(rod([-0.07, top - deep, front - 0.08], [-0.05, 0.1, front - 0.02], 0.012, color), rod([0.07, top - deep, front - 0.08], [0.05, 0.1, front - 0.02], 0.012, color));
    made.add(mesh(box(0.24, 0.06, 0.09, 0.012), color, { at: [0, 0.08, front - 0.02] }));
    for (const x of [-0.07, 0, 0.07]) made.add(mesh(box(0.028, 0.012, 0.09, 0.004), metal(BRASS, 0.3), { at: [x, 0.055, front - 0.09] }));
  }
  return { made, keys: [0, top - deep + 0.115, front - 0.2], seat: 0.5, bench: true, wide: half * 2 };
}

function electricPiano(wurlitzer) {
  const made = group([], { name: "electric piano" });
  const high = 0.72;
  const body = wurlitzer ? gloss(0xd8cdb4, 0.4) : gloss(BLACK, 0.5);
  made.add(mesh(box(1.14, 0.13, 0.5, 0.03), body, { at: [0, high - 0.015, 0.5] }));
  // The lid over the works: a Rhodes' is a black hump, a Wurlitzer's slopes
  made.add(mesh(box(1.14, 0.12, 0.3, 0.05), wurlitzer ? body : gloss(0x17171b, 0.6), { at: [0, high + 0.07, 0.61], turn: [wurlitzer ? -0.2 : 0, 0, 0] }));
  made.add(mesh(box(1.1, 0.035, 0.02, 0.006), metal(CHROME, 0.3), { at: [0, high + 0.05, 0.455] }));
  for (const x of [-0.5, 0.5]) for (const z of [0.3, 0.7]) made.add(rod([x, high - 0.07, z], [x * 1.08, 0.01, z + (z < 0.5 ? -0.07 : 0.07)], 0.014, metal(CHROME, 0.3)));
  made.add(mesh(box(0.08, 0.03, 0.2, 0.01), metal(CHROME, 0.35), { at: [-0.1, 0.02, 0.36] }));
  return { made, keys: [0, high + 0.045, 0.27], seat: 0.5, lo: 28, hi: 88 };
}

// A synthesizer on a stand: keys at the front, knobs behind, a screen that
// glows. `style` is how it's dressed.
function synth(style, eclipse) {
  const made = group([], { name: "synth" });
  const small = style === "bass";
  const [lo, hi] = small ? [29, 65] : [36, 96];
  const wide = (small ? 22 : 36) * KEY + (style === "wood" || small ? 0.12 : 0.09);
  const high = 0.98;
  const shell = style === "red" ? gloss(0xa5262b, 0.35) : gloss(0x1a1b20, 0.45);
  made.add(mesh(box(wide, 0.075, 0.36, 0.014), shell, { at: [0, high - 0.04, 0.5] }));
  if (style === "wood" || small) for (const side of [-1, 1]) made.add(mesh(box(0.03, 0.095, 0.37, 0.008), gloss(WOOD.walnut, 0.4), { at: [side * (wide / 2 - 0.012), high - 0.035, 0.5] }));
  // The panel: tilted up on a bass synth, flat otherwise
  const panel = group([], { at: [0, high + 0.001, 0.585], turn: [small ? -0.5 : 0, 0, 0] });
  if (small) panel.add(mesh(box(wide - 0.07, 0.012, 0.17, 0.004), gloss(0x16171b, 0.5), { at: [0, 0.004, 0.045] }));
  const knob = metal(0xb9bcc4, 0.4);
  const knobs = Math.floor((wide - 0.3) / 0.045);
  for (let i = 0; i < knobs; i++) {
    for (const z of small ? [0.01, 0.07] : [0.03]) panel.add(mesh(cylinder(0.011, 0.013, 0.016, 10), knob, { at: [-wide / 2 + 0.09 + i * 0.045, 0.014, z], shadow: false }));
  }
  const screen = lit(style === "red" ? ACCENT : BLUE, { strength: 1.6 });
  screen.glow = 0.7;
  panel.add(mesh(box(0.11, 0.004, 0.045, 0.002), screen, { at: [wide / 2 - 0.12, 0.009, 0.035], shadow: false }));
  made.add(panel);
  // The stand: two crossed legs
  for (const z of [0.38, 0.62]) {
    made.add(rod([-wide * 0.36, high - 0.08, z], [wide * 0.44, 0.02, z], 0.014, gloss(BLACK, 0.5)));
    made.add(rod([wide * 0.36, high - 0.08, z], [-wide * 0.44, 0.02, z], 0.014, gloss(BLACK, 0.5)));
  }
  if (eclipse) made.add(eclipse.synthHardware(wide, high, small));
  return { made, keys: [0, high + 0.003, 0.335], seat: 0, lo, hi, screen };
}

function organ() {
  const made = group([], { name: "organ" });
  const wood = gloss(WOOD.walnut, 0.35);
  made.add(mesh(box(1.18, 0.9, 0.56, 0.02), wood, { at: [0, 0.45, 0.66] }));
  made.add(mesh(box(1.18, 0.05, 0.3, 0.01), wood, { at: [0, 0.74, 0.3] })); // the shelf the lower keys sit on
  for (const side of [-1, 1]) made.add(mesh(box(0.05, 0.74, 0.3, 0.01), wood, { at: [side * 0.565, 0.37, 0.3] }));
  // The upper manual: there to be seen
  const upper = keyboard(36, 96, { lights: 0 });
  upper.group.position.set(0, 0.862, 0.375);
  made.add(upper.group, mesh(box(1.1, 0.05, 0.16, 0.008), gloss(0x16171b, 0.5), { at: [0, 0.83, 0.45] }));
  // Drawbars
  for (let i = 0; i < 18; i++) made.add(mesh(box(0.014, 0.012, 0.05, 0.003), i % 3 ? matte(0xe8e2d4) : matte(0x1a1a1f), { at: [-0.4 + i * 0.047, 0.93, 0.5 + (i % 4) * 0.008], shadow: false }));
  made.add(mesh(box(1.0, 0.05, 0.36, 0.012), gloss(0x15151a, 0.6), { at: [0, 0.48, -0.02] })); // the bench
  for (const side of [-1, 1]) made.add(mesh(box(0.05, 0.46, 0.34, 0.01), wood, { at: [side * 0.46, 0.23, -0.02] }));
  return { made, keys: [0, 0.778, 0.165], seat: 0.5, lo: 36, hi: 96, ownSeat: true };
}

function harmonium() {
  const made = group([], { name: "harmonium" });
  const wood = gloss(WOOD.cherry, 0.4);
  made.add(mesh(box(0.74, 0.26, 0.34, 0.012), wood, { at: [0, 0.69, 0.47] }));
  made.add(mesh(box(0.74, 0.05, 0.2, 0.008), wood, { at: [0, 0.58, 0.3] }));
  // The bellows at the back, which the left hand works
  const bellows = group([mesh(box(0.7, 0.24, 0.03, 0.006), gloss(WOOD.walnut, 0.5), { at: [0, 0.12, 0] })], { at: [0, 0.58, 0.66] });
  made.add(bellows, mesh(box(0.66, 0.2, 0.06, 0.01), matte(0x2a1a14), { at: [0, 0.7, 0.655] }));
  // Stops along the front
  for (let i = 0; i < 7; i++) made.add(mesh(sphere(0.012, 8), matte(0xe8e2d4), { at: [-0.27 + i * 0.09, 0.66, 0.295], shadow: false }));
  made.add(mesh(box(0.86, 0.04, 0.5, 0.01), gloss(0x1a1b20, 0.6), { at: [0, 0.54, 0.44] }));
  for (const x of [-0.38, 0.38]) for (const z of [0.24, 0.64]) made.add(rod([x, 0.52, z], [x, 0.01, z], 0.016, gloss(BLACK, 0.5)));
  return { made, keys: [0, 0.608, 0.205], seat: 0.44, lo: 41, hi: 84, bellows };
}

const BUILD = {
  piano: () => ({ lo: 21, hi: 108, ...grand() }),
  harpsichord: () => ({ lo: 29, hi: 89, ...grand({ long: 1.5, color: gloss(WOOD.cherry, 0.3), inside: matte(WOOD.spruce, 0.6), harpsichord: true }) }),
  rhodes: () => electricPiano(false),
  wurlitzer: () => electricPiano(true),
  organ,
  harmonium,
  synth: (part, eclipse) => synth(part.id === "synth-lead" ? "red" : "wood", eclipse),
  "bass-synth": (_, eclipse) => synth("bass", eclipse),
};

/** `part.notes` is everything the keyboard plays. */
export function createKeys(part, index, ctx) {
  const model = BUILD[part.model] ? part.model : "synth";
  const concert = ctx.eclipse && (model === "piano" || model === "harpsichord");
  const rig = concert ? ctx.eclipse.concertGrand(model === "harpsichord", KEY) : BUILD[model](part, ctx.eclipse);
  const { fig, root, p, look } = makePlayer(ctx, { seat: rig.seat, look: model.includes("synth") ? { headphones: ctx.random() < 0.5 } : {} });
  const board = keyboard(rig.lo, rig.hi);
  // A seated player sits back from the keys, arms out in front
  const away = rig.seat ? 0.2 : 0.06;
  rig.keys[2] += away;
  rig.made.position.z = away;
  board.group.position.set(...rig.keys);
  // Everything turns together: a grand's player is side on to the audience,
  // the lid open towards them; the others are turned a little to show the keys
  const turn = model === "piano" || model === "harpsichord" ? 1.0 : rig.seat ? 0.3 : 0.22;
  const all = group([fig.group, rig.made, board.group], { turn: [0, turn * (ctx.seat.x > 0.5 ? -1 : 1), 0] });
  if (model === "piano" || model === "harpsichord") all.position.set((concert ? -0.78 : -0.45) * Math.sign(turn * (ctx.seat.x > 0.5 ? -1 : 1)), 0, -0.2);
  root.add(all);
  if (rig.seat && !rig.ownSeat) {
    all.add(rig.bench
      ? group([mesh(box(0.7, 0.07, 0.34, 0.02), gloss(0x101013, 0.6), { at: [0, rig.seat - 0.035, 0] }), ...[[-0.3, -0.12], [0.3, -0.12], [-0.3, 0.12], [0.3, 0.12]].map(([x, z]) => rod([x, rig.seat - 0.06, z], [x, 0.01, z], 0.016, gloss(0x101013, 0.3)))])
      : stool(rig.seat));
  }

  // ── Which hand plays what ──
  const events = chords(part.notes, ctx.sps);
  const pitches = part.notes.map((note) => note.midi).sort((a, b) => a - b);
  const range = pitches.length ? pitches.at(-1) - pitches[0] : 0;
  const middle = pitches.length ? pitches[pitches.length >> 1] : 60;
  const oneHanded = model === "harmonium";
  const hands = [[], []]; // left, right
  for (const chord of events) {
    const notes = chord.notes.map((note) => note.midi).sort((a, b) => a - b);
    const give = (hand, mine) => {
      if (!mine.length) return;
      const x = mine.reduce((sum, midi) => sum + board.x(midi), 0) / mine.length;
      // The hand doesn't let go before the next chord is due
      hands[hand].push({ t: chord.t, d: chord.d, v: chord.v, x, n: mine.length });
    };
    if (oneHanded) give(1, notes);
    else if (notes.length >= 3 || (notes.length === 2 && notes[1] - notes[0] > 12)) {
      // A chord is split between the hands, at its widest gap if it has one
      let cut = notes.length >> 1;
      let widest = 0;
      for (let i = 1; i < notes.length; i++) if (notes[i] - notes[i - 1] > Math.max(widest, 6)) [widest, cut] = [notes[i] - notes[i - 1], i];
      give(0, notes.slice(0, cut));
      give(1, notes.slice(cut));
    } else {
      // One line: all the right hand's, unless the part ranges wide enough to have a bass
      const centre = notes.reduce((sum, midi) => sum + midi, 0) / notes.length;
      give(range > 26 && centre < middle - 5 ? 0 : 1, notes);
    }
  }
  const lines = hands.map((list) => new Line(list));
  const sounding = new Sounding(part.notes, 0.1 / ctx.sps);
  const loud = new Line(events);

  const [keyX, keyY, keyZ] = rig.keys;
  const near = {};
  const motion = {};
  const down = [];
  const seed = ctx.random();
  const feel = groove(seed, part);
  const eyes = V(0, keyY, keyZ);
  // Where each hand waits: the left at the bottom of the keys (a synth's wheels are there)
  const home = [board.wide * 0.3, -board.wide * 0.12];
  const touch = [{ x: home[0], lift: 1, press: 0 }, { x: home[1], lift: 1, press: 0 }];

  function hand(which, f) {
    const a = lines[which].around(f.pos, f.sps, near);
    const state = touch[which];
    const held = a.prev && f.pos < a.prev.t + Math.max(a.prev.d * 0.96, 0.05 / f.sps);
    const since = a.prev ? (held ? 0 : (f.pos - a.prev.t - a.prev.d) * f.sps) : Infinity;
    const m = strike(Math.max(since, 0), a.until, motion, { rest: 0.4, peak: 0.55 + 0.45 * clamp(a.next?.v ?? 0.6) });
    const slack = a.prev || a.next ? Math.max(1 - f.live, idle(since, a.until, 1.2, 1.4)) : 1;
    let lift = m.lift;
    let x = a.prev ? a.prev.x : (a.next?.x ?? home[which]);
    if (held && a.until > 0.11) lift = 0; // holding the keys down
    else if (a.next && a.prev) x = lerp(a.prev.x, a.next.x, held ? smooth(0.11 - a.until, 0, 0.09) : m.move);
    else if (a.next) x = a.next.x;
    x = lerp(x, home[which], smooth(slack));
    lift = lerp(lift, 0.5, slack);
    state.x = x;
    state.lift = lift;
    state.press = a.prev ? flash((f.pos - a.prev.t) * f.sps, a.prev.v, 0.1) : 0;
    const side = which === 0 ? "L" : "R";
    const wrist = p[side];
    wrist.at.set(keyX + x, keyY + 0.045 + lift * 0.07 - state.press * 0.008, keyZ - 0.085 + slack * -0.03);
    wrist.dir.set(which === 0 ? -0.1 : 0.1, -0.2 + lift * 0.1, 1);
    wrist.palm.set(0, -1, 0);
    wrist.grip = 0.42 - lift * 0.15;
    return slack;
  }

  function update(f) {
    fig.neutral(p, rig.seat);
    if (!rig.seat) p.hips.z = -0.02;
    const g = feel.at(f);
    const level = loudness(loud, f.pos, f.sps) * f.live;
    const slackL = hand(0, f);
    const slackR = hand(1, f);
    if (rig.bellows) {
      // The left hand works the bellows while the right plays
      const pump = Math.sin(f.time * 3.1) * 0.5 + 0.5;
      const busy = 1 - slackR;
      rig.bellows.rotation.x = 0.1 + pump * 0.28 * busy;
      p.L.at.set(keyX + 0.2, keyY + 0.22, keyZ + 0.4 + pump * 0.05 * busy);
      p.L.dir.set(-0.3, -0.5, 1);
    }
    // Lean into it, and turn to where the hands are
    const centre = (touch[0].x * (1 - slackL) + touch[1].x * (1 - slackR)) / Math.max(0.3, 2 - slackL - slackR);
    p.twist = clamp(centre * 0.5, -0.3, 0.3);
    p.lean = (rig.seat ? 0.1 : 0.14) + level * 0.07 + g.nod * 0.4;
    p.sway = sway(f, seed, 0.45) * 0.025 * (0.4 + f.live) + g.sway;
    p.hips.y -= g.bounce;
    if (!rig.seat) p.hips.x += g.shift;
    eyes.set(keyX + centre, keyY, keyZ + 0.05);
    lookAt(p, fig, eyes, { nod: g.nod });
    p.head.roll += g.sway * 0.5;
    if (rig.seat) {
      p.footR.at.set(-0.1, fig.size.ankle, 0.34);
      p.footL.at.set(0.16, fig.size.ankle, 0.3);
    }
    fig.pose(p, f.dt);

    // The keys that are down
    down.length = 0;
    sounding.each(f.pos, (note, age) => {
      if (f.live > 0.5 && down.length < 14) down.push([note.midi, (0.35 + 0.65 * clamp(note.velocity)) * (0.4 + 0.6 * Math.exp((-age * f.sps) / 0.3))]);
    });
    board.light(down);
    if (rig.screen) rig.screen.glow = 0.5 + level * 0.9;
  }

  return { root, update };
}
