// Read the player's silent recording (tracks/record.js) into the night's
// programme: one sky lantern for every pitched note, one firework for every
// drum hit, and envelopes for the river. Everything is laid out once, in song
// seconds, so any position of the transport is just a lookup.
import { familyOf, paperOf, SHELLS } from "./families.js";
import { ceilingOf } from "./flight.js";
import { burst, hash, release, seat, smooth, spark, string, unit } from "./plan.js";

const RESOLUTION = 4; // envelope samples per sixteenth
const MOST = 60000; // lanterns; a longer song keeps every n-th of its shortest notes

// Index just past the last entry at or before `value`.
export function after(list, value, key = "start") {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid][key] <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const FIREWORKS = {
  // seconds alight, how hard the sparks fall, how much they flicker, seconds of rising comet
  shell: { life: 1.75, fall: 2.4, flicker: 0, lead: 0.85, light: 1 },
  willow: { life: 3.1, fall: 3.4, flicker: 0.35, lead: 1.1, light: 0.7 },
  crackle: { life: 1.05, fall: 1.4, flicker: 1, lead: 0, light: 0.3 },
  sparkler: { life: 0.5, fall: 5, flicker: 0.5, lead: 0, light: 0 },
};
const CRACKLES = [[1, 0.9, 0.74], [0.74, 0.86, 1], [1, 0.76, 0.86]];
// Brighter than white: a firecracker is small, and has to read from across the town.
const SPARKS = [[2.6, 2, 1.1], [2, 2.3, 2.6], [2.6, 1.4, 0.7], [1.7, 2.6, 2]];

export function createScore(song, tracks, bars = song.info.length ?? 64) {
  tracks ??= [];
  const sps = 15 / song.info.bpm;
  const loop = !song.info.length;
  const period = bars * 16;
  const span = period * sps;
  // A solo piano is three parts to the eye: each register lets its lanterns
  // go from a place of its own.
  const pitched = tracks.filter((track) => track.kind !== "hits");
  if (pitched.length === 1 && pitched[0].sample === "piano") {
    const [solo] = pitched;
    const hands = [["low", (m) => m < 55], ["middle", (m) => m >= 55 && m < 68], ["high", (m) => m >= 68]];
    tracks = tracks.filter((track) => track !== solo).concat(hands.map(([register, has]) => (
      { ...solo, name: `${solo.name} (${register})`, notes: solo.notes.filter((n) => has(n.midi ?? 60)) }
    )).filter((track) => track.notes.length));
  }
  const families = tracks.map(familyOf);

  // The song's own range sets the height of the sky: its lowest notes skim
  // the roofs and its highest reach the top, whatever key it is in.
  const pitches = [];
  tracks.forEach((track, i) => {
    if (track.kind === "hits") return;
    for (const { midi, start } of track.notes) if (midi != null && start < period) pitches.push(midi);
  });
  pitches.sort((a, b) => a - b);
  const low = pitches[Math.floor(pitches.length * 0.02)] ?? 48;
  const high = pitches[Math.floor(pitches.length * 0.98)] ?? 72;

  const seats = seat(families.map((family, i) => (tracks[i].kind === "hits" ? null : family)));
  // The busiest of the small percussion gets the first string of
  // firecrackers, which is the one in plainest view.
  const busiest = tracks.map((track, i) => i).filter((i) => families[i] === "sparkler")
    .sort((a, b) => tracks[b].notes.length - tracks[a].notes.length);
  const counts = {};
  const parts = tracks.map((track, i) => {
    const family = families[i];
    const n = family === "sparkler" ? busiest.indexOf(i) : counts[family] = (counts[family] ?? -1) + 1;
    const drum = track.kind === "hits";
    return {
      track: i, name: track.name, family, drum, n,
      paper: drum ? null : paperOf(family, n),
      site: drum ? null : seats[i],
      line: family === "sparkler" ? string(n) : null,
      onsets: [],
    };
  });

  const lanterns = [];
  const struck = new Map();
  const fireworks = { shell: [], crackle: [], sparkler: [] };
  const count = period * RESOLUTION;
  const bass = new Float32Array(count), beat = new Float32Array(count), power = new Float32Array(count);
  const stamp = (line, at, value) => {
    const i = Math.min(count - 1, Math.max(0, Math.round(at * RESOLUTION)));
    line[i] = Math.max(line[i], value);
  };

  for (const part of parts) {
    const { notes } = tracks[part.track];
    let k = 0;
    for (const note of notes) {
      let { start } = note;
      const velocity = unit(note.velocity ?? 1);
      // A reversed cymbal swells into the next bar line and breaks there.
      if (note.reverse) start = Math.ceil((start + 0.01) / 16) * 16;
      if (start >= period) continue;
      part.onsets.push({ start, velocity });
      power[Math.min(count - 1, Math.round(start * RESOLUTION))] += velocity * velocity;
      if (part.drum) {
        // A kick layered from two instruments is still one shell.
        const slot = `${part.family}:${Math.round(start * 8)}`;
        if (struck.has(slot)) {
          struck.get(slot).velocity = Math.max(struck.get(slot).velocity, velocity);
          continue;
        }
        const kind = part.family === "willow" ? "shell" : part.family;
        const style = FIREWORKS[part.family];
        const at = part.line ? spark(part.line, k) : burst(part.family, part.n, k);
        const color = part.family === "shell" ? SHELLS[(k + part.n * 2) % SHELLS.length]
          : part.family === "willow" ? [1, 0.7, 0.28]
          : part.family === "crackle" ? CRACKLES[part.n % CRACKLES.length]
          : SPARKS[part.n % SPARKS.length];
        const firework = {
          start: start * sps, x: at.x, y: at.y, z: at.z,
          radius: (at.radius ?? 2 + 1.6 * hash(part.track, k)) * (0.7 + 0.3 * velocity),
          color, velocity, seed: hash(part.track * 53 + 5, k), ...style,
        };
        fireworks[kind].push(firework);
        if (part.family !== "sparkler") struck.set(slot, firework);
        if (part.family === "shell") stamp(bass, start, 0.9 * velocity);
        stamp(beat, start, velocity * (part.family === "sparkler" ? 0.45 : 1));
      } else {
        const seconds = (note.length ?? 4) * sps;
        const at = release(part.site, part.track, k);
        const midi = note.midi ?? (low + high) / 2;
        lanterns.push({
          part: part.track, start: start * sps, ...at,
          ceiling: ceilingOf(midi, low, high) * (0.96 + 0.08 * hash(part.track + 9, k)),
          size: part.paper.size * (0.82 + 0.6 * smooth(seconds / 1.8)),
          bright: (0.6 + 0.5 * velocity) * (1 + 0.5 * smooth(seconds / 2.5)),
          seed: hash(part.track * 31 + 3, k),
          color: part.paper.color, shape: part.paper.shape, length: seconds,
        });
        // Low notes of any instrument move the water, held for as long as they sound.
        const weight = part.family === "bass" ? 1 : unit((50 - midi) / 12);
        if (weight) {
          const end = Math.min(count, Math.round((start + (note.length ?? 4)) * RESOLUTION));
          for (let i = Math.round(start * RESOLUTION); i < end; i++) bass[i] = Math.max(bass[i], velocity * weight * 0.8);
        }
      }
      k++;
    }
    part.onsets.sort((a, b) => a.start - b.start);
  }

  // Keep a very dense song inside the instance buffer by thinning its
  // shortest notes evenly.
  let flown = lanterns;
  if (lanterns.length > MOST) {
    const order = lanterns.map((l, i) => i).sort((a, b) => lanterns[b].length - lanterns[a].length);
    const keep = new Set(order.slice(0, MOST));
    flown = lanterns.filter((l, i) => keep.has(i));
  }
  flown.sort((a, b) => a.start - b.start);
  for (const list of Object.values(fireworks)) list.sort((a, b) => a.start - b.start);

  // Attacks fall away in a quarter of a second, and the river settles more
  // slowly. Warm up over one pass so a loop's tails cross the seam.
  const decay = (seconds) => Math.exp(-sps / (RESOLUTION * seconds));
  const lowTail = decay(0.34), highTail = decay(0.12);
  let b = 0, p = 0;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    b = Math.max(bass[i], b * lowTail);
    p = Math.max(beat[i], p * highTail);
    if (k >= 0) {
      bass[i] = b;
      beat[i] = p;
    }
  }
  // How busy the song is around here: a two-bar average against the song's
  // own 96th percentile, so one loud fill cannot flatten the rest.
  const BAR = 16 * RESOLUTION;
  const at = (line, i) => (loop ? line[((i % count) + count) % count] : line[i] ?? 0);
  const energy = new Float32Array(count);
  let sum = 0;
  for (let i = -BAR; i < BAR; i++) sum += at(power, i);
  for (let i = 0; i < count; i++) {
    energy[i] = sum;
    sum += at(power, i + BAR) - at(power, i - BAR);
  }
  const peak = Math.max(1e-6, energy.slice().sort()[Math.floor(count * 0.96)]);
  for (let i = 0; i < count; i++) energy[i] = Math.min(1, energy[i] / peak);

  function sample(step) {
    const pos = Math.max(0, (loop ? step % period : Math.min(step, period)) * RESOLUTION);
    const i = Math.floor(pos), t = pos - i;
    const read = (line) => at(line, i) + (at(line, i + 1) - at(line, i)) * t;
    return { bass: read(bass), beat: read(beat), energy: read(energy) };
  }

  // How hard a part has just played: 1 on the note, gone in half a second.
  function attack(part, step) {
    const { onsets } = parts[part];
    if (loop) step %= period;
    const i = after(onsets, step);
    if (!i) return 0;
    return onsets[i - 1].velocity * Math.exp(-(step - onsets[i - 1].start) * sps / 0.22);
  }

  return { sps, loop, period, span, low, high, parts, lanterns: flown, fireworks, sample, attack, total: lanterns.length };
}
