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
  const who = { ...makeLook(ctx.random), ...look, ...(import.meta.env.DEV ? window.__look : null) };
  const fig = createFigure(who);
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

/** The pulse of the song, 0 to 1: 1 on each beat, falling away after it. */
export const pulse = (f, sharp = 3) => Math.exp(-((f.pos / 4) % 1) * sharp) * f.live;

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
  p.head.pitch = lerp(p.head.pitch ?? 0, clamp(pitch, -0.5, 0.75), weight) + nod;
}

export { Line };
