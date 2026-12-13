// ─────────────────────────────────────────────────────────────
//  Long Exposure: rollers drum & bass in F minor, 174 bpm.
//
//  A night photograph with the shutter left open: everything that moves
//  turns into a line of light. One long reese line rolls under tight
//  two-step breaks for most of the song, changing a little at a time,
//  and a vibraphone figure trails echoes over it like headlights. About
//  four and a half minutes (bar numbers count from 0, like info.sections
//  and the automation lanes; the player shows +1):
//
//    0   Dusk           strings and the vibraphone; the breaks creep in under a lowpass
//    32  Shutter        the build: snare rolls on the dominant, a riser, a breath
//    40  Long Exposure  the drop: the rolling reese, the full breaks, then the vibraphone
//    72  Light Trails   the switch: a busier line, ride and shaker, the vibraphone answers
//    88  Darkroom       no drums: strings, felt piano and a slower vibraphone tune
//    112 Shutter Again  the build again
//    120 Night Bus      a new line that slides up a third and back
//    152 Afterglow      the first line again, wider open, everything playing
//    168 Fade           the bass leaves, then the drums, and the figure rings out
//
//  Harmony: Fm9 for four bars, D♭maj9 for two, B♭m9, then C7 pulling back
//  to F minor, eight bars a turn. Darkroom goes D♭ → E♭ → Cm → Fm, then
//  D♭ → E♭ → B♭m → C.
//
//  The drums are a recorded kit, with a short synth kick and a synth
//  snare body under the recorded kick and snare for weight. The strings,
//  vibraphone and felt piano are recordings. The sub and the reese are
//  synths, from src/lib/bass-music.js: a clean sine under a reese that is
//  cut below 110 Hz and darkened after its drive.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `bass` picks the line (see BASS), `ride` and
// `shaker` add those, and `vibes` names the vibraphone's line for each 16 bars
// (see VIBES; null rests).
export const info = {
  title: "Long Exposure",
  description:
    "Rollers drum & bass in F minor: one long reese line rolling under tight two-step breaks, and a vibraphone figure trailing echoes like headlights in a night photograph.",
  style: "Rollers drum & bass", // a short label for the song list
  bpm: 174,
  tags: ["night", "bass-heavy", "dance", "hypnotic", "opus-5-5"],
  length: 192, // bars: 192 × 240 / 174 ≈ 4:24
  sections: [
    { name: "Dusk", start: 0, type: "intro" },
    { name: "Shutter", start: 32, type: "build" },
    { name: "Long Exposure", start: 40, type: "drop", bass: "A", vibes: [null, "A"] },
    { name: "Light Trails", start: 72, type: "drop", bass: "B", ride: true, shaker: true, vibes: ["B"] },
    { name: "Darkroom", start: 88, type: "breakdown" },
    { name: "Shutter Again", start: 112, type: "build" },
    { name: "Night Bus", start: 120, type: "drop", bass: "C", shaker: true, vibes: [null, "A"] },
    { name: "Afterglow", start: 152, type: "drop", bass: "A", ride: true, shaker: true, vibes: ["B"] },
    { name: "Fade", start: 168, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -12, snare: -6, snareBody: -16, snap: -26, ghost: -8, hats: -21, ride: -22, shaker: -28, crash: -21, sub: -13, reese: 0, pad: -10, vibes: -11, piano: -12, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, F1 to E2); pad: the strings' voicing.
const CHORDS = {
  Fm: { root: 29, pad: [53, 56, 60, 63, 67] }, // F A♭ C E♭ G: Fm9
  Db: { root: 37, pad: [49, 53, 56, 60, 63] }, // D♭ F A♭ C E♭: D♭maj9
  Bbm: { root: 34, pad: [46, 53, 56, 60, 61] }, // B♭ F A♭ C D♭: B♭m9
  C: { root: 36, pad: [48, 55, 58, 64] }, // C G B♭ E: C7, which leans back to F minor
  Eb: { root: 39, pad: [51, 55, 58, 60, 65] }, // E♭ G B♭ C F: E♭6/9
  Cm: { root: 36, pad: [48, 51, 55, 58, 63] }, // C E♭ G B♭ E♭: Cm7
};
// One chord per bar
const PROGRESSION = {
  intro: ["Fm", "Fm", "Fm", "Fm", "Db", "Db", "Bbm", "C"],
  build: ["Db", "Db", "Eb", "Eb", "Bbm", "Bbm", "C", "C"],
  drop: ["Fm", "Fm", "Fm", "Fm", "Db", "Db", "Bbm", "C"],
  breakdown: [
    "Db", "Db", "Eb", "Eb", "Cm", "Cm", "Fm", "Fm", "Db", "Db", "Eb", "Eb", "Bbm", "Bbm", "C", "C",
    "Db", "Db", "Eb", "Eb", "Bbm", "Bbm", "C", "C",
  ],
  outro: ["Fm", "Fm", "Fm", "Fm", "Db", "Db", "Bbm", "C", "Fm", "Fm", "Fm", "Fm", "Db", "Db", "Bbm", "C", "Fm"],
};
const chordNameAt = (section, sb = section.bar) => {
  const list = PROGRESSION[section.type];
  return list[Math.min(sb, list.length - 1) % list.length] ?? list.at(-1);
};
const chordAt = (section, sb) => CHORDS[chordNameAt(section, sb)];

// ── Bass ─────────────────────────────────────────────────────
// Eight bars a line (one turn of the chords), one note per 16th: "-" holds,
// "." rests, ">Ab1" slides the sounding note there. Written in the sub's
// octave; the reese plays it an octave up, and the sub folds it into F1–E2.
// The kick lands on the first 16th and the eleventh, and so does the line.
const BASS = {
  // A: a long F, struck again with the second kick, and a pickup into the next bar
  A: `
  F1 -  -  -  -  -  -  -  -  -  F1 -  -  .  C2 -
  F1 -  -  -  -  -  Ab1 - -  -  F1 -  -  .  Eb2 >F2
  F1 -  -  -  -  -  -  -  -  -  F1 -  -  .  C2 -
  F1 -  -  -  -  -  Ab1 - -  -  Bb1 - -  .  C2 -
  Db2 -  -  -  -  -  -  -  -  -  Db2 - -  .  Ab1 -
  Db2 -  -  -  -  -  F1 -  -  -  Db2 - -  .  C2 -
  Bb1 -  -  -  -  -  -  -  -  -  Bb1 - -  .  Db2 -
  C2 -  -  -  -  -  -  -  .  .  C2 -  Bb1 - G1 -`,
  // B: the switch. The F rolls in 16ths around the kicks and leaps an octave.
  B: `
  F1 -  -  -  -  -  F2 -  .  .  F1 -  -  -  F1 -
  F1 -  -  .  F1 -  Ab1 - -  -  F1 -  C2 -  Eb2 -
  F1 -  -  -  -  -  F2 -  .  .  F1 -  -  -  F1 -
  F1 -  -  .  F1 -  Ab1 - -  -  Bb1 - B1 -  C2 -
  Db2 -  -  -  -  -  Db2 - .  .  Db2 - -  -  Ab1 -
  Db2 -  -  .  Db2 - F2 -  -  -  Eb2 - Db2 - C2 -
  Bb1 -  -  -  -  -  Bb1 - .  .  Bb1 - -  -  Db2 -
  C2 -  -  -  -  -  E2 -  -  -  G1 -  -  -  Bb1 -`,
  // C: Night Bus. Long notes that slide up a third and settle back.
  C: `
  F1 -  -  -  -  -  -  -  -  -  -  -  F2 -  F1 -
  -  -  -  -  >Ab1 - - -  -  -  F1 -  -  -  C2 -
  F1 -  -  -  -  -  -  -  -  -  -  -  F2 -  F1 -
  -  -  -  -  >Ab1 - - -  Bb1 - -  -  >C2 - -  -
  Db2 -  -  -  -  -  -  -  -  -  -  -  Db2 - Ab1 -
  -  -  -  -  >F1 -  -  -  -  -  Db2 - -  -  C2 -
  Bb1 -  -  -  -  -  -  -  -  -  -  -  Bb1 - Db2 -
  C2 -  -  -  -  -  -  -  E2 -  -  -  G1 -  Bb1 -`,
};

// ── The vibraphone ───────────────────────────────────────────
// A: the figure. A♭, C, E♭ a dotted eighth apart, up to the G and down,
// over the drop's eight bars.
const VIBES_A = `
  Ab4 - -  C5 -  -  Eb5 - -  -  -  -  G5 -  -  -
  F5 -  -  -  -  -  -  -  Eb5 - -  -  C5 -  -  -
  Ab4 - -  C5 -  -  Eb5 - -  -  -  -  G5 -  -  -
  Ab5 - -  -  -  -  G5 -  -  -  F5 -  -  -  Eb5 -
  F5 -  -  -  -  -  -  -  C5 -  -  -  Ab4 - -  -
  Eb5 - -  -  -  -  -  -  .  .  .  .  .  .  .  .
  Db5 - -  -  -  -  C5 -  -  -  Bb4 - -  -  Ab4 -
  G4 -  -  -  -  -  Bb4 - -  -  C5 -  -  -  E5 -`;
// B: the answer. High and sparse, on the second half of each bar, so the
// echoes fill the first.
const VIBES_B = `
  .  .  .  .  .  .  .  .  C6 -  -  Bb5 - -  G5 -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  C6 -  -  Bb5 - -  Ab5 -
  -  -  -  -  G5 -  -  -  F5 -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  Ab5 - -  F5 -  -  C5 -
  -  -  -  -  -  -  -  -  Eb5 - -  -  .  .  .  .
  .  .  .  .  .  .  .  .  F5 -  -  Db5 - -  Bb4 -
  -  -  -  -  C5 -  -  -  E5 -  -  -  G5 -  -  -`;
const VIBES = { A: VIBES_A, B: VIBES_B };
// Darkroom: a slower tune over its sixteen bars, the figure coming back in the middle
const VIBES_DARKROOM = `
  F5 -  -  -  -  -  -  -  Eb5 - -  -  C5 -  -  -
  Ab4 - -  -  -  -  -  -  -  -  -  -  .  .  .  .
  G5 -  -  -  -  -  -  -  F5 -  -  -  Eb5 - -  -
  Bb4 - -  -  -  -  -  -  -  -  -  -  .  .  .  .
  G5 -  -  -  -  -  Eb5 - -  -  -  -  C5 -  -  -
  Bb4 - -  -  -  -  -  -  G4 -  -  -  -  -  -  -
  Ab4 - -  C5 -  -  Eb5 - -  -  -  -  G5 -  -  -
  F5 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  F5 -  -  -  -  -  -  -  Eb5 - -  -  C5 -  -  -
  Ab5 - -  -  -  -  -  -  -  -  -  -  .  .  .  .
  G5 -  -  -  -  -  -  -  Bb5 - -  -  G5 -  -  -
  Eb5 - -  -  -  -  -  -  -  -  -  -  .  .  .  .
  F5 -  -  -  -  -  Db5 - -  -  -  -  Bb4 - -  -
  C5 -  -  -  -  -  -  -  Db5 - -  -  F5 -  -  -
  E5 -  -  -  -  -  -  -  G5 -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .`;
// The end: the figure once more, left to ring
const VIBES_LAST = `
  Ab4 - -  C5 -  -  Eb5 - -  -  -  -  G5 -  -  -
  F5 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  Ab4 - -  C5 -  -  Eb5 - -  -  -  -  G5 -  -  -
  F5 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two-step: the kick on the
// first 16th and the eleventh, the snare on two and four.
const KICK = ["X... .... ..x. ....", "X... .... ..x. ....", "X... .... ..x. ....", "X... ..x. ..x. ...."];
const SNARE = ".... X... .... X...";
// The recorded ghost notes are what make the beat roll
const GHOSTS = [".... ...o .o.. ..o.", "..g. ...o .o.. o..o", ".... ...o .og. ..o.", "..g. ...o .o.. .oo."];
const HATS = ["x.o. x.og x.o. x.o.", "x.o. x.o. x.og x.oo"];
const RIDE = "x... x... x... x...";
const SHAKER = "xgog xgog xgog xgox";
// The last bar of every eight: the snare rolls into the next phrase
const FILL = { kick: "X... .... x... ....", snare: ".... X... .o.x oxxX" };
// Half-time, for the end of Darkroom
const HALF = { kick: "X... .... .... ..x.", snare: ".... .... X... ...." };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The drums come in muffled and open up, the way a DJ brings a record in
const DRUM_CUTOFF = automation(
  [
    [0, 600], [16, 700], [28, 1800], [31.75, 5000], [32, 18000], [104, 18000], [104, 900], [111.75, 4000],
    [112, 18000], [184, 18000],
  ],
  { exponential: true },
);
// The reese's lowpass: it opens through each build, sits a little wider in
// the switch-ups, and closes as the song ends. The conductor also swings it
// up and down every two bars by REESE_SWING octaves.
const REESE_CUTOFF = automation(
  [
    [32, 220], [39.5, 1000], [40, 560], [72, 560], [72, 720], [88, 720], [104, 260], [111.5, 400], [112, 220],
    [119.5, 1000], [120, 600], [152, 600], [152, 800], [168, 800], [176, 380],
  ],
  { exponential: true },
);
const REESE_SWING = automation([[0, 0.3], [72, 0.3], [72, 0.45], [88, 0.45], [88, 0.3], [152, 0.3], [152, 0.42], [168, 0.42], [176, 0.2]]);
// The strings: up front without drums, tucked under them in the drops, and
// all but gone for the breath on the last beat of each build
const PAD_LEVEL = automation([
  [0, 0.6], [4, 1], [32, 1], [32, 0.6], [39.6875, 0.85], [39.75, 0.12], [40, 0.4], [88, 0.4], [88, 1.2], [104, 1],
  [112, 0.6], [119.6875, 0.85], [119.75, 0.12], [120, 0.4], [168, 0.4], [176, 0.55], [184, 0.8],
]);
const PAD_CUTOFF = automation(
  [
    [0, 900], [24, 1800], [32, 1800], [39.75, 3200], [40, 2200], [88, 2200], [88, 1500], [104, 2400],
    [111.75, 3200], [112, 1800], [119.75, 3200], [120, 2200], [184, 2200], [192, 1200],
  ],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 260], [40, 20], [117, 20], [119.75, 260], [120, 20]],
  { exponential: true },
);
// The last chord fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [187, 1], [192, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "strings", "vibraphone", "piano"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ──┐
  //   sub, reese ─→ bassBus (ducks under kick and snare) ──┤
  //   strings, vibraphone, piano ─→ musicBus (a little) ───┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo, riser ───────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One room and one echo, fed by send gains. The room is a convolution
  // reverb (src/lib/room.js), the same room every time, ready at once.
  const roomIn = add(new Tone.Filter(250, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(2.6, { bright: 6000, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(350, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.38, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to F1, the key's root
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("F1", 0.18, time, velocity);
    duckBass(time, 0.3, 0.13);
    duckMusic(time, 0.7, 0.2);
  }

  // Snare: the recorded snare, a pitched body under it and a short crack of
  // noise over it, kept below 6 kHz
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.14));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.015,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
      volume: VOLUME.snareBody,
    }).connect(snareTone),
  );
  const snap = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.03 },
      volume: VOLUME.snap,
    }),
  );
  snap.chain(add(new Tone.Filter(1500, "highpass")), snareTone);
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity);
    snareBody.triggerAttackRelease("Ab3", 0.1, time, velocity);
    snap.triggerAttackRelease(0.08, time, velocity);
    duckBass(time, 0.6, 0.09);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit, like a drummer; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.05));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(kitTone));
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Panner(0.18)), kitTone);
  const rideKit = add(kit("drums", { volume: VOLUME.ride }));
  rideKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Panner(-0.22)), kitTone);
  const shakerKit = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shakerKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 6500 })), add(new Tone.Panner(0.35)), kitTone);
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // The two-step beat. `level` scales everything; options switch parts on and off.
  function drums(time, bar, s, { kicks = true, snares = true, ghosts = true, hats = 1, ride = false, shaker = false, fill = false, half = false, level = 1 } = {}) {
    const kickGrid = half ? HALF.kick : fill && s >= 8 ? FILL.kick : KICK[bar % 4];
    const snareGrid = half ? HALF.snare : fill && s >= 8 ? FILL.snare : SNARE;
    const k = velocityAt(kickGrid, s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(snareGrid, s);
    if (snares && sn) {
      // The roll's ghost notes are the recorded ghost, not the full snare
      if (sn < 0.5) ghostKit.play("ghost", time + late(5, bar, s, 11), sn * level * 1.3);
      else snare(time, sn * level);
    }
    if (ghosts && !(fill && s >= 8)) {
      const g = velocityAt(GHOSTS[bar % 4], s);
      if (g) ghostKit.play("ghost", time + late(6, bar, s, 12), g * level * (0.85 + 0.3 * hash(bar, s, 13)));
    }
    const h = velocityAt(HATS[bar % 2], s);
    if (hats > 0 && h) {
      const open = bar % 4 === 3 && s === 14 && !fill;
      hatKit.play(open ? "hatOpen" : "hat", time + late(4, bar, s, 14), hats * level * h * (0.75 + 0.25 * hash(bar, s, 15)));
    }
    if (ride && velocityAt(RIDE, s)) rideKit.play("ride", time + late(5, bar, s, 16), level * (0.5 + 0.15 * hash(bar, s, 17)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 18), level * sh * (0.7 + 0.3 * hash(bar, s, 19)));
  }

  // ── Bass: a sine sub under a reese ──────────────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  const reese = add(reeseBass({ volume: VOLUME.reese, cutoff: 560, q: 0.9, drive: 0.22, top: 2200, spread: 22 }));
  reese.out.connect(bassBus);
  const BASS_VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 29) },
    { synth: reese, pitch: (m) => m + 12 },
  ];
  // The note of a line that starts on this 16th (index counts 16ths from the line's start)
  function bassline(time, name, index, velocity = 1) {
    const event = bassAt(BASS[name], index);
    if (event) playBass(BASS_VOICES, event, time, step, { velocity });
  }
  // A long note on a chord's root: the sub alone, or with the reese
  function bassHold(time, chord, bars, velocity, withReese = false) {
    const event = { midi: chord.root, length: bars * 16, slides: [] };
    playBass(withReese ? BASS_VOICES : BASS_VOICES.slice(0, 1), event, time, step, { velocity, gap: 0.05 });
  }

  // ── Strings ─────────────────────────────────────────────────
  // Bowed chords, slow to speak and slow to let go, through a lowpass that
  // opens with the builds. Cut below 180 Hz: the bass has that.
  const padTone = add(new Tone.Filter({ type: "lowpass", frequency: 1800, rolloff: -12 }));
  const padLevel = add(new Tone.Gain(1));
  const pad = add(sampler("strings", { attack: 0.5, release: 1.6, volume: VOLUME.pad }));
  pad.chain(add(new Tone.Filter(180, "highpass")), padTone, padLevel, musicBus);
  padLevel.connect(toRoom(0.35));
  function padChord(time, chord, bars, velocity = 0.6) {
    pad.triggerAttackRelease(chord.pad.map(hz), steps(bars * 16) - 0.1, time, velocity);
  }
  // How many bars the chord on this bar lasts (so a held chord isn't struck again)
  function chordLength(section, sb) {
    const name = chordNameAt(section, sb);
    let n = 1;
    while (sb + n < section.bars && chordNameAt(section, sb + n) === name) n++;
    return n;
  }
  // Strikes the chord on the first bar it's heard (or the first bar of the section)
  function strings(time, section, s, velocity = 0.6) {
    if (s !== 0) return;
    const sb = section.bar;
    if (sb > 0 && chordNameAt(section, sb - 1) === chordNameAt(section, sb)) return;
    padChord(time, chordAt(section, sb), chordLength(section, sb), velocity);
  }

  // ── Vibraphone: the figure, with a dotted-eighth echo ───────
  const vibesTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(musicBus));
  vibesTone.connect(toEcho(0.32));
  vibesTone.connect(toRoom(0.25));
  const vibes = add(sampler("vibraphone", { release: 1.2, volume: VOLUME.vibes }).connect(vibesTone));
  // Plays the note of `line` that starts on this 16th, a little late and never twice as loud
  function vibe(line, index, time, velocity = 0.6) {
    const n = lineAt(line, index);
    if (!n) return;
    const v = velocity * (0.9 + 0.2 * hash(index, 5, 21));
    vibes.triggerAttackRelease(n.note, steps(n.length) + 0.3, time + late(8, index, 3, 22), v);
  }

  // ── Felt piano, for Darkroom ────────────────────────────────
  // The recorded grand, darkened until it's soft as felt
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 1700, rolloff: -12 }).connect(musicBus));
  pianoTone.connect(toRoom(0.4));
  const piano = add(sampler("piano", { release: 1.1, volume: VOLUME.piano }).connect(pianoTone));
  // The chord broken upward, once a bar: the root with the voicing's second
  // note an octave up, then its third and fourth notes, each left to ring
  function pianoBar(time, bar, s, chord, velocity = 0.45) {
    const [root, second, third, fourth] = chord.pad;
    const notes = { 0: [root, second + 12], 6: [third + 12], 10: [fourth + 12] }[s];
    if (!notes) return;
    const v = velocity * (s === 0 ? 1 : 0.8) * (0.9 + 0.2 * hash(bar, s, 31));
    piano.triggerAttackRelease(notes.map(hz), steps(16 - s), time + late(10, bar, s, 32), v);
  }

  // ── Riser: noise through a rising bandpass ──────────────────
  // It stops at 3.2 kHz, so it never hisses.
  const riserFilter = add(new Tone.Filter({ type: "bandpass", frequency: 300, Q: 1.2 }));
  const riserGain = add(new Tone.Gain(0).connect(out));
  riserGain.connect(toRoom(0.4));
  const riser = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.05, decay: 0.01, sustain: 1, release: 0.2 },
      volume: VOLUME.riser,
    }),
  );
  riser.chain(riserFilter, riserGain);

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Dusk: strings, then the figure; the breaks creep in under the lowpass
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt(section, sb % 8);
    strings(time, { ...section, bar: sb % 8, bars: 8, type: "intro" }, s, 0.55);
    // The figure alone at first, twice, far off; then the whole line
    if (sb < 8 && sb % 4 < 2) vibe(VIBES_A, (sb % 4) * 16 + s, time, 0.5);
    if (sb >= 8 && sb < 16) vibe(VIBES_A, (sb % 8) * 16 + s, time, 0.5);
    if (sb >= 24) vibe(VIBES_A, (sb % 8) * 16 + s, time, 0.55);
    // Ride and ghost notes, then the whole kit, all through the lowpass
    if (sb >= 8 && sb < 16) drums(time, bar, s, { kicks: false, snares: false, hats: 0, ride: true, level: 0.8 });
    if (sb >= 16) drums(time, bar, s, { snares: sb >= 20, level: sb >= 24 ? 0.95 : 0.85, fill: sb === 31 });
    // The sub hints at the roots before the build
    if (sb >= 24 && s === 0 && (sb % 8 === 0 || sb % 8 === 4 || sb % 8 >= 6)) {
      bassHold(time, chord, sb % 8 === 0 ? 4 : sb % 8 === 4 ? 2 : 1, 0.6);
    }
  }

  // Shutter: eight bars on the way to the dominant, the snare doubling up
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const chord = chordAt(section, sb);

    // The breath before the drop: the last beat is silent but for the swell
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.6);
      if (s >= 12) {
        if (s === 12) {
          riser.triggerRelease(time);
          riserOn = false;
        }
        return;
      }
    }
    if (!riserOn) {
      // From quiet, whatever the last build left the riser's level at
      riserGain.gain.setValueAtTime(0.06, time);
      riser.triggerAttack(time);
      riserOn = true;
    }
    riserGain.gain.rampTo(0.06 + 0.94 * progress ** 1.7, step, time);
    riserFilter.frequency.rampTo(280 * 2 ** (progress * 3.5), step, time);

    strings(time, section, s, 0.6);
    // (the last one lets go for the breath)
    if (s === 0 && sb % 2 === 0) bassHold(time, chord, sb === 6 ? 1.75 : 2, 0.55 + 0.3 * progress, true);

    // The beat for four bars; then the kick on the beat under the roll
    if (sb < 4) drums(time, bar, s, { ghosts: sb >= 2, level: 0.9 });
    else if (s % 4 === 0) kick(time, 0.75 + 0.15 * progress);
    // The snare: quarters, eighths, then sixteens, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, 0.35 + 0.5 * progress);
    if (sb >= 4 && s % 2 === 0) hatKit.play("hat", time + late(4, bar, s, 14), 0.4 + 0.3 * progress);
  }

  // Long Exposure, Light Trails, Night Bus and Afterglow (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn of the chords
    const index = hb * 16 + s;
    const nextType = info.sections[section.index + 1]?.type;
    // Into Darkroom the drums and bass stop half a bar early
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && hb === 0) crash(time, sb === 0 ? 0.75 : 0.5);
    if (!leaving) {
      drums(time, bar, s, { ride: section.ride, shaker: section.shaker, fill: hb === 7 });
      bassline(time, section.bass, index);
    } else if (s === 8) {
      // A note still sounding from the line lets go here too
      sub.triggerRelease(time);
      reese.triggerRelease(time);
      swellInto(time + steps(8), steps(8), 0.5);
    }

    strings(time, { ...section, bar: hb, bars: 8 }, s, 0.6);
    const line = section.vibes[Math.floor(sb / 16) % section.vibes.length];
    if (line) vibe(VIBES[line], index, time, 0.6);
  }

  // Darkroom: strings, felt piano and the slow tune; the half-time beat comes back under a lowpass
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt(section, sb);
    if (sb === 0 && s === 0) crash(time, 0.45);
    strings(time, section, s, 0.65);
    pianoBar(time, bar, s, chord, sb < 4 ? 0.38 : 0.45);
    if (sb < 16) vibe(VIBES_DARKROOM, sb * 16 + s, time, 0.55);
    // The sub comes back on the roots, then the reese with it
    if (sb >= 8 && s === 0 && chordNameAt(section, sb - 1) !== chordNameAt(section, sb)) {
      bassHold(time, chord, chordLength(section, sb), sb < 16 ? 0.6 : 0.7, sb >= 16);
    }
    if (sb >= 16) drums(time, bar, s, { half: true, hats: 0.7, ride: true, ghosts: sb >= 20, level: 0.85 });
  }

  // Fade: the line with the reese closing, then the drums alone, then the figure rings out
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt(section, sb);
    if (sb === 16) {
      if (s !== 0) return;
      // The last chord: everyone on F minor, left to ring
      crash(time, 0.55);
      kick(time, 0.8);
      padChord(time, CHORDS.Fm, 7, 0.6);
      bassHold(time, CHORDS.Fm, 4, 0.7);
      return;
    }
    if (sb > 16) {
      vibe(VIBES_LAST, (sb - 17) * 16 + s, time, 0.5);
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    drums(time, bar, s, { ride: sb < 8, shaker: sb < 4, ghosts: sb < 12, fill: sb % 8 === 7, level: 1 - Math.max(0, sb - 8) * 0.03 });
    if (sb < 8) bassline(time, "A", sb * 16 + s, 0.95);
    else if (s === 0 && (sb === 8 || chordNameAt(section, sb - 1) !== chordNameAt(section, sb))) {
      bassHold(time, chord, chordLength(section, sb), 0.55);
    }
    strings(time, { ...section, bar: sb % 8, bars: 8, type: "outro" }, s, 0.55);
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [PAD_LEVEL, padLevel.gain],
    [PAD_CUTOFF, padTone.frequency],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  // The reese's filter: its lane, swung up and down every two bars
  const reeseCutoff = (position) => REESE_CUTOFF(position) * 2 ** (REESE_SWING(position) * Math.sin((2 * Math.PI * position) / 2));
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
      if (first) reese.filter.frequency.setValueAtTime(reeseCutoff(position), time);
      else reese.filter.frequency.rampTo(reeseCutoff(position), step, time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
