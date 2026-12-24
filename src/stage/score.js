// Reading a song's notes as movement.
//
// The band knows the whole song before it's played (see src/tracks/record.js),
// so a hand can set off for a drum before the hit, the way a player's does.
// Nothing here remembers the last frame: where a hand is depends only on where
// the song is, so a jump to another bar needs no special care.
//
// Positions are in 16th notes ("steps"), like the notes; anything about how a
// movement looks is in seconds.
import { clamp, smooth } from "./parts.js";

/** Events in the order they happen ({ t, ... } with t in steps), and a finger kept on where the song is. */
export class Line {
  constructor(events = []) {
    this.events = events;
    this.i = -1;
    this.at = -Infinity;
  }

  /** The index of the last event at or before `pos` (-1 if there's none yet). */
  find(pos) {
    const e = this.events;
    let i = this.i;
    if (pos < this.at) {
      // Gone back: look it up from scratch
      let lo = -1;
      let hi = e.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (e[mid].t <= pos) lo = mid;
        else hi = mid - 1;
      }
      i = lo;
    } else {
      while (i + 1 < e.length && e[i + 1].t <= pos) i++;
    }
    this.i = i;
    this.at = pos;
    return i;
  }

  /**
   * The events either side of `pos`, and how far off they are in seconds:
   * { prev, next, since, until }. Either may be missing (its time is Infinity).
   */
  around(pos, sps, out = {}) {
    const i = this.find(pos);
    out.index = i;
    out.prev = this.events[i] ?? null;
    out.next = this.events[i + 1] ?? null;
    out.since = out.prev ? (pos - out.prev.t) * sps : Infinity;
    out.until = out.next ? (out.next.t - pos) * sps : Infinity;
    return out;
  }
}

/**
 * How a hand moves between two hits, `since` seconds after one and `until`
 * before the next: it bounces off the first, waits a little way up, travels
 * across, rises, and comes down faster and faster onto the second.
 *
 * Writes into `out`: `lift` (0 on the target, 1 a full stroke above it) and
 * `move` (0 at the last target, 1 over the next).
 */
export function strike(since, until, out, { rest = 0.22, peak = 1 } = {}) {
  const gap = since + until; // Infinity before the first hit and after the last
  if (until === Infinity) {
    out.lift = rest * (1 - Math.exp(-since / 0.03));
    out.move = 0;
    return out;
  }
  const span = Math.min(gap, 4);
  const down = Math.min(0.085, span * 0.42); // the stroke itself
  const up = Math.min(0.36, span * 0.92); // when the hand starts to rise for it
  const high = Math.max(rest, peak * clamp(span / 0.24, 0.3, 1)); // quick notes get small strokes
  let lift;
  if (until < down) {
    const x = 1 - until / down;
    lift = high * (1 - x * x);
  } else if (until < up) lift = rest + (high - rest) * (1 - smooth(until, down, up));
  else lift = rest;
  out.lift = lift * (1 - Math.exp(-since / 0.03));
  // Travel: set off just after the bounce or, after a long wait, in time to arrive
  if (since === Infinity) out.move = 1;
  else if (gap < 0.5) out.move = smooth(since, Math.min(0.015, gap * 0.1), gap - down * 1.15);
  else out.move = 1 - smooth(until, down * 1.15, 0.44);
  return out;
}

/** 0 while there's playing to do, rising to 1 when both hits are far off: time to let the hand drop. */
export const idle = (since, until, after = 0.9, before = 1.1) => Math.min(smooth(since, after, after + 0.6), smooth(until, before, before + 0.5));

/**
 * Shares hits between a player's two hands, in the order they come.
 * `hits` are { t, target, v }; `cost(hand, target)` says how awkward a target
 * is for hand 0 (the left) or 1 (the right), 0 being its natural side.
 * A hand that has only just played is slow to play again, so quick notes on
 * one drum go hand to hand. Returns [left, right] as lists of the same hits.
 * Hits a third hand would be needed for are left out.
 */
export function shareHands(hits, cost, sps, { quick = 0.125, both = () => false } = {}) {
  const lines = [[], []];
  const last = [{ t: -Infinity, target: null }, { t: -Infinity, target: null }];
  const price = (hand, hit) => {
    const gap = (hit.t - last[hand].t) * sps;
    const hurry = gap < quick ? (quick - gap) * 60 : 0;
    const moved = last[hand].target !== null && last[hand].target !== hit.target ? 0.25 / Math.max(0.08, gap) * 0.1 : 0;
    return cost(hand, hit.target) + hurry + moved;
  };
  const give = (hand, hit) => {
    lines[hand].push(hit);
    last[hand] = hit;
  };
  const moment = 0.03 / sps; // hits this close together are one moment
  for (let i = 0; i < hits.length; ) {
    let j = i + 1;
    while (j < hits.length && hits[j].t - hits[i].t < moment) j++;
    // The loudest two of what's hit together
    const together = hits.slice(i, j).sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || b.v - a.v);
    const [a, b] = together;
    if (both(a.target)) {
      give(0, a);
      give(1, a);
    } else if (!b || both(b.target)) {
      give(price(0, a) <= price(1, a) ? 0 : 1, a);
    } else if (price(0, a) + price(1, b) <= price(1, a) + price(0, b)) {
      give(0, a);
      give(1, b);
    } else {
      give(1, a);
      give(0, b);
    }
    i = j;
  }
  return lines;
}

/** Notes that start together (a chord, a strum), as one event: { t, d, v, notes }. */
export function chords(notes, sps, within = 0.035) {
  const out = [];
  const moment = within / sps;
  for (const note of notes) {
    const last = out.at(-1);
    if (last && note.start - last.t < moment) {
      last.notes.push(note);
      last.d = Math.max(last.d, note.start + note.length - last.t);
      last.v = Math.max(last.v, note.velocity);
    } else out.push({ t: note.start, d: note.length, v: note.velocity, notes: [note] });
  }
  return out;
}

/**
 * Keeps up with which of a track's notes are sounding. `each(note, age, left)`
 * is called for every note that is, with its age and what's left of it in
 * steps. A note that's over in an instant still counts for `least` steps, so
 * it can be seen.
 */
export class Sounding {
  constructor(notes, least = 0) {
    this.notes = notes;
    this.least = least;
    this.next = 0;
    this.on = [];
    this.at = -Infinity;
    // The longest any note lasts: how far back a note still sounding could have started
    this.longest = notes.reduce((most, note) => Math.max(most, note.length), least);
  }

  at_(pos) {
    const { notes } = this;
    if (pos < this.at || pos - this.at > 64) {
      // A jump: find the notes that are sounding from scratch
      let lo = 0;
      let hi = notes.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (notes[mid].start <= pos) lo = mid + 1;
        else hi = mid;
      }
      this.next = lo;
      this.on.length = 0;
      for (let i = lo - 1; i >= 0 && notes[i].start >= pos - this.longest; i--) this.on.push(notes[i]);
    } else {
      while (this.next < notes.length && notes[this.next].start <= pos) this.on.push(notes[this.next++]);
    }
    this.at = pos;
    for (let i = this.on.length - 1; i >= 0; i--) {
      const note = this.on[i];
      if (pos >= note.start + Math.max(note.length, this.least)) this.on.splice(i, 1);
    }
    return this.on;
  }

  each(pos, call) {
    for (const note of this.at_(pos)) call(note, pos - note.start, note.start + Math.max(note.length, this.least) - pos);
  }
}

/**
 * How hard a track is being played right now, 0 to 1: each note counts for
 * its velocity when it starts and fades over `fade` seconds (a held note
 * holds at half).
 */
export function loudness(line, pos, sps, fade = 0.35) {
  const i = line.find(pos);
  let level = 0;
  for (let k = i; k >= 0 && k > i - 6; k--) {
    const e = line.events[k];
    const age = (pos - e.t) * sps;
    const held = pos < e.t + (e.d ?? 0) ? 0.5 : 0;
    level = Math.max(level, e.v * Math.max(held, Math.exp(-age / fade)));
  }
  return Math.min(1, level);
}
