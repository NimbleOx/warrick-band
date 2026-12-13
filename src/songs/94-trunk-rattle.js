// ─────────────────────────────────────────────────────────────
//  Trunk Rattle: Miami bass in E♭ minor, 128 bpm, for drums and bass alone.
//
//  A drum machine and a car with too much subwoofer. The bass instrument is
//  the kick itself: a long, booming, tuned 808-style kick whose notes
//  sustain and slide in pitch, so the kick pattern is the bass line. A
//  second bass, a thin plucked pulse, answers it in the gaps. Around them
//  an electro beat: sixteenth hats with accents, claps and a snare on two
//  and four, rims, tuned toms and a cowbell. The kick is syncopated
//  (three, three and four sixteenths), never four on the floor. About
//  3:45 (bar numbers count from 0, like info.sections and the automation
//  lanes; the player shows +1):
//
//    0   Parking Lot   hats and cowbell, then the rim; short kicks at 4
//    8   Windows Down  the booms, hats and snare; claps and cowbell at 16
//    24  Bass Test     the pulse riff answers the booms; rims
//    40  Loose Screw   the kit alone: short kicks, toms playing a tune, cowbell, hat rolls
//    48  Trunk Rattle  the long booms that dive an octave, the second pulse riff
//    64  Red Light     the booms alone, singing; the pulse answers, a rim in the echo; then the build
//    80  Bounce        the busiest booms, the tom groove; pulse and cowbell at 88
//    96  Whole Block   the diving booms, then the busy ones; everything on
//    112 Pull Away     the kit thins; one last boom that falls away
//
//  Harmony is the booms' own: E♭ for four bars, C♭ for two (A♭ in the
//  Bounce line), back to E♭.
//
//  Everything but two sounds is synthesized here, as on a drum machine:
//  the boom is a sine with a fast pitch drop at its start (the kick) and a
//  quieter, lightly driven copy an octave up that small speakers can
//  hear; claps, snare and hats are band-limited noise, kept under 8 kHz;
//  rim and toms are short sine drums. The cowbell is a recorded hand bell
//  slowed down to E♭ and gated; the crash is the recorded cymbal. The
//  pulse bass is a narrow pulse wave through drive and a resonant lowpass
//  that snaps shut on every note. Every boom ducks the pulse.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, hash, hz, late, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `booms` names the kick-bass line for each 8
// bars (see BOOMS), `pulse` the answering riff (see PULSES) and the bar it
// comes in, and the rest switch parts of the kit on (a number is the bar
// of the section where that part comes in).
export const info = {
  title: "Trunk Rattle",
  description:
    "Miami bass in E-flat minor for drums and bass alone: a long, tuned 808 kick that slides in pitch and is its own bass line, a plucked pulse bass answering it, and an electro beat of hats, claps, rims, toms and cowbell.",
  style: "Miami bass", // a short label for the song list
  bpm: 128,
  tags: ["playful", "bass-heavy", "retro", "rhythm-section", "dance", "fable-5-2"],
  length: 120, // bars: 120 × 240 / 128 = 3:45
  sections: [
    { name: "Parking Lot", start: 0, type: "intro" },
    { name: "Windows Down", start: 8, type: "drop", booms: ["A"], claps: 8, bell: 8, quiet: true },
    { name: "Bass Test", start: 24, type: "drop", booms: ["A"], pulse: "A", pulseFrom: 0, claps: 0, bell: 8, rim: 0 },
    { name: "Loose Screw", start: 40, type: "drums" },
    { name: "Trunk Rattle", start: 48, type: "drop", booms: ["C"], pulse: "B", pulseFrom: 0, claps: 0, bell: 0, rim: 8 },
    { name: "Red Light", start: 64, type: "breakdown" },
    { name: "Bounce", start: 80, type: "drop", booms: ["B"], pulse: "A", pulseFrom: 8, claps: 0, bell: 8, rim: 0, toms: 0 },
    { name: "Whole Block", start: 96, type: "drop", booms: ["C", "B"], pulse: "B", pulseFrom: 0, claps: 0, bell: 0, rim: 0, toms: 8 },
    { name: "Pull Away", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { boom: -8, boomTop: -14, clap: -10, snare: -11, snareBody: -12, backbeat: -3, hats: -13, rim: -12, toms: -12.5, bell: -10, crash: -20, pulse: -7.5 };

// ── The kick-bass lines ──────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">Bb1" slides the
// sounding boom there. Every note is a kick (its pitch drops into the note
// as it starts) and then a bass note for as long as it is held. Written
// where they sound, between E♭1 (39 Hz) and E♭2 (78 Hz): a clean sub's
// whole range.
const BOOMS = {
  // A: three, three and four. Two short kicks, then a boom that holds
  A: `
  Eb1 - -  Eb1  .  .  Eb1 -   -  -  Gb1 -    -  -  .  .
  Eb1 - -  Eb1  .  .  Bb1 -   -  -  -  >Ab1  -  -  .  .
  Eb1 - -  Eb1  .  .  Eb1 -   -  -  Gb1 -    -  -  .  .
  Eb1 - -  Eb1  .  .  Db2 -   -  -  -  >Bb1  -  -  >Eb1 -
  Cb2 - -  Cb2  .  .  Cb2 -   -  -  Db2 -    -  -  .  .
  Cb2 - -  Cb2  .  .  Bb1 -   -  -  -  >Ab1  -  -  .  .
  Eb1 - -  Eb1  .  .  Eb1 -   -  -  Gb1 -    -  -  .  .
  Eb1 - -  Eb1  .  .  Eb2 -   -  -  -  -     >Eb1 - -  .`,
  // B: Bounce. More short kicks, doubled before the third beat, and the booms climb
  B: `
  Eb1 .  Eb1 .  .  .  Eb1 Eb1  .  .  Bb1 -   -  .  Eb1 .
  Eb1 .  Eb1 .  .  .  Gb1 -   -  >Ab1 - -    .  Bb1 .  .
  Eb1 .  Eb1 .  .  .  Eb1 Eb1  .  .  Bb1 -   -  .  Eb1 .
  Eb1 .  Eb1 .  .  .  Db2 -   -  -  >Eb2 -   -  -  >Bb1 -
  Ab1 .  Ab1 .  .  .  Ab1 Ab1  .  .  Cb2 -   -  .  Ab1 .
  Ab1 .  Ab1 .  .  .  Bb1 -   -  >Cb2 - -    .  Db2 .  .
  Eb1 .  Eb1 .  .  .  Eb1 Eb1  .  .  Bb1 -   -  .  Eb1 .
  Eb1 .  Eb1 .  .  .  Bb1 -   -  -  -  -     >Eb1 - .  .`,
  // C: Trunk Rattle. A boom held for half a bar that dives an octave, then
  // the kicks answer; the long notes outline E♭, B♭, A♭, C♭
  C: `
  Eb2 - -  -   -  -  -  -    >Eb1 - -  -    .  .  Eb1 .
  Eb1 - -  Eb1  .  .  Gb1 -   -  -  -  -     >F1 - .  .
  Eb2 - -  -   -  -  -  -    >Bb1 - -  -    .  .  Bb1 .
  Ab1 - -  Ab1  .  .  Bb1 -   -  -  Db2 -    >Eb2 - -  .
  Cb2 - -  -   -  -  -  -    >Ab1 - -  -    .  .  Ab1 .
  Cb2 - -  Cb2  .  .  Db2 -   -  -  -  -     >Bb1 - .  .
  Eb2 - -  -   -  -  -  -    >Eb1 - -  -    .  .  Eb1 .
  Eb1 - -  Eb1  .  .  Bb1 -   -  -  Db2 -    >Eb2 - >Eb1 -`,
};
// Red Light: the boom alone, one long note a bar, each sliding to the next
const SINGING = `
  Eb2 - -  -   -  -  -  -    >Db2 - -  -    -  -  .  .
  Bb1 - -  -   -  -  >Cb2 -  -  -  >Bb1 -   -  -  .  .
  Gb1 - -  -   -  -  -  -    >Ab1 - -  -    -  -  .  .
  Bb1 - -  -   -  -  -  -    -  -  -  -     >Eb1 - -  -
  Cb2 - -  -   -  -  -  -    >Db2 - -  -    -  -  .  .
  Eb2 - -  -   -  -  >Db2 -  -  -  >Cb2 -   -  -  .  .
  Bb1 - -  -   -  -  -  -    >Ab1 - -  -    -  -  .  .
  Bb1 - -  -   -  -  -  -    .  .  .  .     .  .  .  .`;
// The kit-alone passages: the same kick with no tail, two bars
const KICKS = `
  Eb2 .  .  Eb2  .  .  Eb2 .   .  .  Eb2 .    .  .  .  .
  Eb2 .  .  Eb2  .  .  Eb2 .   .  .  Eb2 .    .  Eb2 .  .`;

// ── The pulse riffs ──────────────────────────────────────────
// The second bass, written where it sounds (E♭2 to G♭3). It plays where
// the booms leave room: after the first kick, and at the end of the bar.
const PULSES = {
  // A: the octave bounced twice, a turn at the end of each bar
  A: `
  .  Eb2 Eb3 .   Eb2 Eb3 .  .    .  .  .  .    .  Db3 Eb3 .
  .  Eb2 Eb3 .   Eb2 Eb3 .  .    .  .  .  .    Gb3 . F3 Eb3
  .  Eb2 Eb3 .   Eb2 Eb3 .  .    .  .  .  .    .  Db3 Eb3 .
  .  Eb2 Eb3 .   Eb2 Eb3 .  .    .  .  .  .    Bb2 Db3 . .
  .  Cb2 Cb3 .   Cb2 Cb3 .  .    .  .  .  .    .  Bb2 Cb3 .
  .  Cb2 Cb3 .   Cb2 Cb3 .  .    .  .  .  .    Eb3 . Db3 Cb3
  .  Eb2 Eb3 .   Eb2 Eb3 .  .    .  .  .  .    .  Db3 Eb3 .
  .  Eb2 Eb3 .   Eb2 Eb3 .  .    Gb3 . F3 .    Eb3 . .  .`,
  // B: for the long booms: nothing while they dive, then a run that slides up into the next bar
  B: `
  .  .  .  .    .  .  .  .     .  .  .  .    Bb2 Db3 . Eb3
  .  .  Eb3 .   Gb3 Eb3 . .    .  .  .  .    .  .  Db3 >Eb3
  .  .  .  .    .  .  .  .     .  .  .  .    F3 Eb3 . Bb2
  .  .  Ab2 .   Cb3 Ab2 . .    .  .  .  .    .  .  .  .
  .  .  .  .    .  .  .  .     .  .  .  .    Eb3 Gb3 . Eb3
  .  .  Cb3 .   Eb3 Cb3 . .    .  .  .  .    .  .  F3 >Gb3
  .  .  .  .    .  .  .  .     .  .  .  .    Bb2 Db3 . Eb3
  .  .  Eb3 .   Gb3 Eb3 . .    .  .  .  .    .  .  .  .`,
  // Red Light: a few notes after each long boom
  C: `
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  Eb3 Gb3
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  F3 >Eb3
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  Db3 Eb3
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  .  .
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  Eb3 Gb3
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  F3 >Gb3
  .  .  .  .    .  .  .  .     .  .  .  .    .  .  Db3 Bb2
  .  .  .  .    .  .  .  .     Bb2 . Db3 .   Eb3 . Gb3 .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two bars each.
// Hats: sixteenths, the accent on the off-beat eighth
const HATS = ["xoXo xoXo xoXo xoXo", "xoXo xoXo xoXo xoXx"];
// An open hat here and there; the next closed hat shuts it
const OPEN_HATS = [".... .... .... ..x.", ".... ..x. .... ...."];
// Claps and snare on two and four, a pushed clap before the last one every other bar
const CLAP = [".... X... .... X...", ".... X... ...o X..."];
const RIM = ["..x. ...x .x.. ..x.", "..x. ...x .x.x ...x"];
// The cowbell: X and x the low bell, h the high one
const BELL = ["X.x. ..h. .x.. h...", "X.x. ..h. .x.h .x.."];
// The hand bell (the first of its three recordings: the others are other
// bells) rings F♯7 and C♯8; 27 semitones down that is E♭5 and
// B♭5, the key's root and fifth. The high bell is a minor third above.
const BELL_LOW = 2 ** (-27 / 12);
const BELL_HITS = { X: [BELL_LOW, 1], x: [BELL_LOW, 0.75], h: [BELL_LOW * 2 ** (3 / 12), 0.8] };
// Toms, tuned to the key and kept above the booms: l B♭2, m E♭3, h G♭3, H B♭3
const TOM_NOTES = { l: "Bb2", m: "Eb3", h: "Gb3", H: "Bb3" };
const TOMS = ["...l .... .m.. ..h.", "...l ..m. .... .hmh"];
// Loose Screw: the toms' tune, four bars
const TOM_TUNE = ["l..l ..m. ..h. .m..", "l..l ..m. .h.H ..h.", "l..l ..m. ..h. .m..", "H.h. m.h. m.l. mll."];
// Fills for the second half of a phrase's last bar (only steps 8–15 are
// read): toms and claps. The hats double up to 32nds from `roll` on.
const FILLS = [
  { toms: ".... .... H.h. mml.", clap: ".... .... .... X.xX", roll: 12 },
  { toms: ".... .... .... hmll", clap: ".... .... x..x ..x.", roll: 8 },
  { toms: ".... .... lmhH hmlm", clap: ".... .... .... ...X", roll: 14 },
];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in a little dark and opens up; it closes for Red Light
const DRUM_CUTOFF = automation(
  [[0, 5000], [7, 6000], [7.75, 7500], [8, 9000], [64, 9000], [64, 3500], [72, 4500], [79.75, 8000], [80, 9000]],
  { exponential: true },
);
// Where the pulse's filter comes to rest after each note's snap
const PULSE_CUTOFF = automation(
  [[0, 380], [24, 420], [40, 420], [48, 520], [64, 360], [72, 320], [79.75, 800], [80, 500], [96, 580], [112, 520], [119, 240]],
  { exponential: true },
);
// Thins the whole mix out just before the two big drops, so they land harder
const MIX_HIGHPASS = automation(
  [[46.5, 20], [47.75, 220], [48, 20], [77, 20], [79.75, 240], [80, 20]],
  { exponential: true },
);
// The last boom fades as it falls (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [118, 1], [120, 0.15]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   boom and its top ────────────────────────────────────────┐
  //   clap, snare, hats, rim, toms, cowbell ─→ drumBus ────────┤
  //   pulse ─→ pulseBus (ducks under every boom) ──────────────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A short room for the claps and toms, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(0.9, { bright: 5000, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 450, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.36, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const pulseBus = add(new Tone.Gain(1).connect(out));
  const duckPulse = ducker(pulseBus.gain);

  // ── The boom: kick and bass in one ──────────────────────────
  // A sine whose pitch starts more than an octave and a half above the note
  // and drops into it within a 16th of a second: that drop is the kick.
  // Then it rings on at the note, fading slowly like a long 808, and can
  // slide. Clean and mono; nothing else plays below 100 Hz.
  const boom = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.007, decay: 1.3, sustain: 0.5, release: 0.09 },
      volume: VOLUME.boom,
    }).connect(out),
  );
  // Its top: the same note an octave up, a triangle through a little drive,
  // cut below BASS_SPLIT. It fades faster, and gives the boom a pitch that
  // small speakers can play.
  const boomTop = add(
    new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.005, decay: 0.5, sustain: 0.15, release: 0.07 },
      volume: -10,
    }),
  );
  boomTop.chain(
    add(new Tone.Distortion({ distortion: 0.25, oversample: "4x" })),
    add(new Tone.Filter({ type: "lowpass", frequency: 650, rolloff: -24 })),
    add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 })),
    add(new Tone.Volume(VOLUME.boomTop)),
    out,
  );
  const BOOM_VOICES = [[boom, 0, 3.2], [boomTop, 12, 1.6]];
  // One boom: { midi, length, slides } as bassAt gives it. `tail` false cuts it to a kick.
  function boomNote(event, time, { velocity = 1, tail = true, glide = 0.09 } = {}) {
    const length = tail ? Math.max(0.05, event.length * step - 0.012) : 0.07;
    for (const [synth, up, drop] of BOOM_VOICES) {
      const at = (midi) => hz(midi + up);
      synth.triggerAttackRelease(at(event.midi), length, time, velocity);
      // The kick: from `drop` times the note's pitch down to the note
      synth.frequency.setValueAtTime(at(event.midi) * drop, time);
      synth.frequency.exponentialRampToValueAtTime(at(event.midi), time + 0.055);
      let from = event.midi;
      for (const slide of tail ? event.slides : []) {
        const start = time + slide.at * step;
        const end = Math.max(start + 0.005, Math.min(start + glide, time + length));
        synth.frequency.setValueAtTime(at(from), start);
        synth.frequency.exponentialRampToValueAtTime(at(slide.midi), end);
        from = slide.midi;
      }
    }
    duckPulse(time, 0.4, 0.18);
  }
  // The boom of a line that starts on this 16th
  function boomAt(time, line, index, options) {
    const event = bassAt(line, index);
    if (event) boomNote(event, time, options);
  }

  // ── The drum machine ────────────────────────────────────────
  // Noise for the clap, snare and hats, each band-limited: a bandpass picks
  // its colour and a lowpass keeps it dark.
  const noiseDrum = (volume, decay, bandpass, q, lowpass, highpass, into) => {
    const synth = add(new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay, sustain: 0, release: 0.02 }, volume }));
    synth.chain(
      add(new Tone.Filter({ type: "bandpass", frequency: bandpass, Q: q })),
      add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })),
      add(new Tone.Filter({ type: "lowpass", frequency: lowpass, rolloff: -24 })),
      into,
    );
    return synth;
  };
  // The clap and snare share a soft drive that rounds their peaks (noise is
  // all peak), a lowpass after it, and then their level (`backbeat`)
  const clapTone = add(new Tone.Gain(1));
  const backbeat = add(new Tone.Volume(VOLUME.backbeat).connect(drumBus));
  clapTone.chain(add(new Tone.Distortion({ distortion: 0.1, oversample: "4x" })), add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 })), backbeat);
  backbeat.connect(toRoom(0.22));
  // Clap: three quick bursts and a longer one, around 1.3 kHz
  const clapNoise = noiseDrum(VOLUME.clap, 0.16, 1300, 0.9, 4500, 600, clapTone);
  function clap(time, velocity = 1) {
    for (let i = 0; i < 3; i++) clapNoise.triggerAttackRelease(0.008, time + i * 0.011, velocity * 0.8);
    clapNoise.triggerAttackRelease(0.15, time + 0.033, velocity);
    duckPulse(time, 0.65, 0.1);
  }
  // Snare: a short sine drum on G♭3 with noise over it
  const snareNoise = noiseDrum(VOLUME.snare, 0.13, 2400, 0.6, 6000, 800, clapTone);
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.01,
      octaves: 0.7,
      envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.03 },
      volume: VOLUME.snareBody,
    }).connect(clapTone),
  );
  function snare(time, velocity = 1) {
    snareNoise.triggerAttackRelease(0.12, time, velocity);
    snareBody.triggerAttackRelease("Gb3", 0.09, time, velocity);
    duckPulse(time, 0.65, 0.1);
  }
  // Hats: noise between 4.5 and 8 kHz. The closed hat shuts the open one.
  const hatPan = add(new Tone.Panner(0.15).connect(drumBus));
  const closedHat = noiseDrum(VOLUME.hats, 0.035, 6200, 1.2, 8000, 4500, hatPan);
  const openHat = noiseDrum(VOLUME.hats, 0.26, 6200, 1.2, 8000, 4500, hatPan);
  function hat(time, velocity, open = false) {
    openHat.triggerRelease(time);
    if (open) openHat.triggerAttackRelease(0.24, time + 0.002, velocity);
    else closedHat.triggerAttackRelease(0.03, time, velocity);
  }
  // Rim: a very short high sine drum, into the echo
  const rimPan = add(new Tone.Panner(-0.25).connect(drumBus));
  rimPan.connect(toEcho(0.16));
  const rimSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.004,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 },
      volume: VOLUME.rim,
    }),
  );
  rimSynth.chain(add(new Tone.Filter({ type: "highpass", frequency: 350, rolloff: -24 })), add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), rimPan);
  const rim = (time, velocity = 1) => rimSynth.triggerAttackRelease("Bb4", 0.04, time, velocity);
  // An extra send that throws one rim hit into the echo (Red Light)
  const rimThrow = add(new Tone.Gain(0).connect(echoIn));
  rimPan.connect(rimThrow);
  function thrownRim(time, velocity = 1) {
    rimThrow.gain.setValueAtTime(0.7, Math.max(0, time - 0.01));
    rimThrow.gain.setValueAtTime(0, time + 0.1);
    rim(time, velocity);
  }
  // Toms: a sine drum, one voice, so a run of them is a tune
  const tomSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 0.9,
      envelope: { attack: 0.001, decay: 0.26, sustain: 0, release: 0.05 },
      volume: VOLUME.toms,
    }),
  );
  const tomTone = add(new Tone.Filter({ type: "highpass", frequency: 100, rolloff: -24 }).connect(drumBus));
  tomSynth.connect(tomTone);
  tomTone.connect(toRoom(0.12));
  const tom = (symbol, time, velocity = 1) => {
    if (TOM_NOTES[symbol]) tomSynth.triggerAttackRelease(TOM_NOTES[symbol], 0.2, time, velocity);
  };
  // The cowbell: the recorded hand bell slowed down rings for seconds, so a
  // gate opens on each hit and shuts within a quarter of a second
  // (one kit and gate for each of its two pitches: a hit would otherwise
  // open the gate onto the other pitch, still ringing behind it)
  const bellGates = [0, 1].map(() => add(new Tone.Gain(0).connect(drumBus)));
  const bellKits = bellGates.map((gate) => {
    const k = add(kit("hand-percussion", { volume: VOLUME.bell }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 })), add(new Tone.Panner(0.3)), gate);
    return k;
  });
  function cowbell(time, bar, s, level = 1) {
    const hit = BELL_HITS[symbolAt(BELL[bar % 2], s)];
    if (!hit) return;
    const at = time + late(3, bar, s, 19);
    const which = hit[0] === BELL_LOW ? 0 : 1;
    bellKits[which].play("handBell", at, level * hit[1] * (0.85 + 0.15 * hash(bar, s, 20)), { rate: hit[0], take: 0 });
    const gate = bellGates[which].gain;
    gate.cancelAndHoldAtTime(at);
    gate.linearRampToValueAtTime(1, at + 0.003);
    gate.setTargetAtTime(0, at + 0.03, 0.05);
  }
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(out));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });

  // The beat (everything but the booms). `level` scales it all; options
  // switch parts on and off. `fill` replaces claps and toms in the second
  // half of the bar and rolls the hats.
  function beat(time, bar, s, { hats = 1, claps = false, snares = true, rims = false, bell = false, toms = false, fill = null, level = 1 } = {}) {
    const b = bar % 2;
    const filling = fill && s >= 8;
    const c = velocityAt(filling ? fill.clap : CLAP[b], s);
    if (c) {
      if (claps) clap(time, c * level);
      // The snare takes the full backbeats; in a fill the claps go alone
      if (snares && c > 0.9 && !filling) snare(time, c * level);
    }
    if (hats > 0) {
      const open = velocityAt(OPEN_HATS[b], s) && !filling;
      const h = velocityAt(HATS[b], s);
      // A machine's hats: on the grid, with only the velocity moving a little
      if (open) hat(time, hats * level * 0.7, true);
      else if (h) hat(time, hats * level * h * (0.85 + 0.15 * hash(bar, s, 15)));
      if (filling && s >= fill.roll) hat(time + step / 2, hats * level * (0.4 + 0.03 * (s - fill.roll)));
    }
    const r = velocityAt(RIM[b], s);
    if (rims && r) rim(time, level * r * (0.8 + 0.2 * hash(bar, s, 17)));
    if (bell) cowbell(time, bar, s, level);
    if (filling) tom(symbolAt(fill.toms, s), time, level * (0.85 + 0.15 * hash(bar, s, 23)));
    else if (toms) tom(symbolAt(TOMS[b], s), time, level * 0.8);
  }

  // ── The pulse bass ──────────────────────────────────────────
  // A narrow pulse, driven a little, then a resonant lowpass that opens
  // with each note and snaps most of the way shut, then a darkening lowpass
  // and a highpass that leaves the bottom to the boom.
  const pulse = add(
    new Tone.Synth({
      oscillator: { type: "pulse", width: 0.22 },
      envelope: { attack: 0.007, decay: 0.16, sustain: 0.3, release: 0.05 },
      volume: -14,
    }),
  );
  const pulseFilter = add(new Tone.Filter({ type: "lowpass", frequency: 500, rolloff: -24, Q: 4 }));
  const pulseOut = add(new Tone.Volume(VOLUME.pulse));
  pulse.chain(
    add(new Tone.Distortion({ distortion: 0.3, oversample: "4x" })),
    pulseFilter,
    add(new Tone.Filter({ type: "lowpass", frequency: 2000, rolloff: -24 })),
    add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 })),
    pulseOut,
  );
  pulseOut.connect(pulseBus);
  pulseOut.connect(toEcho(0.14));
  function pulseAt(time, line, index, { base, velocity = 1 } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    const length = Math.max(0.05, event.length * step - 0.02);
    pulse.triggerAttackRelease(hz(event.midi), length, time, velocity);
    let from = event.midi;
    for (const slide of event.slides) {
      const start = time + slide.at * step;
      pulse.frequency.setValueAtTime(hz(from), start);
      pulse.frequency.exponentialRampToValueAtTime(hz(slide.midi), Math.min(start + 0.06, time + length));
      from = slide.midi;
    }
    // The snap. It stays under 1.7 kHz: the resonance sweeping higher sounds like clicks
    const param = pulseFilter.frequency;
    param.cancelAndHoldAtTime(time);
    param.linearRampToValueAtTime(Math.min(base * 3, 1700), time + 0.009);
    param.setTargetAtTime(base, time + 0.012, 0.04);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the pulse's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  const from = (bar, sb) => bar !== undefined && sb >= bar;

  // Parking Lot: hats and cowbell, the rim at 2; the kicks at 4, short and quiet
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    beat(time, bar, s, { snares: false, rims: sb >= 2, bell: true, fill: sb === 7 ? FILLS[1] : null, level: 0.9 });
    if (sb >= 4 && !(sb === 7 && s >= 8)) boomAt(time, KICKS, (sb % 2) * 16 + s, { velocity: 0.55, tail: false });
    if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // Windows Down, Bass Test, Trunk Rattle, Bounce and Whole Block (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const phrase = Math.floor(sb / 8);
    const line = section.booms[phrase % section.booms.length];
    const next = info.sections[section.index + 1]?.type;
    // Into Loose Screw and Red Light the band stops half a bar early
    const leaving = isLastBar(section) && (next === "drums" || next === "breakdown");

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.75 : 0.5);
    if (leaving && s >= 8) {
      if (s === 8) {
        boom.triggerRelease(time);
        boomTop.triggerRelease(time);
        pulse.triggerRelease(time);
        openHat.triggerRelease(time);
        swellInto(time + steps(8), steps(8), 0.5);
      }
      return;
    }
    beat(time, bar, s, {
      claps: from(section.claps, sb),
      rims: from(section.rim, sb),
      bell: from(section.bell, sb),
      toms: from(section.toms, sb),
      fill: pb === 7 ? FILLS[(phrase + section.index) % FILLS.length] : null,
      level: section.quiet ? 0.9 : 1,
    });
    boomAt(time, BOOMS[line], index, { velocity: section.quiet ? 0.9 : 1 });
    if (section.pulse && sb >= section.pulseFrom) pulseAt(time, PULSES[section.pulse], index, { base });
  }

  // Loose Screw: the kit alone. Kicks with no tail, the toms' tune, cowbell at 2, rims at 4
  function drums({ time, bar, step: s, section }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (s === 0 && sb === 0) crash(time, 0.5);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    beat(time, bar, s, { claps: true, bell: sb >= 2, rims: sb >= 4, fill: sb === 7 ? { ...FILLS[0], toms: "................" } : null });
    boomAt(time, KICKS, (sb % 2) * 16 + s, { velocity: 0.8, tail: false });
    tom(symbolAt(TOM_TUNE[sb % 4], s), time, 0.75 + 0.15 * hash(bar, s, 24));
    // The last bar's hats roll all the way through
    if (last) hat(time + step / 2, 0.45 + 0.03 * s);
  }

  // Red Light: the booms alone, one long sliding note a bar, the pulse
  // answering and a rim thrown into the echo; then the build
  function breakdown({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (sb < 8) {
      boomAt(time, SINGING, sb * 16 + s, { velocity: 0.9, glide: 0.22 });
      pulseAt(time, PULSES.C, sb * 16 + s, { base, velocity: 0.9 });
      if (sb >= 4 && sb % 2 === 1 && s === 4) thrownRim(time, 0.9);
      if (sb >= 4 && s % 4 === 2) hat(time, 0.5);
      return;
    }
    const b = sb - 8;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    if (last && s >= 12) return;
    // The kicks come back with no tail, then one boom climbs an octave under the roll
    if (b < 6) boomAt(time, KICKS, (b % 2) * 16 + s, { velocity: 0.7 + 0.2 * progress, tail: false });
    else if (b === 6 && s === 0) boomNote({ midi: 27, length: 28, slides: [{ at: 4, midi: 39 }] }, time, { velocity: 0.9, glide: steps(22) });
    if (b < 6) pulseAt(time, PULSES.A, b * 16 + s, { base, velocity: 0.9 });
    beat(time, bar, s, { snares: false, hats: 0.7 + 0.3 * progress, rims: true, bell: b >= 4, level: 0.9 });
    // The clap: backbeats, then quarters, eighths and sixteenths, louder all the way
    const every = b < 4 ? 0 : b < 6 ? 4 : b < 7 ? 2 : 1;
    if (b < 4 ? s % 8 === 4 : s % every === 0) clap(time, 0.3 + 0.45 * progress);
    // The toms climb under it for the last two bars
    if (b >= 6 && s % 2 === 0) tom(["l", "l", "m", "m", "h", "h", "H", "H"][(b - 6) * 4 + Math.floor(s / 4)], time, 0.7 + 0.3 * progress);
  }

  // Pull Away: the first line again with the kit thinning, then one last boom that falls an octave
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 6) {
      if (sb > 6 || s !== 0) return;
      crash(time, 0.55);
      clap(time, 0.8);
      boomNote({ midi: 39, length: 26, slides: [{ at: 3, midi: 27 }] }, time, { velocity: 0.95, glide: steps(14) });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    beat(time, bar, s, { claps: sb < 4, rims: sb < 4, bell: sb < 2, hats: 1 - sb * 0.08, fill: sb === 5 ? FILLS[2] : null, level: 1 - sb * 0.03 });
    boomAt(time, BOOMS.A, sb * 16 + s);
    if (sb < 4) pulseAt(time, PULSES.A, sb * 16 + s, { base, velocity: 0.9 });
  }

  const PLAY = { intro, drop, drums, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  let first = true; // the first step after (re)building: set the lanes, don't glide
  add(
    everyStep(({ time, bar, step: s }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + s / 16;
      const progress = (section.bar * 16 + s) / (section.bars * 16);

      // Follow the automation lanes. A lane is only sent when it moves, which
      // keeps the number of scheduled automation events (and the CPU) down.
      for (const [lane, param] of LANES) {
        const value = lane(position);
        if (first) param.setValueAtTime(value, time);
        else if (value !== lane(position - 1 / 16)) param.rampTo(value, step, time);
      }
      if (first) pulseFilter.frequency.setValueAtTime(PULSE_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: PULSE_CUTOFF(position) });
    }),
  );

  return dispose;
}
