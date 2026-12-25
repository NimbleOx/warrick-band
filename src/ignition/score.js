// Bake each recorded track (tracks/record.js) into envelopes once. The whole
// flight is a function of song position, so reading a part costs the same on
// a seek, on a backwards jump and a quarter of a second down a telemetry trail.
export const RESOLUTION = 8; // samples per sixteenth, about 16 ms at 120 BPM
const BAR = RESOLUTION * 16;

const unit = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  x = unit(x);
  return x * x * (3 - 2 * x);
};

function bake({ notes, kind }, count, sps, loop) {
  const drum = kind === "hits";
  const attack = new Float32Array(count);
  const level = new Float32Array(count);
  const pitch = new Float32Array(count);
  const owner = new Float32Array(count).fill(-1); // start of the note a sample follows
  const starts = [], weights = [], midis = [];
  for (const n of notes) if (!drum && n.midi != null) midis.push(n.midi);
  midis.sort((a, b) => a - b);
  const low = midis[Math.floor(midis.length * 0.05)] ?? 60;
  const high = midis[Math.floor(midis.length * 0.95)] ?? 60;
  const centre = (low + high) / 2;
  const span = Math.max(5, (high - low) / 2 + 2);

  for (const { start, length, velocity = 1, midi, reverse } of notes) {
    const v = unit(velocity);
    const i = Math.min(count - 1, Math.max(0, Math.round(start * RESOLUTION)));
    if (reverse) {
      // Nobody strikes a reversed cymbal. It swells into the next bar.
      const duration = length || 16 - (Math.round(start) % 16);
      const end = Math.min(count, Math.round((start + duration) * RESOLUTION));
      for (let j = i; j < end; j++) level[j] = Math.max(level[j], v * smooth((j - i) / (end - i)));
      continue;
    }
    attack[i] = Math.max(attack[i], v);
    starts.push(start);
    weights.push(v);
    const end = Math.min(count, Math.max(i + 1, Math.round((start + (length ?? 0)) * RESOLUTION)));
    const tone = drum || midi == null ? null : unit(0.5 + (midi - centre) / (2 * span));
    for (let j = i; j < end; j++) {
      level[j] = Math.max(level[j], v);
      // Follow the newest note, and the top of a chord.
      if (tone != null && (start > owner[j] || (start === owner[j] && tone > pitch[j]))) {
        owner[j] = start;
        pitch[j] = tone;
      }
    }
  }

  // A flash on the attack, a slower release and a short glide between
  // pitches. A loop warms up over one pass so tails cross the seam.
  const decay = (seconds) => Math.exp(-sps / RESOLUTION / seconds);
  const flash = decay(drum ? 0.11 : 0.09), release = decay(drum ? 0.14 : 0.26), glide = decay(0.07);
  let a = 0, l = 0, p = 0.5;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    a = Math.max(attack[i], a * flash);
    l = Math.max(level[i], l * release);
    if (owner[i] >= 0) p += (pitch[i] - p) * (1 - glide);
    if (k >= 0) {
      attack[i] = a;
      level[i] = l;
      pitch[i] = p;
    }
  }

  const period = count / RESOLUTION;
  function read(line, step) {
    let t = step * RESOLUTION;
    if (loop) t -= Math.floor(t / count) * count;
    else if (t <= 0) return line[0];
    else if (t >= count - 1) return line[count - 1];
    const i = Math.floor(t), f = t - i;
    return line[i] * (1 - f) + line[(i + 1) % count] * f;
  }
  return {
    drum,
    centre,
    attack: (step) => read(attack, step),
    level: (step) => read(level, step),
    pitch: (step) => read(pitch, step),
    // Seconds since each of the last `out.length / 2` attacks, newest first,
    // each followed by its velocity. Unused places hold an age of Infinity.
    recent(step, out) {
      if (loop) step -= Math.floor(step / period) * period;
      let lo = 0, hi = starts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (starts[mid] <= step) lo = mid + 1;
        else hi = mid;
      }
      for (let k = 0; k < out.length / 2; k++) {
        let i = lo - 1 - k, lap = 0;
        if (i < 0 && loop && starts.length) {
          i += starts.length;
          lap = period;
        }
        const found = i >= 0 && i < starts.length;
        out[k * 2] = found ? (step + lap - starts[i]) * sps : Infinity;
        out[k * 2 + 1] = found ? weights[i] : 0;
      }
      return out;
    },
  };
}

/** tracksOf() recording, length in bars, seconds per sixteenth, and whether it repeats. */
export function createScore(tracks, bars, sps, loop) {
  const count = bars * BAR;
  const parts = tracks.map((track) => bake(track, count, sps, loop));

  // How full the arrangement is, as a two-bar triangular average of note
  // power. A 96th percentile reference keeps one loud fill from flattening
  // the rest of the song.
  const power = new Float32Array(count);
  for (const { notes, kind } of tracks) {
    for (const { start, length, velocity = 1, reverse } of notes) {
      if (reverse) continue;
      const v = unit(velocity);
      const i = Math.min(count - 1, Math.max(0, Math.round(start * RESOLUTION)));
      power[i] += 4 * RESOLUTION * v * v;
      if (kind !== "notes") continue;
      const end = Math.min(count, Math.round((start + (length ?? 0)) * RESOLUTION));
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
  const intensity = count ? average(average(power)) : power;
  const peak = Math.max(0.5, intensity.slice().sort()[Math.floor(count * 0.96)] ?? 0);
  for (let i = 0; i < count; i++) intensity[i] = Math.min(1, intensity[i] / peak);

  return {
    parts,
    intensity(step) {
      const t = Math.max(0, step * RESOLUTION);
      const i = Math.floor(t), f = t - i;
      return at(intensity, i) * (1 - f) + at(intensity, i + 1) * f;
    },
  };
}
