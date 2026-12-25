// Read the silent recording (tracks/record.js) in sixteenth notes. Every
// reading is a function of position, so a seek lands on the same picture as
// playing up to it, and a hammer can start lifting before its note.
const unit = (x) => Math.max(0, Math.min(1, x));

/** Index just past the last onset at or before this position. */
export function after(events, step) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** A track's onsets in order, one per chime: { start, end, slot, velocity, reverse }. */
export function onsets(notes, slotOf = () => 0) {
  const events = [];
  for (const { start, length, velocity, midi, reverse = false } of notes) {
    const slot = slotOf(midi);
    // The recorder gives kit hits zero length. A reversed cymbal swells from
    // here into the next bar.
    const end = start + (reverse && !length ? 16 - (Math.round(start) % 16) : length ?? 0);
    let same;
    for (let i = events.length - 1; i >= 0 && start - events[i].start < 0.15; i--) {
      if (events[i].slot === slot && events[i].reverse === reverse) same = events[i];
    }
    if (same) {
      same.velocity = Math.max(same.velocity, unit(velocity));
      same.end = Math.max(same.end, end);
    } else events.push({ start, end, slot, velocity: unit(velocity), reverse });
  }
  events.sort((a, b) => a.start - b.start);
  return events;
}

const FAR = 99; // seconds: nothing recent, or nothing coming
const PAST = 6; // how long a gong can still be ringing
const AHEAD = 0.4; // enough to lift the slowest hammer

/**
 * One mechanism's part. read(step, out) fills, for each chime:
 *   since    seconds since it was last struck    struck  how hard
 *   until    seconds until its next strike       held    level while a note sounds
 * and returns how many notes have been played and where the last one started.
 */
export function createLine(notes, { slots = 1, slotOf, sps, bars, loop }) {
  const events = onsets(notes, slotOf);
  const period = bars * 16;
  const count = events.length;
  let lead = 0;
  if (loop && count) {
    // Carry ringing notes and the first lift across the seam.
    const tail = events.filter((e) => e.end >= period - PAST / sps || e === events.at(-1));
    const head = events.filter((e) => e.start < AHEAD / sps || e === events[0]);
    lead = tail.length;
    events.unshift(...tail.map((e) => ({ ...e, start: e.start - period, end: e.end - period })));
    events.push(...head.map((e) => ({ ...e, start: e.start + period, end: e.end + period })));
  }
  let latest = -Infinity;
  for (const e of events) e.latest = latest = Math.max(latest, e.end);

  const blank = () => ({
    since: new Float32Array(slots), struck: new Float32Array(slots),
    until: new Float32Array(slots), held: new Float32Array(slots),
  });
  function read(step, out = blank()) {
    const laps = loop ? Math.floor(step / period) : 0;
    step -= laps * period;
    out.since.fill(FAR);
    out.until.fill(FAR);
    out.struck.fill(0);
    out.held.fill(0);
    const index = after(events, step);
    // The running maximum end time keeps a long note under newer ones.
    for (let i = index - 1; i >= 0; i--) {
      const e = events[i];
      const age = (step - e.start) * sps;
      if (age > PAST && step > e.latest) break;
      if (e.reverse) {
        if (step < e.end) out.held[e.slot] = Math.max(out.held[e.slot], e.velocity * unit((step - e.start) / (e.end - e.start)) ** 2);
        else if ((step - e.end) * sps < out.since[e.slot]) {
          out.since[e.slot] = (step - e.end) * sps;
          out.struck[e.slot] = e.velocity;
        }
        continue;
      }
      if (age < out.since[e.slot]) {
        out.since[e.slot] = age;
        out.struck[e.slot] = e.velocity;
      }
      if (step < e.end) out.held[e.slot] = Math.max(out.held[e.slot], e.velocity);
    }
    for (let i = index; i < events.length; i++) {
      const e = events[i];
      const wait = (e.start - step) * sps;
      if (wait > AHEAD) break;
      if (!e.reverse && wait < out.until[e.slot]) out.until[e.slot] = wait;
    }
    out.count = laps * count + index - lead;
    out.last = index ? events[index - 1].start + laps * period : -Infinity;
    return out;
  }
  return { events, slots, count, read };
}

// Bake the whole arrangement's energy once: a fast pulse for the drums and
// a bar-long average that the lamps and the dust breathe with.
const RESOLUTION = 4; // samples per sixteenth
export function createEnergy(tracks, bars, sps, loop) {
  const count = bars * 16 * RESOLUTION;
  const pulse = new Float32Array(count);
  const power = new Float32Array(count);
  for (const { kind, notes } of tracks) {
    for (const { start, length, velocity, reverse } of notes) {
      if (reverse) continue;
      const i = Math.min(count - 1, Math.max(0, Math.round(start * RESOLUTION)));
      const v = unit(velocity);
      if (kind === "hits") pulse[i] = Math.max(pulse[i], v);
      power[i] += 4 * RESOLUTION * v * v;
      const end = Math.min(count, Math.round((start + (length ?? 0)) * RESOLUTION));
      for (let j = i; j < end; j++) power[j] += 0.4 * v * v;
    }
  }
  const tail = Math.exp(-sps / (RESOLUTION * 0.12));
  let p = 0;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    p = Math.max(pulse[i], p * tail);
    if (k >= 0) pulse[i] = p;
  }
  const at = (line, i) => (loop ? line[((i % count) + count) % count] : line[i] ?? 0);
  const bar = 16 * RESOLUTION;
  function average(line) {
    let sum = 0;
    for (let i = -bar / 2; i < bar / 2; i++) sum += at(line, i);
    return line.map((_, i) => {
      const value = sum / bar;
      sum += at(line, i + bar / 2) - at(line, i - bar / 2);
      return Math.max(0, value);
    });
  }
  const intensity = average(average(power));
  // The 96th percentile, so one loud fill doesn't flatten the rest.
  const peak = Math.max(0.5, intensity.slice().sort()[Math.floor(count * 0.96)]);
  for (let i = 0; i < count; i++) intensity[i] = Math.min(1, intensity[i] / peak);
  return (step) => {
    const pos = Math.max(0, step * RESOLUTION), i = Math.floor(pos), f = pos - i;
    const sample = (line) => at(line, i) * (1 - f) + at(line, i + 1) * f;
    return { pulse: sample(pulse), intensity: sample(intensity) };
  };
}
