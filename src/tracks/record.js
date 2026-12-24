// Finding out what a song plays, for the track view: every note of every
// instrument, start to finish, without making a sound.
//
// A song is code, so the only way to know what it plays is to run it. listen()
// builds a second copy of the song on a context that is never rendered, then
// turns that context's clock by hand from the first bar to the last. The
// song's own scheduling runs exactly as it does live, and a tap on the
// instruments' trigger methods writes down each note as it's asked for.
//
// A track is an instrument. Its name comes from the song's code: the variable
// the instrument was put in (see nameInstruments in vite.config.js), or the
// hit a kit played. Sounds that aren't triggered as notes (a noise bed that
// is started once and faded with a gain, say) don't show up.
import * as Tone from "tone";
import { nameOf, whileNaming } from "../lib/music.js";
import { Kit, Sampled } from "../lib/samples.js";

let tape = null; // { context, transport, tracks: Map, stepSeconds } while listening

const isNoise = (instrument) => instrument.name === "NoiseSynth";
// Instruments that hold many notes at once, and take the notes to let go of.
// (Whether a call passes one note or a list doesn't say: a PolySynth is often
// given one note at a time, and holds each until it's released.)
const isPoly = (instrument) =>
  instrument.name === "PolySynth" || instrument.name === "Sampler" || instrument instanceof Sampled;

const midiOf = (note) => {
  try {
    const midi = Tone.Frequency(note).toMidi();
    return Number.isFinite(midi) ? midi : null;
  } catch {
    return null;
  }
};

// `voice` is the kind of instrument ("Synth", "Sampled", "Kit"…) and `sample`
// the recorded instrument or kit it plays, if it plays one: the band view
// picks a musician from them.
function trackOf(key, name, kind, instrument) {
  if (!tape.tracks.has(key)) {
    tape.tracks.set(key, { name, kind, voice: instrument.name, sample: instrument.sample ?? null, notes: [], open: [] });
  }
  return tape.tracks.get(key);
}

const nameFor = (instrument) => nameOf(instrument) ?? (instrument.sample ? instrument.sample : instrument.name);

// Where a time in seconds falls in the song, in 16th notes
const stepAt = (seconds) => tape.transport.getTicksAtTime(seconds) / (tape.transport.PPQ / 4);

function write(track, { time, seconds, midi = null, velocity = 1, reverse = false }) {
  const note = { start: stepAt(time), length: seconds === undefined ? null : seconds / tape.stepSeconds, midi, velocity };
  if (reverse) note.reverse = true; // played backwards, swelling up to its attack: nobody strikes it
  if (note.start < 0 || !(velocity > 0)) return;
  track.notes.push(note);
  if (seconds === undefined) track.open.push({ note, time });
}

// What each tapped method was asked to do: [notes, duration, time, velocity]
const READ = {
  triggerAttackRelease: (i, a) => (isNoise(i) ? [null, a[0], a[1], a[2]] : [a[0], a[1], a[2], a[3]]),
  triggerAttack: (i, a) => (isNoise(i) ? [null, undefined, a[0], a[1]] : [a[0], undefined, a[1], a[2]]),
};

// Drums made from synthesizers are hits too, whatever pitch they're tuned to
const DRUM_WORDS = new Set(["kick", "snare", "hat", "hats", "clap", "claps", "rim", "tom", "toms", "crash", "ride", "shaker", "conga", "congas", "perc", "drum", "drums", "boom"]);
const wordsOf = (name) => name.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z\d]+/);
const kindOf = (instrument, name) =>
  ["NoiseSynth", "MembraneSynth", "MetalSynth"].includes(instrument.name) || wordsOf(name).some((word) => DRUM_WORDS.has(word))
    ? "hits" : "notes";

function heard(instrument, method, args) {
  const name = nameFor(instrument);
  const track = trackOf(instrument, name, kindOf(instrument, name), instrument);
  if (method === "triggerRelease" || method === "releaseAll") {
    // Mono instruments take (time); PolySynths and samplers take (notes, time),
    // or releaseAll(time) to let go of every note they hold
    const named = method === "triggerRelease" && isPoly(instrument);
    const time = instrument.toSeconds(named ? args[1] : args[0]);
    const which = named ? [args[0]].flat().map(midiOf) : null;
    track.open = track.open.filter((held) => {
      if (which && !which.includes(held.note.midi)) return true;
      held.note.length = Math.max(0, time - held.time) / tape.stepSeconds;
      return false;
    });
    return;
  }
  const [notes, duration, when, velocity] = READ[method](instrument, args);
  const time = instrument.toSeconds(when);
  // A new note on a mono instrument ends the one it was holding
  if (!isPoly(instrument)) {
    for (const held of track.open) held.note.length = Math.max(0, time - held.time) / tape.stepSeconds;
    track.open = [];
  }
  [notes].flat().forEach((note, i) => {
    const length = Array.isArray(duration) ? duration[Math.min(i, duration.length - 1)] : duration;
    write(track, {
      time,
      seconds: length === undefined ? undefined : instrument.toSeconds(length),
      midi: note === null ? null : midiOf(note),
      velocity,
    });
  });
}

// Taps a method: with no tape running it is the method, untouched.
function tap(proto, method, hear) {
  if (!Object.hasOwn(proto, method)) return;
  const original = proto[method];
  proto[method] = function (...args) {
    if (!tape || this.context !== tape.context) return original.apply(this, args);
    // Written down, and that's all: nobody will hear this copy of the song, and
    // making the sound is most of the work of playing a note.
    try {
      hear(this, method, args);
    } catch (error) {
      console.warn("The track view couldn't read a note:", error);
    }
    return this;
  };
}

// The other half of a song's work is moving its knobs: filter sweeps, fades,
// ducking. None of it changes which notes are played, so on the silent copy
// those calls do nothing. (The tempo is left alone: it decides where notes fall.)
const KNOBS = ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime",
  "exponentialApproachValueAtTime", "setValueCurveAtTime", "cancelScheduledValues", "cancelAndHoldAtTime",
  "rampTo", "linearRampTo", "exponentialRampTo", "targetRampTo", "setRampPoint"];
function stillKnobs() {
  for (const method of KNOBS) {
    const original = Tone.Param.prototype[method];
    if (typeof original !== "function") continue;
    Tone.Param.prototype[method] = function (...args) {
      if (!tape || this.context !== tape.context || this.name !== "Param") return original.apply(this, args);
      return this;
    };
  }
}

const tapped = new Set();
function tapInstruments() {
  if (tapped.size) return;
  stillKnobs();
  const classes = [Tone.Synth, Tone.MonoSynth, Tone.FMSynth, Tone.AMSynth, Tone.DuoSynth, Tone.MembraneSynth,
    Tone.MetalSynth, Tone.NoiseSynth, Tone.PluckSynth, Tone.PolySynth, Tone.Sampler, Sampled];
  for (const type of classes) {
    // Each class and what it's built on, up to (not including) the plain audio node
    for (let proto = type.prototype; proto && proto !== Tone.ToneAudioNode.prototype; proto = Object.getPrototypeOf(proto)) {
      if (tapped.has(proto)) continue;
      tapped.add(proto);
      for (const method of ["triggerAttackRelease", "triggerAttack", "triggerRelease", "releaseAll"]) tap(proto, method, heard);
    }
  }
  // A kit's tracks are its hits: every kick in one track, whichever kit played it
  tap(Kit.prototype, "play", (kit, _, [hit, time, velocity = 1, options]) => {
    write(trackOf(`hit:${hit}`, hit, "hits", kit), { time: kit.toSeconds(time), seconds: 0, velocity, reverse: options?.reverse > 0 });
  });
}

// Top to bottom like a mixing desk: the drums (kick first), then the pitched
// instruments from the lowest to the highest.
const DRUMS = ["kick", "snare", "clap", "rim", "ghost", "hat", "ride", "crash", "tom"];
function rank(track) {
  if (track.kind === "hits") {
    const place = DRUMS.findIndex((drum) => track.name.toLowerCase().includes(drum));
    return place === -1 ? DRUMS.length : place;
  }
  const pitches = track.notes.map((note) => note.midi).filter((midi) => midi !== null);
  return 100 + (pitches.length ? pitches.reduce((sum, midi) => sum + midi, 0) / pitches.length : 200);
}

// Lets everything else have a turn (a playing song's own scheduling, the
// screen). A message comes back sooner than a timer, which browsers hold up.
const channel = new MessageChannel();
const waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
const pause = () => new Promise((resolve) => {
  waiting.push(resolve);
  channel.port2.postMessage(0);
});

/**
 * Runs through `bars` bars of a song in silence and resolves with its tracks:
 * [{ name, kind: "notes" | "hits", voice, sample, notes: [{ start, length, midi, velocity }] }],
 * with start and length in 16th notes, and each track's notes in the order they start. `stillWanted()` is asked now and then;
 * once it says no, the run stops and resolves with null.
 */
export async function listen(song, bars, stillWanted = () => true) {
  if (tape) throw new Error("Already listening to a song");
  if (song.load) await song.load();
  if (tape || !stillWanted()) return null;
  tapInstruments();

  const live = Tone.getContext();
  const { bpm, swing = 0 } = song.info;
  // Never rendered, so its own length doesn't matter: the clock is turned below
  const context = new Tone.OfflineContext(1, 1, live.sampleRate);
  const transport = context.transport;
  const seconds = (bars * 16 * 15) / bpm;
  tape = { context, transport, tracks: new Map(), stepSeconds: 15 / bpm };
  // Everything a song does goes to "the" context, so this one stands in for it
  // while the song's code runs, and the real one is put back before anything
  // else gets a turn.
  const within = (work) => {
    Tone.setContext(context);
    try {
      return work();
    } finally {
      Tone.setContext(live);
    }
  };

  let dispose = null;
  try {
    within(() => {
      transport.bpm.value = bpm;
      transport.swing = swing;
      transport.swingSubdivision = "16n";
      dispose = whileNaming(() => song.createSong());
      transport.start(0);
    });
    // The same small turns a rendered context takes. (Longer ones are quicker but
    // give two notes asked for "now" the same time, which some instruments refuse.)
    const block = 128 / context.sampleRate;
    while (context._currentTime < seconds) {
      // A few milliseconds at a time, so a song that is playing never waits
      within(() => {
        const until = performance.now() + 8;
        while (context._currentTime < seconds && performance.now() < until) {
          context.emit("tick");
          context._currentTime += block;
        }
      });
      await pause();
      if (!stillWanted()) return null;
    }
    const end = bars * 16;
    // Instruments with one name are one track: a helper's five voices, a
    // snare's noise and body if the song calls both "snare"
    const merged = new Map();
    for (const { name, kind, voice, sample, notes } of tape.tracks.values()) {
      const key = `${kind}:${name}`;
      if (!merged.has(key)) merged.set(key, { name, kind, voice, sample, notes: [] });
      const track = merged.get(key);
      track.notes.push(...notes);
      // A recording says more about what the track is than a synth layered under it
      if (sample && !track.sample) Object.assign(track, { voice, sample });
    }
    return [...merged.values()]
      .map(({ notes, ...track }) => ({
        ...track,
        notes: notes
          .filter((note) => note.start < end)
          .map((note) => ({ ...note, length: Math.min(note.length ?? end, end - note.start) }))
          .sort((a, b) => a.start - b.start),
      }))
      .filter((track) => track.notes.length > 0)
      .sort((a, b) => rank(a) - rank(b));
  } finally {
    const { transport: used } = tape;
    tape = null;
    try {
      within(() => {
        used.stop();
        dispose?.();
      });
    } catch (error) {
      console.warn("The track view couldn't tidy up after a song:", error);
    }
  }
}

// Each song is run through once, however many views ask (the track view and the
// band on stage both do), and one song at a time.
const kept = new WeakMap(); // a song's module → Map(bars → tracks)
let queue = Promise.resolve();

/** A song's tracks if it has been run through already (see tracksOf), or null. */
export const knownTracks = (song, bars) => kept.get(song.module)?.get(bars) ?? null;

/**
 * A song's tracks over its first `bars` bars: listen(), kept for the next time.
 * Resolves with null if `stillWanted()` said no before the run was through.
 */
export function tracksOf(song, bars, stillWanted = () => true) {
  const run = queue.then(async () => {
    const known = knownTracks(song, bars);
    if (known || !stillWanted()) return known;
    const found = await listen(song, bars, stillWanted);
    if (found) {
      if (!kept.has(song.module)) kept.set(song.module, new Map());
      kept.get(song.module).set(bars, found);
    }
    return found;
  });
  queue = run.catch(() => {});
  return run;
}
