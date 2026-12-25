// Bake envelopes from the silent recording once. Even a backwards seek or a
// jump straight into a chorus then gives the same result as playing up to it.
const RESOLUTION = 8; // samples per sixteenth, about 16 ms at 120 BPM
const BEAT = RESOLUTION * 4;
const BAR = BEAT * 4;

/** tracksOf() recording, length in bars, seconds per sixteenth, and whether it repeats. */
export function createScore(tracks, bars, sps, loop) {
  const count = bars * BAR;
  const bass = new Float32Array(count);
  const pulse = new Float32Array(count);
  const sustain = new Float32Array(count);
  const power = new Float32Array(count);
  const thrust = new Float32Array(count);

  for (const { name, kind, notes } of tracks) {
    const low = /kick|bass(?!oon)|boom|sub|reese|808/i.test(name);
    for (const { start, length, midi, velocity, reverse } of notes) {
      if (reverse) continue; // reversed cymbals swell rather than strike
      const i = Math.min(count - 1, Math.round(start * RESOLUTION));
      const v = Math.min(1, velocity);
      // Include the left hand of a solo piano, even without a bass part.
      const attack = low || (midi != null && midi < 48) ? bass : pulse;
      attack[i] = Math.max(attack[i], v);
      power[i] += BEAT * v * v;
      if (kind !== "notes") continue;
      const end = Math.min(count, Math.round((start + length) * RESOLUTION));
      const held = v * Math.min(1, length * sps / 0.6);
      for (let j = i; j < end; j++) {
        sustain[j] += held;
        power[j] += 0.4 * v * v;
      }
    }
  }

  // Hits peak immediately and fall away in 180/105 ms. Held notes take
  // 450 ms to bloom. Warm up over one pass so tails cross a loop boundary.
  const decay = (seconds) => Math.exp(-sps / (RESOLUTION * seconds));
  const lowTail = decay(0.18), highTail = decay(0.105), hold = decay(0.45), inertia = decay(0.56);
  let b = 0, p = 0, s = 0, acceleration = 0, speed = 0;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    b = Math.max(bass[i], b * lowTail);
    p = Math.max(pulse[i], p * highTail);
    s += (sustain[i] - s) * (1 - hold);
    // Two stages of inertia turn sharp kick attacks into a gentle surge.
    acceleration += (b - acceleration) * (1 - inertia);
    speed += (acceleration - speed) * (1 - inertia);
    if (k >= 0) {
      bass[i] = b;
      pulse[i] = p;
      sustain[i] = s;
      thrust[i] = speed;
    }
  }

  // Two centred one-bar averages give a triangular window. A 96th percentile
  // reference keeps a single loud fill from flattening the rest of the song.
  const at = (line, i) => loop ? line[(i + count) % count] : line[i] ?? 0;
  function average(line) {
    let sum = 0;
    for (let i = -BAR / 2; i < BAR / 2; i++) sum += at(line, i);
    return line.map((_, i) => {
      const value = sum / BAR;
      sum += at(line, i + BAR / 2) - at(line, i - BAR / 2);
      return Math.max(0, value);
    });
  }
  const intensity = average(average(power));
  for (const line of [intensity, sustain]) {
    const peak = Math.max(0.5, line.slice().sort()[Math.floor(count * 0.96)]);
    for (let i = 0; i < count; i++) line[i] = Math.min(1, line[i] / peak);
  }

  // Integrate speed once. The grains and the lensed sky can speed up through
  // a crescendo without jumping in phase when the energy changes or loops.
  const travel = new Float32Array(count + 1);
  let distance = 0;
  for (let i = 0; i < count; i++) {
    distance += (.63 + .45 * intensity[i] + .72 * thrust[i]) / RESOLUTION;
    travel[i + 1] = distance;
  }
  return (step) => {
    const pos = Math.max(0, step * RESOLUTION);
    const i = Math.floor(pos);
    const laps = loop ? Math.floor(i / count) : 0;
    const within = i - laps * count;
    const along = within >= count ? distance :
      travel[within] + (travel[within + 1] - travel[within]) * (pos - i);
    const sample = (line, j = i) => at(line, j) + (at(line, j + 1) - at(line, j)) * (pos - i);
    // A rise from the previous two beats to the next two leads the transition.
    const rise = sample(intensity, i + BAR / 2) - sample(intensity, i - BAR / 2);
    return {
      seconds: (laps * distance + along) * sps,
      bass: sample(bass),
      thrust: sample(thrust),
      pulse: sample(pulse),
      sustain: sample(sustain),
      intensity: sample(intensity),
      lift: Math.min(1, Math.max(0, 1.6 * rise)),
    };
  };
}
