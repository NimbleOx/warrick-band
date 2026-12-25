// Read the silent recording (tracks/record.js) once into envelopes, four
// samples to a sixteenth. Smoke that left the chimney seconds ago still
// needs the kick that made it, and a seek must find the same value that
// playing up to it would.
const RES = 4;
const unit = (x) => Math.max(0, Math.min(1, x));

function envelopes(notes, count, sps, loop, flashTime, tailTime) {
  const attack = new Float32Array(count), level = new Float32Array(count);
  for (const { start, length, velocity, reverse } of notes) {
    const first = Math.min(count - 1, Math.max(0, Math.round(start * RES)));
    const end = Math.min(count, Math.max(first + 1, Math.round((start + (length ?? 0)) * RES)));
    const v = unit(velocity);
    if (!reverse) attack[first] = Math.max(attack[first], v);
    // A note held over the end of a lap is still sounding at its start.
    const until = loop ? Math.max(first + 1, Math.round((start + (length ?? 0)) * RES)) : end;
    for (let i = first; i < until; i++) level[i % count] = Math.max(level[i % count], v);
  }
  // Warm up over one pass so tails carry across the seam of a loop.
  const decay = (seconds) => Math.exp(-sps / RES / seconds);
  const flash = decay(flashTime), tail = decay(tailTime);
  let a = 0, l = 0;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    a = Math.max(attack[i], a * flash);
    l = Math.max(level[i], l * tail);
    if (k >= 0) {
      attack[i] = a;
      level[i] = l;
    }
  }
  return { attack, level };
}

// Where each note sits in its own instrument's range, low to high.
function register(notes) {
  const pitches = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  if (!pitches.length) return () => 0.5;
  const low = pitches[Math.floor(pitches.length * 0.04)], high = pitches[Math.floor(pitches.length * 0.96)];
  return (midi) => midi == null ? 0.5 : high > low ? unit((midi - low) / (high - low)) : 0.5;
}

/** tracks from tracksOf(), length in bars, seconds per sixteenth, whether it repeats. */
export function createScore(tracks, bars, sps, loop) {
  const period = bars * 16, count = period * RES;
  const read = (line, step) => {
    let at = step * RES;
    if (loop) at -= Math.floor(at / count) * count;
    at = Math.max(0, Math.min(count - 1, at));
    const i = Math.floor(at), j = loop ? (i + 1) % count : Math.min(count - 1, i + 1);
    return line[i] + (line[j] - line[i]) * (at - i);
  };

  // A flash begins on its note and not a moment before: only the fall is smoothed.
  const onset = (line, step) => {
    let at = step * RES;
    if (loop) at -= Math.floor(at / count) * count;
    at = Math.max(0, Math.min(count - 1, at));
    const i = Math.floor(at), next = line[loop ? (i + 1) % count : Math.min(count - 1, i + 1)];
    return next > line[i] ? line[i] : line[i] + (next - line[i]) * (at - i);
  };
  const low = new Float32Array(count), power = new Float32Array(count);
  const parts = tracks.map(({ name, kind, notes }) => {
    const drum = kind === "hits";
    const { attack, level } = envelopes(notes, count, sps, loop, drum ? 0.075 : 0.11, drum ? 0.16 : 0.3);
    const place = register(notes);
    const heavy = drum && /kick|boom|bassDrum|thump|808/i.test(name);
    const events = notes.filter((n) => !n.reverse).map(({ start, length, velocity, midi }) => ({
      start, end: start + Math.max(length ?? 0, drum ? 0 : 0.5), velocity: unit(velocity), place: place(midi),
      deep: heavy ? 1 : midi == null ? 0 : unit((54 - midi) / 10),
    })).sort((a, b) => a.start - b.start);
    for (const e of events) {
      const from = Math.min(count - 1, Math.round(e.start * RES));
      const to = Math.min(count, Math.max(from + 1, Math.round(e.end * RES)));
      power[from] += 4 * RES * e.velocity * e.velocity;
      for (let i = from; i < to; i++) {
        power[i] += 0.4 * e.velocity * e.velocity;
        low[i] = Math.max(low[i], e.velocity * e.deep);
      }
    }
    if (loop) {
      // Notes still sounding at the end of the lap ring on into the next.
      const ringing = events.filter((e) => e.end > period - 24);
      events.unshift(...ringing.map((e) => ({ ...e, start: e.start - period, end: e.end - period })));
    }
    let latest = -Infinity;
    for (const e of events) e.latest = latest = Math.max(latest, e.end);

    // The glow of each window: `out[from..to)` are this instrument's
    // windows, low notes at the tail and high notes towards the engine.
    function windows(step, out, from, to) {
      if (loop) step -= Math.floor(step / period) * period;
      let lo = 0, hi = events.length;
      while (lo < hi) {
        const middle = (lo + hi) >> 1;
        if (events[middle].start <= step) lo = middle + 1;
        else hi = middle;
      }
      for (let j = lo - 1; j >= 0 && (step - events[j].latest) * sps < 1.6; j--) {
        const e = events[j];
        const edge = Math.exp(-(step - e.start) * sps / 0.13);
        const body = step < e.end ? 1 : Math.exp(-(step - e.end) * sps / 0.3);
        const glow = e.velocity * (0.45 * body + 0.55 * Math.max(edge, body * 0.4));
        const i = from + Math.min(to - from - 1, Math.floor(e.place * (to - from)));
        out[i] = Math.max(out[i], glow);
      }
    }
    return {
      attack: (step) => onset(attack, step),
      level: (step) => onset(level, step),
      windows,
    };
  });

  // A slow tail on the lows, the fire's breathing.
  {
    const tail = Math.exp(-sps / RES / 0.24);
    let l = 0;
    for (let k = loop ? -count : 0; k < count; k++) {
      const i = k < 0 ? k + count : k;
      l = Math.max(low[i], l * tail);
      if (k >= 0) low[i] = l;
    }
  }
  // How busy the music is, averaged over a bar and scaled so that one loud
  // fill doesn't flatten the rest of the song.
  const wrap = (i) => loop ? power[((i % count) + count) % count] : power[i] ?? 0;
  const window = 16 * RES;
  const energy = new Float32Array(count);
  for (let pass = 0; pass < 2; pass++) {
    let sum = 0;
    for (let i = -window / 2; i < window / 2; i++) sum += wrap(i);
    for (let i = 0; i < count; i++) {
      energy[i] = sum / window;
      sum += wrap(i + window / 2) - wrap(i - window / 2);
    }
    power.set(energy);
  }
  const peak = Math.max(1e-3, energy.slice().sort()[Math.floor(count * 0.96)]);
  for (let i = 0; i < count; i++) energy[i] = Math.min(1, energy[i] / peak);

  return {
    parts,
    low: (step) => read(low, step),
    energy: (step) => read(energy, step),
  };
}
