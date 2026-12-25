// Plays a song. On every 16th note it asks the arrangement (song.js) what each
// part is doing, and plays that: Magenta's patterns shaped by the style's rules,
// with the fills, rolls, chords and sweeps the arrangement adds. It works the
// whole mix out from the bar it's on, so playback can start anywhere.
import * as Tone from "tone";
import { STEPS } from "./models.js";
import { FILLS, chordsFor, fitToChord, fold, moveInKey, rollHit, rootOf, shapeDrums, shapeLine } from "./rules.js";
import { chordAt, mixAt } from "./song.js";

const DEGREES = [0, 1, 2, 3, 4, 5, 6];

// A steady pseudo-random number for a step and a voice, 0-1: the same every
// time the song plays, for velocities that vary like a person's
const jitter = (n, salt) => {
  const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const SALT = { kick: 1, snare: 2, clap: 3, rim: 4, closed: 5, open: 6, tom: 7, ride: 8 };

// A drum pattern played with GrooVAE's feel, as much of it as the style asks
// for: each hit `late` (in 16ths, kept under half of one so hits stay in order),
// and played harder or softer than written by its accent
function playLike(hits, groove, amount) {
  if (!groove || !amount) return;
  for (const hit of hits) {
    const feel = groove.get(`${hit.voice}:${hit.step}`);
    if (!feel) continue;
    hit.late = Math.max(-0.45, Math.min(0.45, feel.late * amount.timing));
    hit.velocity = Math.max(0.1, Math.min(1, hit.velocity * (1 + amount.dynamics * (feel.accent - 1))));
  }
}

export function createPlayer(firstRig, { onStep = () => {}, onEnd = () => {} } = {}) {
  let rig = firstRig;
  const transport = Tone.getTransport();
  const ticksPerStep = transport.PPQ / 4;
  const settings = { rules: true, key: { root: 9, scale: "minor" } };
  let song = null; // from planSong(), plus material once Magenta has written it
  let shapes = new Map(); // "hook:A2" → that pattern shaped by the rules, indexed by step
  let chords = [];
  let ended = false;
  // Between start() and stop(). (The transport's own state says "stopped" until
  // its start time, a moment after start(), and a jump in that moment was lost.)
  let running = false;
  let startTime = 0; // when this run's first step plays
  const lastHit = {}; // when each drum last played

  // A drum, never before its last hit: a synthesized drum can't go back in
  // time, and a hit played early by GrooVAE could land before a roll's
  function drum(voice, time, velocity, pitch) {
    const when = Math.max(time, (lastHit[voice] ?? 0) + 0.001);
    lastHit[voice] = when;
    rig.drum(voice, when, velocity, pitch);
  }

  function shaped(part, name) {
    if (!song?.material || !name) return null;
    const id = `${part}:${name}`;
    if (!shapes.has(id)) {
      const raw = song.material[part][name];
      const result = part === "drums" ? shapeDrums(raw, song.style, settings) : shapeLine(raw, part, song.style, settings);
      if (part === "drums") playLike(result.hits, raw.groove, song.style.groove);
      result.byStep = Array.from({ length: STEPS }, () => []);
      for (const event of result.hits ?? result.notes) result.byStep[event.step].push(event);
      shapes.set(id, result);
    }
    return shapes.get(id);
  }

  function reshape() {
    shapes = new Map();
    // The chord on every degree of the scale, ready for whichever the song asks for
    chords = song ? chordsFor(DEGREES, settings.key, song.style) : [];
  }

  // A bass note moved along with the chords: up or down the scale (whichever is
  // nearer) by the chord's distance from the key's root, kept in range
  function follow(pitch, chord) {
    const steps = chord.degree <= 3 ? chord.degree : chord.degree - 7;
    const register = song.style.registers.bass;
    return fold(moveInKey(pitch, steps, settings.key), rootOf(song.style, "bass", settings.key), register);
  }

  // A walking bass, a note on every beat: the root on 1, then other notes of
  // the scale above it, and on 4 a step into the next bar's root
  function walk(mix, n, step) {
    const { key } = settings;
    const beat = step / 4;
    const bar = Math.floor(n / 16);
    const root = chords[chordAt(song, bar, key).degree].bass;
    const choose = (options, salt) => options[Math.floor(jitter(n, salt) * options.length)];
    let pitch = root;
    if (beat === 3) {
      const next = chords[chordAt(song, bar + 1, key).degree].bass;
      pitch = choose([next - 1, next + 1, moveInKey(next, 1, key), moveInKey(next, -1, key)], 21);
    } else if (beat > 0) {
      pitch = moveInKey(root, choose(beat === 1 ? [1, 2, 4] : [2, 4, 5], 21 + beat), key);
    }
    return fold(pitch, rootOf(song.style, "bass", key), song.style.registers.bass);
  }

  function play(mix, n, step, time, sixteenth) {
    const { style } = song;
    const at = n % STEPS; // where in the 2-bar patterns we are
    const chordSteps = style.chords.bars * 16;
    const chordStart = step === 0 && mix.section.bar % style.chords.bars === 0;
    const chord = chords[chordAt(song, Math.floor(n / 16), settings.key).degree];
    const human = style.humanize ?? 0;
    const feel = (velocity, salt) => velocity * (1 - human * jitter(n, salt));

    // Drums: the pattern, each drum at its layer's level. During a fill only
    // the kick keeps going; the fill and any roll play on top.
    const { drums } = mix;
    const fill = drums.fill ? FILLS[drums.fill] : null;
    for (const hit of shaped("drums", drums.pattern)?.byStep[at] ?? []) {
      if (fill && hit.voice !== "kick") continue;
      const velocity = hit.velocity * (drums.layers[hit.voice] ?? 0);
      const when = time + (hit.late ?? 0) * sixteenth;
      if (velocity > 0) drum(hit.voice, when, feel(velocity, SALT[hit.voice]), hit.pitch);
    }
    for (const [s, voice, velocity, pitch] of fill ?? []) if (s === step) drum(voice, time, velocity, pitch);
    if (drums.roll && rollHit(drums.roll, step)) drum(drums.rollVoice, time, 0.3 + 0.55 * mix.progress);
    if (mix.impact) rig.drum("impact", time, 0.8);

    // Bass: as written, following the chords, holding their roots, pulsing
    // (with octaves), eighths on the roots, or walking
    const { bass } = mix;
    if (bass.mode === "roots") {
      if (chordStart) rig.bass(chord.bass, chordSteps * sixteenth * 0.95, time, 0.8);
    } else if (bass.mode === "pulse") {
      if (step % 2 === 0) rig.bass(chord.bass + (step % 4 === 2 ? 12 : 0), sixteenth * 1.5, time, step % 4 === 0 ? 0.9 : 0.75);
    } else if (bass.mode === "eighths") {
      if (step % 2 === 0) rig.bass(chord.bass, sixteenth * 1.7, time, feel(step % 4 === 0 ? 0.9 : 0.72, 9));
    } else if (bass.mode === "walk") {
      if (step % 4 === 0) rig.bass(walk(mix, n, step), sixteenth * 3.7, time, feel(step === 0 ? 0.85 : 0.72, 9));
    } else {
      for (const note of shaped("bass", bass.pattern)?.byStep[at] ?? []) {
        const moved = bass.mode === "follow" ? follow(note.pitch, chord) : note.pitch;
        const pitch = settings.rules ? fitToChord({ ...note, pitch: moved }, chord) : moved;
        rig.bass(pitch, note.length * sixteenth * 0.85, time, feel(note.velocity, 9));
      }
    }

    // Hook, fitted to the chord under it, with its octave-up double at the
    // height of the song
    for (const note of shaped("hook", mix.hook.pattern)?.byStep[at] ?? []) {
      const pitch = settings.rules ? fitToChord(note, chord) : note.pitch;
      const length = note.length * sixteenth * 0.8;
      const velocity = feel(note.velocity, 10);
      rig.hook(pitch, length, time, velocity);
      if (mix.hook.octave) rig.hook(pitch + 12, length, time, velocity * mix.hook.octave);
    }

    // Chords: held (pads), or played in the song's rhythm
    if (mix.chords.level > 0.01) {
      if (style.chords.play === "pad") {
        if (chordStart) rig.chord(chord.notes, chordSteps * sixteenth * 0.92, time, 0.7);
      } else {
        for (const [s, length, velocity] of song.comp) {
          if (s === step) rig.chord(chord.notes, length * sixteenth * 0.95, time, feel(velocity, 11));
        }
      }
    }
  }

  transport.scheduleRepeat((time) => {
    // Tone stops the transport a lookahead ahead, so it can still hand over a
    // step or two of a run after stop(), even after the next run has started:
    // those would play, show their step, or end the song, in the new run
    if (!running || time < startTime - 0.001) return;
    if (!song?.material) return;
    // (With swing, `time` is a little late for off-beats; the step is the same)
    const n = Math.floor(transport.getTicksAtTime(time) / ticksPerStep + 0.01);
    const bar = Math.floor(n / 16);
    if (bar >= song.length) {
      if (!ended) Tone.getDraw().schedule(onEnd, time);
      ended = true;
      return;
    }
    const step = n % 16;
    const sixteenth = Tone.Time("16n").toSeconds();
    const mix = mixAt(song, bar, step);
    rig.set(mix, time, sixteenth);
    if (!mix.gap) play(mix, n, step, time, sixteenth);
    Tone.getDraw().schedule(() => onStep(n, mix), time);
  }, "16n", 0);

  return {
    settings,
    get song() {
      return song;
    },
    get chords() {
      return chords;
    },
    shaped,
    isRunning: () => running,

    /** A new song (its plan now, its material when Magenta has written it). */
    load(next) {
      song = next;
      transport.swing = song.style.swing;
      // Swung 16ths (house, lo-fi, hip-hop), or swung eighths (jazz)
      transport.swingSubdivision = song.style.swingOn ?? "16n";
      reshape();
    },

    /** Play on a fresh set of instruments (so a jump leaves no echoes behind). */
    useRig(next) {
      rig = next;
      reshape();
    },

    setRules(rules) {
      settings.rules = rules;
      reshape();
    },

    setKey(key) {
      settings.key = key;
      reshape();
    },

    /**
     * Play from the start of a bar. Tone can skip an event that falls exactly on
     * the start position, which would lose a section's downbeat, so start one
     * tick early (as the songs page does).
     */
    start(bar = 0) {
      ended = false;
      running = true;
      startTime = Tone.now() + 0.05;
      const ticks = bar * transport.PPQ * 4;
      transport.start(startTime, ticks > 0 ? `${ticks - 1}i` : 0);
    },

    stop() {
      running = false;
      transport.stop();
      rig.silence();
      // The steps (and the end) the transport has already handed to Draw, up to
      // a lookahead ahead, would otherwise still arrive after a restart or a jump
      Tone.getDraw().cancel(0);
    },
  };
}
