// ─────────────────────────────────────────────────────────────
//  Cold Rolled: techstep drum & bass in E minor, 174 bpm.
//
//  Drum & bass stripped to steel. A reese stabs and steps like a press
//  over a sine sub, in short notes whose filter jumps open, climbs, closes
//  or walks up a staircase; the breaks are a hard two-step, dead on the
//  grid, with a gated snare and an anvil clanking into its own echo. Under
//  it all, timpani and low strings keep a machine's heartbeat. About four
//  and a quarter minutes (bar numbers count from 0, like info.sections and
//  the automation lanes; the player shows +1):
//
//    0   Ingot        timpani beating the two-step under cold strings; the
//                     strings' ostinato (8), the kit under a lowpass (12), the
//                     sub (16) and then a closed reese (20)
//    24  Heat         the build: the reese opens, a timpani roll on F, a snare roll, a breath
//    32  Cold Rolled  the drop: the stabbing line; the anvil (40), the staircase and
//                     the ride bell (48), the ostinato an octave up (56)
//    64  Press        the switch: the kick stumbles, the line leaps octaves; timpani (72)
//    80  Quench       no drums: a bassoon over the contrabass and strings, the
//                     timpani heartbeat (88), then half-time breaks under a lowpass (96)
//    104 Heat Again   the build again
//    112 Anvil        long growls that open and close, timpani on every chord; Press's
//                     beat (128); everything (136)
//    144 Rivet        the stabbing line and the staircase with everything playing
//    160 Cooling      the reese closes, the drums thin out, the timpani beat to the end
//
//  Harmony: almost none, on purpose. E minor for three bars, F a semitone
//  above it for one, two more of E minor, C, then F again leaning back down
//  to E, eight bars a turn: the Phrygian colour, the darkest there is. The
//  strings move in parallel, so E minor slides up a semitone, whole, into F.
//  Heat holds F for four bars and lets the drop resolve it.
//
//  The drums, timpani, strings (bowed and spiccato), contrabass and bassoon
//  are recordings; a short synth kick and snare body sit under the recorded
//  kick and snare. The sub and the reese are synths, from
//  src/lib/bass-music.js: a clean sine under a reese that is cut below
//  110 Hz and darkened after its drive.
//
//  Unlike Carbon Lattice (neurofunk), nothing here swings or talks: the kit
//  plays within two milliseconds of the grid, rim ticks sit where a funk
//  drummer would put ghost notes, and the reese's filter moves in steps
//  rather than vowels.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, bassLine, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function and run through their `phrases`, eight bars
// apiece: `bass` picks the line (see BASS), `metal` the anvil's pattern (see
// METAL; none if left out), `bell` adds the ride bell, `spiccato` the strings'
// ostinato an octave up, `timpani` a stroke wherever a chord begins, and
// `beat` swaps the two-step for Press's stumbling one (see BEATS). A
// section's own `beat` covers all its phrases.
export const info = {
  title: "Cold Rolled",
  description:
    "Techstep drum & bass in E minor: a reese that stabs and steps like a press over a clean sub, a hard gated two-step with an anvil clanking into its echo, and timpani and low strings in the dark.",
  style: "Techstep", // a short label for the song list
  bpm: 174,
  tags: ["dark", "bass-heavy", "dance", "hypnotic", "opus-5-5"],
  length: 184, // bars: 184 × 240 / 174 ≈ 4:14
  sections: [
    { name: "Ingot", start: 0, type: "intro" },
    { name: "Heat", start: 24, type: "build" },
    {
      name: "Cold Rolled", start: 32, type: "drop",
      phrases: [{ bass: "A" }, { bass: "A", metal: 1 }, { bass: "B", metal: 1, bell: true }, { bass: "A", metal: 2, bell: true, spiccato: true }],
    },
    {
      name: "Press", start: 64, type: "drop", beat: "B",
      phrases: [{ bass: "C", metal: 2, spiccato: true }, { bass: "C", metal: 2, bell: true, spiccato: true, timpani: true }],
    },
    { name: "Quench", start: 80, type: "breakdown" },
    { name: "Heat Again", start: 104, type: "build" },
    {
      name: "Anvil", start: 112, type: "drop",
      phrases: [
        { bass: "D", timpani: true },
        { bass: "D", metal: 1, timpani: true },
        { bass: "C", beat: "B", metal: 2, spiccato: true },
        { bass: "D", metal: 2, bell: true, spiccato: true, timpani: true },
      ],
    },
    {
      name: "Rivet", start: 144, type: "drop",
      phrases: [{ bass: "A", metal: 2, bell: true, spiccato: true, timpani: true }, { bass: "B", metal: 2, bell: true, spiccato: true, timpani: true }],
    },
    { name: "Cooling", start: 160, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -1.5, kickBody: -12, snare: -5, snareBody: -9.5, snap: -27, rim: -21, hats: -18, bell: -29, metal: -24, crash: -22, sub: -13.2, reese: -0.5, strings: -9, spiccato: -12, timpani: -8, contrabass: -10, bassoon: -8, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, E1 to D♯2); low: the contrabass; pad: the
// strings' voicing; high: the two cold notes the strings keep in the drops;
// tones: the chord's notes in the low strings' octave (root, third, fifth,
// octave), for the ostinato; timp: the timpani's note.
const CHORDS = {
  Em: { root: 28, low: 40, pad: [52, 59, 64, 67], high: [64, 71], tones: [40, 43, 47, 52], timp: 40 }, // E B E G | E B
  F: { root: 29, low: 41, pad: [53, 60, 65, 69], high: [65, 72], tones: [41, 45, 48, 53], timp: 41 }, // F C F A: E minor a semitone up | F C
  C: { root: 36, low: 36, pad: [48, 55, 64, 67], high: [64, 72], tones: [36, 40, 43, 48], timp: 48 }, // C G E G | E C
};
// One chord per bar. The intro and the drops go round the turn; the others are played once.
const TURN = ["Em", "Em", "Em", "F", "Em", "Em", "C", "F"];
const PROGRESSION = {
  intro: TURN,
  build: ["Em", "Em", "C", "C", "F", "F", "F", "F"],
  drop: TURN,
  breakdown: [
    "Em", "Em", "C", "C", "F", "F", "Em", "Em", "Em", "Em", "C", "C", "F", "F", "Em", "Em",
    "C", "C", "F", "F", "C", "C", "F", "F",
  ],
  outro: [...TURN, ...TURN, "Em"],
};
const LOOPED = { intro: true, drop: true };
function chordNameAt(type, sb) {
  const list = PROGRESSION[type];
  return LOOPED[type] ? list[((sb % list.length) + list.length) % list.length] : list[Math.min(sb, list.length - 1)];
}
const chordAt = (type, sb) => CHORDS[chordNameAt(type, sb)];
// How many bars the chord on this bar lasts, up to the end of the section
function chordLength(type, sb, bars) {
  let n = 1;
  while (sb + n < bars && chordNameAt(type, sb + n) === chordNameAt(type, sb)) n++;
  return n;
}

// ── Bass ─────────────────────────────────────────────────────
// Eight bars a line (one turn), one note per 16th: "-" holds, "." rests,
// ">F1" slides the sounding note there. Written in the sub's octave; the
// reese plays it an octave up, and the sub folds it into E1–D♯2. A note's
// shape (after the colon) is what the reese's filter does across it:
//   (none) a stab: snaps open and falls back at once
//   o  opens slowly all the way     c  starts open and closes
//   s  a staircase: one step up every 16th, four steps and round again
// The slides land exactly on the bar where E minor turns into F.
const BASS = {
  // A: the press. Stabs with the kick, a stab off the beat, a pickup.
  A: `
  E1 -  -  .  .  .  E1 .  .  .  E1 -  .  .  E1 .
  .  .  E1 .  .  .  E1 -  .  .  E1 .  G1 .  E1 -
  E1 -  -  .  .  .  E1 .  .  .  E1 -  .  .  E1:o -
  >F1 - -  .  .  .  F1 .  .  .  F1 -  .  .  C2 .
  E1 -  -  .  .  .  E1 .  .  .  E1 -  .  .  E1 .
  .  .  E1 .  .  .  E1 -  .  .  E1 .  B1 .  G1 .
  C2 -  -  .  .  .  C2 .  .  .  C2 -  .  .  G1 .
  F1 -  -  .  .  .  F1 .  .  .  F1:s - -  -  -  -`,
  // B: the staircase. Longer notes, each one stepping its filter up.
  B: `
  E1:s - -  -  -  -  .  .  .  .  E1 -  .  .  E1 .
  .  .  E1 .  .  .  G1:s - -  -  -  -  .  .  E1 .
  E1:s - -  -  -  -  .  .  .  .  E1 -  .  .  E1:o -
  >F1 - -  .  .  .  F1:s - -  -  -  -  .  .  C2 .
  E1:s - -  -  -  -  .  .  .  .  E1 -  .  .  E1 .
  .  .  E1 .  .  .  B1:s - -  -  -  -  .  .  G1 .
  C2:s - -  -  -  -  .  .  .  .  C2 -  .  .  G1 .
  F1:c - -  -  -  -  F1 .  .  .  F1:s - -  -  -  -`,
  // C: Press. The line leaps the octave between stabs.
  C: `
  E1 -  .  E2 .  .  E1 -  .  .  E1 .  E2 .  B1 .
  E1 -  .  E2 .  .  E1 -  .  .  E1 .  G1 .  E1 .
  E1 -  .  E2 .  .  E1 -  .  .  E1 .  E2 .  B1 .
  F1 -  .  F2 .  .  F1 -  .  .  F1 .  C2 .  A1 .
  E1 -  .  E2 .  .  E1 -  .  .  E1 .  E2 .  B1 .
  E1 -  .  E2 .  .  E1 -  .  .  E1 .  G1 .  B1 .
  C2 -  .  C3 .  .  C2 -  .  .  C2 .  G1 .  E1 .
  F1 -  .  F2 .  .  F1 -  .  .  F1:o - -  -  -  -`,
  // D: Anvil. Long growls that open and close, the old techstep drone.
  D: `
  E1:o - -  -  -  -  -  -  -  -  E1 -  .  .  .  .
  E1:c - -  -  -  -  .  .  G1 -  -  -  E1 -  .  .
  E1:o - -  -  -  -  -  -  -  -  E1 -  .  .  E1 -
  >F1 - -  -  -  -  -  -  F1:c - -  -  .  .  .  .
  E1:o - -  -  -  -  -  -  -  -  E1 -  .  .  .  .
  E1:c - -  -  -  -  .  .  B1 -  -  -  G1 -  .  .
  C2:o - -  -  -  -  -  -  -  -  C2 -  .  .  G1 -
  F1:s - -  -  -  -  -  -  -  -  -  -  -  -  .  .`,
};
// Heat: the reese opens on each chord, then hammers F, and stops for the breath
const BUILD = `
  E1:o - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  .  .
  C2:o - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  .  .
  F1:s - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  .  .
  F1 -  .  F1 -  .  F1 -  .  F1 -  .  F1 -  F1 .
  F1 .  F1 .  F1 .  F1 .  F1 F1 F1 F1 .  .  .  .`;

// The sub plays each line legato: a note holds through a short rest (up to
// three 16ths) until the next one, so the reese stabs over a floor that
// stays put. Longer rests are left as rests.
const legatos = new Map();
function legato(line, maxGap = 3) {
  if (!legatos.has(line)) {
    const events = bassLine(line);
    const total = line.trim().split(/[\s|]+/).length;
    const starts = Object.keys(events).map(Number);
    const held = [];
    starts.forEach((i, k) => {
      const next = starts[k + 1] ?? total;
      const gap = next - (i + events[i].length);
      held[i] = gap > 0 && gap <= maxGap ? { ...events[i], length: next - i } : events[i];
    });
    legatos.set(line, held);
  }
  return legatos.get(line);
}

// ── The orchestra in the dark ────────────────────────────────
// The low strings' ostinato: which of the chord's tones (0 root, 1 third,
// 2 fifth, 3 octave) on each 16th, accented in threes, threes and a two
// like gears of different sizes turning together.
const OSTINATO = "0 0 3 0 0 2 0 1 0 0 3 0 0 2 1 2".split(" ").map(Number);
const OSTINATO_ACCENT = "Xoo Xoo Xo Xoo Xoo Xo";
// The timpani beat the drop's two-step long before the drop
const TIMP_BEAT = "X... .... ..x. ....";
// Quench: the bassoon, slow and low, over sixteen bars (it may pass through
// notes outside the chord; the bass never does)
const BASSOON = `
  E3 -  -  -  -  -  -  -  -  -  -  -  F3 -  -  -
  E3 -  -  -  -  -  -  -  G3 -  -  -  B3 -  -  -
  C4 -  -  -  -  -  -  -  B3 -  -  -  G3 -  -  -
  E3 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  F3 -  -  -  -  -  -  -  A3 -  -  -  C4 -  -  -
  B3 -  -  -  -  -  C4 -  -  -  -  -  A3 -  -  -
  G3 -  -  -  -  -  -  -  F3 -  -  -  E3 -  -  -
  E3 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  B3 -  -  -  -  -  -  -  -  -  -  -  C4 -  -  -
  B3 -  -  -  -  -  -  -  G3 -  -  -  E4 -  -  -
  E4 -  -  -  -  -  -  -  D4 -  -  -  C4 -  -  -
  G3 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  A3 -  -  -  -  -  -  -  C4 -  -  -  F4 -  -  -
  E4 -  -  -  -  -  F4 -  -  -  -  -  C4 -  -  -
  B3 -  -  -  -  -  -  -  A3 -  -  -  G3 -  -  -
  E3 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o soft. A: the two-step, dead straight. B: Press, where
// the second kick jumps forward and doubles, like a machine catching itself.
const BEATS = {
  A: { kick: ["X... .... ..X. ....", "X... .... ..X. ....", "X... .... ..X. ....", "X... .... ..X. ..x."], snare: ".... X... .... X..." },
  B: { kick: ["X... .... X.X. ....", "X... .... ..X. ....", "X... .... X.X. ....", "X.x. .... ..X. ...."], snare: ".... X... .... X..." },
};
// Rim ticks where a funkier drummer would put ghost notes
const TICKS = [".... ...o .... ...o", ".... ...o ..o. ...o"];
const HATS = ["x.x. x.x. x.x. x.x.", "x.x. x.x. x.x. x.xx"];
const BELL = "..x. ..x. ..x. ..x.";
// The anvil: a clanks, A clanks hard, k is the claves
const METAL = {
  1: [".... .... .... ..a.", ".... ..a. .... ...."],
  2: [".... ..a. .... ..A.", "..k. ..a. .k.. .A.."],
};
// The last bar of every eight: the gated snare rattles into the next phrase
const FILL = { kick: "X... .... x... ....", snare: ".... X... ..x. xxxX" };
// Half-time, for the end of Quench
const HALF = { kick: "X... .... .... ..x.", snare: ".... .... X... ...." };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up for the build; again at the end of Quench
const DRUM_CUTOFF = automation(
  [[0, 500], [12, 600], [20, 1400], [23.75, 5000], [24, 18000], [80, 18000], [80, 700], [96, 700], [103.75, 4500], [104, 18000], [168, 18000], [182, 1400]],
  { exponential: true },
);
// Where the reese's filter rests; each note's shape moves it from there.
// Nearly shut in the intro and Quench, opening through the builds, darker in Anvil.
const REESE_BASE = automation(
  [
    [16, 180], [24, 260], [31.5, 650], [32, 520], [64, 520], [64, 600], [80, 600], [80, 220], [104, 260], [111.5, 650],
    [112, 480], [144, 480], [144, 600], [160, 600], [168, 520], [176, 260],
  ],
  { exponential: true },
);
// The strings: up front without drums, a cold film behind them in the drops,
// and all but gone for the breath on the last beat of each build
const PAD_LEVEL = automation([
  [0, 0.9], [8, 1], [24, 1], [31.6875, 0.9], [31.75, 0.03], [32, 0.25], [80, 0.25], [80, 1.1], [104, 1],
  [111.6875, 0.9], [111.75, 0.03], [112, 0.25], [160, 0.25], [168, 0.8],
]);
const PAD_CUTOFF = automation(
  [[0, 900], [16, 1600], [24, 1600], [31.75, 3000], [32, 2400], [80, 2400], [80, 1300], [100, 2200], [111.75, 3000], [112, 2400], [168, 2400], [184, 1000]],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation([[29, 20], [31.75, 260], [32, 20], [109, 20], [111.75, 260], [112, 20]], { exponential: true });
// The last stroke fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [178, 1], [184, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () =>
  Promise.all(["drums", "hand-percussion", "strings", "strings-spiccato", "timpani", "contrabass", "bassoon"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare (gated), kit ─→ drumBus (lowpass in the intro) ──┐
  //   sub, reese ─→ bassBus (ducks under kick and snare) ──────────┤
  //   strings, spiccato ─→ musicBus (ducks a little) ──────────────┼→ out ─→ mixHighpass ─→ speakers
  //   timpani, contrabass, bassoon ─→ darkBus ─────────────────────┤
  //   room, echo, riser ───────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One room and one echo, fed by send gains. The room is a convolution
  // reverb (src/lib/room.js): a hard, dark hall, ready at once.
  const roomIn = add(new Tone.Filter(250, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(2.2, { bright: 5000, dark: 1100 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(400, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.34, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2800, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const darkBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to E1, the key's root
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
    kickBody.triggerAttackRelease("E1", 0.18, time, velocity);
    duckBass(time, 0.3, 0.13);
    duckMusic(time, 0.65, 0.2);
  }

  // Snare: the recorded snare, a pitched body and a short crack of noise, all
  // through a gate that shuts 70 ms after each hit. That is the techstep
  // snare: hard, then gone, leaving the space to the bass. Below 6 kHz.
  const snareGate = add(new Tone.Gain(0.12));
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }));
  snareGate.chain(snareTone, drumBus);
  snareTone.connect(toRoom(0.12));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareGate));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.012,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.03 },
      volume: VOLUME.snareBody,
    }).connect(snareGate),
  );
  const snap = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.02 },
      volume: VOLUME.snap,
    }),
  );
  snap.chain(add(new Tone.Filter(1800, "highpass")), snareGate);
  function snare(time, velocity = 1) {
    // Open the gate just as the hit lands, hold it, then shut it quickly
    const gate = snareGate.gain;
    gate.cancelAndHoldAtTime(Math.max(0, time - 0.002));
    gate.linearRampToValueAtTime(1, time);
    gate.setTargetAtTime(0.12, time + 0.07, 0.03);
    snareKit.play("snare", time, velocity);
    snareBody.triggerAttackRelease("E3", 0.09, time, velocity);
    snap.triggerAttackRelease(0.06, time, velocity);
    duckBass(time, 0.55, 0.09);
  }

  // The rest of the kit, two milliseconds at most behind the beat: a machine, not a drummer
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.04));
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  rimKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000 })), add(new Tone.Panner(-0.15)), kitTone);
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Panner(0.18)), kitTone);
  const bellKit = add(kit("drums", { volume: VOLUME.bell }));
  bellKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), add(new Tone.Panner(0.3)), kitTone);
  // The anvil, tuned down a little and darkened, clanking into the echo
  const metalKit = add(kit("hand-percussion", { volume: VOLUME.metal, levels: { claves: -8 } }));
  const metalPan = add(new Tone.Panner(-0.28));
  metalKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -12 })), metalPan, kitTone);
  metalPan.connect(toEcho(0.3));
  function clank(time, bar, s, symbol, velocity) {
    const at = time + late(2, bar, s, 41);
    if (symbol === "k") metalKit.play("claves", at, velocity * 0.8, { rate: 0.9 });
    else metalKit.play("anvil", at, velocity * (symbol === "A" ? 1 : 0.75) * (0.9 + 0.1 * hash(bar, s, 42)), { rate: 0.78 });
  }
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // The beat. `level` scales everything; options switch parts on and off.
  function drums(time, bar, s, { beat = "A", kicks = true, snares = true, hats = 1, ticks = true, metal = 0, bell = false, fill = false, half = false, level = 1 } = {}) {
    const grid = BEATS[beat];
    const rolling = fill && s >= 8;
    const kickGrid = half ? HALF.kick : rolling ? FILL.kick : grid.kick[bar % 4];
    const snareGrid = half ? HALF.snare : rolling ? FILL.snare : grid.snare;
    const k = velocityAt(kickGrid, s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(snareGrid, s);
    if (snares && sn) snare(time, sn * level);
    const t = velocityAt(TICKS[bar % 2], s);
    if (ticks && t && !rolling) rimKit.play("rim", time + late(2, bar, s, 11), t * level * (0.85 + 0.3 * hash(bar, s, 12)));
    const h = velocityAt(HATS[bar % 2], s);
    if (hats > 0 && h) hatKit.play("hat", time + late(2, bar, s, 14), hats * level * h * (0.8 + 0.2 * hash(bar, s, 15)));
    const m = metal && symbolAt(METAL[metal][bar % 2], s);
    if (m && m !== ".") clank(time, bar, s, m, level);
    if (bell && velocityAt(BELL, s)) bellKit.play("bell", time + late(2, bar, s, 16), level * (0.45 + 0.1 * hash(bar, s, 17)));
  }

  // ── Bass: a sine sub under a reese ──────────────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // Wider and harder than a rollers reese, but darkened at 1.9 kHz after the drive
  const reese = add(reeseBass({ volume: VOLUME.reese, input: -14, cutoff: 500, q: 1.4, drive: 0.4, top: 1900, spread: 34 }));
  reese.out.connect(bassBus);
  const BASS_VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 28) },
    { synth: reese, pitch: (m) => m + 12 },
  ];

  // What the reese's filter does across one note (see the shapes above BASS)
  const STAIRS = [1.2, 1.9, 2.8, 4];
  function shapeReese(shape, time, length, base) {
    const param = reese.filter.frequency;
    param.cancelAndHoldAtTime(time);
    if (shape === "o") {
      param.linearRampToValueAtTime(base * 0.8, time + 0.006);
      param.exponentialRampToValueAtTime(base * 5, time + length);
    } else if (shape === "c") {
      param.linearRampToValueAtTime(base * 5, time + 0.006);
      param.exponentialRampToValueAtTime(base * 0.8, time + length);
    } else if (shape === "s") {
      // Each step holds, then moves to the next in 12 ms, so it never clicks
      for (let i = 0; i * step < length - 0.001; i++) {
        const at = time + i * step;
        if (i > 0) param.setValueAtTime(base * STAIRS[(i - 1) % 4], at);
        param.linearRampToValueAtTime(base * STAIRS[i % 4], at + 0.012);
      }
    } else {
      param.linearRampToValueAtTime(base * 2.4, time + 0.005);
      param.setTargetAtTime(base, time + 0.01, 0.045);
    }
  }
  // The note of a line that starts on this 16th (index counts 16ths from the
  // line's start): the reese as written, the sub legato under it
  function bassline(time, line, index, base, { velocity = 1, subVelocity = velocity, withReese = true } = {}) {
    const held = legato(line)[index];
    if (held) playBass(BASS_VOICES.slice(0, 1), held, time, step, { velocity: subVelocity });
    const event = bassAt(line, index);
    if (!event || !withReese) return;
    playBass(BASS_VOICES.slice(1), event, time, step, { velocity });
    shapeReese(event.shape, time, event.length * step, base);
  }
  // A long note on a chord's root: the sub alone, or with the reese opening over it
  function bassHold(time, chord, bars, base, { velocity = 0.7, withReese = false } = {}) {
    const event = { midi: chord.root, length: bars * 16, slides: [] };
    playBass(withReese ? BASS_VOICES : BASS_VOICES.slice(0, 1), event, time, step, { velocity, gap: 0.05 });
    if (withReese) shapeReese("o", time, event.length * step, base);
  }

  // ── Strings ─────────────────────────────────────────────────
  // Bowed chords, slow to speak and slow to let go, through a lowpass that
  // opens with the builds. Cut below 200 Hz: the bass has that.
  const padTone = add(new Tone.Filter({ type: "lowpass", frequency: 1600, rolloff: -12 }));
  const padLevel = add(new Tone.Gain(1));
  const strings = add(sampler("strings", { attack: 0.5, release: 1.6, volume: VOLUME.strings }));
  strings.chain(add(new Tone.Filter(200, "highpass")), padTone, padLevel, musicBus);
  padLevel.connect(toRoom(0.35));
  // Strikes the chord on the first bar it's heard (or the section's first bar).
  // `cut` 16ths come off a chord that runs to the end of the section (a build's breath).
  function bowed(time, type, sb, s, bars, { voicing = "pad", velocity = 0.6, cut = 0 } = {}) {
    if (s !== 0) return;
    if (sb > 0 && chordNameAt(type, sb - 1) === chordNameAt(type, sb)) return;
    const length = chordLength(type, sb, bars);
    const sixteenths = length * 16 - (sb + length === bars ? cut : 0);
    strings.triggerAttackRelease(chordAt(type, sb)[voicing].map(hz), steps(sixteenths) - 0.1, time, velocity);
  }

  // The spiccato ostinato: short bows, the accents loud enough to pick the
  // harder recordings. Low in the quiet sections, an octave up over the reese.
  const spiccTone = add(new Tone.Filter({ type: "highpass", frequency: 70, rolloff: -12 }));
  const spiccatoStrings = add(sampler("strings-spiccato", { release: 0.12, volume: VOLUME.spiccato }));
  spiccatoStrings.chain(spiccTone, musicBus);
  spiccTone.connect(toRoom(0.12));
  function ostinato(time, bar, s, chord, { octave = 0, velocity = 0.6 } = {}) {
    const accent = velocityAt(OSTINATO_ACCENT, s);
    const v = velocity * (accent === 1 ? 1 : 0.6) * (0.92 + 0.16 * hash(bar, s, 43));
    spiccatoStrings.triggerAttackRelease(hz(chord.tones[OSTINATO[s]] + octave), steps(1) * 0.9, time + late(3, bar, s, 44), v);
  }

  // ── Timpani, contrabass, bassoon ────────────────────────────
  const timpani = add(sampler("timpani", { release: 0.35, volume: VOLUME.timpani }));
  const timpTone = add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 }));
  timpani.chain(timpTone, darkBus);
  timpTone.connect(toRoom(0.2));
  function timp(time, midi, velocity, length = 1.2) {
    timpani.triggerAttackRelease(hz(midi), length, time + late(3, midi, Math.round(velocity * 20), 45), velocity);
  }
  const contrabass = add(sampler("contrabass", { attack: 0.12, release: 0.9, volume: VOLUME.contrabass }));
  contrabass.chain(add(new Tone.Filter({ type: "lowpass", frequency: 2200, rolloff: -12 })), darkBus);
  const bassoon = add(sampler("bassoon", { attack: 0.04, release: 0.35, volume: VOLUME.bassoon }));
  const bassoonTone = add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 }));
  bassoon.chain(bassoonTone, darkBus);
  bassoonTone.connect(toRoom(0.3));
  // The bassoon's note that starts on this 16th, a little late and never twice as loud
  function bassoonLine(time, index, velocity) {
    const n = lineAt(BASSOON, index);
    if (!n) return;
    bassoon.triggerAttackRelease(n.note, steps(n.length) - 0.03, time + late(10, index, 7, 46), velocity * (0.9 + 0.2 * hash(index, 7, 47)));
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
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the reese's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Ingot: timpani and strings, the ostinato, the kit under its lowpass, the sub, the reese
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const chord = chordAt("intro", sb);
    bowed(time, "intro", sb, s, section.bars, { velocity: 0.6 });
    // The timpani beat the two-step from the first bar; once the kick has it, they mark the phrase
    if (sb < 16) {
      const v = velocityAt(TIMP_BEAT, s);
      if (v) timp(time, chord.timp, v * (sb < 8 ? 0.75 : 0.8));
    } else if (s === 0 && sb % 4 === 0) timp(time, chord.timp, 0.65);
    if (sb >= 8) ostinato(time, bar, s, chord, { velocity: sb < 16 ? 0.55 : 0.6 });
    if (sb >= 12 && sb < 16) drums(time, bar, s, { kicks: false, snares: false, level: 0.8 });
    if (sb >= 16) drums(time, bar, s, { snares: sb >= 20, level: 0.9, fill: sb === 23 });
    // The first line on the sub alone, then with the reese nearly shut
    if (sb >= 16) bassline(time, BASS.A, (sb % 8) * 16 + s, base, { velocity: 0.8, subVelocity: 0.55, withReese: sb >= 20 });
  }

  // Heat: eight bars of the reese opening, the last four on F with a timpani roll
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    const chord = chordAt("build", sb);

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

    // (the last chord lets go for the breath)
    bowed(time, "build", sb, s, section.bars, { velocity: 0.55 + 0.2 * progress, cut: 4 });
    bassline(time, BUILD, sb * 16 + s, base, { velocity: 0.45 + 0.2 * progress, subVelocity: 0.7 + 0.1 * progress });
    ostinato(time, bar, s, chord, { velocity: 0.55 + 0.3 * progress });

    // The beat for four bars; then the kick on the beat under the roll
    if (sb < 4) drums(time, bar, s, { level: 0.9, metal: sb >= 2 ? 1 : 0 });
    else if (s % 4 === 0) kick(time, 0.7 + 0.1 * progress);
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, 0.35 + 0.5 * progress);
    if (sb >= 4 && s % 2 === 0) hatKit.play("hat", time + late(2, bar, s, 14), 0.4 + 0.3 * progress);
    // The timpani roll on F: eighths, then sixteenths, ending a beat before the breath
    const rolling = sb >= 4 && (sb >= 6 || s % 2 === 0) && !(isLastBar(section) && s > 8);
    if (rolling) timp(time, chord.timp, 0.3 + 0.35 * progress, steps(2));
  }

  // Cold Rolled, Press, Anvil and Rivet (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn of the chords
    const index = hb * 16 + s;
    const phrase = section.phrases[Math.floor(sb / 8) % section.phrases.length];
    const chord = chordAt("drop", sb);
    const nextType = info.sections[section.index + 1]?.type;
    // Into Quench the drums and bass stop half a bar early
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && hb === 0) crash(time, sb === 0 ? 0.75 : 0.5);
    if (!leaving) {
      drums(time, bar, s, { beat: phrase.beat ?? section.beat ?? "A", metal: phrase.metal ?? 0, bell: phrase.bell, fill: hb === 7 });
      // (line D's long growls fill more of the bar than the stabs, so the reese plays them softer)
      bassline(time, BASS[phrase.bass], index, base, { velocity: phrase.bass === "D" ? 0.85 : 1, subVelocity: 1 });
      if (phrase.spiccato) ostinato(time, bar, s, chord, { octave: 12, velocity: 0.5 });
    } else if (s === 8) {
      // A note still sounding from the line lets go here too
      sub.triggerRelease(time);
      reese.triggerRelease(time);
      swellInto(time + steps(8), steps(8), 0.5);
    }
    // A timpani stroke wherever a chord begins (and always on the drop's first beat)
    const newChord = hb === 0 || chordNameAt("drop", sb - 1) !== chordNameAt("drop", sb);
    if (s === 0 && newChord && (phrase.timpani || sb === 0)) timp(time, chord.timp, 0.7);
    bowed(time, "drop", sb, s, section.bars, { voicing: "high", velocity: 0.5 });
  }

  // Quench: bassoon, contrabass and strings; the timpani heartbeat; then the half-time beat comes back under a lowpass
  function breakdown({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const chord = chordAt("breakdown", sb);
    if (sb === 0 && s === 0) crash(time, 0.4);
    bowed(time, "breakdown", sb, s, section.bars, { velocity: 0.6 });
    // The contrabass bows the root, a stroke every two bars
    if (s === 0 && sb % 2 === 0) contrabass.triggerAttackRelease(hz(chord.low), steps(32) - 0.15, time + late(8, sb, 1, 48), 0.6);
    if (sb < 16) bassoonLine(time, sb * 16 + s, sb < 8 ? 0.6 : 0.7);
    if (sb >= 8 && sb < 16) {
      const v = velocityAt(TIMP_BEAT, s);
      if (v) timp(time, chord.timp, v * 0.5);
    }
    // The sub comes back on the roots, then the reese with it, nearly shut
    const newChord = sb === 8 || chordNameAt("breakdown", sb - 1) !== chordNameAt("breakdown", sb);
    if (sb >= 8 && s === 0 && newChord) {
      bassHold(time, chord, chordLength("breakdown", sb, section.bars), base, { velocity: 0.45, withReese: sb >= 16 });
    }
    if (sb >= 16) {
      drums(time, bar, s, { half: true, hats: 0.6, level: 0.7 });
      ostinato(time, bar, s, chord, { velocity: 0.45 + (0.2 * (sb - 16)) / 8 });
    }
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Cooling: the line with the reese closing, then the drums and the sub alone, then the last stroke
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const chord = chordAt("outro", sb);
    if (sb >= 16) {
      if (sb === 16 && s === 0) {
        // The last stroke: everyone on E, left to ring
        crash(time, 0.55);
        kick(time, 0.85);
        timp(time, CHORDS.Em.timp, 0.8, 2);
        strings.triggerAttackRelease(CHORDS.Em.pad.map(hz), steps(16 * 6), time, 0.55);
        contrabass.triggerAttackRelease(hz(CHORDS.Em.low), steps(16 * 4), time, 0.55);
        bassHold(time, CHORDS.Em, 3, base, { velocity: 0.7 });
      }
      // Then the timpani's two-step, dying away
      if (sb > 16 && sb < 22) {
        const v = velocityAt(TIMP_BEAT, s);
        if (v) timp(time, CHORDS.Em.timp, v * (0.55 - 0.07 * (sb - 17)));
      }
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    drums(time, bar, s, { metal: sb < 8 ? 1 : 0, hats: sb < 12 ? 1 : 0.6, ticks: sb < 12, fill: sb % 8 === 7, level: 1 - Math.max(0, sb - 8) * 0.03 });
    if (sb < 8) bassline(time, BASS.A, sb * 16 + s, base, { velocity: 0.95 });
    else if (s === 0 && (sb === 8 || chordNameAt("outro", sb - 1) !== chordNameAt("outro", sb))) {
      bassHold(time, chord, chordLength("outro", sb, 16), base, { velocity: 0.6 });
    }
    bowed(time, "outro", sb, s, 16, { voicing: sb < 8 ? "high" : "pad", velocity: 0.5 });
    if (sb >= 8) ostinato(time, bar, s, chord, { velocity: 0.5 - 0.02 * (sb - 8) });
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
      // The reese's filter is moved by its notes' shapes, from where it rests
      if (first) reese.filter.frequency.setValueAtTime(REESE_BASE(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: REESE_BASE(position) });
    }),
  );

  return dispose;
}
