// What the players share: a body to pose, things to hold, and the way a hand
// goes from one hit to the next.
import * as THREE from "three";
import { createFigure, makeLook } from "../figure.js";
import { V, WOOD, clamp, cylinder, gloss, group, lerp, matte, mesh, metal, smooth, sphere, CHROME, BLACK, rod } from "../parts.js";
import { Line, idle, strike } from "../score.js";

/**
 * Somebody to play a part: { fig, root, p } where `root` holds the figure
 * (add the instrument to it) and `p` is their pose, to change and hand to
 * fig.pose(). `seat` is how high they sit (0: they stand).
 */
export function makePlayer(ctx, { seat = 0, look = {} } = {}) {
  // While developing: window.__look = { style: "afro" } dresses everybody alike, to see a look on all of them
  const base = ctx.eclipse ? ctx.eclipse.makeLook(ctx.random, ctx.helmets) : makeLook(ctx.random);
  const who = { ...base, ...look, ...(import.meta.env.DEV ? window.__look : null) };
  const fig = createFigure(who, ctx.eclipse);
  const root = group([fig.group], { name: "player" });
  const p = fig.neutral({}, seat);
  return { fig, root, p, look: who, seat };
}

/** A stool: a round seat `high` off the floor. */
export function stool(high, { at = [0, 0, 0], wide = 0.17 } = {}) {
  const made = group([], { at });
  made.add(mesh(cylinder(wide, wide * 0.94, 0.07, 24), gloss(BLACK, 0.55), { at: [0, high - 0.035, 0] }));
  made.add(mesh(cylinder(0.018, 0.018, high - 0.08, 10), metal(CHROME, 0.3), { at: [0, (high - 0.08) / 2, 0] }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    made.add(rod([0, high * 0.45, 0], [Math.cos(a) * 0.26, 0.01, Math.sin(a) * 0.26], 0.011, metal(CHROME, 0.3)));
  }
  return made;
}

/** A stand: a pole from the floor up to `top` ([x, y, z]) on three legs. */
export function stand(top, { legs = 0.24, thick = 0.011, material = metal(CHROME, 0.3) } = {}) {
  const [x, y, z] = top;
  const made = group();
  made.add(rod([x, 0.02, z], [x, y, z], thick, material));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.9;
    made.add(rod([x, Math.min(y * 0.5, 0.36), z], [x + Math.cos(a) * legs, 0.01, z + Math.sin(a) * legs], thick * 0.85, material));
  }
  return made;
}

/** A drumstick (or with `head`, a mallet), held in a hand: it runs along the hand, past the fingers. */
export function stick(length = 0.4, { head = 0, color = WOOD.maple, headColor = 0xe8dcc6, thick = 0.0065, grip = 0.09 } = {}) {
  const made = group([], { at: [0, 0.055, -0.018] }); // `grip` is how much is behind the hand
  made.add(mesh(cylinder(thick * 0.72, thick, length, 8), matte(color, 0.6), { at: [0, length / 2 - grip, 0] }));
  made.add(mesh(sphere(head || thick * 1.25, 10), matte(head ? headColor : color, head ? 0.95 : 0.6), { at: [0, length - grip, 0] }));
  /** From the wrist to the tip. */
  made.userData.reach = 0.055 + length - grip;
  return made;
}

const scratch = { a: V(), b: V(), c: V(), n: V(), q: new THREE.Quaternion() };

/**
 * One hand that hits things. Its `events` are { t, v, target } in order,
 * where a target is { at, normal } (where the tip lands, and which way is up
 * off it). Each frame play() says where the wrist is and which way the hand
 * points, so that the tip arrives on each target at the moment of its hit.
 *
 * `reach` is from the wrist to the tip (a stick's length, or a hand's);
 * `from` is roughly where the shoulder is (or a function of the target that
 * says), so the hand comes at the target from the right direction; `rest`
 * is { at, dir } for when there's nothing to play.
 */
export class Striker {
  constructor({ hand, events, reach, from, rest, swing = 0.95, raise = 0.1, drop = 0.28, peak = 1, restLift = 0.22 }) {
    Object.assign(this, { hand, reach, from, rest, swing, raise, drop, peak, restLift });
    this.line = new Line(events);
    this.homes = new Map();
    this.near = {};
    this.motion = {};
    this.tip = V();
    this.dir = V();
    this.lift = 0;
    this.target = null;
  }

  // Where the wrist is, and which way the hand points, with the tip on a target
  home(target) {
    if (!this.homes.has(target)) {
      const dir = V().subVectors(target.at, typeof this.from === "function" ? this.from(target) : this.from);
      dir.y -= this.drop * dir.length(); // come down onto it a little
      dir.normalize();
      // Not into the surface: keep the hand on the outside of what it hits
      const into = dir.dot(target.normal);
      if (into > -0.12) dir.addScaledVector(target.normal, -0.12 - into).normalize();
      this.homes.set(target, { at: V().copy(target.at).addScaledVector(dir, -this.reach), dir });
    }
    return this.homes.get(target);
  }

  /**
   * Writes the hand into pose `p` for where the song is. `live` is 0 when
   * the song is stopped and 1 when it's playing.
   */
  play(f, p) {
    const hand = p[this.hand];
    const near = this.line.around(f.pos, f.sps, this.near);
    const next = near.next;
    const peak = this.peak * (next ? 0.4 + 0.6 * clamp(next.v) : 1);
    const m = strike(near.since, near.until, this.motion, { peak, rest: this.restLift });
    const a = near.prev ? this.home(near.prev.target) : null;
    const b = next ? this.home(next.target) : null;
    const from = a ?? b;
    const to = b ?? a;
    // Nothing to play, for now or at all: the hand goes back to rest
    const slack = from ? Math.max(1 - f.live, idle(near.since, near.until)) : 1;
    const at = scratch.a;
    const dir = scratch.b;
    const normal = scratch.n;
    if (from) {
      at.lerpVectors(from.at, to.at, m.move);
      dir.lerpVectors(from.dir, to.dir, m.move);
      normal.lerpVectors((near.prev ?? next).target.normal, (next ?? near.prev).target.normal, m.move).normalize();
    } else {
      at.copy(this.rest.at);
      dir.copy(this.rest.dir);
      normal.set(0, 1, 0);
    }
    const lift = m.lift * (1 - slack);
    // Raising the hand tips the stick back from the wrist and lifts the wrist a little
    dir.normalize().multiplyScalar(Math.cos(lift * this.swing)).addScaledVector(normal, Math.sin(lift * this.swing));
    at.addScaledVector(normal, lift * this.raise);
    if (slack > 0) {
      at.lerp(this.rest.at, smooth(slack));
      dir.lerp(this.rest.dir, smooth(slack));
    }
    dir.normalize();
    hand.at.copy(at);
    hand.dir.copy(dir);
    hand.palm.copy(normal).negate();
    hand.grip = 1; // a fist round the stick
    this.tip.copy(at).addScaledVector(dir, this.reach);
    this.dir.copy(dir);
    this.lift = lift;
    this.slack = slack;
    this.target = (m.move > 0.5 ? next : near.prev)?.target ?? null;
    this.since = near.since;
    this.until = near.until;
    return this;
  }
}

/** How brightly something that was hit `since` seconds ago glows, for a hit of loudness `v`. */
export const flash = (since, v = 1, fade = 0.14) => (since === Infinity ? 0 : clamp(v) * Math.exp(-since / fade));

/** A cymbal's wobble `since` seconds after it's hit: an angle, dying away. */
export const wobble = (since, v, size = 0.2, rate = 2.6, fade = 0.9) =>
  since === Infinity ? 0 : size * clamp(v) * Math.exp(-since / fade) * Math.sin(since * Math.PI * 2 * rate);

// ── Moving to the music ─────────────────────────────────────

// How far each kind of player goes with the music: how far their knees give
// on the beat (`bounce`, in metres), how far their head nods (`nod`, in
// radians) and how far they rock from side to side (`sway`, in radians: their
// hips go with it). A part is looked up by its model, then by its role, so
// "trumpet" is found before "wind". To change how a band member moves, change
// their numbers here.
export const MOVES = {
  // The rhythm section moves most
  drums: { bounce: 0.008, nod: 0.07, sway: 0.008 },
  bass: { bounce: 0.016, nod: 0.06, sway: 0.05 },
  upright: { bounce: 0.004, nod: 0.04, sway: 0.03 },
  guitar: { bounce: 0.012, nod: 0.05, sway: 0.045 },
  acoustic: { bounce: 0.006, nod: 0.04, sway: 0.04 },
  nylon: { bounce: 0.003, nod: 0.03, sway: 0.035 },
  percussion: { bounce: 0.014, nod: 0.07, sway: 0.03 },
  shaker: { bounce: 0.016, nod: 0.06, sway: 0.06 },
  // At a keyboard: those who stand bounce, those who sit nod and rock
  keys: { bounce: 0.008, nod: 0.05, sway: 0.03 },
  rhodes: { bounce: 0.002, nod: 0.05, sway: 0.025 },
  wurlitzer: { bounce: 0.002, nod: 0.05, sway: 0.025 },
  piano: { bounce: 0, nod: 0.03, sway: 0.022 },
  organ: { bounce: 0, nod: 0.03, sway: 0.02 },
  harmonium: { bounce: 0, nod: 0.015, sway: 0.02 },
  harpsichord: { bounce: 0, nod: 0, sway: 0.012 },
  // A horn section moves; an orchestra's winds hardly do
  wind: { bounce: 0.002, nod: 0.01, sway: 0.018 },
  trumpet: { bounce: 0.008, nod: 0.03, sway: 0.035 },
  trombone: { bounce: 0.008, nod: 0.03, sway: 0.035 },
  sax: { bounce: 0.01, nod: 0.035, sway: 0.045 },
  harmonica: { bounce: 0.008, nod: 0.03, sway: 0.04 },
  mallets: { bounce: 0.008, nod: 0.04, sway: 0.02 },
  glockenspiel: { bounce: 0.003, nod: 0.02, sway: 0.01 },
  xylophone: { bounce: 0.003, nod: 0.02, sway: 0.01 },
  chimes: { bounce: 0, nod: 0.01, sway: 0.008 },
  kalimba: { bounce: 0.008, nod: 0.05, sway: 0.04 },
  // A singer sways more than anybody; a choir sways together
  voice: { bounce: 0.008, nod: 0.03, sway: 0.06 },
  choir: { bounce: 0, nod: 0, sway: 0.035 },
  // Classical players keep still, but for a little rocking
  strings: { bounce: 0, nod: 0, sway: 0.012 },
  violin: { bounce: 0, nod: 0, sway: 0.014 },
  cello: { bounce: 0, nod: 0, sway: 0.012 },
  harp: { bounce: 0, nod: 0, sway: 0.015 },
  orchestra: { bounce: 0, nod: 0, sway: 0.006 },
  standIn: { bounce: 0.012, nod: 0.06, sway: 0.04 },
};

/** Below this many beats a minute nobody bobs: a slow song is swayed to. */
export const SLOW = 88;
/** From here up they bob in full. */
export const BRISK = 108;
/** And from about here it's every other beat: nobody nods 170 times a minute. */
export const FAST = 145;

// The bob itself, for a count of beats: at the bottom (1) on each beat, going
// down into it for the last quarter of the one before and coming up more slowly
const dip = (beats, sharp) => {
  const since = beats - Math.floor(beats);
  return Math.max(Math.exp(-since * sharp), smooth(since, 0.75, 1));
};
const fraction = (n) => n - Math.floor(n);

/**
 * How one player moves to the music. `seed` (0 to 1) makes them themselves:
 * how much they move, whether they'd sooner bob or sway, how far behind the
 * beat they are. Every eight bars they settle into a new mix of the two, so
 * no one does the same thing all the way through a song. `kind` is a name in
 * MOVES, or a part (looked up by its model, then its role). Players who give
 * the same `shared` (0 to 1) change together and sway the same way: a choir.
 *
 * at(f) gives { beat, bounce, nod, sway, shift } for this frame: how far the
 * hips drop and the head nods on the beat, and how far the body rocks to one
 * side (in radians) and the hips go with it (`shift`, in metres). `beat` is
 * the bob itself, 0 to about 1, for anything else that keeps time.
 */
export function groove(seed, kind, shared = seed) {
  const move = (typeof kind === "string" ? MOVES[kind] : MOVES[kind.model] ?? MOVES[kind.role]) ?? MOVES.standIn;
  const roll = (from, n) => fraction(Math.sin((from + 1) * 127.1 + n * 311.7) * 43758.5453);
  const keen = 0.75 + roll(seed, 1) * 0.5;
  const late = roll(seed, 2) * 0.05; // in beats
  const sharp = 3 + roll(seed, 3) * 1.5;
  const taste = roll(shared, 4); // 0: sooner bobs, 1: sooner sways
  const side = roll(shared, 5) < 0.5 ? -1 : 1; // which way they go first
  // Where between the two they are for a phrase: round their own taste
  const mix = (phrase) => clamp(taste + (roll(shared, 10 + phrase) - 0.5) * 0.9);
  const out = { beat: 0, bounce: 0, nod: 0, sway: 0, shift: 0 };
  return {
    at(f) {
      const bpm = 15 / f.sps;
      const beats = f.pos / 4 - late;
      const bars = f.pos / 16;
      const phrase = Math.floor(bars / 8);
      const now = lerp(mix(phrase - 1), mix(phrase), smooth(bars - phrase * 8, 0, 1.5));
      const bobs = 1 - 0.85 * smooth(now, 0.35, 0.8);
      const sways = 0.2 + 0.8 * smooth(now, 0.2, 0.65);
      // Bobbing: none on a slow song, and on a fast one every other beat
      const quick = smooth(bpm, SLOW, BRISK);
      const bob = quick * f.live * keen * bobs * lerp(dip(beats, sharp), dip(beats / 2, sharp), smooth(bpm, FAST - 7, FAST + 7));
      out.beat = bob;
      out.bounce = move.bounce * bob;
      out.nod = move.nod * bob;
      // Swaying: a beat to each side (two on a quick song), furthest over on
      // the beat. On a slow song those who'd bob sway instead
      const rock = Math.cos((beats / (bpm < 100 ? 2 : 4)) * Math.PI * 2);
      const much = lerp(Math.max(sways, 0.75), sways, quick);
      out.sway = move.sway * keen * much * side * f.live * Math.sign(rock) * Math.abs(rock) ** 0.8;
      out.shift = out.sway * 0.55;
      return out;
    },
  };
}

/** A slow, private sway, different for each player: -1 to 1. */
export const sway = (f, seed, rate = 0.4) => Math.sin(f.time * rate + seed * 6.283) * 0.6 + Math.sin(f.time * rate * 1.73 + seed * 17.1) * 0.4;

/**
 * Keeps a head looking at a point (in the player's space), with a nod on the beat.
 * `p.head` is in the chest's terms, so this allows for how the body is turned.
 */
export function lookAt(p, fig, target, { nod = 0, weight = 1 } = {}) {
  const from = scratch.c.set(0, p.hips.y + fig.size.waist + fig.size.chest + fig.size.neck + fig.size.headUp, p.hips.z + (p.lean ?? 0) * 0.5);
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const dz = target.z - from.z;
  const yaw = Math.atan2(dx, dz) - (p.turn ?? 0) - (p.twist ?? 0);
  const pitch = Math.atan2(-dy, Math.hypot(dx, dz)) - (p.lean ?? 0);
  p.head.yaw = lerp(p.head.yaw ?? 0, clamp(yaw, -1, 1), weight);
  p.head.pitch = lerp(p.head.pitch ?? 0, clamp(pitch, -0.5, fig.eclipse ? 0.39 : 0.75), weight) + nod;
}

export { Line };
