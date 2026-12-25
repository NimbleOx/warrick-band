// Read the silent recording (tracks/record.js) once into envelopes on a
// fine grid. Every value the picture needs is then a lookup by position,
// so a seek, a loop or a look seven seconds back along a ribbon costs the
// same as the next frame.
import { clamp, smooth } from "./shape.js";

export const RES = 4; // samples per sixteenth

/** Notes that start together become one event that keeps the top pitch. */
export function eventsOf(notes) {
  const events = [];
  for (const { start, length = 0, velocity = 1, midi = null, reverse = false } of notes) {
    const last = events.at(-1);
    if (!last || start - last.start > 0.15 || reverse !== last.reverse) {
      events.push({ start, end: start, velocity: 0, midi: null, low: null, reverse });
    }
    const e = events.at(-1);
    // A reversed cymbal has no recorded length. It swells into the next bar.
    const held = reverse && !length ? 16 - (Math.round(start) % 16) : length;
    e.end = Math.max(e.end, start + held);
    e.velocity = Math.max(e.velocity, clamp(velocity));
    if (midi != null) {
      e.midi = Math.max(e.midi ?? midi, midi);
      e.low = Math.min(e.low ?? midi, midi);
    }
  }
  return events;
}

/** Index just past the last event that starts at or before `step`. */
export function upTo(events, step) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * One track's contours: `attack` flashes on a note and is gone in a tenth of
 * a second, `level` lasts as long as the note, and `pitch` is where the line
 * sits in the instrument's own register, 0 to 1, held through rests.
 */
export function contours(notes, bars, sps, loop, drum = false) {
  const events = eventsOf(notes);
  // A part mixed quietly is still playing: read each against its own loudest
  // notes, so a soft pad shows as clearly as a lead.
  const loud = events.map((e) => e.velocity).sort((a, b) => a - b)[Math.floor(events.length * 0.9)] ?? 1;
  const gain = 1 / Math.max(0.3, loud) ** 0.8;
  for (const e of events) e.velocity = Math.min(1, e.velocity * gain);
  const count = bars * 16 * RES;
  const attack = new Float32Array(count);
  const level = new Float32Array(count);
  const pitch = new Float32Array(count).fill(-1);
  const pitches = events.map((e) => e.midi).filter((m) => m != null).sort((a, b) => a - b);
  const pick = (f) => pitches[Math.min(pitches.length - 1, Math.floor(f * pitches.length))] ?? 60;
  const centre = (pick(0.04) + pick(0.96)) / 2;
  const span = Math.max(5, pick(0.96) - centre);
  for (const e of events) {
    const first = Math.min(count - 1, Math.round(e.start * RES));
    const end = Math.min(count, Math.max(first + 1, Math.round(e.end * RES)));
    if (e.reverse) {
      for (let i = first; i < end; i++) level[i] = Math.max(level[i], e.velocity * smooth((i - first) / (end - first)));
      continue;
    }
    attack[first] = Math.max(attack[first], e.velocity);
    const place = e.midi == null ? 0.5 : clamp(0.5 + 0.5 * (e.midi - centre) / span);
    for (let i = first; i < end; i++) {
      level[i] = Math.max(level[i], e.velocity);
      pitch[i] = place;
    }
  }
  const decay = (seconds) => Math.exp(-sps / RES / seconds);
  const flash = decay(0.1), tail = decay(drum ? 0.16 : 0.3), glide = decay(0.09);
  let a = 0, l = 0, p = 0.5;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    a = Math.max(attack[i], a * flash);
    l = Math.max(level[i], l * tail);
    if (pitch[i] >= 0) p += (pitch[i] - p) * (1 - glide);
    if (k >= 0) {
      attack[i] = a;
      level[i] = l;
      pitch[i] = p;
    }
  }
  const read = (line, t, rest) => {
    if (loop) t -= Math.floor(t / count) * count;
    if (t < 0 || t >= count) return rest;
    const i = Math.floor(t), f = t - i;
    const j = i + 1 < count ? i + 1 : loop ? 0 : i;
    return line[i] + (line[j] - line[i]) * f;
  };
  return {
    events,
    centre,
    attack: (step) => read(attack, step * RES, 0),
    level: (step) => read(level, step * RES, 0),
    pitch: (step) => read(pitch, step * RES, 0.5),
  };
}

/** How busy the whole band is, averaged over a bar, 0 to 1. */
export function energyOf(tracks, bars, loop) {
  const BAR = 16 * RES;
  const count = bars * BAR;
  const power = new Float32Array(count);
  for (const { kind, notes } of tracks) {
    for (const { start, length = 0, velocity = 1, reverse } of notes) {
      if (reverse) continue;
      const i = Math.min(count - 1, Math.round(start * RES));
      const v = clamp(velocity);
      power[i] += BAR * 0.25 * v * v;
      if (kind !== "notes") continue;
      const end = Math.min(count, Math.round((start + length) * RES));
      for (let j = i; j < end; j++) power[j] += 0.4 * v * v;
    }
  }
  const at = (line, i) => (loop ? line[((i % count) + count) % count] : line[i] ?? 0);
  function average(line) {
    let sum = 0;
    for (let i = -BAR / 2; i < BAR / 2; i++) sum += at(line, i);
    return line.map((_, i) => {
      const value = sum / BAR;
      sum += at(line, i + BAR / 2) - at(line, i - BAR / 2);
      return Math.max(0, value);
    });
  }
  const line = average(average(power));
  // A 96th percentile reference keeps one loud fill from flattening the rest.
  const peak = Math.max(0.5, line.slice().sort()[Math.floor(count * 0.96)] ?? 0);
  for (let i = 0; i < count; i++) line[i] = Math.min(1, line[i] / peak);
  return (step) => {
    const t = Math.max(0, step * RES), i = Math.floor(t);
    return at(line, i) + (at(line, i + 1) - at(line, i)) * (t - i);
  };
}

/**
 * How far the ice has been worked loose: the share of all the blows before
 * `until` (the great calving) that have landed by `step`.
 */
export function wearOf(lists, until) {
  const times = lists.flat().map((e) => e.start).filter((s) => s < until).sort((a, b) => a - b);
  return (step) => {
    if (!times.length) return clamp(step / Math.max(1, until));
    let lo = 0, hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= step) lo = mid + 1;
      else hi = mid;
    }
    return lo / times.length;
  };
}
