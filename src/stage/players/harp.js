// A harpist, and singers.
import * as THREE from "three";
import { ACCENT, BLACK, CHROME, V, WOOD, box, clamp, cylinder, gloss, group, hash, lerp, lit, mesh, metal, pipe, rod, smooth, sphere } from "../parts.js";
import { Line, Sounding, chords, idle, loudness, strike } from "../score.js";
import { flash, groove, lookAt, makePlayer, stand, stool, sway } from "./common.js";
import { deal } from "./strings.js";

// ── The harp ────────────────────────────────────────────────
// A concert harp stands in front of the player and leans back on their right
// shoulder: its strings run upwards in a plane that goes away from the player,
// the short ones nearest. One hand plays from each side of them.

const LOW = 24; // the lowest string's note
const STRINGS = 47;
const PLANE = -0.07; // where the strings are, across the player

// The strings are the white notes: which string plays a note, 0 the lowest
function stringOf(midi) {
  midi = Math.round(midi);
  while (midi < LOW) midi += 12;
  while (midi > 103) midi -= 12;
  const octave = Math.floor((midi - LOW) / 12);
  const step = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][(midi - LOW) % 12];
  return Math.min(STRINGS - 1, octave * 7 + step);
}
// A string, from the soundboard up to the neck: t is 0 for the highest (nearest) and 1 for the lowest
const along = (t) => 0.17 + 0.61 * t;
const foot = (t) => lerp(1.27, 0.2, t);
const top = (t) => 1.37 + 0.42 * t ** 0.62 - 0.08 * Math.sin(Math.PI * t);

function harp() {
  const made = group([], { name: "harp" });
  const gold = gloss(0xa87a2c, 0.35);
  const wood = gloss(WOOD.maple, 0.35);
  // The pillar, with its crown and its base
  made.add(rod([PLANE, 0.06, 0.92], [PLANE, 1.8, 0.92], 0.028, gold, { sides: 14 }));
  made.add(mesh(cylinder(0.05, 0.035, 0.12, 14), gold, { at: [PLANE, 1.84, 0.92] }), mesh(sphere(0.04, 12), gold, { at: [PLANE, 1.92, 0.92] }));
  made.add(mesh(box(0.34, 0.07, 0.5, 0.02), gold, { at: [PLANE, 0.035, 0.72] }));
  // The neck, in its long curve from the shoulder up to the top of the pillar
  const curve = [];
  curve.push([PLANE, top(0) + 0.01, along(0) - 0.06]);
  for (let i = 0; i <= 10; i++) curve.push([PLANE, top(i / 10) + 0.03, along(i / 10)]);
  curve.push([PLANE, 1.8, 0.92]);
  made.add(mesh(pipe(curve, 0.026, { steps: 4, sides: 10 }), gold));
  // The body: a tapering box behind the soundboard
  const from = V(PLANE, 0.16, 0.8);
  const to = V(PLANE, 1.33, 0.13);
  const board = V().subVectors(to, from).normalize();
  const under = V(0, -board.z, board.y).normalize().multiplyScalar(-1); // away from the strings
  const body = rod(V().copy(from).addScaledVector(under, 0.13), V().copy(to).addScaledVector(under, 0.05), 0.17, wood, { radiusB: 0.06, sides: 16 });
  body.scale.set(1.15, 1, 0.8);
  made.add(body);

  // The strings: every C is red and every F is dark, as on a real one
  const strings = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 }), STRINGS);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const shape = [];
  for (let i = 0; i < STRINGS; i++) {
    const t = 1 - i / (STRINGS - 1);
    const y0 = foot(t);
    const y1 = top(t);
    const thick = lerp(0.0011, 0.0026, t);
    shape[i] = { at: V(PLANE, (y0 + y1) / 2, along(t)), size: V(thick, y1 - y0, thick), t };
    strings.setMatrixAt(i, m.compose(shape[i].at, q, shape[i].size));
    strings.setColorAt(i, new THREE.Color(i % 7 === 0 ? 0xb3262b : i % 7 === 3 ? 0x1c2440 : 0xd9d2bf));
  }
  strings.castShadow = false;
  made.add(strings);
  const lamps = [...Array(8)].map(() => {
    const lamp = mesh(strings.geometry, lit(ACCENT, { base: 0xf2a65a, strength: 6 }), { shadow: false, receive: false });
    lamp.visible = false;
    made.add(lamp);
    return lamp;
  });
  return {
    made, shape,
    /** Lights the strings in `list` ([string, brightness, age in seconds]) and sets them shaking. */
    light(list, time) {
      lamps.forEach((lamp, i) => {
        const on = list[i];
        lamp.visible = Boolean(on);
        if (!on) return;
        const string = shape[on[0]];
        lamp.position.copy(string.at);
        lamp.position.x += Math.sin(time * 70 + on[0]) * 0.004 * on[1];
        lamp.scale.set(string.size.x * 1.6, string.size.y, string.size.z * 1.6);
        lamp.material.glow = on[1];
      });
    },
  };
}

export function createHarpist(part, index, ctx) {
  const seat = 0.52;
  const { fig, root, p } = makePlayer(ctx, { seat });
  const inst = harp();
  // Show the strings in profile in the low-angle rooftop shot.
  if (ctx.eclipse) {
    root.add(group([fig.group, inst.made, stool(seat)], { at: [-0.22, 0, 0], turn: [0, 0.94, 0] }));
  } else root.add(inst.made, stool(seat));

  // Which hand: of a chord the left takes the low half; a single note goes to whichever side of the middle it's on
  const pitches = part.notes.map((note) => note.midi).sort((a, b) => a - b);
  const middle = pitches[pitches.length >> 1] ?? 60;
  const hands = [[], []];
  for (const chord of chords(part.notes, ctx.sps, 0.05)) {
    const notes = chord.notes.map((note) => note.midi).sort((a, b) => a - b);
    const give = (hand, mine) => {
      if (!mine.length) return;
      const string = mine.reduce((sum, midi) => sum + stringOf(midi), 0) / mine.length;
      hands[hand].push({ t: chord.t, d: chord.d, v: chord.v, s: 1 - string / (STRINGS - 1) });
    };
    if (notes.length > 1) {
      give(0, notes.slice(0, notes.length >> 1));
      give(1, notes.slice(notes.length >> 1));
    } else give(notes[0] < middle ? 0 : 1, notes);
  }
  const lines = hands.map((list) => new Line(list));
  const sounding = new Sounding(part.notes, 0.5 / ctx.sps);
  const loud = new Line(part.notes.map((note) => ({ t: note.start, d: 0, v: note.velocity })));
  const near = {};
  const motion = {};
  const on = [];
  const seed = ctx.random();
  const feel = groove(seed, "harp");
  const eyes = V();
  const laps = [V(0.2, seat + 0.2, 0.3), V(-0.2, seat + 0.2, 0.3)];
  let reach = 0;

  function hand(which, f) {
    const side = which === 0 ? 1 : -1;
    const a = lines[which].around(f.pos, f.sps, near);
    const m = strike(a.since, a.until, motion, { rest: 0.5, peak: 0.8 });
    const slack = a.prev || a.next ? Math.max(1 - f.live, idle(a.since, a.until, 1.5, 1.2)) : 1;
    const from = a.prev?.s ?? a.next?.s ?? 0.4;
    const s = lerp(from, a.next?.s ?? from, a.prev && a.next ? m.move : 0);
    const pluck = a.prev ? flash(a.since, 1, 0.1) : 0;
    const to = p[which === 0 ? "L" : "R"];
    // As far along the strings as an arm goes, about where they're at chest height
    const z = Math.min(along(s), 0.56);
    to.at.set(PLANE + side * (0.075 + m.lift * 0.03), clamp((foot(s) + top(s)) / 2, 0.95, 1.28), z - 0.1 - pluck * 0.03);
    to.dir.set(-side * 0.45, 0.25, 1);
    to.palm.set(-side, -0.2, 0.2);
    to.grip = 0.45 + pluck * 0.35;
    if (slack > 0) {
      to.at.lerp(laps[which], smooth(slack));
      to.grip = lerp(to.grip, 0.3, slack);
    }
    reach = Math.max(reach, (1 - slack) * smooth(along(s), 0.45, 0.8));
  }

  function update(f) {
    fig.neutral(p, seat);
    reach = 0;
    hand(0, f);
    hand(1, f);
    const g = feel.at(f);
    const level = loudness(loud, f.pos, f.sps) * f.live;
    // Lean in for the long strings
    p.lean = 0.05 + reach * 0.22 + level * 0.03;
    p.sway = sway(f, seed, 0.4) * 0.02 + g.sway;
    p.twist = -0.08;
    eyes.set(PLANE + 0.2, 1.15, 0.5);
    lookAt(p, fig, eyes, { nod: g.nod, weight: 0.8 });
    p.head.roll += g.sway * 0.5;
    p.footL.at.set(0.22, fig.size.ankle, 0.34);
    p.footR.at.set(-0.3, fig.size.ankle, 0.3);
    p.footL.splay = p.footR.splay = 0.6;
    fig.pose(p, f.dt);
    on.length = 0;
    sounding.each(f.pos, (note, age) => {
      const seconds = age * f.sps;
      if (f.live > 0.4 && on.length < 8) on.push([stringOf(note.midi), clamp(0.35 + 0.65 * note.velocity) * Math.exp(-seconds / 0.45), seconds]);
    });
    inst.light(on, f.time);
  }

  return { root, update };
}

// ── Singers ─────────────────────────────────────────────────

export function createSinger(part, index, ctx) {
  const solo = part.players === 1;
  const notes = solo ? part.notes : deal(part, ctx.sps)[index];
  const { fig, root, p, look } = makePlayer(ctx);
  const s = look.height;
  const mouthY = 1.603 * s - 0.07;
  // A microphone on a stand, at the mouth
  const dark = gloss(BLACK, 0.5);
  root.add(stand([0, mouthY - 0.14, 0.3], { legs: 0.22, thick: 0.009, material: dark }));
  root.add(rod([0, mouthY - 0.14, 0.3], [0, mouthY - 0.035, 0.21], 0.014, dark), mesh(sphere(0.027, 14), metal(CHROME, 0.5), { at: [0, mouthY - 0.02, 0.195] }));

  const line = new Line(notes.map((note) => ({ t: note.start, d: note.length, v: note.velocity, midi: note.midi })));
  const pitches = notes.map((note) => note.midi).sort((a, b) => a - b);
  const [low, high] = [pitches[0] ?? 60, pitches.at(-1) ?? 72];
  const near = {};
  const seed = ctx.random();
  // A choir sways together
  const feel = solo ? groove(seed, "voice") : groove(seed, "choir", hash(part.id));

  function update(f) {
    fig.neutral(p, 0);
    const a = line.around(f.pos, f.sps, near);
    const note = a.prev;
    const singing = note && f.pos < note.t + note.d;
    const after = note ? Math.max(0, (f.pos - note.t - note.d) * f.sps) : Infinity;
    const level = loudness(line, f.pos, f.sps) * f.live;
    const g = feel.at(f);
    // The mouth: open on a note (wider the louder), closing between them
    const open = singing ? (0.45 + 0.5 * clamp(note.v)) * smooth(a.since, 0, 0.05) * (1 + Math.sin(f.time * 30) * 0.04) : 0.5 * Math.exp(-after / 0.07);
    const breath = a.until < 0.5 && after > 0.4 ? Math.sin(smooth(0.5 - a.until, 0, 0.5) * Math.PI) : 0;
    fig.mouth(Math.max(open, breath * 0.35) * f.live);
    // Up on the toes and head back for the high ones
    const height = singing ? clamp((note.midi - low) / Math.max(1, high - low)) : 0;
    p.shrug = breath * 0.02;
    p.lean = -level * 0.04 - height * level * 0.04;
    p.head.pitch = -0.04 - height * level * 0.16 + g.nod;
    p.head.yaw = sway(f, seed + 0.2, 0.3) * 0.12 * (1 - level);
    p.head.roll = sway(f, seed + 0.6, 0.35) * 0.08 + g.sway * 0.5;
    p.sway = sway(f, seed, 0.45) * (solo ? 0.03 : 0.015) + g.sway;
    p.hips.y -= g.bounce;
    p.hips.x += g.shift;
    if (solo) {
      // One hand on the microphone stand, the other with the music
      p.R.at.set(-0.03, mouthY - 0.24, 0.26);
      p.R.dir.set(0.3, 0.75, 0.5);
      p.R.palm.set(0.6, 0, 0.8);
      p.R.grip = 0.95;
      p.L.at.set(0.3, fig.size.hip + 0.05 + level * 0.36, 0.12 + level * 0.2);
      p.L.dir.set(0.25, -0.6 + level * 1.2, 0.7);
      p.L.palm.set(-0.2, 0.9 * level + 0.1, -0.3);
      p.L.grip = 0.3 - level * 0.15;
    } else {
      // A choir stands still, hands together
      p.L.at.set(0.05, fig.size.hip + 0.08, 0.17);
      p.R.at.set(-0.05, fig.size.hip + 0.07, 0.18);
      p.L.dir.set(-0.8, -0.3, 0.5);
      p.R.dir.set(0.8, -0.3, 0.5);
      p.L.palm.set(0, 0, -1);
      p.R.palm.set(0, 0, -1);
    }
    fig.pose(p, f.dt);
  }

  return { root, update };
}
