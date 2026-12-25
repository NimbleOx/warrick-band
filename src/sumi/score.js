// Envelopes baked once from the silent recording, four samples to a
// sixteenth. They stand in for the live spectrum before the audio starts
// and while the transport is pinned, so a seek with Play off still wets
// the paper where the song would.
import { familyOf } from "./brushes.js";

const RESOLUTION = 4;
const BAR = RESOLUTION * 16;

export function createScore(tracks, bars, sps, loop) {
  const count = bars * BAR;
  const low = new Float32Array(count), hit = new Float32Array(count);
  const held = new Float32Array(count), power = new Float32Array(count);
  for (const track of tracks ?? []) {
    const family = familyOf(track);
    const deep = family === "sub" || family === "bass" || family === "kick";
    for (const { start, length, midi, velocity = 1, reverse } of track.notes) {
      if (reverse || start < 0) continue;
      const i = Math.min(count - 1, Math.round(start * RESOLUTION));
      const v = Math.min(1, velocity);
      if (track.kind === "hits") hit[i] = Math.max(hit[i], v);
      if (deep || (midi != null && midi < 48)) low[i] = Math.max(low[i], v);
      power[i] += BAR * v * v / 4;
      if (track.kind === "hits") continue;
      const end = Math.min(count, Math.round((start + (length ?? 0)) * RESOLUTION));
      for (let j = i; j < end; j++) {
        held[j] += v;
        power[j] += 0.4 * v * v;
        if (deep) low[j] = Math.max(low[j], 0.7 * v);
      }
    }
  }
  // Hits fall away in a tenth of a second and the low end in a quarter;
  // held notes bloom over half a second. One warm-up pass carries the
  // tails across a loop.
  const decay = (seconds) => Math.exp(-sps / (RESOLUTION * seconds));
  const lowTail = decay(0.25), hitTail = decay(0.1), bloom = decay(0.5);
  let b = 0, p = 0, s = 0;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    b = Math.max(low[i], b * lowTail);
    p = Math.max(hit[i], p * hitTail);
    s += (held[i] - s) * (1 - bloom);
    if (k >= 0) {
      low[i] = b;
      hit[i] = p;
      held[i] = s;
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
  const energy = average(average(power));
  for (const line of [energy, held]) {
    const peak = Math.max(1e-6, line.slice().sort()[Math.floor(count * 0.96)]);
    for (let i = 0; i < count; i++) line[i] = Math.min(1, line[i] / peak);
  }
  return (step) => {
    const pos = Math.max(0, step * RESOLUTION), i = Math.floor(pos), f = pos - i;
    const read = (line) => at(line, i) + (at(line, i + 1) - at(line, i)) * f;
    return { low: read(low), hit: read(hit), held: read(held), energy: read(energy) };
  };
}
