// ─────────────────────────────────────────────────────────────
//  Silver Box: acid house in C minor, 124 bpm, for drums and bass alone.
//
//  The silver box is the little bass synthesizer that acid house was made
//  on: one oscillator, one squelching filter, a row of sixteen steps with
//  an accent and a slide switch on each. Here its line is the whole tune.
//  The line is written out below as sixteen steps a bar that change a
//  little every bar, and across the song somebody slowly turns the cutoff
//  and resonance knobs up and down. A clean sine sub plays the roots
//  between the kicks, and a drum-machine kit keeps house time: a kick on
//  every beat, open hats on the off-beats, claps on two and four, a
//  two-note bell, rims and tuned toms. Four minutes (bar numbers count
//  from 0, like info.sections and the automation lanes; the player shows +1):
//
//    0   Power On          the kick muffled, hats, rim; the line behind a closed filter from 8
//    16  Pattern One       the kit opens, the first pattern with the sub under it, claps at 24
//    32  Cutoff            the build: the cutoff knob turns up, claps and toms roll
//    40  Resonance         the drop: pattern one, then a busier second pattern, the bell
//    56  Rhythm Track      the drums alone: the toms play a tune
//    64  Accent and Slide  a square wave now: pattern two, then a third with long slides
//    80  Line Out          the line alone; the cutoff closes all the way and opens again
//    96  Env Mod           the last pattern, sixteenths with octave hops, then pattern one, everything on
//    112 Power Off         the filter closes, the kit thins out, one last hit
//
//  Harmony is the line's own: C minor for four bars, then two bars each
//  of A♭ and B♭–G, or F and G; the sub plays those roots.
//
//  The kick, clap, hats, rim, bell and crash are recordings; the kick has
//  a synth body under it and the toms are a drum-machine's sine toms, tuned
//  to G, C, E♭ and G. The basses are synths: a sine sub (E1–E♭2), and the
//  box itself, built below: a saw (or a square) through a resonant lowpass
//  that every note opens and lets fall, a little drive, then a darkening
//  lowpass. Every kick ducks both.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, late, playBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The four drops share one function: `riffs` names the pattern for each 8
// bars (see RIFFS), `wave` picks the oscillator, and the rest switch parts
// of the kit on. `claps` is the bar of the section where the claps come in.
export const info = {
  title: "Silver Box",
  description:
    "Acid house in C minor for a drum machine and a 303-style acid bass synth alone: one squelching line of sixteen steps that keeps changing while its cutoff and resonance rise and fall, a clean sub on the roots, and claps, hats, a bell and tuned toms around a four-on-the-floor kick.",
  style: "Acid house", // a short label for the song list
  bpm: 124,
  tags: ["night", "retro", "rhythm-section", "dance", "hypnotic", "fable-5-2"],
  length: 124, // bars: 124 × 240 / 124 = 4:00
  sections: [
    { name: "Power On", start: 0, type: "intro" },
    { name: "Pattern One", start: 16, type: "drop", riffs: ["A"], claps: 8, quiet: true },
    { name: "Cutoff", start: 32, type: "build" },
    { name: "Resonance", start: 40, type: "drop", riffs: ["A", "B"], claps: 0, bell: true },
    { name: "Rhythm Track", start: 56, type: "rhythm" },
    { name: "Accent and Slide", start: 64, type: "drop", riffs: ["B", "C"], claps: 0, wave: "square", toms: true },
    { name: "Line Out", start: 80, type: "alone", wave: "square" },
    { name: "Env Mod", start: 96, type: "drop", riffs: ["D", "A"], claps: 0, bell: true, toms: true, skip: true },
    { name: "Power Off", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -8.5, clap: -17.5, snare: -11.5, hats: -13, openHats: -12, rim: -15, bell: -17, toms: -13, crash: -19, sub: -13, acid: -7.5 };

// ── The patterns ─────────────────────────────────────────────
// One step per 16th, eight bars: "." rests, "-" holds, ">C3" is the slide
// switch (the sounding note glides there without being struck again, and
// the filter doesn't open again either), ":a" is the accent switch (louder,
// and the filter opens further and snaps shut faster). The box plays them
// an octave above where they are written.
const RIFFS = {
  // A: the root and its octave, an accented E♭ sliding back down
  A: `
  C2:a C2 .  C3 .  C2 Eb2:a >C2 .  C2 C3 .  Bb1 C2:a . G1
  C2:a C2 .  C3 .  C2 Eb2:a >C2 .  C2 C3:a >Bb2 . G2 Bb2 >C3
  C2:a C2 .  C3 .  C2 Eb2:a >C2 .  C2 C3 .  Bb1 C2:a . G1
  C2:a C2 .  C3 .  C2 Eb2:a >F2 .  G2:a . Bb2 >C3 - Bb2 G2
  Ab1:a Ab1 . Ab2 . Ab1 C2:a >Ab1 . Ab1 Ab2 . G1 Ab1:a . Eb2
  Ab1:a Ab1 . Ab2 . Ab1 C2:a >Ab1 . Ab1 Ab2:a >G2 . Eb2 G2 >Ab2
  Bb1:a Bb1 . Bb2 . Bb1 D2:a >Bb1 . Bb1 Bb2 . F2 Bb1:a . D2
  G1:a G1 .  G2 .  G1 B1:a >D2 .  G2:a . B2 >D3 - C3 B2`,
  // B: busier, the accent moved onto the second step, a D♭ leaning on the root
  B: `
  C2 C2:a C3 C2 .  Eb2 >F2 Eb2 C2:a . C3 Bb2:a >C3 . Db2 C2
  C2 C2:a C3 C2 .  Eb2 >F2 Eb2 C2:a . G2 Bb2:a >G2 . F2 Eb2
  C2 C2:a C3 C2 .  Eb2 >F2 Eb2 C2:a . C3 Bb2:a >C3 . Db2 C2
  C2 C2:a C3 C2 .  G2 >Ab2 G2 F2:a . Eb2 D2:a >Eb2 - C2 Bb1
  F1 F1:a F2 F1 .  Ab1 >Bb1 Ab1 F1:a . F2 Eb2:a >F2 . C2 Ab1
  F1 F1:a F2 F1 .  Ab1 >Bb1 Ab1 F1:a . C2 Eb2:a >C2 . Bb1 Ab1
  G1 G1:a G2 G1 .  B1 >C2 B1  G1:a . G2 F2:a >G2 . D2 B1
  G1 G1:a G2 G1 .  D2 >Eb2 D2 G2:a . F2 D2:a >B1 - G1 >G2`,
  // C: fewer notes and long slides, an octave at a time: the one that sings
  C: `
  C2:a - >C3 .  .  C3 Bb2 >G2 .  Eb2:a - >F2 G2 . C2 .
  C2:a - >C3 .  .  C3 Bb2 >G2 .  Ab2:a - >G2 Eb2 . D2 >Eb2
  C2:a - >C3 .  .  C3 Bb2 >G2 .  Eb2:a - >F2 G2 . C2 .
  C2:a - >Eb3 . .  D3 C3 >Bb2 .  G2:a - >Ab2 G2 F2 Eb2 D2
  Ab1:a - >Ab2 . . Ab2 G2 >Eb2 . C2:a - >Eb2 F2 . Ab1 .
  Ab1:a - >Ab2 . . C3 Bb2 >Ab2 . G2:a - >F2 Eb2 . C2 >D2
  Bb1:a - >Bb2 . . Bb2 Ab2 >F2 . D2:a - >F2 G2 . Bb1 .
  G1:a - >G2 .  .  B2 D3 >C3  .  B2:a - >G2 F2 D2 B1 >G1`,
  // D: every step filled, an accent on each beat, the octave hopping
  D: `
  C2:a C2 C3 C2 Eb2:a C2 C3 Bb2 C2:a C2 C3 C2 G2:a >Bb2 G2 Eb2
  C2:a C2 C3 C2 Eb2:a C2 C3 Bb2 C2:a C2 Eb3:a >D3 C3 Bb2 G2 >Bb2
  C2:a C2 C3 C2 Eb2:a C2 C3 Bb2 C2:a C2 C3 C2 G2:a >Bb2 G2 Eb2
  C2:a C2 C3 C2 F2:a C2 C3 Ab2 G2:a G1 G2 B2:a >D3 - B2 G2
  Ab1:a Ab1 Ab2 Ab1 C2:a Ab1 Ab2 G2 Ab1:a Ab1 Ab2 Ab1 Eb2:a >G2 Eb2 C2
  Ab1:a Ab1 Ab2 Ab1 C2:a Ab1 Ab2 G2 Ab1:a Ab1 C3:a >Bb2 Ab2 G2 Eb2 >F2
  F1:a F1 F2 F1 Ab1:a F1 F2 Eb2 F1:a F1 F2 F1 C2:a >Eb2 C2 Ab1
  G1:a G1 G2 G1 B1:a G1 G2 F2  G2:a . G2:a . G2:a G2 B2 >D3`,
};
// The sub under each pattern: the roots, on the off-beats between the kicks
const SUBS = {
  A: `
  .  .  C2 -  .  .  C2 -  .  .  C2 -  .  .  C2 -
  .  .  C2 -  .  .  C2 -  .  .  C2 -  .  C2 .  C2
  .  .  C2 -  .  .  C2 -  .  .  C2 -  .  .  C2 -
  .  .  C2 -  .  .  C2 -  .  .  G1 -  .  .  Bb1 -
  .  .  Ab1 - .  .  Ab1 - .  .  Ab1 - .  .  Ab1 -
  .  .  Ab1 - .  .  Ab1 - .  .  Ab1 - .  Ab1 . Ab1
  .  .  Bb1 - .  .  Bb1 - .  .  Bb1 - .  .  Bb1 -
  .  .  G1 -  .  .  G1 -  .  .  G1 -  .  G1 .  G1`,
  B: `
  .  .  C2 -  .  C2 -  .  .  .  C2 -  .  .  C2 C2
  .  .  C2 -  .  C2 -  .  .  .  C2 -  .  .  C2 -
  .  .  C2 -  .  C2 -  .  .  .  C2 -  .  .  C2 C2
  .  .  C2 -  .  C2 -  .  .  .  Eb2 - .  .  C2 Bb1
  .  .  F1 -  .  F1 -  .  .  .  F1 -  .  .  F1 F1
  .  .  F1 -  .  F1 -  .  .  .  F1 -  .  .  F1 -
  .  .  G1 -  .  G1 -  .  .  .  G1 -  .  .  G1 G1
  .  .  G1 -  .  G1 -  .  .  .  G1 -  .  .  G1 >D2`,
  C: `
  .  .  C2 -  -  .  C2 -  .  .  C2 -  -  .  C2 -
  .  .  C2 -  -  .  C2 -  .  .  C2 -  -  .  C2 -
  .  .  C2 -  -  .  C2 -  .  .  C2 -  -  .  C2 -
  .  .  C2 -  -  .  C2 -  .  .  G1 -  -  .  G1 -
  .  .  Ab1 - -  .  Ab1 - .  .  Ab1 - -  .  Ab1 -
  .  .  Ab1 - -  .  Ab1 - .  .  Ab1 - -  .  Ab1 -
  .  .  Bb1 - -  .  Bb1 - .  .  Bb1 - -  .  Bb1 -
  .  .  G1 -  -  .  G1 -  .  .  G1 -  -  .  G1 -`,
  D: `
  .  .  C2 -  .  .  C2 -  .  .  C2 -  .  .  C2 -
  .  .  C2 -  .  .  C2 -  .  .  C2 -  .  C2 .  C2
  .  .  C2 -  .  .  C2 -  .  .  C2 -  .  .  C2 -
  .  .  C2 -  .  .  F1 -  .  .  G1 -  .  .  G1 -
  .  .  Ab1 - .  .  Ab1 - .  .  Ab1 - .  .  Ab1 -
  .  .  Ab1 - .  .  Ab1 - .  .  Ab1 - .  Ab1 . Ab1
  .  .  F1 -  .  .  F1 -  .  .  F1 -  .  .  F1 -
  .  .  G1 -  .  .  G1 -  .  .  G1 -  .  G1 .  G1`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
// The kick: four on the floor, or with a push into the next bar
const KICK = { four: "X... x... x... x...", skip: "X... x... x... x..o" };
const CLAP = ".... X... .... X...";
// Closed hats in 16ths, leaving the off-beats to the open hat when it plays
const HATS = { closed: "xoxo xoxo xoxo xoXo", open: "xo.o xo.o xo.o xo.o" };
const OPEN_HATS = "..x. ..x. ..x. ..x.";
const PEDAL = "o... o... o... o...";
const RIM = ["...x ..o. .x.. ..o.", ".x.. ..o. .x.o ..x."];
// The bell, cowbell fashion, on two notes: h is C6 and l the G below. It
// is one hand bell (the first recording, which rings at about 1100 Hz, a
// flat C♯6), tuned down to each
const BELL = ["..h. .l.. h..h ..l.", "..h. .l.h ..h. l.l."];
const BELL_RATES = { h: 1046.5 / 1100, l: 784 / 1100 };
// The toms, low to high: l G2, m C3, h E♭3, H G3
// (they keep off the beats, where the kick is)
const TOMS = ["..mm ..h. .m.h ..l.", "..mm ..h. .H.h .ml."];
const TOM_NOTES = { l: "G2", m: "C3", h: "Eb3", H: "G3" };
// The last bar of every eight: the toms run down and the clap doubles up
const FILL = { toms: ".... .... .HHh .mll", clap: ".... X... ..o. x.xX" };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; it is closed a little for Line Out
const DRUM_CUTOFF = automation(
  [[0, 500], [8, 900], [14, 2500], [15.75, 6000], [16, 16000], [80, 16000], [80, 3500], [92, 5000], [95.75, 9000], [96, 16000]],
  { exponential: true },
);
// The cutoff knob: where the box's filter rests between notes. The long
// sweeps are the builds, Line Out (all the way down and up again) and the end.
const ACID_CUTOFF = automation(
  [
    [0, 140], [8, 140], [16, 230], [32, 330], [39.75, 800], [40, 380], [56, 560], [64, 420], [80, 640], [80, 700],
    [87, 190], [95.75, 900], [96, 480], [108, 720], [112, 600], [122, 130],
  ],
  { exponential: true },
);
// The resonance knob, in dB for each of the filter's two stages
const ACID_RESONANCE = automation([
  [0, 1], [16, 3], [32, 4], [39.75, 8], [40, 5], [56, 7.5], [64, 5], [80, 7], [88, 9], [96, 6.5], [108, 8.5], [112, 7], [122, 2],
]);
// The envelope knob: how many times the resting cutoff a note opens the filter
const ACID_ENVELOPE = automation([[0, 2.2], [16, 2.8], [32, 3], [40, 3.5], [56, 4.2], [64, 3.5], [80, 4], [88, 2.5], [96, 4], [112, 4.5], [122, 2]]);
// How much of the box goes to the echo: most when it plays alone
const ACID_ECHO = automation([[0, 0.1], [56, 0.1], [64, 0.16], [80, 0.16], [80, 0.34], [95, 0.34], [96, 0.12], [112, 0.12], [122, 0.3]]);
// Thins the whole mix out at the end of a build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 240], [40, 20], [93, 20], [95.75, 240], [96, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.26], [122, 1.26], [124, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, kit, toms ─→ drumBus (lowpass in the intro) ─┐
  //   sub, the box (each ducks under every kick) ──────────────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small hard room, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.2, { bright: 5500, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.36, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  // The kick ducks the sub deeply and the box only a little: its accents on the beat should still speak
  const subBus = add(new Tone.Gain(1).connect(out));
  const acidBus = add(new Tone.Gain(1).connect(out));
  const duckSub = ducker(subBus.gain);
  const duckAcid = ducker(acidBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a longer sine under it that falls to G1,
  // the key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.24, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("G1", 0.2, time, velocity);
    duckSub(time, 0.25, 0.2);
    duckAcid(time, 0.6, 0.15);
  }

  // Clap: the recorded clap with a soft snare under it for body, kept under
  // 5.5 kHz and well below the kick (a recorded clap is all peak)
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  clapTone.connect(toRoom(0.22));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), clapTone);
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(180, "highpass")), clapTone);
  function clap(time, velocity = 1) {
    clapKit.play("clap", time + 0.003, velocity);
    snareKit.play("snare", time, velocity * 0.6);
  }

  // The rest of the kit: recorded hits, a hair behind the beat, a different
  // amount each time (the kick, the clap and the toms stay on the grid)
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.06));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 500, -0.2);
  // Open hats and the pedal share a kit, so the pedal closes the open hat
  const openKit = part("drums", VOLUME.openHats, 450, 0.15);
  const rimKit = part("drums", VOLUME.rim, 300, 0.3);
  rimKit.connect(toEcho(0.12));
  const bellKit = part("hand-percussion", VOLUME.bell, 400, -0.35);
  bellKit.connect(toRoom(0.1));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });

  // The toms: one sine that drops a little as it is struck, like a drum
  // machine's. One voice, so a roll chokes itself the way the machine does.
  const toms = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 1.2,
      envelope: { attack: 0.002, decay: 0.32, sustain: 0, release: 0.08 },
      volume: VOLUME.toms,
    }).connect(drumBus),
  );
  toms.connect(toRoom(0.12));
  const tomHit = (symbol, time, velocity = 0.8) => {
    if (TOM_NOTES[symbol]) toms.triggerAttackRelease(TOM_NOTES[symbol], 0.25, time, velocity);
  };

  // The beat. `level` scales everything; options switch parts on and off.
  // `stop` is the 16th where the band stops in this bar (a breath): an open
  // hat just before it would ring on through the silence, as the pedal that
  // closes it never comes, so it plays closed.
  function drums(time, bar, s, { kicks = "four", claps = true, hats = 1, open = true, rim = false, bell = false, tune = 0, fill = false, level = 1, stop = Infinity } = {}) {
    const filling = fill && s >= 8;
    const k = kicks ? velocityAt(KICK[kicks], s) : 0;
    if (k) kick(time, k * level);
    const c = velocityAt(filling ? FILL.clap : CLAP, s);
    if (claps && c) clap(time, c * level);
    const h = velocityAt(open ? HATS.open : HATS.closed, s);
    if (hats > 0 && h) hatKit.play("hat", time + late(2, bar, s, 12), hats * level * h * (0.6 + 0.15 * hash(bar, s, 13)));
    if (open && velocityAt(OPEN_HATS, s)) openKit.play(s + 2 >= stop ? "hatPedal" : "hatOpen", time + late(2, bar, s, 14), level * (0.55 + 0.15 * hash(bar, s, 15)));
    const p = velocityAt(PEDAL, s);
    if (open && p) openKit.play("hatPedal", time + late(2, bar, s, 16), level * p * 0.6);
    const r = velocityAt(RIM[bar % 2], s);
    if (rim && r) rimKit.play("rim", time + late(3, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const b = BELL_RATES[symbolAt(BELL[bar % 2], s)];
    if (bell && b && !filling) bellKit.play("handBell", time + late(3, bar, s, 21), level * (0.6 + 0.2 * hash(bar, s, 22)), { rate: b, take: 0 });
    // `tune` is how loud the toms' tune is (over the basses it has to stay low: they share a register)
    if (filling) tomHit(symbolAt(FILL.toms, s), time, level * (0.4 + 0.02 * s) * Math.max(1, tune));
    else if (tune) tomHit(symbolAt(TOMS[bar % 2], s), time, level * 0.7 * tune);
  }

  // ── The basses: a sine sub and the silver box ───────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(subBus);
  const SUB_VOICE = [{ synth: sub, pitch: (m) => foldInto(m, 28) }];

  // The box: a saw or a square (one of each, sharing everything after them)
  // → the resonant lowpass each note opens → a little drive → a darkening
  // lowpass → a highpass that leaves the bottom to the sub → its level.
  // The drive evens out what goes into it, so the level is set after it.
  // The filters after the drive are flat ones, with no bump at their corner
  // to ring on the driven wave. (A lowpass or highpass Q is in dB, and flat
  // is -3; Tone.Filter refuses a negative Q, so these are plain biquads.)
  const flat = (type, frequency, stages) => Array.from({ length: stages }, () => add(new Tone.BiquadFilter({ type, frequency, Q: -3.01 })));
  const acidFilter = add(new Tone.Filter({ type: "lowpass", frequency: 300, rolloff: -24, Q: 4 }));
  const acidOut = add(new Tone.Volume(VOLUME.acid).connect(acidBus));
  acidFilter.chain(
    add(new Tone.Distortion({ distortion: 0.25, oversample: "4x" })),
    ...flat("lowpass", 2400, 4),
    ...flat("highpass", BASS_SPLIT, 2),
    acidOut,
  );
  const acidEcho = toEcho(0.1);
  acidOut.connect(acidEcho);
  // The box's amplifier: on at once, sagging while a note is held, off quickly
  const voice = (type, volume) =>
    add(new Tone.Synth({ oscillator: { type }, envelope: { attack: 0.006, decay: 0.9, sustain: 0.35, release: 0.03 }, volume }).connect(acidFilter));
  const ACID = { sawtooth: [{ synth: voice("sawtooth", -4), pitch: (m) => m + 12 }], square: [{ synth: voice("square", -7), pitch: (m) => m + 12 }] };

  // The step of a pattern that starts on this 16th. `base` is where the
  // cutoff knob is, `envelope` how far a note opens the filter above it.
  function acidNote(time, line, index, { base, envelope, wave = "sawtooth", velocity = 1 }) {
    const event = bassAt(line, index);
    if (!event) return;
    const accent = event.shape === "a";
    // A step sounds for two thirds of its length; a slide ties it to the next
    playBass(ACID[wave], event, time, step, { velocity: velocity * (accent ? 1 : 0.7), gap: 0.32 * step, glide: 0.06 });
    // Never past 1.45 kHz: a loud resonance sweeping higher sounds like clicks
    const peak = Math.min(base * envelope * (accent ? 1.5 : 1), accent ? 1450 : 1300);
    const param = acidFilter.frequency;
    // It opens over a few milliseconds (at once, it clicks) and falls back to the knob
    param.cancelAndHoldAtTime(time);
    param.setTargetAtTime(peak, time, accent ? 0.007 : 0.005);
    param.setTargetAtTime(base, time + 0.014, accent ? 0.06 : 0.1);
  }
  // The sub's note under it
  function subNote(time, line, index, velocity = 1) {
    const event = bassAt(line, index);
    if (event) playBass(SUB_VOICE, event, time, step, { velocity, gap: 0.02 });
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, knobs }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and knobs is where the box's cutoff and envelope knobs are just now.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Power On: the kick muffled, hats, then the rim; the first pattern behind a closed filter from 8
  function intro({ time, bar, step: s, section, knobs }) {
    const sb = section.bar;
    drums(time, bar, s, { claps: false, hats: sb >= 2 ? 0.8 : 0, open: false, rim: sb >= 4, bell: sb >= 12, fill: sb === 15, level: 0.85 });
    if (sb >= 8) acidNote(time, RIFFS.A, (sb % 8) * 16 + s, { ...knobs, velocity: 0.85 });
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Cutoff: pattern one goes round while the knob turns up; claps and toms
  // roll, and for the last two bars the kick stops, then a breath
  function build({ time, bar, step: s, section, progress, knobs }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    // (a note that would hold on into the breath is left out)
    const note = bassAt(RIFFS.A, (sb % 4) * 16 + s);
    if (!(last && note && s + note.length > 12)) acidNote(time, RIFFS.A, (sb % 4) * 16 + s, { ...knobs, velocity: 0.85 + 0.15 * progress });
    if (sb < 6) subNote(time, SUBS.A, (sb % 4) * 16 + s);
    drums(time, bar, s, { kicks: sb < 6 && "four", claps: sb < 4, hats: 0.8 + 0.2 * progress, rim: sb < 6, level: 0.9, stop: last ? 12 : Infinity });
    // The clap: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) clap(time, 0.35 + 0.55 * progress);
    // The toms climb under it for the last two bars
    if (sb >= 6 && s % 2 === 0) tomHit(["l", "l", "m", "m", "h", "h", "H", "H"][(sb - 6) * 4 + Math.floor(s / 4)], time, 0.55 + 0.3 * progress);
  }

  // Pattern One, Resonance, Accent and Slide, Env Mod (see info.sections)
  function drop({ time, bar, step: s, section, knobs }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const phrase = Math.floor(sb / 8);
    const riff = section.riffs[phrase % section.riffs.length];
    const nextType = info.sections[section.index + 1]?.type;
    // Into Line Out the band stops half a bar early and leaves the box on its own
    const leavingBar = isLastBar(section) && nextType === "alone";

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.75 : 0.5);
    acidNote(time, RIFFS[riff], index, { ...knobs, wave: section.wave });
    if (leavingBar && s >= 8) {
      if (s === 8) sub.triggerRelease(time);
      return;
    }
    drums(time, bar, s, {
      kicks: section.skip && pb % 2 === 1 ? "skip" : "four",
      claps: sb >= section.claps,
      rim: true,
      bell: section.bell && (phrase > 0 || sb >= 4),
      tune: section.toms && phrase % 2 === 1 ? 1 : 0,
      fill: pb === 7,
      level: section.quiet ? 0.92 : 1,
      stop: leavingBar ? 8 : Infinity,
    });
    subNote(time, SUBS[riff], index);
  }

  // Rhythm Track: the drum machine alone. The toms play their tune from the
  // start; the bell joins at 2 and the claps double up at the end
  function rhythm({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.5);
    drums(time, bar, s, { kicks: sb % 2 === 1 ? "skip" : "four", rim: true, bell: sb >= 2, tune: 1.4, fill: sb === 3 || sb === 7 });
  }

  // Line Out: the box alone, the cutoff closing all the way and opening
  // again; hats and rim find it at 8, the kick on the ones at 12, then a breath
  function alone({ time, bar, step: s, section, progress, knobs }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.55);
    if (last && s >= 12) return;
    acidNote(time, RIFFS.C, (sb % 8) * 16 + s, { ...knobs, wave: section.wave });
    if (sb >= 8) {
      drums(time, bar, s, { kicks: sb >= 12 && s === 0 && "four", claps: false, hats: 0.75, open: false, rim: true, level: 0.85, stop: last ? 12 : Infinity });
      // The claps come back for the last two bars, in eighths, then sixteenths
      const every = sb < 14 ? 0 : sb < 15 ? 2 : 1;
      if (every && s % every === 0) clap(time, 0.3 + 0.5 * progress);
    }
  }

  // Power Off: pattern one as the filter closes and the kit thins out, then one last hit
  function outro({ time, bar, step: s, section, knobs }) {
    const sb = section.bar;
    if (sb >= 10) {
      if (sb > 10 || s !== 0) return;
      // The last hit: kick, crash, the tom on C and the sub on C, left to ring
      crash(time, 0.55);
      kick(time, 0.9);
      tomHit("m", time, 0.8);
      playBass(SUB_VOICE, { midi: 36, length: 20, slides: [] }, time, step, { velocity: 0.75, gap: 0.05 });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    const level = 1 - Math.max(0, sb - 6) * 0.05;
    // The pattern stops a beat before the last hit
    if (sb < 9 || s < 12) acidNote(time, RIFFS.A, (sb % 8) * 16 + s, { ...knobs, velocity: 0.95 });
    // (the open hats' last bar ends on the pedal: nothing after it would close one)
    drums(time, bar, s, { claps: sb < 8, open: sb < 6, rim: sb < 8, bell: sb < 4, fill: sb === 7 || sb === 9, level, stop: sb === 5 ? 16 : Infinity });
    if (sb < 6) subNote(time, SUBS.A, (sb % 8) * 16 + s);
  }

  const PLAY = { intro, build, drop, rhythm, alone, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [ACID_RESONANCE, acidFilter.Q],
    [ACID_ECHO, acidEcho.gain],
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
      const knobs = { base: ACID_CUTOFF(position), envelope: ACID_ENVELOPE(position) };
      if (first) acidFilter.frequency.setValueAtTime(knobs.base, time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, knobs });
    }),
  );

  return dispose;
}
