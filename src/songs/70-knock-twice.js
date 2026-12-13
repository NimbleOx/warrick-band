// ─────────────────────────────────────────────────────────────
//  Knock Twice: drumfunk in D minor, 168 bpm.
//
//  The drums are the lead. A two-bar break is cut into eighth-note slices
//  and stitched back together differently in every four bars, the way a
//  drumfunk producer edits a live break: hits swapped round, a snare
//  moved, a beat repeated, a hole cut, a roll, a run down the toms. Under
//  it, very little: a dubby electric guitar chord into a filtered echo,
//  felt piano now and then, a sub and a gentle mid bass for weight, and
//  plucked double bass in the back room. Dry and close, where Sea Smoke
//  (66) floats. About four minutes ten (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Knock        the break alone, heard through the wall (a highpass) until the door
//                     opens at 4; at 8 the guitar's chords start echoing, with the piano;
//                     the sub hints at the roots from 12
//    16  Threshold    the build: the sub and the mid bass on the way to A7, wilder edits,
//                     a snare roll and a run down the toms
//    24  Knock Twice  the drop: break A cut up every four bars, the bass line, the guitar;
//                     a ride at 40, the piano at 48
//    56  Back Room    rim, pedal hat and ghost notes under plucked double bass and piano;
//                     the half-time break at 64; the break and the mid bass back at 72
//    80  Floorboards  the build again: the break comes back a piece at a time
//    88  Dead Bolt    the second drop: break B, led by the ride and bell, and a busier line
//                     that slides
//    120 Loose Hinge  the drums alone over a pedal D, every bar cut up, the wildest edits
//    128 Knock Knock  break A again with everything, the busier line then the first
//    160 Lights Out   the bass leaves at 168, the break thins to kick, rim and pedal hat,
//                     and the last bar knocks twice into the echo
//
//  Harmony: Dm9 for two bars, Gm9 for two, eight bars a turn; every other
//  turn ends B♭maj7, A7 instead of the second Gm9. The builds go Gm9 →
//  B♭maj7 → Gm9 → A7, which leans back to D minor.
//
//  How the break is cut: each bar is eight tokens, one an eighth note. A
//  hex digit plays that slice of the two-bar break (0-7 its first bar, 8-f
//  its second); "." is a hole; r and R are rolls of 32nds (ghost notes, or
//  the snare); t, T and m are the tom, the low tom, and one then the other;
//  s is a flammed snare and k a kick alone. The second 16th of every eighth
//  sits a little late: the swing.
//
//  Everything you hear is recorded except the bass: the kit (with a short
//  synth kick under the recorded kick for weight), the electric guitar,
//  piano and plucked double bass. The sub and the mid bass are synths, from
//  src/lib/bass-music.js: a clean sine, and a softly driven reese cut below
//  110 Hz and darkened after its drive.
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

// The drops share one function: `source` picks the break (see BREAKS), `bass`
// the line for each sixteen bars (see BASS), `guitar` the chords' rhythm (see
// GUITAR), and `parts` adds, in each eight bars, a "ride" over break A and the
// "piano".
export const info = {
  title: "Knock Twice",
  description:
    "Drumfunk in D minor: a live break cut up and stitched back differently every four bars, over a dubby guitar chord echoing into the dark, a sub and a gentle mid bass.",
  style: "Drumfunk", // a short label for the song list
  bpm: 168,
  tags: ["dark", "bass-heavy", "groovy", "opus-5-5"],
  length: 176, // bars: 176 × 240 / 168 ≈ 4:11
  sections: [
    { name: "Knock", start: 0, type: "intro" },
    { name: "Threshold", start: 16, type: "build" },
    { name: "Knock Twice", start: 24, type: "drop", source: "A", bass: ["A", "A"], guitar: "A", parts: ["", "", "ride", "ride piano"] },
    { name: "Back Room", start: 56, type: "breakdown" },
    { name: "Floorboards", start: 80, type: "build", pieces: true },
    { name: "Dead Bolt", start: 88, type: "drop", source: "B", bass: ["B", "B"], guitar: "B", parts: ["piano", "piano", "", "piano"] },
    { name: "Loose Hinge", start: 120, type: "bridge" },
    { name: "Knock Knock", start: 128, type: "drop", source: "A", bass: ["B", "A"], guitar: "B", parts: ["ride piano", "ride piano", "piano", "ride piano"] },
    { name: "Lights Out", start: 160, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -13, snare: -5.5, ghost: -8, rim: -12, hats: -25, ride: -25.5, toms: -8, crash: -22, sub: -11, bass: 2.5, guitar: -10, piano: -9, pizz: -4 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, F1 to E2); guitar and piano: their voicings.
const CHORDS = {
  Dm: { root: 38, guitar: [53, 57, 60, 64], piano: [50, 57, 60, 64, 65] }, // Dm9: F A C E | D A C E F
  Gm: { root: 31, guitar: [53, 58, 62, 69], piano: [43, 53, 57, 58, 62] }, // Gm9: F B♭ D A | G F A B♭ D
  Bb: { root: 34, guitar: [46, 53, 57, 62], piano: [46, 53, 57, 62, 65] }, // B♭maj7: B♭ F A D | B♭ F A D F
  A: { root: 33, guitar: [49, 55, 57, 64], piano: [45, 52, 55, 61, 64] }, // A7: C♯ G A E | A E G C♯ E
};
// One chord per bar. The turns take turns: TURN_A, then TURN_B with its ending.
const TURN_A = ["Dm", "Dm", "Gm", "Gm", "Dm", "Dm", "Gm", "Gm"];
const TURN_B = ["Dm", "Dm", "Gm", "Gm", "Dm", "Dm", "Bb", "A"];
const BUILD = ["Gm", "Gm", "Bb", "Bb", "Gm", "Gm", "A", "A"];
const turnAt = (sb) => (Math.floor(sb / 8) % 2 ? TURN_B : TURN_A);
// How many bars the chord on bar i of a turn lasts, from there on
function span(list, i) {
  let n = 1;
  while (i + n < list.length && list[i + n] === list[i]) n++;
  return n;
}
const startsChord = (list, i) => i === 0 || list[i - 1] !== list[i];

// ── The breaks ───────────────────────────────────────────────
// Two bars each, one character per 16th (X accent, x hit, o ghost; spaces
// and | are only for reading). A slice is an eighth note: two 16ths.
// A: the knock. Kicks that push ahead, ghost notes everywhere, hats in
// eighths with a sixteenth or two, an open hat and a late snare to end.
const BREAK_A = {
  kick: "X.x. .... ..X. .... | ..X. .... X.x. ....",
  snare: ".... X... .... X... | .... X... .... X..x",
  ghost: "...o ..o. .o.. ..o. | .o.. ..o. .o.o .o..",
  hat: "x.x. x.xx x.x. x.x. | x.x. x.x. x.x. x...",
  open: ".... .... .... .... | .... .... .... ..x.",
};
// B: the dead bolt. The ride in eighths with the bell now and then, the
// pedal hat on the off-beats, and the kick tripping over itself.
const BREAK_B = {
  kick: "X... ..x. ..X. .... | X.x. .... ..X. ..x.",
  snare: ".... X... .... X... | .... X... .... X...",
  ghost: "..o. ...o .o.o ..o. | .o.. .o.o ...o ..o.",
  ride: "x.o. x.o. x.o. x.o. | x.o. x.o. x.o. x.o.",
  bell: "x... .... .... .... | .... ..x. .... ....",
  pedal: "..o. ..o. ..o. ..o. | ..o. ..o. ..o. ..o.",
};
const BREAKS = { A: BREAK_A, B: BREAK_B };

// ── The edits ────────────────────────────────────────────────
// Eight tokens a bar (see the top of the file). The four bars of a phrase
// each pick from their own list, stepping through it at their own rate, so
// no two phrases in the song are cut the same way, and the same bar is
// always cut the same way.
// The first bar of a phrase: the break's first bar, or a ghost note more
const OPEN = ["0123 4567", "0123 4d67", "c123 4567", "0123 4567", "0123 45e7"];
// The second: its second bar, or the open hat traded, or the kick moved on
const SECOND = ["89ab cdef", "89ab cdab", "89ab 89ef", "89ab cd67", "8923 cdef"];
// The third: the development. Snares dropped, doubled, moved; holes; stutters.
const THIRD = ["0123 4567", "0145 0167", "0123 2367", "01.3 4567", "0121 4565", "0323 4767", "0123 65.7"];
// The fourth: a turnaround at the end of the first four bars of eight...
const TURNS = ["89ab cdtT", "89ab c.ef", "8989 cdef", "89ab cdrf", "89ab cdef"];
// ...and a fill at the end of the eight
const FILLS = ["89ab tTtT", "89ab aaaa", "89ab rrRR", "89ab mmmm", "8989 89tT", "89ab c..k", "89ab sRsR"];
function editAt(bar) {
  const p = Math.floor(bar / 4); // the phrase, counted from the top of the song
  switch (bar % 4) {
    case 0: return OPEN[p % OPEN.length];
    case 1: return SECOND[(2 * p + 1) % SECOND.length];
    case 2: return THIRD[(3 * p + 2) % THIRD.length];
    default: return p % 2 ? FILLS[(p >> 1) % FILLS.length] : TURNS[(p >> 1) % TURNS.length];
  }
}
// Loose Hinge and the second half of Threshold: a development or a fill in every bar
const wildAt = (bar) => (bar % 2 ? FILLS[(Math.floor(bar / 4) + bar) % FILLS.length] : THIRD[(3 * bar + 1) % THIRD.length]);
// The break as played, for the first bars of the song
const PLAIN = ["0123 4567", "89ab cdef", "0123 4567", "89ab cdtT"];
// Half time, for the middle of Back Room: the kick on one, the snare on three
const HALF = ["01.3 23.7", "0..3 2b.7", "01.3 2367", "0.83 2.tT"];
const halfAt = (bar) => HALF[(bar + Math.floor(bar / 4)) % HALF.length];
// Floorboards: the break comes back a piece at a time
const PIECES = ["0... ....", "0... 2...", "01.. 2..7", "01.. 23.7", "0123 2..7", "0123 23.7", "0123 4567", "89ab RRtT"];
// The last bar of Threshold: the first beat twice, a snare roll, the toms
const THRESHOLD_FILL = "8989 RRtT";
// The last bar of Loose Hinge, into the last drop: rolls all the way, then the toms
const HINGE_FILL = "rrRR tTtT";

// ── Bass ─────────────────────────────────────────────────────
// Sixteen bars a line (TURN_A then TURN_B), one note per 16th: "-" holds,
// "." rests, ">D2" slides the sounding note there. Written in the sub's
// octave, F1 to E2; the mid bass plays it an octave up. Dub lines: a note,
// a rest to breathe, and a walk to the next chord.
const BASS = {
  A: `
  D2 -  -  -  -  -  .  .  .  .  D2 -  -  .  C2 -
  A1 -  -  -  -  -  .  .  F1 -  -  .  G1 -  A1 -
  G1 -  -  -  -  -  .  .  .  .  G1 -  -  .  F1 -
  D2 -  -  -  -  -  .  .  Bb1 - -  .  A1 -  G1 -
  D2 -  -  -  -  -  .  .  .  .  D2 -  -  .  E2 -
  C2 -  -  -  -  -  .  .  A1 -  -  .  D2 -  C2 -
  G1 -  -  -  -  -  .  .  .  .  G1 -  -  .  A1 -
  Bb1 - -  -  -  -  .  .  D2 -  -  .  C2 -  A1 -
  D2 -  -  -  -  -  .  .  .  .  D2 -  -  .  C2 -
  A1 -  -  -  -  -  .  .  F1 -  -  .  G1 -  A1 -
  G1 -  -  -  -  -  .  .  .  .  G1 -  -  .  F1 -
  D2 -  -  -  -  -  .  .  Bb1 - -  .  A1 -  G1 -
  D2 -  -  -  -  -  .  .  .  .  D2 -  -  .  E2 -
  F1 -  -  -  -  -  .  .  A1 -  -  .  C2 -  D2 -
  Bb1 - -  -  -  -  .  .  .  .  Bb1 - -  .  A1 -
  A1 -  -  -  -  -  .  .  E2 -  -  .  C#2 - -  -`,
  // B: Dead Bolt. Shorter notes on the beat and a walk across the bar line,
  // with a slide up to D and one down to A
  B: `
  D2 -  -  -  D2 -  -  .  .  .  D2 -  -  .  C2 -
  -  -  A1 -  .  .  C2 -  >D2 - .  .  .  .  A1 -
  G1 -  -  -  G1 -  -  .  .  .  G1 -  -  .  Bb1 -
  -  -  A1 -  .  .  Bb1 - -  .  D2 -  .  .  A1 -
  D2 -  -  -  D2 -  -  .  .  .  D2 -  -  .  E2 -
  -  -  D2 -  .  .  C2 -  >A1 - .  .  .  .  C2 -
  G1 -  -  -  G1 -  -  .  .  .  G1 -  -  .  F1 -
  -  -  G1 -  .  .  Bb1 - -  .  C2 -  .  .  A1 -
  D2 -  -  -  D2 -  -  .  .  .  D2 -  -  .  C2 -
  -  -  A1 -  .  .  C2 -  >D2 - .  .  .  .  A1 -
  G1 -  -  -  G1 -  -  .  .  .  G1 -  -  .  Bb1 -
  -  -  A1 -  .  .  Bb1 - -  .  D2 -  .  .  A1 -
  D2 -  -  -  D2 -  -  .  .  .  D2 -  -  .  E2 -
  -  -  D2 -  .  .  C2 -  >A1 - .  .  .  .  A1 -
  Bb1 - -  -  Bb1 - -  .  .  .  Bb1 - -  .  A1 -
  -  -  A1 -  .  .  C#2 - -  .  E2 -  .  .  C#2 -`,
};

// ── Plucked double bass, for Back Room ───────────────────────
// Sixteen bars over the two turns: the chord tones walked in eighths, with
// room between them
const PIZZ = `
  D2 -  .  .  A2 -  .  .  C3 -  .  D3 -  .  A2 -
  .  .  F2 -  .  .  G2 -  A2 -  .  .  .  .  C3 -
  G2 -  .  .  D3 -  .  .  F2 -  .  G2 -  .  Bb2 -
  .  .  A2 -  .  .  D3 -  C3 -  .  .  Bb2 - A2 -
  D2 -  .  .  A2 -  .  .  C3 -  .  D3 -  .  E3 -
  .  .  D3 -  .  .  C3 -  A2 -  .  .  F2 -  E2 -
  G2 -  .  .  D3 -  .  .  F2 -  .  G2 -  .  A2 -
  .  .  Bb2 - .  .  D3 -  C3 -  .  .  A2 -  F2 -
  D2 -  .  .  A2 -  .  .  C3 -  .  D3 -  .  A2 -
  .  .  F2 -  .  .  G2 -  A2 -  .  .  .  .  C3 -
  G2 -  .  .  D3 -  .  .  F2 -  .  G2 -  .  Bb2 -
  .  .  A2 -  .  .  D3 -  C3 -  .  .  Bb2 - A2 -
  D2 -  .  .  A2 -  .  .  C3 -  .  D3 -  .  E3 -
  .  .  D3 -  .  .  C3 -  A2 -  .  .  F2 -  A2 -
  Bb1 - .  .  F2 -  .  .  A2 -  .  Bb2 - .  D3 -
  A1 -  .  .  E2 -  .  .  G2 -  .  C#3 - .  E3 -`;

// ── The guitar's chords ──────────────────────────────────────
// Two bars of 16ths each: one short chord, sometimes two, and the echo does the rest
const GUITAR = {
  A: ["..x. .... .... ....", ".... .... .... x..."],
  B: ["..x. .... ..o. ....", ".... ..x. .... x..."],
};
// The ride that rides over break A in the later drops: quarters
const RIDE_OVER = "x... o... x... o...";

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The break through the wall: a highpass on the drums that opens by bar 4
const DRUM_HIGHPASS = automation([[0, 260], [2, 240], [3.75, 120], [4, 20]], { exponential: true });
// The mid bass's lowpass: darker in the back room, a little open in Dead Bolt
const BASS_CUTOFF = automation(
  [[16, 360], [24, 560], [56, 560], [72, 380], [80, 440], [88, 640], [120, 640], [128, 600], [160, 600], [168, 360]],
  { exponential: true },
);
// The echo's bandpass (it's inside the feedback loop, so every repeat comes
// back darker or thinner): it sweeps in the back room and in Loose Hinge
const ECHO_TONE = automation(
  [[0, 1000], [56, 1000], [64, 2200], [72, 700], [80, 1100], [120, 1100], [124, 2300], [128, 1100], [168, 1100], [176, 650]],
  { exponential: true },
);
// How much of each repeat comes round again: the chord thrown into the echo
// as Knock Twice leaves rings on into Back Room
const ECHO_FEEDBACK = automation([[0, 0.45], [55.5, 0.45], [56, 0.62], [60, 0.5], [80, 0.45], [168, 0.45], [172, 0.58]]);
// The echo's tail fades after the last knock (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [175, 1], [176, 0.6]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "guitar-electric", "piano", "contrabass-pizz"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);
  const SWING = 0.012; // seconds the second 16th of each eighth sits late

  // ── Mixing ──────────────────────────────────────────────────
  //   kit ─→ drumBus ─→ drumHighpass (the wall, in the intro) ─┐
  //   sub, mid bass, double bass ─→ bassBus (ducks) ───────────┤
  //   guitar, piano ─→ musicBus (ducks a little) ──────────────┼→ out ─→ speakers
  //   room (small), echo (dub, filtered) ──────────────────────┘
  const out = add(new Tone.Gain(1).toDestination());

  // A small, dry room, and very little of it
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(0.9, { bright: 6500, dark: 1800 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  // The dub echo: a dotted-eighth delay with a bandpass inside its loop
  const echoIn = add(new Tone.Filter(250, "highpass"));
  const echoDelay = add(new Tone.Delay("8n.", 1));
  const echoTone = add(new Tone.Filter({ type: "bandpass", frequency: 1000, Q: 0.9 }));
  const echoFeedback = add(new Tone.Gain(0.45));
  const echoReturn = add(new Tone.Panner(-0.25).connect(out));
  echoIn.connect(echoDelay);
  echoDelay.connect(echoTone);
  echoTone.connect(echoFeedback);
  echoFeedback.connect(echoDelay);
  echoTone.connect(echoReturn);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumHighpass));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to D1, the key's root
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.028,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("D1", 0.16, time, velocity);
    duckBass(time, 0.35, 0.12);
    duckMusic(time, 0.8, 0.16);
  }

  // Snare: the recorded snare alone, kept below 5 kHz, a touch of the room
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.1));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  // (`delay` lays the hit back; the duck stays on the beat, so a kick and a
  // snare together share one duck and the deeper dip wins)
  function snare(time, velocity = 1, delay = 0) {
    snareKit.play("snare", time + delay, velocity);
    duckBass(time, 0.62, 0.08);
  }

  // The rest of the kit, each hit a few milliseconds behind the beat by its
  // own amount, like a drummer
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 6500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.06));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(snareTone));
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  rimKit.connect(kitTone);
  const hatKit = add(kit("drums", { volume: VOLUME.hats, levels: { hatPedal: -2, hatOpen: -3 } }));
  hatKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Panner(0.2)), kitTone);
  const rideKit = add(kit("drums", { volume: VOLUME.ride, levels: { bell: -6 } }));
  rideKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Panner(-0.22)), kitTone);
  // The toms stay in the middle: they go low enough to keep in mono
  const tomKit = add(kit("drums", { volume: VOLUME.toms }));
  tomKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  tomKit.connect(toRoom(0.08));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.2));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);

  // Four 32nds across an eighth: ghost notes rising, or the snare rising
  // (without its duck, so the bass doesn't stutter)
  function roll(time, bar, s, loud, level) {
    for (let j = 0; j < 4; j++) {
      const at = time + j * steps(0.5) + late(3, bar, s * 4 + j, 12);
      const v = level * (loud ? 0.42 + 0.14 * j : 0.25 + 0.1 * j) * (0.85 + 0.3 * (s / 16)) * (0.92 + 0.16 * hash(bar, s * 4 + j, 13));
      if (loud) snareKit.play("snare", at, v);
      else ghostKit.play("ghost", at, v);
    }
  }

  // One 16th of the break: `edit` is the bar's eight tokens, `source` the
  // break they cut from. `thin` plays the snare as a rim click and the hats
  // as the pedal; `kicks: false` leaves the kick out.
  function breakStep(time, bar, s, edit, source, { level = 1, thin = false, kicks = true } = {}) {
    const token = edit.replace(/\s/g, "")[s >> 1];
    const second = s % 2 === 1;
    const at = time + (second ? SWING : 0);
    const feel = (salt) => level * (0.88 + 0.24 * hash(bar, s, salt));
    if (/[0-9a-f]/.test(token)) {
      const i = parseInt(token, 16) * 2 + (second ? 1 : 0); // the 16th of the source
      const v = (lane) => (source[lane] ? velocityAt(source[lane], i) : 0);
      const k = v("kick");
      if (k && kicks) kick(at, k * feel(1));
      const sn = v("snare");
      if (sn && thin) rimKit.play("rim", at + late(4, bar, s, 2), sn * feel(2) * 0.9);
      else if (sn) snare(at, sn * feel(2), late(3, bar, s, 2));
      const g = v("ghost");
      if (g) ghostKit.play("ghost", at + late(7, bar, s, 3), g * feel(3));
      const h = v("hat");
      if (h) hatKit.play(thin ? "hatPedal" : "hat", at + late(5, bar, s, 4), h * feel(4));
      const o = v("open");
      if (o) hatKit.play(thin ? "hatPedal" : "hatOpen", at + late(5, bar, s, 5), o * feel(5));
      const p = v("pedal");
      if (p) hatKit.play("hatPedal", at + late(5, bar, s, 6), p * feel(6));
      const b = v("bell");
      const r = v("ride");
      if (b) rideKit.play("bell", at + late(5, bar, s, 7), b * feel(7));
      else if (r) rideKit.play("ride", at + late(6, bar, s, 8), r * feel(8));
      return;
    }
    if ((token === "r" || token === "R") && !second) roll(time, bar, s, token === "R", level);
    else if (token === "t" || token === "T" || token === "m") {
      const hit = token === "T" || (token === "m" && second) ? "tomLow" : "tom";
      tomKit.play(hit, at + late(4, bar, s, 9), (second ? 0.62 : 0.85) * feel(9));
    } else if (token === "s") {
      // A flam: a ghost note, then the snare a breath after it
      if (!second) {
        ghostKit.play("ghost", time, 0.3 * level);
        snare(time, 0.95 * level, 0.016);
      } else ghostKit.play("ghost", at + late(6, bar, s, 10), 0.35 * feel(10));
    } else if (token === "k" && !second && kicks) kick(time, 0.9 * level);
  }

  // ── Bass: a sine sub under a gentle mid bass ────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // A reese with little detune and less drive: warmth more than growl
  const midBass = add(reeseBass({ volume: VOLUME.bass, input: -18, cutoff: 440, q: 0.7, drive: 0.12, top: 1300, spread: 10 }));
  midBass.out.connect(bassBus);
  const BASS_VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 29) },
    { synth: midBass, pitch: (m) => m + 12 },
  ];
  // The note of a line that starts on this 16th (index counts 16ths from the line's start)
  function bassline(time, name, index, velocity = 1) {
    const event = bassAt(BASS[name], index);
    if (event) playBass(BASS_VOICES, event, time, step, { velocity });
  }
  // A long note on a chord's root: the sub alone, or with the mid bass
  function bassHold(time, chord, bars, velocity, withMid = false) {
    const event = { midi: chord.root, length: bars * 16, slides: [] };
    playBass(withMid ? BASS_VOICES : BASS_VOICES.slice(0, 1), event, time, step, { velocity, gap: 0.05 });
  }

  // Plucked double bass, on the bass bus so it ducks with the rest of the low end
  const pizzBass = add(sampler("contrabass-pizz", { release: 0.4, volume: VOLUME.pizz }));
  pizzBass.chain(add(new Tone.Filter({ type: "lowpass", frequency: 2500, rolloff: -12 })), bassBus);
  function pizz(time, index, velocity) {
    const n = lineAt(PIZZ, index);
    if (!n) return;
    const m = Tone.Frequency(n.note).toMidi();
    const v = velocity * (0.85 + 0.3 * hash(index, m, 41));
    pizzBass.triggerAttackRelease(hz(m), steps(n.length) + 0.3, time + (index % 2 ? SWING : 0) + late(8, index, m, 42), v);
  }

  // ── The guitar and the piano ────────────────────────────────
  // The guitar's chords: short, strummed up in a few milliseconds, most of
  // them going to the echo
  const guitarTone = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 }).connect(musicBus));
  guitarTone.connect(toEcho(0.6));
  guitarTone.connect(toRoom(0.1));
  const guitar = add(sampler("guitar-electric", { attack: 0.003, release: 0.12, volume: VOLUME.guitar }));
  guitar.chain(add(new Tone.Filter(200, "highpass")), guitarTone);
  function guitarChord(time, bar, s, chord, velocity) {
    const at = time + (s % 2 ? SWING : 0) + late(6, bar, s, 21);
    chord.guitar.forEach((m, n) => {
      guitar.triggerAttackRelease(hz(m), steps(1.4), at + n * 0.007, velocity * (0.9 + 0.2 * hash(bar, n, 22)));
    });
  }
  // Plays the chord if this 16th of the guitar's two bars has one
  function guitarStep(time, bar, s, chord, rhythm, velocity) {
    const v = velocityAt(rhythm[bar % 2], s);
    if (v) guitarChord(time, bar, s, chord, velocity * v);
  }
  // Felt piano: the grand, darkened, holding each chord softly. Its
  // recordings are stereo, so it's folded to mono first: nothing low is wide.
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 1600, rolloff: -12 }).connect(musicBus));
  pianoTone.connect(toEcho(0.12));
  pianoTone.connect(toRoom(0.15));
  const piano = add(sampler("piano", { release: 0.9, volume: VOLUME.piano }));
  piano.chain(add(new Tone.Mono()), add(new Tone.Filter(120, "highpass")), pianoTone);
  // Strikes the chord on bar i of a turn on the first bar it's heard (or when `first`)
  function pianoChord(time, list, i, s, velocity, first = false) {
    if (s !== 0 || !(first || startsChord(list, i))) return;
    const chord = CHORDS[list[i]];
    piano.triggerAttackRelease(chord.piano.map(hz), steps(span(list, i) * 16) - 0.05, time + late(10, i, chord.root, 31), velocity);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;
  // Whether this eight bars of a drop has a part (see info.sections)
  const has = (section, part) => (section.parts?.[Math.floor(section.bar / 8)] ?? "").split(" ").includes(part);

  // Knock: the break through the wall; then the guitar and the piano, and the sub hinting at the roots
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8;
    breakStep(time, bar, s, sb < 4 ? PLAIN[sb] : editAt(bar), BREAK_A, { level: 1.1 });
    if (sb < 8) return;
    guitarStep(time, bar, s, CHORDS[TURN_A[hb]], GUITAR.A, 0.6);
    pianoChord(time, TURN_A, hb, s, 0.34, hb === 0);
    if (sb >= 12 && s === 0 && startsChord(TURN_A, hb)) bassHold(time, CHORDS[TURN_A[hb]], span(TURN_A, hb), 0.5);
  }

  // Threshold and Floorboards: the bass on the way to A7, the edits wilder (or
  // the break coming back in pieces), and a fill straight into the drop
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const chord = CHORDS[BUILD[sb]];
    const edit = section.pieces ? PIECES[sb] : sb === 7 ? THRESHOLD_FILL : sb >= 4 ? wildAt(bar) : editAt(bar);
    breakStep(time, bar, s, edit, BREAK_A, { level: 0.9 + 0.1 * progress });
    // Each chord held for its two bars: the sub, with the mid bass (in Threshold, from the second chord)
    if (s === 0 && sb % 2 === 0) bassHold(time, chord, 2, 0.65 + 0.25 * progress, section.pieces || sb >= 2);
    guitarStep(time, bar, s, chord, GUITAR.A, 0.55 + 0.2 * progress);
    if (section.pieces) pianoChord(time, BUILD, sb, s, 0.36, sb === 0);
  }

  // Knock Twice, Dead Bolt and Knock Knock (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const turn = turnAt(sb);
    const tb = sb % 16; // the bar within the line's two turns
    const chord = CHORDS[turn[sb % 8]];
    const part = (name) => has(section, name);
    const nextType = info.sections[section.index + 1]?.type;
    // Into Back Room the drums and bass stop half a bar early, and the
    // guitar's last chord is thrown into the echo
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && sb % 8 === 0) crash(time, sb === 0 ? 0.75 : 0.5);
    if (leaving) {
      if (s === 8) {
        sub.triggerRelease(time);
        midBass.triggerRelease(time);
        guitarChord(time, bar, s, chord, 0.75);
      }
      return;
    }
    breakStep(time, bar, s, editAt(bar), BREAKS[section.source]);
    bassline(time, section.bass[Math.floor(sb / 16) % section.bass.length], tb * 16 + s);
    if (part("ride")) {
      const r = velocityAt(RIDE_OVER, s);
      if (r) rideKit.play("ride", time + late(6, bar, s, 8), r * 0.6 * (0.85 + 0.3 * hash(bar, s, 23)));
    }
    guitarStep(time, bar, s, chord, GUITAR[section.guitar], 0.65);
    if (part("piano")) pianoChord(time, turn, sb % 8, s, 0.4, sb % 8 === 0);
  }

  // Back Room: rim, pedal hat and ghosts under the double bass and piano;
  // then the half-time break, then the break itself
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const turn = turnAt(sb);
    const chord = CHORDS[turn[sb % 8]];
    if (sb < 8) breakStep(time, bar, s, editAt(bar), BREAK_A, { thin: true, kicks: false, level: 0.85 });
    else if (sb < 16) breakStep(time, bar, s, halfAt(bar), BREAK_A, { level: 0.85 });
    else breakStep(time, bar, s, editAt(bar), BREAK_A, { level: 0.92 });
    pizz(time, (sb % 16) * 16 + s, sb < 16 ? 0.7 : 0.62);
    pianoChord(time, turn, sb % 8, s, 0.38, sb === 0);
    // The sub on the roots from bar 8, the mid bass with it from 16
    if (sb >= 8 && s === 0 && startsChord(turn, sb % 8)) bassHold(time, chord, span(turn, sb % 8), sb < 16 ? 0.55 : 0.6, sb >= 16);
    // A chord into the echo every other bar, louder as the break comes back
    if (s === 2 && sb % 2 === 0) guitarChord(time, bar, s, chord, sb < 16 ? 0.45 : 0.55);
  }

  // Loose Hinge: the drums alone over a pedal D, cut up in every bar
  function bridge({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.55);
    breakStep(time, bar, s, isLastBar(section) ? HINGE_FILL : wildAt(bar), BREAK_A);
    // The sub alone for four bars, then the mid bass with it
    if (s === 0 && sb % 4 === 0) bassHold(time, CHORDS.Dm, 4, 0.75, sb >= 4);
    if (s === 2 && sb % 4 === 0) guitarChord(time, bar, s, CHORDS.Dm, 0.6);
  }

  // Lights Out: the bass leaves, the break thins out, and the last bar knocks twice
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = CHORDS[TURN_A[sb % 8]];
    if (isLastBar(section)) {
      // Two knocks (a kick and snare, then the snare alone) and the chord into the echo
      if (s === 0) {
        kick(time, 0.85);
        snare(time, 0.9);
        guitarChord(time, bar, s, CHORDS.Dm, 0.7);
      }
      if (s === 3) snare(time, 0.8, SWING);
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.55);
    if (sb < 8) {
      breakStep(time, bar, s, editAt(bar), BREAK_A);
      bassline(time, "A", sb * 16 + s, 0.95);
      guitarStep(time, bar, s, chord, GUITAR.A, 0.62);
    } else {
      breakStep(time, bar, s, editAt(bar), BREAK_A, { thin: true, level: 0.9 - (sb - 8) * 0.05 });
      if (s === 2 && sb % 2 === 0) guitarChord(time, bar, s, chord, 0.5);
    }
  }

  const PLAY = { intro, build, drop, breakdown, bridge, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_HIGHPASS, drumHighpass.frequency],
    [BASS_CUTOFF, midBass.filter.frequency],
    [ECHO_TONE, echoTone.frequency],
    [ECHO_FEEDBACK, echoFeedback.gain],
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
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
