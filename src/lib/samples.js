// Recorded instruments. The audio lives in public/samples/, built by `npm run samples`
// (scripts/build-samples.mjs), which also writes the list of what's there to
// sample-library.json.
//
// A song that uses one exports load() (see the README), and the player waits for it
// before building the song. Each instrument loads once; every later copy of a song
// (a section jump or a save rebuilds it) reuses the same audio, so it's ready at once.
//
//   sampler("strings", { volume: -6 })  plays notes, like a PolySynth
//   kit("drums").play("snare", time, .8) plays hits from a kit
//   kit("drums").play("crash", time, .8, { reverse: 2 }) plays one backwards
//
// Every recording was levelled when it was built, so volume 0 is about as loud on
// one instrument as on another. A note's velocity sets how loud it is and, where
// an instrument was recorded at more than one dynamic, which recording plays: a soft
// note sounds soft, not just quiet.
import * as Tone from "tone";
import library from "./sample-library.json";

export const INSTRUMENTS = library.instruments;
export const SOURCES = library.sources;

const loading = new Map(); // instrument → promise of its buffers
const loaded = new Map(); // instrument → { file: AudioBuffer }

const filesOf = (entry) =>
  entry.kind === "kit"
    ? Object.values(entry.hits).flatMap((hit) => hit.layers.flat())
    : entry.layers.flatMap((layer) => Object.values(layer.notes));

const entryOf = (name) => {
  const entry = INSTRUMENTS[name];
  if (!entry) throw new Error(`No sampled instrument called "${name}"`);
  return entry;
};

/** Starts loading an instrument (once) and resolves when it can play. */
export function loadSamples(name) {
  const entry = entryOf(name);
  if (!loading.has(name)) {
    const base = import.meta.env.BASE_URL + entry.folder;
    const files = filesOf(entry);
    const promise = Promise.all(files.map((file) => Tone.ToneAudioBuffer.fromUrl(base + file))).then((buffers) => {
      // Keep the raw AudioBuffers: a Sampler disposes the ToneAudioBuffers it's
      // given, which would empty them for the next copy of the song.
      loaded.set(name, Object.fromEntries(files.map((file, i) => [file, buffers[i].get()])));
    });
    promise.catch(() => loading.delete(name)); // so pressing Play again retries
    loading.set(name, promise);
  }
  return loading.get(name);
}

function buffersOf(name) {
  const buffers = loaded.get(name);
  if (!buffers) throw new Error(`The ${name} samples haven't loaded: export load() from the song (see the README).`);
  return buffers;
}

/** Which of `count` recordings (soft to loud) a velocity plays: the loudest needs about .6 of 2, .8 of 4. */
const layerFor = (velocity, count) => Math.min(count - 1, Math.floor(Math.max(0, velocity) ** 1.3 * count));

// Tone's stop() starts by cancelling any stop already scheduled, fade-out and all.
// So stopping a note a second time, later, would put its end off, or bring it back
// at full level if it had already faded (a choked hi-hat, a restruck piano note).
// A note's stop only ever moves earlier.
const stopsAt = new WeakMap(); // source → when it's been told to stop
function stopBy(source, time) {
  if (time >= (stopsAt.get(source) ?? Infinity)) return;
  stopsAt.set(source, time);
  source.stop(time);
}

// Each recording played backwards, made the first time it's asked for. An
// AudioBuffer belongs to no context, so one copy serves every song.
const backwards = new WeakMap(); // AudioBuffer → the same, reversed
function reversed(buffer, context) {
  if (!backwards.has(buffer)) {
    const copy = context.rawContext.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) copy.getChannelData(c).set(buffer.getChannelData(c).slice().reverse());
    backwards.set(buffer, copy);
  }
  return backwards.get(buffer);
}

/** The recording in a layer nearest to a note, preferring one above: { from, distance } in semitones. */
function nearest(layer, midi) {
  for (let step = 0; step <= 96; step++) {
    if (layer.has(midi + step)) return { from: midi + step, distance: step };
    if (layer.has(midi - step)) return { from: midi - step, distance: step };
  }
  return null;
}

// How many semitones of stretching one dynamic step away is worth. Stretching a
// recording a long way sounds worse than playing one of the next dynamic (every
// recording was levelled to the same loudness, so it's only the tone that changes):
// a loud horn's highest recording is C4, its soft one's F5.
const LAYER_COST = 2.5;

/**
 * A recorded instrument that plays notes. It takes the same calls as a PolySynth
 * (triggerAttackRelease, triggerAttack, triggerRelease, releaseAll, volume), and
 * notes can bend: pass { bend: [[seconds, cents], ...] } after the velocity, and
 * the pitch moves through those points, measured from the note's start. A scoop
 * up into a note is [[0, -90], [0.09, 0]]; a fall off the end of a 1-second note
 * is [[0.6, 0], [1.1, -450]].
 * Options: volume, release (seconds to fade once let go), attack, curve.
 */
export function sampler(name, options = {}) {
  const entry = entryOf(name);
  if (entry.kind !== "pitched") throw new Error(`${name} is a kit: use kit("${name}")`);
  const buffers = buffersOf(name);
  const layers = entry.layers.map(
    (layer) => new Map(Object.entries(layer.notes).map(([note, file]) => [Tone.Frequency(note).toMidi(), buffers[file]])),
  );
  const given = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
  const sampled = new Sampled(layers, { release: entry.release ?? 0.3, ...given, volume: (given.volume ?? 0) + entry.gain });
  sampled.sample = name; // what the track view calls it, if the song gives it no name
  return sampled;
}

/**
 * Plays each note from the nearest recording, sped up or slowed down to pitch,
 * as Tone.Sampler does (it prefers a recording above the note: slowing one down
 * sounds more natural than speeding one up). With several dynamics, the velocity
 * picks which recordings, unless another dynamic has one much nearer the note.
 */
export class Sampled extends Tone.ToneAudioNode {
  name = "Sampled";
  input = undefined;

  constructor(layers, { volume = 0, attack = 0, release = 0.3, curve = "exponential" }) {
    super();
    this.output = new Tone.Volume({ context: this.context, volume });
    this.volume = this.output.volume;
    this.layers = layers;
    this.settings = { attack, release, curve };
    this.sounding = new Map(); // midi → [sources]
  }

  /** The recording a note plays: { layer, from }, or null if there are none. */
  choose(midi, velocity) {
    const own = layerFor(velocity, this.layers.length);
    // The velocity's own dynamic first, so it wins a tie
    const order = [...this.layers.keys()].sort((a, b) => Math.abs(a - own) - Math.abs(b - own));
    let best = null;
    for (const i of order) {
      const found = nearest(this.layers[i], midi);
      const cost = found && found.distance + LAYER_COST * Math.abs(i - own);
      if (found && (!best || cost < best.cost)) best = { layer: this.layers[i], from: found.from, cost };
    }
    return best;
  }

  /** Starts one note and returns its source. */
  start(note, time, velocity, bend) {
    const hz = Tone.Frequency(note).toFrequency();
    const exact = 69 + 12 * Math.log2(hz / 440);
    const midi = Math.round(exact);
    const found = this.choose(midi, velocity);
    if (!found) return null;
    const { layer, from } = found;
    const rate = 2 ** ((exact - from) / 12);
    const source = new Tone.ToneBufferSource({
      context: this.context,
      url: layer.get(from),
      playbackRate: rate,
      fadeIn: this.settings.attack,
      fadeOut: this.settings.release,
      curve: this.settings.curve,
    }).connect(this.output);
    if (bend?.length) {
      const param = source.playbackRate;
      bend.forEach(([at, cents], i) => {
        const value = rate * 2 ** (cents / 1200);
        if (i === 0) param.setValueAtTime(value, time + at);
        else param.exponentialRampToValueAtTime(value, time + at);
      });
    }
    source.start(time, 0, undefined, velocity);
    const list = this.sounding.get(midi) ?? [];
    list.push(source);
    this.sounding.set(midi, list);
    source.onended = () => {
      const i = list.indexOf(source);
      if (i >= 0) list.splice(i, 1);
    };
    return source;
  }

  triggerAttack(notes, time, velocity = 1, { bend } = {}) {
    const at = this.toSeconds(time);
    for (const note of [notes].flat()) this.start(note, at, velocity, bend);
    return this;
  }

  /** Each note stops on its own after its duration, even if the same note sounds again meanwhile. */
  triggerAttackRelease(notes, duration, time, velocity = 1, { bend } = {}) {
    const at = this.toSeconds(time);
    [notes].flat().forEach((note, i) => {
      const length = Array.isArray(duration) ? duration[Math.min(i, duration.length - 1)] : duration;
      const source = this.start(note, at, velocity, bend);
      if (source) stopBy(source, at + this.toSeconds(length));
    });
    return this;
  }

  triggerRelease(notes, time) {
    const at = this.toSeconds(time);
    for (const note of [notes].flat()) {
      const midi = Math.round(69 + 12 * Math.log2(Tone.Frequency(note).toFrequency() / 440));
      for (const source of this.sounding.get(midi) ?? []) stopBy(source, at);
    }
    return this;
  }

  releaseAll(time) {
    const at = this.toSeconds(time);
    for (const list of this.sounding.values()) for (const source of list) stopBy(source, at);
    return this;
  }

  dispose() {
    super.dispose();
    for (const list of this.sounding.values()) for (const source of list) source.dispose();
    this.sounding.clear();
    return this;
  }
}

/**
 * A recorded kit: play(hit, time, velocity, { rate, reverse, take }) plays one
 * hit. Velocity sets how loud and picks a recording of that dynamic, taking
 * turns between recordings of the same one so a repeated hit doesn't sound
 * like a machine. `rate` retunes a hit (2 is an octave up). `reverse`
 * (seconds) plays it backwards, swelling up into its own attack that long
 * after `time`: a reversed cymbal. `take` picks one recording (0 is the
 * first) instead of taking turns: for a hit that is tuned, when its
 * recordings are of different instruments (the hand bells are three bells:
 * C♯6, E7 and B6). Options: volume, and levels ({ hit: dB }) to set the hits
 * against each other.
 */
export function kit(name, options = {}) {
  const entry = entryOf(name);
  if (entry.kind !== "kit") throw new Error(`${name} isn't a kit: use sampler("${name}")`);
  const made = new Kit(entry, buffersOf(name), options);
  made.sample = name; // which kit it is, for the band view
  return made;
}

export class Kit extends Tone.ToneAudioNode {
  name = "Kit";
  input = undefined;

  constructor(entry, buffers, { volume = 0, levels = {} } = {}) {
    super();
    this.output = new Tone.Volume({ context: this.context, volume });
    this.volume = this.output.volume;
    for (const hit of Object.keys(levels)) if (!entry.hits[hit]) throw new Error(`No "${hit}" in this kit`);
    this.hits = Object.fromEntries(
      Object.entries(entry.hits).map(([hit, { gain, layers }]) => [
        hit,
        { gain: Tone.dbToGain(gain + (levels[hit] ?? 0)), layers: layers.map((files) => files.map((file) => buffers[file])), turn: 0 },
      ]),
    );
    this.choke = entry.choke ?? {};
    this.playing = new Map(); // hit → [{ source, start }]
  }

  play(hit, time, velocity = 1, { rate = 1, reverse = 0, take } = {}) {
    const sound = this.hits[hit];
    if (!sound) throw new Error(`No "${hit}" in this kit: it has ${Object.keys(this.hits).join(", ")}`);
    const start = this.toSeconds(time);
    for (const choked of this.choke[hit] ?? []) {
      for (const { source, start: began } of this.playing.get(choked) ?? []) if (began <= start) stopBy(source, start);
    }
    const takes = sound.layers[layerFor(velocity, sound.layers.length)];
    const buffer = takes[(take ?? sound.turn++) % takes.length];
    const length = buffer.duration / rate;
    const source = new Tone.ToneBufferSource({
      context: this.context, url: reverse > 0 ? reversed(buffer, this.context) : buffer, playbackRate: rate,
      fadeIn: reverse > 0 ? Math.min(reverse, length) / 2 : 0, fadeOut: 0.03,
    }).connect(this.output);
    if (reverse > 0) {
      // Start far enough into the reversed recording that its attack, now
      // its end, lands `reverse` seconds on; it fades in from wherever that is.
      source.start(start + Math.max(0, reverse - length), Math.max(0, length - reverse) * rate, undefined, velocity * sound.gain);
      stopBy(source, start + reverse - 0.03);
    } else {
      source.start(start, 0, undefined, velocity * sound.gain);
    }
    const list = this.playing.get(hit) ?? [];
    const playing = { source, start };
    list.push(playing);
    this.playing.set(hit, list);
    source.onended = () => {
      const i = list.indexOf(playing);
      if (i >= 0) list.splice(i, 1);
    };
    return this;
  }

  dispose() {
    super.dispose();
    for (const list of this.playing.values()) for (const { source } of list) source.dispose();
    this.playing.clear();
    return this;
  }
}
