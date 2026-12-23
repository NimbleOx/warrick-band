// Recorded instruments, downloaded the first time a song needs them: the
// Salamander Grand Piano and the drum kits and drum machines Tone.js hosts, and
// guitar, bass, saxophone and trumpet from Nicholaus Brosowsky's
// tonejs-instruments (samples CC-BY 3.0). For each instrument, a note every few
// semitones: a Tone.Sampler bends the nearest one to the note it plays.
//
// And from the songbook's own library (public/samples, see src/lib/samples.js):
// the drums a style's kit doesn't have (a ride, a clap, a shaker, congas…), each
// drum downloaded on its own, and a vibraphone and a plucked double bass.
import * as Tone from "tone";
import { INSTRUMENTS, loadSamples as loadLibrary } from "../lib/samples.js";

const TONE = "https://tonejs.github.io/audio";
const LIBRARY = "https://nbrosowsky.github.io/tonejs-instruments/samples";

export const SAMPLE_SETS = {
  piano: {
    base: `${TONE}/salamander/`,
    files: ["C3", "Ds3", "Fs3", "A3", "C4", "Ds4", "Fs4", "A4", "C5", "Ds5", "Fs5", "A5", "C6"],
    kb: 900,
  },
  guitar: {
    base: `${LIBRARY}/guitar-electric/`,
    files: ["E2", "A2", "C3", "Ds3", "Fs3", "A3", "C4", "Ds4", "Fs4", "A4", "C5", "Ds5", "Fs5", "A5"],
    kb: 1430,
  },
  bass: { base: `${LIBRARY}/bass-electric/`, files: ["E1", "As1", "E2", "As2", "E3"], kb: 1740 },
  sax: { base: `${LIBRARY}/saxophone/`, files: ["E3", "G3", "As3", "Cs4", "E4", "G4", "As4", "Cs5", "E5", "G5"], kb: 1410 },
  trumpet: { base: `${LIBRARY}/trumpet/`, files: ["F3", "A3", "C4", "Ds4", "F4", "G4", "As4", "D5", "F5", "A5", "C6"], kb: 1550 },
  // Drum kits: one hit of each drum. Recorded kits, kits cut from breakbeats,
  // and drum machines (originally from Chromium's Web Audio drum machine demo)
  "acoustic-kit": drumKit("acoustic-kit", 45),
  "break-kit": drumKit("breakbeat13", 45),
  "break8-kit": drumKit("breakbeat8", 35),
  "techno-kit": drumKit("Techno", 39), // a techno drum machine
  "r8-kit": drumKit("R8", 21), // the Roland R-8
  "linn-kit": drumKit("LINN", 28), // the LinnDrum
  "kpr77-kit": drumKit("KPR77", 23), // the Korg KPR-77
  // From the songbook's library, played with its sampler (velocity layers)
  vibraphone: { library: true, kb: 1310 },
  "contrabass-pizz": { library: true, kb: 390 },
};

// The drums a style's own kit doesn't have, from the songbook's recorded kits
// (VCSL, CC0): which kit and hit each plays, and toms and congas a hit (and a
// retuning) for each of their three pitches. A style's `kit.recorded` names the
// voices it takes from here and their levels: { ride: -30, closed: ["shaker", -28] }.
export const LIBRARY_DRUMS = {
  snare: { kit: "drums", hit: "snare", kb: 130 },
  rim: { kit: "drums", hit: "rim", kb: 14 },
  hat: { kit: "drums", hit: "hat", kb: 78 },
  open: { kit: "drums", hit: "hatOpen", kb: 62 },
  ride: { kit: "drums", hit: "ride", kb: 147 },
  crash: { kit: "drums", hit: "crash", kb: 243 },
  clap: { kit: "hand-percussion", hit: "clap", kb: 15 },
  shaker: { kit: "hand-percussion", hit: "shaker", kb: 13 },
  toms: { kit: "drums", hits: [["tomLow", 1], ["tom", 1], ["tom", 1.335]], kb: 240 },
  congas: { kit: "hand-percussion", hits: [["congaLow", 1], ["conga", 1], ["congaHigh", 1]], kb: 212 },
};

/** The library drum a style's voice plays, and its level: { name, db } (a tom is "toms" unless it says otherwise) */
export function libraryDrum(voice, spec) {
  const [name, db] = Array.isArray(spec) ? spec : [voice === "tom" ? "toms" : voice === "closed" ? "hat" : voice, spec];
  if (!LIBRARY_DRUMS[name]) throw new Error(`No recorded drum called "${name}"`);
  return { name, db };
}

/** The library drums a style plays: its kit's `recorded` voices, and a recorded impact */
const libraryDrumsOf = (sound) => [
  ...Object.entries(sound.kit?.recorded ?? {}).map(([voice, spec]) => libraryDrum(voice, spec).name),
  ...(sound.impact?.recorded ? [sound.impact.recorded] : []),
];

const hitsOf = ({ hit, hits }) => (hits ? hits.map(([h]) => h) : [hit]);

function drumKit(folder, kb) {
  return { base: `${TONE}/drum-samples/${folder}/`, files: ["kick", "snare", "hihat", "tom1", "tom2", "tom3"], kb };
}

const loading = new Map();
const loaded = new Set();

/**
 * One instrument's samples as { "D#3": AudioBuffer, … } (or { kick: AudioBuffer, … } for a kit).
 * A library drum's are { "ride-1.mp3": AudioBuffer, … }, the files of its hits; a
 * library instrument's are kept by src/lib/samples.js (this gives {}).
 */
export function loadSamples(name) {
  if (!loading.has(name)) {
    const promise = LIBRARY_DRUMS[name]
      ? loadLibraryDrum(LIBRARY_DRUMS[name])
      : SAMPLE_SETS[name].library
        ? loadLibrary(name).then(() => ({}))
        : loadSet(SAMPLE_SETS[name]);
    promise.then(() => loaded.add(name), () => loading.delete(name));
    loading.set(name, promise);
  }
  return loading.get(name);
}

const decode = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Sample ${url}: ${response.status}`);
  return Tone.getContext().decodeAudioData(await response.arrayBuffer());
};

// Only the files of the hits a drum plays, not the whole kit
function loadLibraryDrum(drum) {
  const entry = INSTRUMENTS[drum.kit];
  const files = [...new Set(hitsOf(drum).flatMap((hit) => entry.hits[hit].layers.flat()))];
  const base = import.meta.env.BASE_URL + entry.folder;
  return Promise.all(files.map((file) => decode(base + file))).then((buffers) => Object.fromEntries(files.map((file, i) => [file, buffers[i]])));
}

function loadSet({ base, files }) {
  return Promise.all(
    files.map(async (file) => {
      const buffer = await decode(`${base}${file}.mp3`);
      // "Ds3" is D♯3 to Tone; drum names stay as they are
      return [/^[A-G]s?\d$/.test(file) ? file.replace("s", "#") : file, buffer];
    }),
  ).then(Object.fromEntries);
}

/** The sample sets a style plays */
export function samplesFor(style) {
  const { kit, bass, hook, chords } = style.sound;
  const drums = [kit?.samples, ...libraryDrumsOf(style.sound)];
  return [...new Set([...drums, bass.samples, hook.samples, chords.samples].filter(Boolean))];
}

/** All of a style's samples, as { piano: {…}, guitar: {…} }, for createRig() */
export async function loadStyleSamples(style) {
  const names = samplesFor(style);
  const sets = await Promise.all(names.map(loadSamples));
  return Object.fromEntries(names.map((name, i) => [name, sets[i]]));
}

/** Whether a style's samples have all downloaded */
export const samplesLoaded = (style) => samplesFor(style).every((name) => loaded.has(name));

/** About how much a style's samples weigh, in KB */
export const samplesSize = (style) => samplesFor(style).reduce((kb, name) => kb + (SAMPLE_SETS[name] ?? LIBRARY_DRUMS[name]).kb, 0);
