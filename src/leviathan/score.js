// Read the silent recording (tracks/record.js) in sixteenth notes. Everything
// is a function of position, so the same contours work after a seek and in
// the wake of a school, where we need to look back several seconds.
const unit = (x) => Math.max(0, Math.min(1, x));
function smooth(x) {
  x = unit(x);
  return x * x * (3 - 2 * x);
}

function line({ name, kind, notes }, track) {
  const drum = kind === "hits";
  const kick = drum && /kick|bassDrum|boom/i.test(name);
  const events = [];
  let latest = 0;
  for (const { start, length, velocity, midi, reverse = false } of notes) {
    // Follow the top note of a chord. Keep its bottom end for the giant,
    // even when both hands were recorded as one instrument.
    if (!events.length || start - events.at(-1).start > 0.15 || reverse !== events.at(-1).reverse) {
      events.push({ start, end: start, velocity: 0, low: 0, midi: null, reverse });
    }
    const e = events.at(-1);
    e.velocity = Math.max(e.velocity, unit(velocity));
    // The recorder gives kit hits zero length. Reversed cymbals and gongs
    // in the songbook usually swell from here into the next bar.
    const duration = reverse && !length ? 16 - (Math.round(start) % 16) : length;
    e.end = Math.max(e.end, start + duration);
    e.latest = latest = Math.max(latest, e.end);
    if (kick) e.low = e.velocity;
    if (!drum && midi != null) {
      e.midi = Math.max(e.midi ?? midi, midi);
      e.low = Math.max(e.low, unit(velocity) * unit((55 - midi) / 10));
    }
  }

  // Prefer moving lines that play throughout the song. A drum part can
  // take a spare school in a song for rhythm section alone.
  const pitches = events.map((e) => e.midi).filter((m) => m != null).sort((a, b) => a - b);
  const at = (fraction) => pitches[Math.floor(fraction * pitches.length)] ?? 0;
  const centre = (at(0.05) + at(0.95)) / 2;
  const span = Math.max(4, at(0.95) - centre);
  for (const e of events) e.pitch = Math.max(-1, Math.min(1, ((e.midi ?? centre) - centre) / span));
  const changes = Math.min(8, new Set(pitches).size);
  const rank = pitches.length
    ? Math.log1p(events.length) * changes * (0.5 + unit((centre - 40) / 24))
    : -1 / events.length;
  return { events, drum, rank, track };
}

// A synth and its octave double have the same contour. Let another
// instrument take that school if possible, but keep both for the mix.
function doubles(a, b) {
  return a.length === b.length && a.every((e, i) =>
    Math.abs(e.start - b[i].start) < 0.15 && e.pitch === b[i].pitch);
}

// Index just past the last onset at this position.
function after(events, step) {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function contour(prev, next, step, sps) {
  // Arrive at the next pitch on the note. Across long rests, let the
  // school drift home before the next phrase calls it back.
  if (!prev || !next || (next.start - prev.end) * sps > 2) {
    const leaving = prev ? prev.pitch * smooth(1 - (step - prev.end) * sps) : 0;
    const arriving = next ? next.pitch * smooth(1 - (next.start - step) * sps) : 0;
    return leaving + arriving;
  }
  const glide = Math.min(next.start - prev.start, 1 / sps);
  return prev.pitch + (next.pitch - prev.pitch) * smooth(1 - (next.start - step) / glide);
}

export function createScore(song, tracks, bars = song.info.length ?? 64) {
  const loop = !song.info.length;
  const period = bars * 16;
  tracks ??= [];
  const count = tracks.length;
  // A solo piano's registers can lead separate schools, but still share
  // a single creature in the reef.
  const piano = count === 1 && tracks[0].sample === "piano";
  if (piano) {
    const [solo] = tracks;
    tracks = [
      solo.notes.filter((n) => n.midi >= 68),
      solo.notes.filter((n) => n.midi >= 55 && n.midi < 68),
      solo.notes.filter((n) => n.midi < 55),
    ].map((notes) => ({ ...solo, notes }));
  }
  const ranked = tracks
    .map((track, i) => line(track, piano ? 0 : i))
    .filter((part) => part.events.length)
    .sort((a, b) => b.rank - a.rank);
  const leaders = [];
  for (const part of ranked) {
    if (!leaders.some((other) => doubles(other.events, part.events))) leaders.push(part);
    if (leaders.length === 3) break;
  }
  const lines = leaders.concat(ranked.filter((part) => !leaders.includes(part)));
  if (loop) {
    // Carry the last releases and the lead-in to the first note across the seam.
    for (const { events } of lines) {
      const head = { ...events[0], start: events[0].start + period };
      const tail = events.filter((e) => e.end >= period - 32 || e === events.at(-1));
      events.unshift(...tail.map((e) => ({ ...e, start: e.start - period, end: e.end - period, latest: e.latest - period })));
      events.push(head);
    }
  }

  return function sample(step, sps = 15 / song.info.bpm) {
    if (loop) step -= Math.floor(step / period) * period;
    const voices = [];
    const parts = Array.from({ length: count }, () => ({ pitch: 0, level: 0, attack: 0 }));
    let bass = 0, beat = 0, power = 0;
    for (let i = 0; i < lines.length; i++) {
      const { events, drum, track } = lines[i];
      const index = after(events, step);
      let level = 0, attack = 0;
      // The running maximum end time keeps sustained notes under newer ones.
      for (let j = index - 1; j >= 0 && (step - events[j].latest) * sps < 1.5; j--) {
        const e = events[j];
        if (e.reverse) {
          const swell = smooth((step - e.start) / (e.end - e.start));
          const fade = Math.exp(-Math.max(0, step - e.end) * sps / 0.22);
          level = Math.max(level, e.velocity * swell * fade);
          continue;
        }
        const age = (step - e.start) * sps;
        const edge = Math.exp(-age / 0.105);
        const hold = Math.exp(-Math.max(0, step - e.end) * sps / 0.22);
        const envelope = drum ? edge : 0.55 * hold + 0.45 * edge;
        attack = Math.max(attack, e.velocity * edge);
        level = Math.max(level, e.velocity * envelope);
        bass = Math.max(bass, e.low * (drum ? Math.exp(-age / 0.25) : envelope));
      }
      if (drum) beat = Math.max(beat, attack);
      power += level * level;
      const pitch = contour(events[index - 1], events[index], step, sps);
      if (i < 3) voices.push({ pitch, level, attack });
      // Restore recorder order. For a solo piano follow the loudest
      // register while still flashing at a new attack in either hand.
      const part = parts[track];
      if (!piano || level > part.level) part.pitch = pitch;
      part.level = Math.max(part.level, level);
      part.attack = Math.max(part.attack, attack);
    }
    while (voices.length < 3) voices.push({ pitch: 0, level: 0, attack: 0 });
    return { voices, parts, bass, beat, energy: Math.tanh(Math.sqrt(power)) };
  };
}
