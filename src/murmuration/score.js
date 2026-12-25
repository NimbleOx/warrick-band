// Bake the silent recording (tracks/record.js) into envelopes once. Every
// value is then a lookup by song position, so a seek, a backwards scrub and
// playing up to the same bar all give the same flock. A strand of birds also
// needs the recent past (the melody a few seconds ago is still drawn along
// its tail), which a lookup gives for free.
import { isDrum } from "./flocks.js";

export const RESOLUTION = 8; // samples per sixteenth, about 16 ms at 120 BPM
const BAR = 16 * RESOLUTION;

// Seconds of history laid along a strand: the melody's shape stays where it
// was flown, and a flash runs down the strand much faster than the birds do.
export const PITCH_SPAN = 6;
export const PULSE_SPAN = 1.8;
export const DRUM_SPAN = 2;

const unit = (x) => Math.max(0, Math.min(1, x));
const byte = (x) => Math.round(255 * unit(x));

/**
 * `parts` come from readParts(); `bars` is the length that was recorded,
 * `sps` seconds per sixteenth, `loop` whether the song repeats, and
 * `gather(bar)` the evening's 0–1 tightness (a tight flock wheels faster).
 */
export function createScore(parts, bars, sps, loop, gather = () => 0.5) {
  const count = Math.max(1, Math.round(bars * BAR));
  const decay = (seconds) => Math.exp(-sps / (RESOLUTION * seconds));
  const wrap = (i) => (loop ? ((i % count) + count) % count : i);
  const at = (line, i) => (loop ? line[wrap(i)] : line[i] ?? 0);
  const index = (step) => Math.min(count - 1, Math.max(0, Math.round(step * RESOLUTION)));

  // A centred running mean: twice gives a soft triangle with no lag, so a
  // strand starts to gather just before its phrase.
  function average(line, width) {
    const half = Math.max(1, Math.round(width / 2));
    const out = new Float32Array(count);
    let sum = 0;
    for (let i = -half; i < half; i++) sum += at(line, i);
    for (let i = 0; i < count; i++) {
      out[i] = Math.max(0, sum / (2 * half));
      sum += at(line, i + half) - at(line, i - half);
    }
    return out;
  }

  const kick = new Float32Array(count);
  const snare = new Float32Array(count);
  const hat = new Float32Array(count);
  const bass = new Float32Array(count);
  const power = new Float32Array(count);
  const second = RESOLUTION / sps; // samples in a second

  const lines = parts.map(({ notes, family }) => {
    const drum = isDrum(family) && family !== "thunder" ? true : notes.every((n) => n.midi == null);
    const hit = new Float32Array(count);
    const hold = new Float32Array(count);
    const top = new Float32Array(count).fill(-1);
    const sounding = new Float32Array(count);
    const pitches = [];
    let first = Infinity;
    for (const { start, length, midi, velocity, reverse } of notes) {
      const v = unit(velocity);
      const i = index(start);
      // The recorder gives kit hits no length; a reversed cymbal swells
      // from here to the next bar line.
      const steps = reverse && !length ? 16 - (Math.round(start) % 16) : length ?? 0;
      const end = Math.min(count, Math.max(i + 1, Math.round((start + steps) * RESOLUTION)));
      first = Math.min(first, start);
      if (reverse) {
        for (let j = i; j < end; j++) hold[j] = Math.max(hold[j], v * ((j - i + 1) / (end - i)) ** 2);
      } else {
        hit[i] = Math.max(hit[i], v);
        for (let j = i; j < end; j++) hold[j] = Math.max(hold[j], v);
        power[i] += 4 * RESOLUTION * v * v;
      }
      const ring = Math.min(count, end + Math.round(0.5 * second));
      for (let j = i; j < ring; j++) sounding[j] = 1;
      if (midi != null && !drum) {
        pitches.push(midi);
        for (let j = i; j < end; j++) {
          top[j] = Math.max(top[j], midi);
          power[j] += 0.4 * v * v;
        }
        // Any low note leans on the whole cloud, even without a bass part.
        const low = v * (family === "bass" ? Math.max(0.55, unit((57 - midi) / 12)) : unit((46 - midi) / 9));
        if (low > 0) for (let j = i; j < end; j++) bass[j] = Math.max(bass[j], low);
      }
      const shared = family === "thunder" ? kick : family === "crack" ? snare : family === "tick" ? hat : null;
      if (shared && !reverse) shared[i] = Math.max(shared[i], v);
    }

    pitches.sort((a, b) => a - b);
    const rank = (fraction) => pitches[Math.min(pitches.length - 1, Math.floor(fraction * pitches.length))] ?? 60;
    const centre = (rank(0.05) + rank(0.95)) / 2;
    const span = Math.max(4, rank(0.95) - centre);

    const attack = new Uint8Array(count);
    const level = new Uint8Array(count);
    const pitch = new Uint8Array(count).fill(128);
    // A strand is hundreds of birds long: it draws the line of the melody,
    // not every semiquaver, and a bass line more slowly still.
    const flash = decay(0.17), release = decay(drum ? 0.2 : 0.32), glide = decay(family === "bass" ? 0.7 : 0.38), home = decay(2.4);
    const climb = (family === "bass" ? 1.1 : 1.6) * sps / RESOLUTION;
    let a = 0, l = 0, p = 0;
    for (let k = loop ? -count : 0; k < count; k++) {
      const i = k < 0 ? k + count : k;
      a = Math.max(hit[i], a * flash);
      l = Math.max(hold[i], l * release);
      // Glide to the note, but no faster than a flock can climb: a leap
      // across the whole range takes over a second.
      if (top[i] >= 0) p += Math.max(-climb, Math.min(climb, (Math.max(-1, Math.min(1, (top[i] - centre) / span)) - p) * (1 - glide)));
      else p *= home;
      if (k >= 0) {
        attack[i] = byte(a);
        level[i] = byte(l);
        pitch[i] = Math.round(128 + 127 * p);
      }
    }
    // Slow enough that birds stream out to a strand, not dart to it.
    const presence = average(average(sounding, 3.2 * second), 3.2 * second);
    const active = Uint8Array.from(presence, byte);
    return { attack, level, pitch, active, first: first / 16, drum };
  });

  // Hits peak at once and fall away; the bass follows its notes with a
  // little weight. Warm up over one pass so tails cross a loop's seam.
  // These move birds, and a bird can't be somewhere else on the next
  // frame: each hit swells over a few frames before it falls.
  const tails = [[kick, decay(0.24), decay(0.07)], [snare, decay(0.2), decay(0.03)], [hat, decay(0.09), decay(0.022)]];
  for (const [line, tail, swell] of tails) {
    let value = 0, eased = 0;
    for (let k = loop ? -count : 0; k < count; k++) {
      const i = k < 0 ? k + count : k;
      value = Math.max(line[i], value * tail);
      eased += (value - eased) * (1 - swell);
      if (k >= 0) line[i] = eased;
    }
  }
  {
    const rise = decay(0.13), fall = decay(0.34);
    let value = 0;
    for (let k = loop ? -count : 0; k < count; k++) {
      const i = k < 0 ? k + count : k;
      value += (bass[i] - value) * (1 - (bass[i] > value ? rise : fall));
      if (k >= 0) bass[i] = value;
    }
  }

  // Two one-bar averages, against the 96th percentile so one loud fill
  // doesn't flatten the rest of the song.
  const intensity = average(average(power, BAR), BAR);
  const peak = Math.max(0.5, intensity.slice().sort()[Math.floor(count * 0.96)]);
  for (let i = 0; i < count; i++) intensity[i] = Math.min(1, intensity[i] / peak);

  // The flock's own clock and how far it has wheeled round, integrated once
  // so that neither jumps in phase when the energy changes.
  const clock = new Float32Array(count + 1);
  const turn = new Float32Array(count + 1);
  for (let i = 0; i < count; i++) {
    const tight = unit(gather(i / BAR));
    const dt = sps / RESOLUTION;
    clock[i + 1] = clock[i] + dt * (0.8 + 0.45 * intensity[i]);
    turn[i + 1] = turn[i] + dt * (0.085 + 0.1 * tight + 0.05 * intensity[i]);
  }

  function place(step) {
    const pos = Math.max(0, step * RESOLUTION);
    const whole = Math.floor(pos);
    const laps = loop ? Math.floor(whole / count) : 0;
    const i = loop ? whole - laps * count : Math.min(whole, count);
    return { i, f: i >= count ? 0 : pos - whole, laps };
  }

  /** The whole flock at this position (in sixteenths). */
  function sample(step) {
    const { i, f, laps } = place(step);
    const read = (line) => at(line, i) + (at(line, i + 1) - at(line, i)) * f;
    const run = (line) => laps * line[count] + line[Math.min(i, count)] + (line[Math.min(i + 1, count)] - line[Math.min(i, count)]) * f;
    const ahead = at(intensity, i + BAR / 2) - at(intensity, i - BAR / 2);
    return {
      kick: read(kick), snare: read(snare), hat: read(hat), bass: read(bass),
      intensity: read(intensity), lift: unit(1.6 * ahead),
      clock: run(clock), turn: run(turn),
    };
  }

  /** One part now: attack and level 0–1, pitch -1–1 within its own range, and whether it is playing hereabouts. */
  function part(k, step) {
    const line = lines[k];
    const { i } = place(step);
    return {
      attack: at(line.attack, i) / 255, level: at(line.level, i) / 255,
      pitch: (at(line.pitch, i) - 128) / 127 || 0, active: at(line.active, i) / 255,
    };
  }

  /**
   * The recent past as a picture, `width` texels across: row 0 is the drums
   * and the bass, then one row per part. Column 0 is now and the last
   * column is a span ago. RGBA bytes:
   *   row 0     kick, snare, hats, bass                    (DRUM_SPAN)
   *   row 1+k   pitch (PITCH_SPAN), attack, level (PULSE_SPAN), level (PITCH_SPAN)
   */
  function history(data, width, step) {
    const { i } = place(step);
    const back = (span, x) => i - Math.round(x / (width - 1) * span * second);
    for (let x = 0; x < width; x++) {
      const j = back(DRUM_SPAN, x);
      data[4 * x] = byte(at(kick, j));
      data[4 * x + 1] = byte(at(snare, j));
      data[4 * x + 2] = byte(at(hat, j));
      data[4 * x + 3] = byte(at(bass, j));
    }
    lines.forEach((line, k) => {
      const row = 4 * width * (k + 1);
      for (let x = 0; x < width; x++) {
        const slow = back(PITCH_SPAN, x), fast = back(PULSE_SPAN, x);
        data[row + 4 * x] = loop || slow >= 0 ? at(line.pitch, slow) || 128 : 128;
        data[row + 4 * x + 1] = at(line.attack, fast);
        data[row + 4 * x + 2] = at(line.level, fast);
        data[row + 4 * x + 3] = at(line.level, slow);
      }
    });
    return data;
  }

  return { sample, part, history, parts: lines.length, firsts: lines.map((line) => line.first) };
}
