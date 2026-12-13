// Parts shared by the drum & bass and other bass-music songs: a sub that stays
// clean, a mid bass whose grit is kept out of the very top and very bottom,
// bass lines with slides, a sidechain duck that a lighter hit can't undo, and a
// player's feel for recorded drums.
//
// The bass is two layers, as on a club record:
//
//   sub   a sine, below about 85 Hz, never distorted. It carries the weight and
//         stays at one level, so every drop hits the floor the same way.
//   mid   the character (a reese, a growl, a wobble), cut below BASS_SPLIT so it
//         never muddies the sub, and darkened after its distortion so it never
//         gets scratchy.
//
// Both are mono: nothing below a few hundred Hz is widened.
import * as Tone from "tone";

/** Where the sub hands over to the mid bass, in Hz. */
export const BASS_SPLIT = 110;

// ── Feel ─────────────────────────────────────────────────────

/**
 * A small deterministic "random" number from 0 to 1 for (a, b, salt), so the
 * same bar always plays the same way.
 */
export function hash(a, b, salt = 0) {
  let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** How late a player is this time, in seconds: up to `ms` milliseconds behind the beat. */
export const late = (ms, a, b, salt) => (ms / 1000) * hash(a, b, salt);

// ── Drum grids ───────────────────────────────────────────────
// One character per 16th; spaces and | are ignored.
//   X accent   x hit   o ghost   g the softest ghost   anything else: rest
const VELOCITY = { X: 1, x: 0.8, o: 0.45, g: 0.28 };
const grids = new Map();
const grid = (pattern) => {
  if (!grids.has(pattern)) grids.set(pattern, pattern.replace(/[\s|]/g, ""));
  return grids.get(pattern);
};

/** The velocity a drum grid gives this 16th (0 for a rest). */
export function velocityAt(pattern, step) {
  const p = grid(pattern);
  return VELOCITY[p[step % p.length]] ?? 0;
}

/** The character a grid has on this 16th (for grids with symbols of their own). */
export const symbolAt = (pattern, step) => {
  const p = grid(pattern);
  return p[step % p.length];
};

// ── Bass lines ───────────────────────────────────────────────
// Note names, one per 16th: "-" holds, "." is silence, ">G1" slides the
// sounding note to G1 without striking it again. A note can carry a shape
// after a colon, "F1:w", which the song reads (a filter move, a wobble...).
// Bars are separated by spaces like everything else; | is ignored.

const lines = new Map();
/**
 * The events of a bass line, by 16th: { midi, length, slides: [{ at, midi }], shape },
 * with length and `at` in 16ths from the note's start. Index it with the 16th.
 */
export function bassLine(text) {
  if (!lines.has(text)) {
    const events = [];
    let last = null;
    text
      .trim()
      .split(/[\s|]+/)
      .filter(Boolean)
      .forEach((token, i) => {
        if (token === "-") {
          if (last) last.length++;
        } else if (token === ".") {
          last = null;
        } else if (token[0] === ">") {
          if (last) {
            last.slides.push({ at: i - last.start, midi: Tone.Frequency(token.slice(1)).toMidi() });
            last.length++;
          }
        } else {
          const [note, shape = null] = token.split(":");
          events[i] = last = { midi: Tone.Frequency(note).toMidi(), length: 1, slides: [], shape, start: i };
        }
      });
    lines.set(text, events);
  }
  return lines.get(text);
}

/** The bass line event starting on this 16th of a line, or undefined. */
export const bassAt = (text, index) => bassLine(text)[index];

/** Folds a note into the octave starting at `low` (a MIDI note): the sub's register. */
export const foldInto = (midi, low) => low + ((((midi - low) % 12) + 12) % 12);

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// ── The sub ──────────────────────────────────────────────────

/**
 * A sine sub. Its envelope opens over a few milliseconds and closes over a
 * few dozen, so notes never click in or out.
 */
export function subBass({ volume = -14, release = 0.06 } = {}) {
  return new Tone.Synth({
    oscillator: { type: "sine" },
    envelope: { attack: 0.006, decay: 0.1, sustain: 1, release },
    volume,
  });
}

// ── Mid basses ───────────────────────────────────────────────
// Each is a Tone.Synth with its effects chained after it. Connect `synth.out`
// to a bus; `synth.filter` is the filter to move. Disposing the synth disposes
// the chain.
//
// The drive evens out whatever goes into it, so the synth's own level (`input`)
// only says how hard it hits the drive; `volume` is the level after it all.

function withChain(synth, nodes) {
  synth.connect(nodes[0]);
  for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
  synth.out = nodes.at(-1);
  const disposeSynth = synth.dispose.bind(synth);
  synth.dispose = () => {
    disposeSynth();
    nodes.forEach((node) => node.dispose());
    return synth;
  };
  return synth;
}

/**
 * A reese: detuned saws through a moving lowpass, then a little drive, a
 * darkening lowpass at `top` and a highpass at BASS_SPLIT.
 */
export function reeseBass({ volume = 0, input = -16, cutoff = 600, q = 1, drive = 0.2, top = 2400, spread = 24, count = 3 } = {}) {
  const synth = new Tone.Synth({
    oscillator: { type: "fatsawtooth", count, spread },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.9, release: 0.07 },
    volume: input,
  });
  synth.filter = new Tone.Filter({ type: "lowpass", frequency: cutoff, rolloff: -24, Q: q });
  return withChain(synth, [
    synth.filter,
    new Tone.Distortion({ distortion: drive, oversample: "4x" }),
    new Tone.Filter({ type: "lowpass", frequency: top, rolloff: -24 }),
    new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 }),
    new Tone.Volume(volume),
  ]);
}

/**
 * A talking bass: a pulse driven first, then a resonant lowpass that the song
 * moves (so the vowel comes after the grit, and the grit can't fizz above it),
 * then the darkening lowpass and the highpass. `width` is the pulse's duty.
 */
export function talkingBass({ volume = -20, input = -15, cutoff = 500, q = 5, drive = 0.3, top = 2600, width = 0.3 } = {}) {
  const synth = new Tone.Synth({
    oscillator: { type: "pulse", width },
    envelope: { attack: 0.006, decay: 0.15, sustain: 0.9, release: 0.06 },
    volume: input,
  });
  synth.filter = new Tone.Filter({ type: "lowpass", frequency: cutoff, rolloff: -24, Q: q });
  return withChain(synth, [
    new Tone.Distortion({ distortion: drive, oversample: "4x" }),
    synth.filter,
    new Tone.Filter({ type: "lowpass", frequency: top, rolloff: -24 }),
    new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 }),
    new Tone.Volume(volume),
  ]);
}

// ── Playing a line ───────────────────────────────────────────

/**
 * Plays a bass line event on several mono voices at once. Each voice is
 * { synth, pitch(midi) → midi, velocity }: the sub folds the note down, the
 * mid plays it an octave up, and so on. Slides glide the sounding note.
 * `gap` (seconds) is cut off the end, so a repeated note is struck again.
 */
export function playBass(voices, event, time, stepSeconds, { velocity = 1, gap = 0.012, glide = 0.07 } = {}) {
  const length = Math.max(0.05, event.length * stepSeconds - gap);
  for (const voice of voices) {
    const { synth, pitch = (m) => m } = voice;
    // Slides move by the line's own intervals from wherever this voice starts,
    // so a folded sub glides the same way as the line
    const base = pitch(event.midi);
    const at = (m) => hz(base + m - event.midi);
    synth.triggerAttackRelease(hz(base), length, time, velocity * (voice.velocity ?? 1));
    let from = event.midi;
    for (const slide of event.slides) {
      const start = time + slide.at * stepSeconds;
      // Hold the pitch until the slide starts, then glide (exponentially, so it
      // sounds even). A glide ends by the time its note does: a ramp still
      // running when the next note starts would bend that note instead.
      const end = Math.max(start + 0.005, Math.min(start + glide, time + length));
      synth.frequency.setValueAtTime(at(from), start);
      synth.frequency.exponentialRampToValueAtTime(at(slide.midi), end);
      from = slide.midi;
    }
  }
}

// ── Sidechain ────────────────────────────────────────────────

/**
 * A duck for a bus gain: duck(time, depth, recover) dips to `depth` just before
 * `time` and eases back to 1 over `recover` seconds. Two hits at the same moment
 * (a kick and a snare, say) keep the deeper dip whichever is called last, and the
 * dip starts from wherever the gain is, so it never clicks.
 */
export function ducker(gain) {
  let last = { time: -1, depth: 1 };
  return (time, depth, recover) => {
    if (Math.abs(time - last.time) < 0.002 && depth >= last.depth) return;
    last = { time, depth };
    gain.cancelAndHoldAtTime(Math.max(0, time - 0.008));
    gain.linearRampToValueAtTime(depth, time);
    gain.linearRampToValueAtTime(depth, time + 0.03);
    gain.linearRampToValueAtTime(1, time + recover);
  };
}
