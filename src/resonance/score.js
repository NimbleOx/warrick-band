// Read the silent recording (tracks/record.js) in sixteenth notes. Everything
// is a function of position, so a seek, with Play on or off, lands on the
// same stones aloft and the same dust in the air as playing up to it would.
import { pitched, strikeOf } from "./cast.js";

const unit = (x) => Math.max(0, Math.min(1, x));
function smooth(x) {
  x = unit(x);
  return x * x * (3 - 2 * x);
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

// One onset per chord, following its top note, with a running latest end so
// a long note under newer ones is still found.
function line(notes) {
  const events = [];
  let latest = 0;
  for (const { start, length, velocity, midi, reverse = false } of [...notes].sort((a, b) => a.start - b.start)) {
    if (!events.length || start - events.at(-1).start > 0.15) {
      events.push({ start, end: start, velocity: 0, midi: null, reverse });
    }
    const e = events.at(-1);
    // Reversed cymbals and gongs swell from here into the next bar.
    const duration = reverse && !length ? 16 - (Math.round(start) % 16) : length ?? 0;
    e.velocity = Math.max(e.velocity, unit(velocity ?? 1));
    e.end = Math.max(e.end, start + duration);
    e.latest = latest = Math.max(latest, e.end);
    if (midi != null) e.midi = Math.max(e.midi ?? midi, midi);
  }
  const pitches = events.map((e) => e.midi).filter((m) => m != null).sort((a, b) => a - b);
  const at = (fraction) => pitches[Math.floor(fraction * pitches.length)] ?? 60;
  const centre = (at(0.05) + at(0.95)) / 2;
  const span = Math.max(4, at(0.95) - centre);
  for (const e of events) e.pitch = Math.max(-1, Math.min(1, ((e.midi ?? centre) - centre) / span));
  return events;
}

// Carry the last releases and the lead-in to the first note across the seam.
function wrap(events, period) {
  if (!events.length) return events;
  const head = events.slice(0, 2).map((e) => ({ ...e, start: e.start + period, end: e.end + period, latest: e.latest + period }));
  const tail = events.slice(-3).map((e) => ({ ...e, start: e.start - period, end: e.end - period, latest: e.latest - period }));
  return [...tail, ...events, ...head];
}

function glide(prev, next, step, sps) {
  if (!prev || !next || (next.start - prev.end) * sps > 2) {
    const leaving = prev ? prev.pitch * smooth(1 - (step - prev.end) * sps / 2) : 0;
    const arriving = next ? next.pitch * smooth(1 - (next.start - step) * sps) : 0;
    return leaving + arriving;
  }
  const time = Math.min(next.start - prev.start, 0.6 / sps);
  return prev.pitch + (next.pitch - prev.pitch) * smooth(1 - (next.start - step) / time);
}

// The last two strikes before `step`, newest first: [age, velocity, age,
// velocity] in seconds. Dust thrown by a strike is drawn from its age alone.
function strikes(events, step, sps, out) {
  let k = 0;
  for (let j = after(events, step) - 1; j >= 0 && k < 2; j--) {
    if (events[j].reverse) continue;
    out[k * 2] = (step - events[j].start) * sps;
    out[k * 2 + 1] = events[j].velocity;
    k++;
  }
  for (; k < 2; k++) {
    out[k * 2] = 99;
    out[k * 2 + 1] = 0;
  }
  return out;
}

const hzOf = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * tracksOf() recording in, a sampler out. `score.parts` lists the stones
 * (see cast.js) and `score(step, sps)` returns
 *
 *   parts   per stone: level, attack (0 to 1), pitch (-1 to 1 in its own
 *           register), aloft (0 resting to 1 playing) and hits (see above)
 *   jolt, ring, tremor   the kit: { level, hits }
 *   energy  how much is sounding, 0 to 1
 *
 * `score.spectrum(step, sps, out, hzPerBin)` writes the decibel spectrum the
 * notes sounding there would make, for when no audio is running.
 */
export function createScore(song, tracks, bars = song.info.length ?? 64) {
  const loop = !song.info.length;
  const period = bars * 16;
  tracks ??= [];
  const parts = pitched(tracks);
  const lines = parts.map(({ notes }) => {
    const events = line(notes);
    return loop ? wrap(events, period) : events;
  });
  // Every note, for the spectrum. Timpani also land on the floor.
  const sounding = [];
  for (const { notes } of parts) {
    for (const { start, length, midi, velocity } of notes) {
      if (midi != null) sounding.push({ start, end: start + Math.max(1, length ?? 0), midi, velocity: unit(velocity ?? 1) });
    }
  }
  sounding.sort((a, b) => a.start - b.start);
  let reach = 0;
  for (const n of sounding) n.latest = reach = Math.max(reach, n.end);

  const kit = { jolt: [], ring: [], tremor: [] };
  for (const track of tracks) {
    if (track.kind === "hits") {
      const hits = kit[strikeOf(track)];
      for (const { start, velocity, reverse = false } of track.notes) hits.push({ start, velocity: unit(velocity ?? 1), reverse });
    } else if (track.sample === "timpani") {
      for (const { start, velocity } of track.notes) kit.jolt.push({ start, velocity: 0.6 * unit(velocity ?? 1), reverse: false });
    }
  }
  for (const key of Object.keys(kit)) {
    kit[key].sort((a, b) => a.start - b.start);
    if (loop && kit[key].length) {
      kit[key] = [
        ...kit[key].slice(-2).map((e) => ({ ...e, start: e.start - period })),
        ...kit[key],
        ...kit[key].slice(0, 1).map((e) => ({ ...e, start: e.start + period })),
      ];
    }
  }

  const fold = (step) => (loop ? step - Math.floor(step / period) * period : step);
  const state = {
    parts: parts.map(() => ({ level: 0, attack: 0, pitch: 0, aloft: 0, hits: [99, 0, 99, 0] })),
    jolt: { level: 0, hits: [99, 0, 99, 0] },
    ring: { level: 0, hits: [99, 0, 99, 0] },
    tremor: { level: 0, hits: [99, 0, 99, 0] },
    energy: 0,
  };

  function sample(step, sps = 15 / song.info.bpm) {
    step = fold(step);
    let power = 0;
    lines.forEach((events, i) => {
      const part = state.parts[i];
      const index = after(events, step);
      let level = 0, attack = 0;
      for (let j = index - 1; j >= 0 && (step - events[j].latest) * sps < 1.5; j--) {
        const e = events[j];
        if (e.reverse) {
          level = Math.max(level, e.velocity * smooth((step - e.start) / (e.end - e.start))
            * Math.exp(-Math.max(0, step - e.end) * sps / 0.22));
          continue;
        }
        const edge = Math.exp(-(step - e.start) * sps / 0.12);
        const hold = Math.exp(-Math.max(0, step - e.end) * sps / 0.3);
        attack = Math.max(attack, e.velocity * edge);
        level = Math.max(level, e.velocity * (0.6 * hold + 0.4 * edge));
      }
      const prev = events[index - 1], next = events[index];
      // A stone leaves its base a moment before its phrase and sinks back
      // two seconds after the last note dies.
      const since = prev ? (step - prev.latest) * sps : Infinity;
      const until = next ? (next.start - step) * sps : Infinity;
      part.aloft = Math.max(smooth(1 - since / 2.2), smooth(1 - until / 0.7));
      part.level = level;
      part.attack = attack;
      part.pitch = glide(prev, next, step, sps);
      strikes(events, step, sps, part.hits);
      power += level * level;
    });
    for (const [key, decay] of [["jolt", 0.2], ["ring", 0.16], ["tremor", 0.09]]) {
      const hits = strikes(kit[key], step, sps, state[key].hits);
      state[key].level = Math.max(hits[1] * Math.exp(-hits[0] / decay), hits[3] * Math.exp(-hits[2] / decay));
    }
    state.energy = Math.tanh(Math.sqrt(power) * 0.8 + 0.5 * state.jolt.level);
    return state;
  }

  sample.parts = parts;
  sample.loop = loop;
  sample.spectrum = (step, sps, out, hzPerBin) => {
    step = fold(step);
    out.fill(-120);
    for (let j = after(sounding, step) - 1; j >= 0 && (step - sounding[j].latest) * sps < 1; j--) {
      const n = sounding[j];
      const held = Math.exp(-Math.max(0, step - n.end) * sps / 0.3) * (0.55 + 0.45 * Math.exp(-(step - n.start) * sps / 0.5));
      const db = -26 + 20 * Math.log10(Math.max(1e-4, n.velocity * held));
      for (let partial = 1; partial <= 3; partial++) {
        const centre = (hzOf(n.midi) * partial) / hzPerBin;
        const first = Math.max(0, Math.floor(centre) - 2);
        for (let bin = first; bin <= first + 5 && bin < out.length; bin++) {
          out[bin] = Math.max(out[bin], db - 9 * (partial - 1) - 5 * (bin - centre) ** 2);
        }
      }
    }
    return out;
  };
  return sample;
}

/** How much is played in each bar (summed velocity), for the camera's plan. */
export function density(tracks, bars) {
  const weight = new Float32Array(bars);
  for (const { notes } of tracks ?? []) {
    for (const { start, velocity = 1 } of notes) {
      const bar = Math.floor(start / 16);
      if (bar >= 0 && bar < bars) weight[bar] += Math.min(1, velocity);
    }
  }
  return weight;
}
