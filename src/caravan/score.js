// Read the silent recording (tracks/record.js) in sixteenth notes. Every
// value is a function of position, so a seek lands on the same lights, the
// same pistons mid-stroke and the same steam as playing up to that bar.
export const SLOTS = 32;
const unit = (x) => Math.max(0, Math.min(1, x));

/** Index just past the last event starting at or before this step. */
export function after(events, step) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// One light per semitone while an instrument's range fits. A wider part
// (a solo piano) is spread over all the slots it was given.
function slotter(notes, slots) {
  let lo = Infinity, hi = -Infinity;
  for (const { midi } of notes) {
    if (midi == null) continue;
    lo = Math.min(lo, midi);
    hi = Math.max(hi, midi);
  }
  if (lo > hi) return { count: 1, slot: () => 0 };
  const span = hi - lo;
  const count = Math.max(5, Math.min(slots, span + 1));
  const scale = span + 1 <= count ? 1 : (count - 1) / span;
  // A narrow part sits in the middle of its row instead of at one end.
  const pad = Math.floor((count - (span * scale + 1)) / 2);
  return { count, slot: (midi) => midi == null ? 0 : Math.round((midi - lo) * scale) + pad };
}

function line(track, period, loop, slots) {
  const drum = track.kind === "hits";
  const { count, slot } = slotter(drum ? [] : track.notes, slots);
  const events = [];
  for (const { start, length, velocity, midi = null, reverse = false } of track.notes) {
    // The recorder gives kit hits no length. A reversed cymbal swells from
    // here to the next bar line, where its attack would have been.
    const duration = reverse && !length ? 16 - (Math.round(start) % 16) : length ?? 0;
    events.push({ start, end: start + duration, velocity: unit(velocity), midi, reverse, slot: slot(midi) });
  }
  events.sort((a, b) => a.start - b.start);
  if (loop && events.length) {
    // Carry the tails and the lead-in to the first note across the seam.
    const tail = events.filter((e) => e.end >= period - 32).map((e) => ({ ...e, start: e.start - period, end: e.end - period }));
    events.unshift(...tail);
    events.push({ ...events[tail.length], start: events[tail.length].start + period, end: events[tail.length].end + period });
  }
  let latest = -Infinity;
  for (const e of events) e.latest = latest = Math.max(latest, e.end);
  return { events, drum, count, total: track.notes.length };
}

/**
 * tracksOf() recording, length in bars, seconds per sixteenth and whether it
 * repeats. `wide` lists the tracks that were given every slot (see cast.js).
 */
export function createScore(tracks, bars, sps, loop, wide = []) {
  const period = bars * 16;
  const lines = tracks.map((track, i) => line(track, period, loop, wide.includes(i) ? SLOTS : 24));

  // How busy each bar is, for the journey: untyped sections are read from it.
  const busy = new Float32Array(bars);
  for (const { kind, notes } of tracks) {
    for (const { start, length, velocity } of notes) {
      const bar = Math.floor(start / 16);
      if (bar < 0 || bar >= bars) continue;
      busy[bar] += unit(velocity) ** 2 * (kind === "hits" ? 1 : 1 + Math.min(4, (length ?? 0) / 4));
    }
  }
  const sorted = busy.slice().sort();
  const reference = Math.max(1e-6, sorted[Math.floor(bars * 0.92)] ?? 0);
  for (let i = 0; i < bars; i++) busy[i] = Math.min(1, busy[i] / reference);

  const wrap = (step) => loop ? step - Math.floor(step / period) * period : step;

  /** Fill `out[i]` for every track: { level, attack, age, count, swell, slots }. */
  function sample(step, out = []) {
    const laps = loop ? Math.floor(step / period) : 0;
    step = wrap(step);
    for (let i = 0; i < lines.length; i++) {
      const { events, drum, count, total } = lines[i];
      const part = out[i] ??= { slots: new Float32Array(SLOTS) };
      part.slots.fill(0);
      part.size = count;
      const index = after(events, step);
      let level = 0, attack = 0, swell = 0, age = Infinity;
      for (let j = index - 1; j >= 0 && (step - events[j].latest) * sps < 2.5; j--) {
        const e = events[j];
        const since = (step - e.start) * sps;
        if (e.reverse) {
          const rise = unit((step - e.start) / Math.max(1, e.end - e.start));
          swell = Math.max(swell, e.velocity * rise * rise * Math.exp(-Math.max(0, step - e.end) * sps / 0.3));
          continue;
        }
        if (since < age) age = since;
        const edge = e.velocity * Math.exp(-since / 0.11);
        attack = Math.max(attack, edge);
        // A held note keeps its lamp lit and dims like a struck string.
        const held = Math.exp(-Math.max(0, step - e.end) * sps / 0.38) * (0.55 + 0.45 * Math.exp(-since / 2.6));
        const glow = drum ? edge : e.velocity * (0.42 * Math.exp(-since / 0.11) + 0.58 * held);
        level = Math.max(level, glow);
        if (!drum && glow > part.slots[e.slot]) part.slots[e.slot] = glow;
      }
      part.level = level;
      part.attack = attack;
      part.swell = swell;
      part.age = age;
      // A count that keeps rising lets a wheel turn the same way for ever.
      part.count = laps * total + Math.max(0, index - (loop ? events.length - total - 1 : 0));
    }
    return out;
  }

  /** Recent hits of one track, newest first: `visit(age in seconds, velocity, ordinal)`. */
  function recent(i, step, seconds, visit) {
    const { events } = lines[i];
    step = wrap(step);
    for (let j = after(events, step) - 1; j >= 0; j--) {
      const since = (step - events[j].start) * sps;
      if (since > seconds) break;
      if (!events[j].reverse) visit(since, events[j].velocity, j);
    }
  }

  function busyAt(step) {
    const at = wrap(step) / 16 - 0.5;
    const i = Math.floor(at), f = at - i;
    const read = (k) => busy[loop ? ((k % bars) + bars) % bars : Math.max(0, Math.min(bars - 1, k))];
    return read(i) * (1 - f) + read(i + 1) * f;
  }

  return { sample, recent, busy, busyAt, lines };
}
