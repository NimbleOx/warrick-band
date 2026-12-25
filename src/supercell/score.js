// Read the cast parts (cast.js) in sixteenth notes. Everything is a function
// of position, so a seek gives the same lightning as playing up to it, and
// the kite can look back along its own tune.
const unit = (x) => Math.max(0, Math.min(1, x));
function smooth(x) {
  x = unit(x);
  return x * x * (3 - 2 * x);
}

function line({ notes, drum }, period, loop) {
  const pitches = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  const at = (fraction) => pitches[Math.min(pitches.length - 1, Math.floor(fraction * pitches.length))] ?? 60;
  // The part's own register fills the element, with room for a stray note.
  const centre = (at(0.05) + at(0.95)) / 2;
  const half = Math.max(5, (at(0.95) - at(0.05)) / 2 + 1);
  const events = [];
  let latest = -Infinity;
  const sorted = notes.slice().sort((a, b) => a.start - b.start || (a.midi ?? 0) - (b.midi ?? 0));
  for (const { start, length, velocity, midi, reverse = false } of sorted) {
    const v = unit(velocity);
    const last = events.at(-1);
    // Flams and layered samples of one drum are a single strike.
    if (drum && last && start - last.start < 0.15 && reverse === last.reverse) {
      last.velocity = Math.max(last.velocity, v);
      continue;
    }
    // The recorder gives kit hits no length. A reversed cymbal swells from
    // here into the next bar.
    const duration = reverse && !length ? 16 - (Math.round(start) % 16) : length ?? 0;
    latest = Math.max(latest, start + duration);
    events.push({
      start, end: start + duration, latest, velocity: v, reverse, seed: events.length,
      pitch: midi == null ? 0.5 : unit(0.5 + (midi - centre) / (2 * half)),
    });
  }
  if (loop && events.length) {
    // Carry the last releases and the lead-in to the first note across the seam.
    const head = events.filter((e) => e.start < 16);
    const tail = events.filter((e) => e.latest >= period - 32);
    const moved = (e, by) => ({ ...e, start: e.start + by, end: e.end + by, latest: e.latest + by });
    events.unshift(...tail.map((e) => moved(e, -period)));
    events.push(...head.map((e) => moved(e, period)));
    let running = -Infinity;
    for (const e of events) e.latest = running = Math.max(running, e.end);
  }
  return { events, drum };
}

// Index just past the last onset at this position.
function after(events, step) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Arrive at the next pitch on the note. Across a long rest, drift home
// before the next phrase calls the line back.
function contour(prev, next, step, sps) {
  if (!prev || !next || (next.start - prev.end) * sps > 2) {
    const leaving = prev ? (prev.pitch - 0.5) * smooth(1 - (step - prev.end) * sps) : 0;
    const arriving = next ? (next.pitch - 0.5) * smooth(1 - (next.start - step) * sps) : 0;
    return 0.5 + leaving + arriving;
  }
  const glide = Math.min(next.start - prev.start, 1 / sps) || 1;
  return prev.pitch + (next.pitch - prev.pitch) * smooth(1 - (next.start - step) / glide);
}

function read({ events, drum }, step, sps) {
  const index = after(events, step);
  const notes = [];
  let level = 0, attack = 0;
  // The running latest end keeps a long note sounding under newer ones.
  for (let j = index - 1; j >= 0 && (step - events[j].latest) * sps < 1.6; j--) {
    const e = events[j];
    const age = (step - e.start) * sps;
    let sound, edge = 0;
    if (e.reverse) {
      sound = e.velocity * smooth((step - e.start) / (e.end - e.start || 1)) * Math.exp(-Math.max(0, step - e.end) * sps / 0.22);
    } else {
      edge = e.velocity * Math.exp(-age / 0.11);
      const held = Math.exp(-Math.max(0, step - e.end) * sps / 0.26) * (0.62 + 0.38 * Math.exp(-age / 1.4));
      sound = drum ? edge : Math.max(edge, 0.8 * e.velocity * held);
    }
    if (sound < 0.012) continue;
    level = Math.max(level, sound);
    attack = Math.max(attack, edge);
    if (notes.length < 8) notes.push({ pitch: e.pitch, level: sound, attack: edge, age, seed: e.seed });
  }
  const hit = (e) => e && !e.reverse ? { seed: e.seed, age: (step - e.start) * sps, velocity: e.velocity } : null;
  return {
    level, attack, notes,
    pitch: contour(events[index - 1], events[index], step, sps),
    last: hit(events[index - 1]),
    before: hit(events[index - 2]),
  };
}

/**
 * parts from castStorm(), length in bars, seconds per sixteenth, and whether
 * the song repeats. Returns step → { parts, bass, beat, energy }, with one
 * { level, attack, pitch, notes, last, before } per part.
 */
export function createScore(parts, bars, sps, loop) {
  const period = bars * 16;
  const lines = parts.map((part) => line(part, period, loop));
  function sample(step) {
    step = loop ? step - Math.floor(step / period) * period : step;
    let bass = 0, beat = 0, power = 0;
    const read_ = lines.map((each, i) => {
      const sound = read(each, step, sps);
      const { kind } = parts[i];
      if (kind === "roll" || kind === "churn" || (kind === "deep" && parts[i].slot === 0)) bass = Math.max(bass, sound.level);
      if (each.drum) beat = Math.max(beat, sound.attack);
      power += sound.level * sound.level;
      return sound;
    });
    return { parts: read_, bass, beat, energy: Math.tanh(Math.sqrt(power)) };
  }
  /** The line of one part at any position, for the trail it leaves behind. */
  sample.trace = (part, step) => {
    step = loop ? step - Math.floor(step / period) * period : step;
    const { level, pitch } = read(lines[part], step, sps);
    return { level, pitch };
  };
  return sample;
}
