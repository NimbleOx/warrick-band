// Players of instruments that are blown: brass, woodwind, and a harmonica.
//
// Each instrument is built from its mouthpiece outwards and is held to the
// player's mouth while there's something to play; in a long rest it comes
// down. The hands stay on it wherever it goes, fingers move as the notes
// change, and a trombone's slide goes where the note is.
import * as THREE from "three";
import { ACCENT, BLACK, V, WOOD, box, clamp, cylinder, gloss, group, hash, lathe, lerp, lit, matte, mesh, metal, pipe, rod, smooth, torus } from "../parts.js";
import { Line, idle, loudness } from "../score.js";
import { flash, groove, makePlayer, sway } from "./common.js";
import { deal } from "./strings.js";

// ── The instruments ─────────────────────────────────────────
// Built with the mouthpiece at the origin and the instrument running away
// from the mouth along +y. +z is its top (or its front, for one that hangs
// down), and +x is then the player's right.

const brass = () => metal(0xb8862f, 0.45);
const silver = () => metal(0xa9adb6, 0.42);

// A bell: a flare of `long` ending `wide` across, opening along +y from the
// origin, with a rolled rim. Given `inside`, the last half of it is lined with
// that: the lining follows the flare, just within the metal.
function bell(long, wide, throat, material, inside) {
  const profile = (from, within) => {
    const list = [];
    for (let i = 0; i <= 26; i++) {
      const t = from + (1 - from) * (i / 26);
      list.push([Math.max(0.001, throat + (wide / 2 - throat) * t ** 3.2 - within), t * long]);
    }
    return list;
  };
  const flare = mesh(lathe(profile(0, 0), 48), material);
  flare.material.side = THREE.DoubleSide;
  const rim = Math.max(0.0022, wide * 0.011);
  const made = group([flare, mesh(torus(wide / 2, rim, Math.PI * 2, 48), material, { at: [0, long, 0], turn: [Math.PI / 2, 0, 0] })]);
  if (inside) {
    inside.side = THREE.DoubleSide;
    made.add(mesh(lathe(profile(0.5, rim), 48), inside, { shadow: false }));
  }
  return made;
}

// The inside of a bell, which glows as the player plays
function glowing(color = ACCENT) {
  return lit(color, { base: 0x3a2a12, metalness: 0.6, roughness: 0.5, strength: 0.8 });
}

function trumpet({ muted, changeMute }) {
  const made = group();
  const m = brass();
  made.add(mesh(cylinder(0.011, 0.005, 0.05, 10), silver(), { at: [0, 0.025, 0] }));
  made.add(rod([0, 0.04, 0], [0, 0.4, 0], 0.006, m));
  // The tubing doubles back under the lead pipe, through the valves
  made.add(mesh(pipe([[0, 0.4, 0], [0, 0.44, -0.02], [0, 0.44, -0.05], [0, 0.4, -0.07], [0, 0.14, -0.07], [0, 0.1, -0.05], [0, 0.1, -0.035], [0, 0.14, -0.035], [0, 0.34, -0.035]], 0.0065, { steps: 5, sides: 8 }), m));
  const fingers = [];
  for (const y of [0.2, 0.235, 0.27]) {
    made.add(mesh(cylinder(0.014, 0.014, 0.1, 12), m, { at: [0, y, -0.045], turn: [Math.PI / 2, 0, 0] }));
    const cap = mesh(cylinder(0.009, 0.009, 0.012, 10), matte(0xe8e2d4), { at: [0, y, 0.022], turn: [Math.PI / 2, 0, 0] });
    fingers.push(cap);
    made.add(cap);
  }
  const inside = glowing();
  const flare = bell(0.2, 0.125, 0.0075, m, inside);
  flare.position.set(0, 0.34, -0.035);
  made.add(flare);
  let mute;
  if (muted || changeMute) {
    mute = mesh(cylinder(0.05, 0.022, 0.09, 18), metal(0xb9bcc4, 0.4), { at: [0, 0.535, -0.035] });
    made.add(mute);
  }
  return {
    made, inside, fingers, mute, press: [0, 0, -0.01],
    dir: [0, -0.1, 1], up: [0, 1, 0], rest: { drop: 0.3, dir: [0.25, -0.7, 0.7] }, lift: 0.14,
    R: { at: [0.045, 0.235, 0.045], dir: [-1, 0, -0.2], palm: [0, 0, -1], grip: 0.7 },
    L: { at: [-0.05, 0.2, -0.1], dir: [1, 0.1, 0.5], palm: [1, 0, 0.2], grip: 0.9 },
  };
}

// Which of a trombone's seven positions plays a note: 0 (the slide in) to 6
function slidePosition(midi) {
  while (midi < 40) midi += 12;
  while (midi > 77) midi -= 12;
  for (const partial of [46, 53, 58, 62, 65, 68, 70, 72, 74, 77]) if (partial >= midi && partial - midi <= 6) return partial - midi;
  return 0;
}

function trombone() {
  const made = group();
  const m = brass();
  made.add(mesh(cylinder(0.013, 0.006, 0.06, 10), silver(), { at: [0, 0.03, 0] }));
  // The slide's inner tubes, one from the mouthpiece and one below it
  made.add(rod([0, 0.05, 0], [0, 0.72, 0], 0.0055, silver()), rod([0, 0.08, -0.1], [0, 0.72, -0.1], 0.0055, silver()));
  made.add(rod([0, 0.1, 0], [0, 0.1, -0.1], 0.006, m));
  // The bell section goes back over the left shoulder and comes forward again
  made.add(mesh(pipe([[0, 0.08, -0.1], [-0.02, -0.12, -0.08], [-0.05, -0.3, -0.03], [-0.09, -0.36, 0.02], [-0.13, -0.3, 0.05], [-0.14, -0.1, 0.05], [-0.14, 0.2, 0.05]], 0.009, { steps: 6, sides: 8 }), m));
  made.add(rod([-0.02, -0.1, -0.08], [-0.14, -0.1, 0.05], 0.005, m));
  const inside = glowing();
  const flare = bell(0.36, 0.21, 0.011, m, inside);
  flare.position.set(-0.14, 0.2, 0.05);
  made.add(flare);
  // The outer slide, which moves
  const slide = group([
    rod([0, 0.14, 0], [0, 0.78, 0], 0.0075, m), rod([0, 0.14, -0.1], [0, 0.78, -0.1], 0.0075, m),
    mesh(torus(0.05, 0.0075, Math.PI, 16), m, { at: [0, 0.78, -0.05], turn: [0, Math.PI / 2, 0] }),
    rod([0, 0.17, 0], [0, 0.17, -0.1], 0.006, m),
  ]);
  made.add(slide);
  return {
    made, inside, slide,
    dir: [0, -0.16, 1], up: [0.25, 1, 0], rest: { drop: 0.32, dir: [0.1, -0.75, 0.65] }, lift: 0.1,
    R: { at: [0.035, 0.17, -0.05], dir: [-1, 0, 0], palm: [0, -1, 0], grip: 0.8, slides: true },
    L: { at: [-0.035, 0.1, -0.06], dir: [1, 0.2, 0], palm: [0, -0.6, 0.6], grip: 0.9 },
  };
}

function horn() {
  const made = group();
  const m = brass();
  made.add(mesh(cylinder(0.01, 0.005, 0.045, 10), silver(), { at: [0, 0.022, 0] }));
  // The lead pipe runs down into the coils, which sit by the right hip
  const centre = [0.1, 0.17, -0.2];
  made.add(mesh(pipe([[0, 0.04, 0], [0.01, 0.16, -0.03], [0.02, 0.26, -0.12], [0.05, 0.3, -0.2]], 0.006, { sides: 8 }), m));
  for (const [radius, tube] of [[0.135, 0.01], [0.11, 0.009], [0.085, 0.008]]) made.add(mesh(torus(radius, tube), m, { at: centre, turn: [0, 0.5, 0] }));
  const fingers = [];
  for (const y of [0.1, 0.135, 0.17]) {
    made.add(mesh(cylinder(0.016, 0.016, 0.05, 12), m, { at: [0.03, y + 0.02, -0.15], turn: [0, 0, Math.PI / 2] }));
    const key = mesh(box(0.012, 0.03, 0.006, 0.002), silver(), { at: [-0.01, y + 0.02, -0.12] });
    fingers.push(key);
    made.add(key);
  }
  // The bell, opening back and to the right
  const inside = glowing();
  const flare = group([bell(0.26, 0.3, 0.014, m, inside)], { at: [0.12, 0.2, -0.33] });
  flare.quaternion.setFromUnitVectors(V(0, 1, 0), V(0.72, -0.48, -0.5).normalize());
  made.add(flare, mesh(pipe([[0.12, 0.2, -0.33], [0.1, 0.3, -0.3], [0.1, 0.3, -0.2]], 0.013, { sides: 8 }), m));
  return {
    made, inside, fingers, press: [0.006, 0, 0],
    dir: [-0.12, -0.5, 0.86], up: [0, 0.86, 0.5], rest: { drop: 0.22, dir: [-0.1, -0.7, 0.7] }, lift: 0.03,
    L: { at: [-0.05, 0.15, -0.11], dir: [1, 0, -0.3], palm: [0.6, 0, -0.8], grip: 0.8 },
    R: { at: [0.3, 0.12, -0.42], dir: [-0.5, 0.5, 0.5], palm: [-0.7, 0.3, 0.3], grip: 0.5 },
  };
}

function tuba() {
  const made = group();
  const m = brass();
  made.add(mesh(cylinder(0.016, 0.007, 0.06, 10), silver(), { at: [0, 0.03, 0] }));
  made.add(mesh(pipe([[0, 0.05, 0], [0.02, 0.12, -0.03], [0.06, 0.16, -0.1]], 0.009, { sides: 8 }), m));
  // The body: a long loop in front of the player, the bell opening upwards
  made.add(mesh(pipe([[0.06, 0.16, -0.1], [0.14, 0.18, -0.3], [0.12, 0.2, -0.62], [0, 0.2, -0.74], [-0.2, 0.16, -0.62], [-0.26, 0.12, -0.3], [-0.26, 0.1, 0.0]], 0.035, { steps: 6, sides: 12 }), m));
  made.add(mesh(pipe([[0.1, 0.13, -0.2], [0.1, 0.12, -0.5], [0, 0.13, -0.6], [-0.05, 0.13, -0.45], [-0.05, 0.13, -0.25]], 0.018, { steps: 5, sides: 10 }), m));
  const fingers = [];
  for (const x of [0.02, 0.055, 0.09]) {
    made.add(mesh(cylinder(0.017, 0.017, 0.12, 12), m, { at: [x, 0.1, -0.24] }));
    const cap = mesh(cylinder(0.012, 0.012, 0.012, 10), matte(0xe8e2d4), { at: [x, 0.03, -0.24] });
    fingers.push(cap);
    made.add(cap);
  }
  const inside = glowing();
  const flare = group([bell(0.34, 0.4, 0.04, m, inside)], { at: [-0.26, 0.1, 0.0], turn: [Math.PI / 2, 0, 0] });
  made.add(flare);
  return {
    made, inside, fingers, press: [0, 0.01, 0], seat: 0.5,
    dir: [0, -0.05, 1], up: [0, 1, 0], rest: { drop: 0.05, dir: [0, -0.05, 1] }, lift: 0,
    R: { at: [0.06, 0.0, -0.2], dir: [0, 0.6, -0.8], palm: [0, 0.8, 0.5], grip: 0.6 },
    L: { at: [-0.3, 0.2, -0.36], dir: [0.3, 0.5, -0.8], palm: [0.9, -0.3, 0], grip: 0.5 },
  };
}

// Keys down the front of a woodwind: little cups, which is all that shows
function keywork(from, to, count, radius, material, z) {
  const made = [];
  for (let i = 0; i < count; i++) made.push(mesh(cylinder(radius, radius, 0.006, 10), material, { at: [i % 2 ? 0.004 : -0.004, lerp(from, to, i / (count - 1)), z], turn: [Math.PI / 2, 0, 0], shadow: false }));
  return made;
}

function sax() {
  const made = group();
  const m = brass();
  made.add(mesh(cylinder(0.012, 0.007, 0.07, 10), gloss(BLACK, 0.4), { at: [0, 0.03, 0] }));
  // The crook, the body, and the bow at the bottom turning up into the bell
  made.add(mesh(pipe([[0, 0.06, 0], [0, 0.1, 0.01], [0, 0.16, 0.0], [0, 0.2, -0.03]], 0.011, { sides: 8 }), m));
  made.add(rod([0, 0.2, -0.03], [0, 0.74, -0.03], 0.022, m, { radiusB: 0.04, sides: 14 }));
  made.add(mesh(torus(0.065, 0.042, Math.PI, 20), m, { at: [0, 0.74, 0.035], turn: [0, Math.PI / 2, 0] }));
  const inside = glowing();
  const flare = group([bell(0.24, 0.16, 0.045, m, inside)], { at: [0, 0.74, 0.1], turn: [Math.PI - 0.25, 0, 0] });
  made.add(flare);
  const keys = glowing(0xfff1d6);
  const fingers = keywork(0.28, 0.68, 9, 0.014, keys, -0.002);
  made.add(...fingers);
  return {
    made, inside, keys, fingers, press: [0, 0, -0.004],
    dir: [-0.2, -0.93, 0.3], up: [0, 0.3, 1], rest: { drop: 0.1, dir: [-0.3, -0.92, 0.2] }, lift: 0.1,
    L: { at: [-0.05, 0.36, 0.02], dir: [1, 0.1, 0.1], palm: [0.4, 0, -0.9], grip: 0.75 },
    R: { at: [0.05, 0.56, 0.02], dir: [-1, 0.1, 0.1], palm: [-0.4, 0, -0.9], grip: 0.75 },
  };
}

// A straight woodwind held down in front: a clarinet, an oboe or a recorder
function reed(kind) {
  const made = group();
  const dims = { clarinet: [0.66, 0.0135, 0.04], oboe: [0.63, 0.0105, 0.026], recorder: [0.46, 0.014, 0.021] }[kind];
  const [long, thick, flare] = dims;
  const body = kind === "recorder" ? gloss(WOOD.maple, 0.4) : gloss(0x101013, 0.35);
  made.add(mesh(cylinder(thick * 0.9, kind === "oboe" ? 0.003 : thick * 0.55, 0.07, 10), kind === "oboe" ? matte(0xd9c39a) : body, { at: [0, 0.035, 0] }));
  made.add(rod([0, 0.07, 0], [0, long - 0.08, 0], thick, body, { radiusB: thick * 1.1, sides: 12 }));
  made.add(rod([0, long - 0.08, 0], [0, long, 0], thick * 1.1, body, { radiusB: flare, sides: 16 }));
  for (const y of kind === "recorder" ? [0.11] : [0.1, 0.34, long - 0.09]) made.add(mesh(cylinder(thick * 1.2, thick * 1.2, 0.012, 12), kind === "recorder" ? gloss(0xe8dcc6, 0.4) : silver(), { at: [0, y, 0] }));
  const keys = glowing(0xfff1d6);
  const fingers = keywork(0.16, long - 0.14, kind === "recorder" ? 7 : 10, kind === "recorder" ? 0.004 : 0.0075, kind === "recorder" ? matte(0x1a120c) : keys, thick + 0.001);
  made.add(...fingers);
  return {
    made, keys, fingers, press: [0, 0, -0.003],
    dir: [0, -0.8, 0.6], up: [0, 0.6, 0.8], rest: { drop: 0.16, dir: [0.1, -0.93, 0.35] }, lift: 0.08,
    L: { at: [-0.045, long * 0.34, 0.02], dir: [1, 0.15, 0], palm: [0.3, 0, -0.95], grip: 0.75 },
    R: { at: [0.045, long * 0.64, 0.02], dir: [-1, 0.15, 0], palm: [-0.3, 0, -0.95], grip: 0.75 },
  };
}

function flute() {
  const made = group();
  const keys = glowing(0xfff1d6);
  made.add(rod([0, -0.07, 0], [0, 0.6, 0], 0.0095, silver(), { sides: 12 }));
  made.add(mesh(cylinder(0.011, 0.011, 0.03, 12), silver(), { at: [0, 0, 0] }));
  const fingers = keywork(0.17, 0.52, 11, 0.008, keys, 0.01);
  made.add(...fingers);
  return {
    made, keys, fingers, press: [0, 0, -0.003],
    // Held out to the player's right, and a little down
    dir: [-0.97, -0.17, 0.16], up: [0, 1, 0], rest: { drop: 0.34, dir: [-0.75, -0.6, 0.3] }, lift: 0,
    mouth: [0, 0.012, 0.02],
    L: { at: [-0.05, 0.2, -0.06], dir: [0.55, 0, 0.85], palm: [1, 0, 0.1], grip: 0.8 },
    R: { at: [0.05, 0.43, -0.06], dir: [-0.55, 0, 0.85], palm: [-1, 0, 0.1], grip: 0.7 },
  };
}

function bassoon() {
  const made = group();
  const wood = gloss(0x6a2418, 0.3);
  // The crook: a thin pipe from the mouth to the body, which stands across the player
  const join = [0.02, 0.24, -0.03];
  made.add(mesh(pipe([[0, 0, 0], [0, 0.06, 0.0], [0.01, 0.16, -0.01], join], 0.004, { sides: 6 }), silver()));
  // The body is built along its own line, then put in place
  const long = 1.28;
  const body = group([
    rod([0, 0, 0], [0, long * 0.62, 0], 0.03, wood, { radiusB: 0.024, sides: 14 }),
    rod([0.03, 0.02, 0], [0.03, long, 0], 0.02, wood, { radiusB: 0.022, sides: 12 }),
    mesh(cylinder(0.045, 0.045, 0.07, 14), silver(), { at: [0.015, 0.0, 0] }),
    mesh(cylinder(0.026, 0.026, 0.03, 14), gloss(0xe8dcc6, 0.4), { at: [0.03, long, 0] }),
  ]);
  const keys = glowing(0xfff1d6);
  const fingers = keywork(0.2, 0.78, 9, 0.009, keys, 0.03);
  body.add(...fingers);
  // Where the crook joins is 0.62 of the way up the body
  const tilt = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-0.3, 0.12, 0.95).normalize());
  body.quaternion.copy(tilt);
  body.position.set(...join).add(V(0.0, long * 0.62, 0).applyQuaternion(tilt).negate());
  made.add(body);
  const point = (x, y, z) => V(x, y, z).applyQuaternion(tilt).add(body.position).toArray();
  return {
    made, keys, fingers, press: [0, 0, -0.003],
    dir: [0, -0.35, 0.94], up: [0, 0.94, 0.35], rest: { drop: 0.1, dir: [0, -0.4, 0.92] }, lift: 0,
    L: { at: point(-0.03, long * 0.56, 0.05), dir: [0.9, 0.2, 0.3], palm: [0.5, -0.5, -0.7], grip: 0.75 },
    R: { at: point(0.07, long * 0.3, 0.05), dir: [-0.9, 0.2, 0.3], palm: [-0.5, -0.5, -0.7], grip: 0.75 },
  };
}

function harmonica() {
  const made = group();
  const keys = glowing(0xfff1d6);
  made.add(mesh(box(0.028, 0.105, 0.024, 0.004), gloss(0x2a1a12, 0.4), { at: [-0.016, 0, 0] }));
  made.add(mesh(box(0.031, 0.11, 0.005, 0.002), keys, { at: [-0.016, 0, 0.014] }), mesh(box(0.031, 0.11, 0.005, 0.002), silver(), { at: [-0.016, 0, -0.014] }));
  return {
    made, keys, slides: 0.03,
    dir: [-1, 0, 0], up: [0, 1, 0], rest: { drop: 0.3, dir: [-0.9, -0.3, 0.2] }, lift: 0,
    L: { at: [-0.05, -0.1, -0.09], dir: [0.3, 0.45, 0.85], palm: [0.6, 0.6, 0.5], grip: 0.7 },
    R: { at: [-0.07, 0.1, -0.08], dir: [0.3, -0.45, 0.85], palm: [0.6, -0.6, 0.5], grip: 0.6 },
  };
}

const BUILD = {
  trumpet, trombone, horn, tuba, sax, flute, bassoon, harmonica,
  clarinet: () => reed("clarinet"),
  oboe: () => reed("oboe"),
  recorder: () => reed("recorder"),
};

/** One of the players of a wind part (a section's notes are dealt out between them). */
export function createWindPlayer(part, index, ctx) {
  const inst = (BUILD[part.model] ?? BUILD.clarinet)(part);
  const notes = part.players > 1 ? deal(part, ctx.sps)[index] : part.notes;
  const { fig, root, p } = makePlayer(ctx, { seat: inst.seat ?? 0 });
  const seat = inst.seat ?? 0;
  if (seat) root.add(mesh(box(0.42, 0.05, 0.4, 0.012), gloss(0x17181d, 0.5), { at: [0, seat - 0.025, -0.02] }), ...[[-0.18, -0.19], [0.18, -0.19], [-0.18, 0.15], [0.18, 0.15]].map(([x, z]) => rod([x, seat - 0.04, z], [x, 0.01, z], 0.012, metal(0x8e929b, 0.4))));
  root.add(inst.made);

  const line = new Line(notes.map((note) => ({ t: note.start, d: note.length, v: note.velocity, midi: note.midi })));
  const near = {};
  const seed = ctx.random();
  // A horn section moves as one
  const feel = groove(seed, part, part.players > 1 ? hash(part.id) : seed);
  const play = { dir: V(...inst.dir).normalize(), up: V(...inst.up) };
  const rest = { dir: V(...inst.rest.dir).normalize() };
  const hands = ["L", "R"].map((name) => ({ ...inst[name], name, at: V(...inst[name].at), dir: V(...inst[name].dir).normalize(), palm: V(...inst[name].palm).normalize() }));
  const homes = (inst.fingers ?? []).map((key) => key.position.clone());
  const pressBy = V(...(inst.press ?? [0, 0, 0]));
  const mouthOff = inst.mouth ?? [0, 0, 0];
  const M = V();
  const X = V();
  const Y = V();
  const Z = V();
  const basis = new THREE.Matrix4();
  const tmp = V();
  let slideAt = 0;

  function update(f) {
    fig.neutral(p, seat);
    const a = line.around(f.pos, f.sps, near);
    const note = a.prev;
    const sounding = note && f.pos < note.t + note.d;
    const after = note ? Math.max(0, (f.pos - note.t - note.d) * f.sps) : Infinity;
    if (part.changeMute && inst.mute) {
      // Change during the rest, with the trumpet lowered. Derive it from
      // position so jumping into the middle of a solo also works.
      const next = a.next && !sounding && a.until < after;
      inst.mute.visible = notes[a.index + (next ? 1 : 0)]?.from.sample === "trumpet-harmon";
    }
    // Down in a long rest, up in good time for the next note
    const slack = note || a.next ? Math.max(1 - f.live, idle(after, a.until, 1.6, 1.0)) : 1;
    const down = smooth(slack);
    const level = loudness(line, f.pos, f.sps) * f.live;
    const g = feel.at(f);

    // A breath before coming in, and a lean back into loud notes
    const breath = a.until < 0.6 && after > 0.5 ? Math.sin(smooth(0.6 - a.until, 0, 0.6) * Math.PI) : 0;
    p.shrug = breath * 0.018;
    p.lean = (seat ? 0.02 : 0.0) - level * (inst.lift ? 0.07 : 0.02) + down * 0.03;
    p.sway = sway(f, seed, 0.45) * 0.03 + g.sway;
    p.hips.y -= g.bounce;
    if (!seat) p.hips.x += g.shift;
    // (They nod when the instrument's down: it's at their mouth otherwise)
    p.head.pitch = -level * inst.lift * 0.6 + down * 0.1 + g.nod * down;
    p.head.yaw = part.model === "flute" ? 0.38 * (1 - down) : sway(f, seed + 0.3, 0.3) * 0.15 * down;
    p.head.roll = (part.model === "flute" ? -0.12 * (1 - down) : 0) + g.sway * 0.5;
    // The body once, to find the mouth; again when the hands are on the instrument
    fig.pose(p, f.dt);
    fig.fromHead(mouthOff[0], -0.058 + mouthOff[1], 0.108 + mouthOff[2], M);

    // Which way it points: up with the music, down in a rest
    Y.copy(play.dir);
    Y.y += level * inst.lift;
    Y.lerp(rest.dir, down).normalize();
    M.y -= down * inst.rest.drop;
    M.z += down * 0.04;
    X.crossVectors(Y, play.up).normalize();
    Z.crossVectors(X, Y);
    inst.made.position.copy(M);
    inst.made.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));

    // A trombone's slide goes out to where the note is, in time for it
    if (inst.slide) {
      const want = (midi) => slidePosition(midi) * 0.085;
      const from = note ? want(note.midi) : 0;
      const to = a.next ? want(a.next.midi) : from;
      slideAt = lerp(from, to, smooth(0.14 - a.until, 0, 0.11)) * (1 - down);
      inst.slide.position.y = slideAt;
    }
    // A harmonica moves across the mouth with the tune
    const shift = inst.slides && note ? clamp((note.midi - 64) / 14, -1, 1) * inst.slides * (1 - down) : 0;
    if (shift) inst.made.position.addScaledVector(Y, shift);

    // Fingers: a different set down for each note
    const pressed = sounding ? flash((f.pos - note.t) * f.sps, 1, 0.12) : 0;
    (inst.fingers ?? []).forEach((key, i) => {
      const isDown = sounding && ((note.midi * 7 + i * 3) % 5 < 3);
      key.position.copy(homes[i]).addScaledVector(pressBy, isDown ? 1 : 0);
    });
    for (const hand of hands) {
      const to = p[hand.name];
      tmp.copy(hand.at);
      if (hand.slides) tmp.y += slideAt;
      to.at.copy(M).addScaledVector(X, tmp.x).addScaledVector(Y, tmp.y).addScaledVector(Z, tmp.z);
      if (shift) to.at.addScaledVector(Y, shift);
      to.dir.set(0, 0, 0).addScaledVector(X, hand.dir.x).addScaledVector(Y, hand.dir.y).addScaledVector(Z, hand.dir.z);
      to.palm.set(0, 0, 0).addScaledVector(X, hand.palm.x).addScaledVector(Y, hand.palm.y).addScaledVector(Z, hand.palm.z);
      to.grip = hand.grip + (inst.fingers ? pressed * 0.1 * Math.sin((note?.midi ?? 0) * 2.4 + (hand.name === "L" ? 0 : 1.7)) : 0);
    }
    fig.pose(p, 0);
    fig.mouth(sounding ? 0.12 : breath * 0.5);
    if (inst.inside) inst.inside.glow = level;
    if (inst.keys) inst.keys.glow = level * 0.55;
  }

  return { root, update };
}
