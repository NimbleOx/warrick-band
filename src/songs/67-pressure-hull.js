// ─────────────────────────────────────────────────────────────
//  Pressure Hull: halftime drum & bass in C minor, 170 bpm.
//
//  A submarine going down past where the light stops. The drums walk at
//  half speed, the kick on one and the snare on three, so the song moves
//  at 85 while the hats, rims and shaker tick at the full 170 like gauges
//  racing. Below them a sine sub slides between long notes and a reese
//  opens and closes slowly, the hull taking the strain. Spiccato strings
//  saw at an ostinato, trombones swell up from underneath and timpani
//  mark the chords. Once, at crush depth, the drums snap into full-speed
//  drum & bass for four bars, then fall back to half time. About four
//  minutes (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   Surface        spiccato strings, timpani and trombones far off; hats, rims and shaker, then the sub
//    16  Descent        the build: the half-time beat opens, the snare doubles, a timpani roll, a breath
//    24  Pressure       the drop: the sub and the groaning reese; then rims and shaker, trombones, timpani
//    56  Ballast        the switch: a heavier, wobbling line over a contrabass ostinato and congas
//    72  Silt           no drums: brass over bowed contrabass, the horns' slow tune, the beat back muffled
//    96  Descent Again  the build again
//    104 Crush Depth    a sliding line; four bars of full-speed drum & bass, then half time and the horns' call
//    136 Undertow       everything, and two more bars at full speed
//    160 Resurface      the reese closes, the drums thin out, one last C minor chord
//
//  Harmony: Cm for four bars, A♭ for two, D♭, then G pulling back to C
//  minor, eight bars a turn. From D♭ to G is a tritone: that is where the
//  menace comes from. Descent goes A♭ → Fm → D♭ → G, two bars each; Silt
//  goes Fm → D♭ → A♭ → G, then Fm → D♭ → E♭ → G, then the turn.
//
//  Recorded: the kit, the shaker and congas, the spiccato strings, the
//  contrabass, trombones, horns and timpani. A short synth kick and snare
//  body sit under the recorded kick and snare. The sub and the reese are
//  synths from src/lib/bass-music.js: a clean sine under a reese that is
//  cut below 110 Hz and darkened after its drive, and whose filter each
//  note moves slowly (see the shapes above BASS).
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function. `turns` says what plays in each eight bars:
// `bass` the line (see BASS), `ost` the ostinato ("spiccato" spiccato strings or
// "contrabass" contrabass), `perc` the rims and shaker, `congas`, `bones` the
// trombones' swells, `horns` the horns' call. `fast` is the bars (from, to,
// counted in the section) where the drums run at full speed: they must sit in
// the second half of a turn, where the full-speed line (BASS.D) fits the chords.
export const info = {
  title: "Pressure Hull",
  description:
    "Halftime drum & bass in C minor: the kick on one and the snare on three under racing hats and rims, a sliding sub and a slow, groaning reese, spiccato strings, trombone swells and timpani, and four bars where the drums break into full speed.",
  style: "Halftime drum & bass", // a short label for the song list
  bpm: 170,
  tags: ["dark", "bass-heavy", "cinematic", "half-time", "opus-5-5"],
  length: 176, // bars: 176 × 240 / 170 ≈ 4:08
  sections: [
    { name: "Surface", start: 0, type: "intro" },
    { name: "Descent", start: 16, type: "build" },
    {
      name: "Pressure", start: 24, type: "drop",
      turns: [
        { bass: "A", ost: "spiccato" },
        { bass: "A", ost: "spiccato", perc: true },
        { bass: "A", ost: "spiccato", perc: true, bones: true },
        { bass: "A", ost: "spiccato", perc: true, bones: true, congas: true },
      ],
    },
    {
      name: "Ballast", start: 56, type: "drop",
      turns: [
        { bass: "B", ost: "contrabass", perc: true, congas: true },
        { bass: "B", ost: "contrabass", perc: true, congas: true, bones: true },
      ],
    },
    { name: "Silt", start: 72, type: "breakdown" },
    { name: "Descent Again", start: 96, type: "build" },
    {
      name: "Crush Depth", start: 104, type: "drop", fast: [12, 16],
      turns: [
        { bass: "C", ost: "spiccato", perc: true },
        { bass: "C", ost: "spiccato", perc: true, bones: true },
        { bass: "A", ost: "spiccato", perc: true, bones: true, horns: true },
        { bass: "C", ost: "contrabass", perc: true, congas: true, bones: true, horns: true },
      ],
    },
    {
      name: "Undertow", start: 136, type: "drop", fast: [14, 16],
      turns: [
        { bass: "A", ost: "spiccato", perc: true, bones: true, horns: true },
        { bass: "C", ost: "contrabass", perc: true, congas: true, bones: true },
        { bass: "A", ost: "spiccato", perc: true, congas: true, bones: true, horns: true },
      ],
    },
    { name: "Resurface", start: 160, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -12, snare: -5, snareBody: -15, snap: -26, ghost: -9, tom: -14, hats: -23, rim: -21, shaker: -28, conga: -18, crash: -22, timpani: -9, sub: -13.5, reese: -3, spiccato: -8, contrabass: -8, trombone: -8, horn: -9, hornPad: -12, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, F1 to E2); low: the trombones; high: the horns;
// arp: what the ostinatos pick from (root, third, fifth, a colour); timpani: its note.
const CHORDS = {
  Cm: { root: 36, low: [48, 55], high: [60, 63, 67], arp: [60, 63, 67, 70], timpani: 48 }, // C minor: C G | C E♭ G
  Ab: { root: 32, low: [44, 51], high: [60, 63, 68], arp: [56, 60, 63, 67], timpani: 44 }, // A♭: A♭ E♭ | C E♭ A♭
  Db: { root: 37, low: [49, 56], high: [61, 65, 68], arp: [61, 65, 68, 72], timpani: 49 }, // D♭: D♭ A♭ | D♭ F A♭
  G: { root: 31, low: [43, 50], high: [59, 62, 65], arp: [55, 59, 62, 65], timpani: 43 }, // G7: G D | B D F, leaning back to C minor
  Fm: { root: 29, low: [41, 48], high: [60, 65, 68], arp: [53, 56, 60, 63], timpani: 41 }, // F minor: F C | C F A♭
  Eb: { root: 39, low: [51, 58], high: [58, 63, 67], arp: [63, 67, 58, 62], timpani: 51 }, // E♭: E♭ B♭ | B♭ E♭ G
};
// One chord per bar. The intro and the drops play the turn round and round.
const TURN = ["Cm", "Cm", "Cm", "Cm", "Ab", "Ab", "Db", "G"];
const PROGRESSION = {
  intro: TURN,
  build: ["Ab", "Ab", "Fm", "Fm", "Db", "Db", "G", "G"],
  drop: TURN,
  breakdown: ["Fm", "Fm", "Db", "Db", "Ab", "Ab", "G", "G", "Fm", "Fm", "Db", "Db", "Eb", "Eb", "G", "G", ...TURN],
  outro: [...TURN, "Cm", "Cm", "Ab", "Db", "Cm", "Cm", "Cm", "Cm"],
};
const chordName = (type, i) => PROGRESSION[type][i % PROGRESSION[type].length];
const chordOf = (type, i) => CHORDS[chordName(type, i)];
// Whether a chord starts on this bar, and how many bars it lasts from there
const chordStarts = (type, i) => i % PROGRESSION[type].length === 0 || chordName(type, i - 1) !== chordName(type, i);
function chordBars(type, i) {
  const length = PROGRESSION[type].length;
  let n = 1;
  while ((i % length) + n < length && chordName(type, i + n) === chordName(type, i)) n++;
  return n;
}

// ── Bass ─────────────────────────────────────────────────────
// Eight bars a line (one turn), one note per 16th: "-" holds, "." rests,
// ">Eb2" slides the sounding note there. Written in the sub's octave; the
// reese plays it an octave up, and the sub folds it into F1–E2. Notes start
// with the kicks: the first 16th, and the 11th, 12th or 15th where the kick
// pattern has one. A note's shape (after the colon) is what the reese's
// filter does across it, all of them slow:
//   o  opens all the way through     c  starts open and closes
//   v  opens to the middle and closes again
//   w  wobbles in quarter notes      h  in half bars
//   (none) a pluck: opens at once and settles
const BASS = {
  // A: a long C that opens, rises to E♭ and sinks back; the same on A♭; a
  // wobble on D♭, and the G slides up through A♭ into the next C
  A: `
  C2:o -  -  -  -  -  -  -  -  -  -  -  -  -  >Eb2 -
  -  -  -  -  -  -  >D2 -  -  -  C2:c -  -  -  G1 -
  C2:v -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  Bb1 - -  G1 -
  Ab1:o - -  -  -  -  -  -  -  -  -  -  -  -  >C2 -
  -  -  -  -  -  -  >Bb1 - -  -  Ab1:c - -  -  Eb2 -
  Db2:w - -  -  -  -  -  -  -  -  Db2 - -  -  Ab1 -
  G1:v -  -  -  -  -  -  -  -  -  -  -  >Ab1 - >B1 -`,
  // B: Ballast. Heavier: wobbling notes that groan a semitone down and back.
  B: `
  C2:h -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >B1 -  -  -  >C2 -  -  -
  C2:w -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  Eb2:c - - G1 -
  Ab1:h - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >G1 -  -  -  >Ab1 - -  -
  Db2:w - -  -  -  -  -  -  -  -  -  -  -  -  >C2 -
  G1:h -  -  -  -  -  -  -  -  -  -  G1 -  -  B1 -`,
  // C: Crush Depth. Long notes that slide a fourth or a fifth away and back.
  C: `
  C2:o -  -  -  -  -  -  -  -  -  -  -  >G1 -  -  -
  -  -  -  -  >Bb1 - -  -  -  -  C2:c - -  -  .  .
  C2:o -  -  -  -  -  -  -  -  -  -  -  >Eb2 - -  -
  -  -  -  -  >D2 -  -  -  -  -  -  C2:c - -  G1 -
  Ab1:o - -  -  -  -  -  -  -  -  -  -  >Eb2 - -  -
  -  -  -  -  >C2 -  -  -  -  -  Ab1:c - -  -  .  .
  Db2:v - -  -  -  -  -  -  -  -  -  -  >F2 -  -  -
  G1:w -  -  -  -  -  -  -  -  -  -  G1 -  >Ab1 - >B1`,
  // D: the full-speed bars. Four bars over A♭ A♭ D♭ G (the second half of
  // a turn), rolling with the two-step kick on the 1st and 11th 16ths.
  D: `
  Ab1 -  -  -  -  -  -  -  .  .  Ab1 - -  -  Eb2 -
  Ab1 -  -  .  Ab1 - C2 -  -  -  Ab1 - Bb1 - C2 -
  Db2 -  -  -  -  -  -  -  .  .  Db2 - -  -  Ab1 -
  G1 -  -  -  -  -  B1 -  -  -  G1 -  >Ab1 - >B1 -`,
};

// ── The ostinatos ────────────────────────────────────────────
// One bar each, two bars taking turns; a digit picks a note of the chord's
// arp (0 root, 1 third, 2 fifth, 3 colour), "." rests. The spiccato strings
// gallop in 16ths; the contrabass bows the same notes three, three, four,
// three and three 16ths apart, across the beat.
const SPIC = ["0.00 2.0. 1.00 2.0.", "0.00 2.0. 1.11 3.2."];
const CBASS = ["0..0 ..2. ..1. .0..", "0..0 ..2. ..3. .2.."];

// ── The horns ────────────────────────────────────────────────
// The call, over the turn: C rising to E♭ and falling to D, then down to
// the D♭ and the G's B, which leads back to C
const HORN = `
  C4 -  -  -  -  -  -  -  -  -  -  -  Eb4 - -  -
  D4 -  -  -  -  -  -  -  -  -  .  .  .  .  .  .
  C4 -  -  -  -  -  -  -  -  -  -  -  G4 -  -  -
  F4 -  -  -  -  -  Eb4 - -  -  D4 -  -  -  .  .
  Eb4 - -  -  -  -  -  -  -  -  -  -  C4 -  -  -
  Bb3 - -  -  -  -  C4 -  -  -  -  -  -  -  .  .
  Db4 - -  -  -  -  -  -  F4 -  -  -  -  -  -  -
  D4 -  -  -  -  -  -  -  -  -  -  -  B3 -  -  -`;
// Silt's slow tune, over Fm, D♭, E♭ and G (bars 8 to 15 of Silt)
const HORN_SILT = `
  Ab4 - -  -  -  -  -  -  -  -  -  -  G4 -  -  -
  F4 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  F4 -  -  -  -  -  -  -  Ab4 - -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  G4 -  -  -  -  -  -  -  -  -  -  -  Bb4 - -  -
  Ab4 - -  -  -  -  -  -  G4 -  -  -  -  -  -  -
  G4 -  -  -  -  -  -  -  F4 -  -  -  D4 -  -  -
  B3 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Half time: the kick on the
// first 16th and the snare on the ninth (beat three), with the odd extra kick
// after the snare. The hats, rims and shaker run in 16ths above.
const KICK = ["X... .... .... ....", "X... .... ..x. ....", "X... .... .... ....", "X... .... ...x ..x."];
const SNARE = ".... .... X... ....";
const GHOSTS = [".... ...g .... ..o.", ".... .... .... .o.g", ".... ..g. .... ..o.", ".... ...g .... ...."];
const HATS = ["x.x. x.xo x.x. x.xo", "x.x. x.xo x.xo x.xx"];
const RIMS = ["...o ..x. ...o .x..", "..o. ...x .o.. x..o"];
const SHAKER = "xgog xgog xgog xgog";
const CONGA_HIGH = ["..o. .... ..x. ....", "..o. .x.. .... ..x."];
const CONGA_LOW = [".... ..x. .... x...", ".... .... ..x. x..."];
// The last bar of every eight: two ghost strokes and two toms into the next phrase
const FILL = { snare: ".... .... X... oo..", toms: ".... .... .... ..xx" };
// Full speed, for the twist: two-step, the snare on two and four, and a roll
// in the last of those bars back into half time
const FAST = { kick: "X... .... ..X. ....", snare: ".... X... .... X...", ghosts: ".... ...o .o.. ..o.", roll: ".... X... .oxo xoxX" };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The drums come in muffled and open up through each build
const DRUM_CUTOFF = automation(
  [[0, 800], [8, 900], [16, 1400], [23.75, 12000], [24, 18000], [88, 18000], [88, 900], [96, 1400], [103.75, 12000], [104, 18000]],
  { exponential: true },
);
// Where the reese's filter rests: each note's shape moves it around this.
// It opens through the builds, a little wider each drop, and closes at the end.
const REESE_BASE = automation(
  [
    [16, 240], [23.75, 600], [24, 380], [40, 380], [40, 430], [56, 430], [56, 360], [72, 360], [88, 260], [96, 240],
    [103.75, 600], [104, 420], [136, 420], [136, 470], [160, 470], [172, 220],
  ],
  { exponential: true },
);
// The strings' lowpass: far off at first
const STRINGS_CUTOFF = automation([[0, 1200], [14, 2200], [16, 2600], [168, 2600], [176, 1200]], { exponential: true });
// The orchestra (strings, brass, timpani), all but gone for the breath on the last beat of each build
const ORCH_LEVEL = automation([[0, 1], [23.6875, 1], [23.75, 0.05], [23.9375, 0.05], [24, 1], [103.6875, 1], [103.75, 0.05], [103.9375, 0.05], [104, 1]]);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation([[21, 20], [23.75, 240], [24, 20], [101, 20], [103.75, 240], [104, 20]], { exponential: true });
// The last chord fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [171, 1], [176, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () =>
  Promise.all(["drums", "hand-percussion", "strings-spiccato", "contrabass", "trombone", "horn", "timpani"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ──────────┐
  //   sub, reese ─→ bassBus (ducks under kick and snare) ──────────┤
  //   strings, brass ─→ orchBus (ducks a little) ─→ orchLevel ─────┼→ out ─→ mixHighpass ─→ speakers
  //   timpani ─→ orchLevel;  room, echo, riser ────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One room and one echo, fed by send gains. The room is a convolution
  // reverb (src/lib/room.js): long and dark, for the deep water.
  // (cut steeply below 250 Hz, so the room's stereo tail never reaches the low end)
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(2.8, { bright: 5000, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(400, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const orchLevel = add(new Tone.Gain(1).connect(out));
  orchLevel.connect(toRoom(0.3));
  const orchBus = add(new Tone.Gain(1).connect(orchLevel));
  const duckBass = ducker(bassBus.gain);
  const duckOrch = ducker(orchBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to G1
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.035,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.24, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("G1", 0.2, time, velocity);
    duckBass(time, 0.32, 0.16);
    duckOrch(time, 0.75, 0.22);
  }

  // Snare: the recorded snare, a pitched body under it and a short crack of
  // noise over it, kept below 6 kHz, with plenty of room: it lands once a bar
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.2));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.018,
      octaves: 1.6,
      envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.04 },
      volume: VOLUME.snareBody,
    }).connect(snareTone),
  );
  const snap = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.03 },
      volume: VOLUME.snap,
    }),
  );
  snap.chain(add(new Tone.Filter(1500, "highpass")), snareTone);
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity);
    snareBody.triggerAttackRelease("G3", 0.11, time, velocity);
    snap.triggerAttackRelease(0.08, time, velocity);
    duckBass(time, 0.6, 0.1);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit, like a drummer; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.06));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(kitTone));
  const tomKit = add(kit("drums", { volume: VOLUME.tom }).connect(kitTone));
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Panner(0.18)), kitTone);
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  const rimPan = add(new Tone.Panner(-0.25));
  rimKit.chain(add(new Tone.Filter(400, "highpass")), rimPan, kitTone);
  rimPan.connect(toEcho(0.12));
  const shakerKit = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shakerKit.chain(add(new Tone.Filter(700, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 6000 })), add(new Tone.Panner(0.35)), kitTone);
  const congaKit = add(kit("hand-percussion", { volume: VOLUME.conga }));
  congaKit.chain(add(new Tone.Filter(160, "highpass")), add(new Tone.Panner(-0.15)), kitTone);
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // The beat: half time, or full speed with `fast`. `level` scales everything;
  // options switch parts on and off.
  function drums(time, bar, s, { kicks = true, snares = true, ghosts = true, hats = 1, rims = false, shaker = false, congas = false, fill = false, fast = false, roll = false, level = 1 } = {}) {
    const kickGrid = fast ? FAST.kick : KICK[bar % 4];
    const snareGrid = fast ? (roll ? FAST.roll : FAST.snare) : fill ? FILL.snare : SNARE;
    const k = velocityAt(kickGrid, s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(snareGrid, s);
    if (snares && sn) {
      // A roll's soft strokes are the recorded ghost note, not the full snare
      if (sn < 0.5) ghostKit.play("ghost", time + late(5, bar, s, 11), sn * level * 1.3);
      else snare(time, sn * level);
    }
    if (ghosts && !roll && !(fill && s >= 12)) {
      const g = velocityAt(fast ? FAST.ghosts : GHOSTS[bar % 4], s);
      if (g) ghostKit.play("ghost", time + late(6, bar, s, 12), g * level * (0.85 + 0.3 * hash(bar, s, 13)));
    }
    if (fill && !fast) {
      const t = velocityAt(FILL.toms, s);
      if (t) tomKit.play(s === 14 ? "tom" : "tomLow", time + late(4, bar, s, 21), t * level);
    }
    const h = velocityAt(HATS[bar % 2], s);
    if (hats > 0 && h) {
      // An open hat at the end of every other bar; the next closed one chokes it
      const open = !fast && !fill && bar % 4 === 1 && s === 14;
      hatKit.play(open ? "hatOpen" : "hat", time + late(4, bar, s, 14), hats * level * h * (open ? 0.6 : 0.7 + 0.3 * hash(bar, s, 15)));
    }
    const r = velocityAt(RIMS[bar % 2], s);
    if (rims && r && !(fill && s >= 12)) rimKit.play("rim", time + late(5, bar, s, 16), level * r * (0.75 + 0.25 * hash(bar, s, 17)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 18), level * sh * (0.7 + 0.3 * hash(bar, s, 19)));
    if (congas && !fill) {
      const hi = velocityAt(CONGA_HIGH[bar % 2], s);
      const lo = velocityAt(CONGA_LOW[bar % 2], s);
      if (hi) congaKit.play("congaHigh", time + late(7, bar, s, 22), level * hi * (0.8 + 0.2 * hash(bar, s, 23)));
      if (lo) congaKit.play("congaLow", time + late(7, bar, s, 24), level * lo * (0.8 + 0.2 * hash(bar, s, 25)));
    }
  }

  // ── Bass: a sine sub under a reese ──────────────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // A little resonance in the reese's filter, so its slow moves sound like a voice
  const reese = add(reeseBass({ volume: VOLUME.reese, cutoff: 380, q: 2.2, drive: 0.24, top: 1900, spread: 20 }));
  reese.out.connect(bassBus);
  const BASS_VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 29) },
    { synth: reese, pitch: (m) => m + 12 },
  ];

  // What the reese's filter does across one note (see the shapes above BASS)
  function shapeReese(shape, time, length, base) {
    const param = reese.filter.frequency;
    const open = base * 3.2;
    const shut = base * 0.7;
    param.cancelAndHoldAtTime(time);
    if (shape === "o") {
      param.linearRampToValueAtTime(shut, time + 0.01);
      param.exponentialRampToValueAtTime(open, time + length);
    } else if (shape === "c") {
      param.linearRampToValueAtTime(open, time + 0.01);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "v") {
      param.linearRampToValueAtTime(shut, time + 0.01);
      param.exponentialRampToValueAtTime(open, time + length * 0.5);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "w" || shape === "h") {
      const period = (shape === "w" ? 4 : 8) * step;
      param.linearRampToValueAtTime(shut, time + 0.01);
      // Only wobbles with at least a quarter of a period left to close: an
      // "open" landing on the note's end would snap shut in no time
      for (let t = 0; t + period / 2 < length - period / 4; t += period) {
        param.exponentialRampToValueAtTime(open, time + t + period / 2);
        param.exponentialRampToValueAtTime(shut, time + Math.min(length, t + period));
      }
    } else {
      param.linearRampToValueAtTime(base * 2.4, time + 0.008);
      param.setTargetAtTime(base, time + 0.012, 0.06);
    }
  }
  // The note of a line that starts on this 16th (index counts 16ths from the line's start)
  function bassline(time, name, index, base, velocity = 1) {
    const event = bassAt(BASS[name], index);
    if (!event) return;
    playBass(BASS_VOICES, event, time, step, { velocity, glide: 0.12 });
    shapeReese(event.shape, time, event.length * step, base);
  }
  // A long note on a chord's root: the sub alone, or with the reese (and its shape)
  function bassHold(time, chord, bars, { velocity = 0.8, withReese = false, shape = "o", base = 300 } = {}) {
    const event = { midi: chord.root, length: bars * 16, slides: [] };
    playBass(withReese ? BASS_VOICES : BASS_VOICES.slice(0, 1), event, time, step, { velocity, gap: 0.05 });
    if (withReese) shapeReese(shape, time, event.length * step, base);
  }

  // ── Strings: spiccato and contrabass ────────────────────────
  // Short bowed notes through a lowpass that opens across the intro. Cut low
  // down: the bass has the bottom.
  const stringTone = add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 }).connect(orchBus));
  const spiccato = add(sampler("strings-spiccato", { volume: VOLUME.spiccato }));
  spiccato.chain(add(new Tone.Filter(200, "highpass")), stringTone);
  const contrabass = add(sampler("contrabass", { attack: 0.01, release: 0.18, volume: VOLUME.contrabass }));
  contrabass.chain(add(new Tone.Filter(85, "highpass")), stringTone);
  // One 16th of an ostinato (see SPIC and CBASS), on whatever chord is sounding
  function ostinato(time, bar, s, kind, chord, velocity = 0.6) {
    const symbol = symbolAt((kind === "spiccato" ? SPIC : CBASS)[bar % 2], s);
    if (!/\d/.test(symbol)) return;
    const midi = chord.arp[+symbol];
    const v = velocity * (s % 4 === 0 ? 1 : 0.8) * (0.88 + 0.24 * hash(bar, s, 51));
    if (kind === "spiccato") spiccato.triggerAttackRelease(hz(midi), steps(1.5), time + late(7, bar, s, 52), v);
    // The contrabass an octave down, folded into F2–E3
    else contrabass.triggerAttackRelease(hz(foldInto(midi - 12, 41)), steps(2.5), time + late(9, bar, s, 53), v);
  }
  // A long bowed note on the chord's root, an octave above the sub (Silt)
  const bowed = (time, chord, bars, velocity = 0.5) =>
    contrabass.triggerAttackRelease(hz(chord.root + 12), steps(bars * 16) - 0.1, time + late(10, chord.root, 3, 54), velocity);

  // ── Brass and timpani ───────────────────────────────────────
  const brassTone = add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 }).connect(orchBus));
  brassTone.connect(toEcho(0.05));
  // The trombones swell up from nothing: their attack is slow
  const trombone = add(sampler("trombone", { attack: 0.6, release: 0.7, volume: VOLUME.trombone }).connect(brassTone));
  const horn = add(sampler("horn", { attack: 0.1, release: 0.5, volume: VOLUME.horn }).connect(brassTone));
  const hornPad = add(sampler("horn", { attack: 0.7, release: 0.8, volume: VOLUME.hornPad }).connect(brassTone));
  const timpTone = add(new Tone.Filter(55, "highpass").connect(orchLevel));
  const timpani = add(sampler("timpani", { release: 1.2, volume: VOLUME.timpani }).connect(timpTone));
  // The trombones' chord, a sample long at most (the recordings last five seconds)
  function swell(time, chord, bars, velocity = 0.5) {
    trombone.triggerAttackRelease(chord.low.map(hz), Math.min(steps(bars * 16) - 0.1, 4.6), time + late(10, chord.root, bars, 61), velocity);
  }
  function hornChord(time, chord, bars, velocity = 0.45) {
    hornPad.triggerAttackRelease(chord.high.map(hz), Math.min(steps(bars * 16) - 0.1, 5.4), time + late(12, chord.root, bars, 62), velocity);
  }
  // Plays the note of a horn line that starts on this 16th
  function hornLine(time, line, index, velocity = 0.6) {
    const n = lineAt(line, index);
    if (!n) return;
    const m = Tone.Frequency(n.note).toMidi();
    horn.triggerAttackRelease(hz(m), steps(n.length) * 0.95, time + late(12, index, m, 63), velocity * (0.92 + 0.16 * hash(index, m, 64)));
  }
  const timpaniHit = (time, chord, velocity = 0.6) => timpani.triggerAttackRelease(hz(chord.timpani), 1.6, time, velocity);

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
  // Each gets { time, bar, step, section, progress, base }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it, and base is
  // where the reese's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Surface: the spiccato, timpani and trombones far off, then the hats,
  // rims and shaker with the sub on the roots, then the kick and the reese
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordOf("intro", sb);
    if (s === 0 && chordStarts("intro", sb)) {
      const bars = chordBars("intro", sb);
      timpaniHit(time, chord, sb === 0 ? 0.6 : 0.5);
      swell(time, chord, bars, sb < 8 ? 0.5 : 0.6);
      // The sub on the roots from bar 8, the reese breathing with it from bar 12
      if (sb >= 8) bassHold(time, chord, bars, { velocity: sb < 12 ? 0.45 : 0.6, withReese: sb >= 12, shape: "o", base: 260 });
    }
    ostinato(time, bar, s, "spiccato", chord, 0.55 + 0.15 * (sb / 16));
    if (sb >= 8) drums(time, bar, s, { kicks: sb >= 12, snares: false, ghosts: false, hats: 0.8, rims: true, shaker: true, level: 0.85 });
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Descent: the half-time beat opens up, the snare doubles, a timpani roll, a breath
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    const chord = chordOf("build", sb);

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

    // Each chord on the sub, the reese (opening) and the trombones; the last lets go for the breath
    if (s === 0 && sb % 2 === 0) {
      const bars = sb === 6 ? 1.75 : 2;
      bassHold(time, chord, bars, { velocity: 0.75 + 0.2 * progress, withReese: true, shape: "o", base });
      swell(time, chord, bars, 0.45 + 0.25 * progress);
    }
    if (sb < 6) ostinato(time, bar, s, "spiccato", chord, 0.55 + 0.2 * progress);
    // The last two bars: a timpani roll in 16ths, louder all the way
    if (sb >= 6) timpani.triggerAttackRelease(hz(chord.timpani), 0.15, time + late(4, bar, s, 71), 0.2 + 0.5 * progress ** 2);

    // The beat for four bars; then the snare doubles up: beats three and four,
    // then eighths, then sixteenths
    if (sb < 4) drums(time, bar, s, { ghosts: sb >= 2, rims: sb >= 2, shaker: true, level: 0.9 });
    else {
      if (s === 0 || (sb >= 6 && s === 8)) kick(time, 0.8 + 0.15 * progress);
      const every = sb < 6 ? 4 : sb < 7 ? 2 : 1;
      if (s % every === 0 && (sb >= 6 || s >= 8)) snare(time, 0.35 + 0.5 * progress);
      if (s % 2 === 0) hatKit.play("hat", time + late(4, bar, s, 14), 0.4 + 0.3 * progress);
    }
  }

  // Pressure, Ballast, Crush Depth and Undertow (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn of the chords
    const index = hb * 16 + s;
    const turn = section.turns[Math.floor(sb / 8) % section.turns.length];
    const chord = chordOf("drop", hb);
    const fast = section.fast && sb >= section.fast[0] && sb < section.fast[1];
    const nextType = info.sections[section.index + 1]?.type;
    // Into Silt the drums and bass stop half a bar early
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && (hb === 0 || sb === section.fast?.[0])) crash(time, sb === 0 ? 0.75 : 0.55);
    if (s === 0 && (hb === 0 || (turn.bones && chordStarts("drop", hb)))) timpaniHit(time, chord, hb === 0 ? 0.7 : 0.5);
    if (s === 0 && turn.bones && chordStarts("drop", hb)) swell(time, chord, chordBars("drop", hb), 0.5);

    if (!leaving) {
      drums(time, bar, s, {
        fast,
        roll: fast && sb === section.fast[1] - 1,
        fill: !fast && (hb === 7 || sb === section.fast?.[0] - 1),
        rims: turn.perc,
        shaker: turn.perc,
        congas: turn.congas,
      });
      if (fast) bassline(time, "D", (hb - 4) * 16 + s, base);
      else bassline(time, turn.bass, index, base);
    } else if (s === 8) {
      // A note still sounding from the line lets go here too
      sub.triggerRelease(time);
      reese.triggerRelease(time);
      swellInto(time + steps(8), steps(8), 0.5);
    }

    ostinato(time, bar, s, turn.ost, chord, 0.6);
    if (turn.horns) hornLine(time, HORN, index, 0.6);
  }

  // Silt: trombones and soft horns swell over bowed contrabass; then the sub
  // and the horns' slow tune; then the half-time beat returns muffled, with
  // the spiccato, the reese and the horns holding the chords
  function breakdown({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const chord = chordOf("breakdown", sb);
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (s === 0 && chordStarts("breakdown", sb)) {
      const bars = chordBars("breakdown", sb);
      swell(time, chord, bars, sb < 8 ? 0.6 : 0.55);
      timpaniHit(time, chord, sb < 16 ? 0.45 : 0.5);
      if (sb < 8) bowed(time, chord, bars, 0.65);
      // Horns hold the chords softly, but not under their own tune
      if (sb < 8 || sb >= 16) hornChord(time, chord, bars, sb < 8 ? 0.35 : 0.4);
      // The sub on the roots from bar 8, and the reese with it under the beat
      if (sb >= 8) bassHold(time, chord, bars, { velocity: sb < 16 ? 0.5 : 0.75, withReese: sb >= 16, shape: "v", base });
    }
    if (sb >= 8 && sb < 16) {
      hornLine(time, HORN_SILT, (sb - 8) * 16 + s, 0.5);
      ostinato(time, bar, s, "contrabass", chord, 0.4);
    }
    if (sb >= 16) {
      drums(time, bar, s, { rims: sb >= 20, shaker: true, fill: sb === 23, level: 0.85 });
      ostinato(time, bar, s, "spiccato", chord, 0.5);
    }
  }

  // Resurface: the first line with the reese closing, then the drums thin
  // out, and one last C minor chord rings
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const chord = chordOf("outro", sb);
    if (sb >= 12) {
      if (sb > 12 || s !== 0) return;
      // The last chord: everyone on C minor, left to ring
      crash(time, 0.55);
      kick(time, 0.85);
      timpaniHit(time, CHORDS.Cm, 0.7);
      swell(time, CHORDS.Cm, 3.5, 0.55);
      hornChord(time, CHORDS.Cm, 3.5, 0.45);
      bassHold(time, CHORDS.Cm, 3, { velocity: 0.8, withReese: true, shape: "c", base });
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    if (sb < 8) {
      drums(time, bar, s, { rims: sb < 6, shaker: sb < 4, fill: sb === 7 });
      bassline(time, "A", sb * 16 + s, base, 0.95);
      ostinato(time, bar, s, "spiccato", chord, 0.55);
    } else {
      drums(time, bar, s, { ghosts: false, hats: 0.6, level: 0.9 - (sb - 8) * 0.05 });
      if (s === 0 && chordStarts("outro", sb)) {
        bassHold(time, chord, chordBars("outro", sb), { velocity: 0.7 });
        swell(time, chord, chordBars("outro", sb), 0.45);
      }
    }
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [STRINGS_CUTOFF, stringTone.frequency],
    [ORCH_LEVEL, orchLevel.gain],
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
      if (first) reese.filter.frequency.setValueAtTime(REESE_BASE(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: REESE_BASE(position) });
    }),
  );

  return dispose;
}
