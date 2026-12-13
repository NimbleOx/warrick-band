// ─────────────────────────────────────────────────────────────
//  Flywheel: hardgroove techno in G minor, 134 bpm, for drums and bass alone.
//
//  A heavy wheel that takes a while to get going and then won't stop.
//  Nothing plays here but percussion and basses: a kick on every beat, a
//  rumbling bass line that rolls in sixteenths between the kicks over a
//  clean sine sub, a second bass that answers it an octave higher through
//  an echo, and a ring of congas, toms, claves, shakers and rims. The
//  toms are tuned, so the fills have a tune of their own. About four
//  minutes (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   Spin Up          the kick through a lowpass, shaker and rim; the rumble behind a closed filter
//    16  Belt Drive       the kit opens up, the rumble rolls, claps at 24
//    32  Clutch           the build: the filter opens, claps and toms roll, the bass slides up an octave
//    40  Flywheel         the drop: the rumble wide open, congas, the second bass answering
//    64  Idle             the kick drops out: toms, congas and claves talk; then the bass alone, wobbling
//    80  Clutch Again     the build again
//    88  Overdrive        a busier line with octave leaps and slides, ride, claves, the tom groove
//    104 Full Revolution  both lines, eight bars each, everything turning
//    120 Coast            the rumble closes, the kit thins out, one last hit
//
//  Harmony is the bass line's own: G for four bars, E♭ for two, back to
//  G; the busier line also visits C, F and D.
//
//  The drums are recordings (a kit and hand percussion), with a synth
//  body under the recorded kick for a techno kick's length. The basses
//  are synths, from src/lib/bass-music.js: a sine sub folded into F1–E2,
//  a pulse driven a little before a resonant lowpass that does the
//  talking, and a reese for the answers. Every kick ducks all three.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, late, playBass, reeseBass, subBass, symbolAt, talkingBass, velocityAt } from "../lib/bass-music.js";

// Belt Drive and the drops share one function: `riffs` names the bass line
// for each 8 bars (see RIFFS), and the rest switch parts of the kit on.
// `claps` is the bar of the section where the claps come in.
export const info = {
  title: "Flywheel",
  description:
    "Hardgroove techno in G minor for drums and bass alone: a rumbling bass line rolling between the kicks over a clean sub, a second bass answering through an echo, and congas, tuned toms, claves and shakers in a ring around them.",
  style: "Hardgroove techno", // a short label for the song list
  bpm: 134,
  tags: ["dark", "bass-heavy", "rhythm-section", "dance", "hypnotic", "fable-5-2"],
  length: 136, // bars: 136 × 240 / 134 ≈ 4:04
  sections: [
    { name: "Spin Up", start: 0, type: "intro" },
    { name: "Belt Drive", start: 16, type: "drop", riffs: ["A"], claps: 8, quiet: true },
    { name: "Clutch", start: 32, type: "build" },
    { name: "Flywheel", start: 40, type: "drop", riffs: ["A"], claps: 0, congas: true, answer: true },
    { name: "Idle", start: 64, type: "breakdown" },
    { name: "Clutch Again", start: 80, type: "build" },
    { name: "Overdrive", start: 88, type: "drop", riffs: ["B"], claps: 0, ride: true, claves: true, toms: true },
    { name: "Full Revolution", start: 104, type: "drop", riffs: ["A", "B"], claps: 0, ride: true, claves: true, congas: true, answer: true },
    { name: "Coast", start: 120, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -8.5, clap: -17.5, snare: -11.5, hats: -11.5, shaker: -14, rim: -15, congas: -6, toms: -6.5, claves: -14, ride: -15.5, crash: -19, sub: -12, rumble: -10.5, answer: -9 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Written in the sub's octave; the rumble plays it an
// octave up, and the sub folds every note into F1–E2.
// A note's shape (after the colon) is what the rumble's filter does:
//   y  "wow": closed, opens, closes again     d  opens at once and falls
//   u  opens slowly across the note           w  wobbles in eighths
//   t  in triplets   x  in sixteenths         (none) a pluck: opens and settles
// The kick is on every beat, so the line rests there and rolls in between.
const RIFFS = {
  // A: three plucks between each pair of kicks, a "wow" every other bar
  A: `
  .  G1 G1 G1  .  G1 G1 Bb1  .  G1 G1 G1  .  G1 F1:d -
  .  G1 G1 G1  .  G1 G1 Bb1  .  G1 G1 C2:y -  -  Bb1 G1
  .  G1 G1 G1  .  G1 G1 Bb1  .  G1 G1 G1  .  G1 F1:d -
  .  G1 G1 G1  .  G1 D2:y -  >C2 . Bb1 G1  .  Bb1 C2:u -
  .  Eb2 Eb2 Eb2 . Eb2 Eb2 G1 .  Eb2 Eb2 Eb2 . Eb2 D2:d -
  .  Eb2 Eb2 Eb2 . Eb2 Eb2 G1 .  Eb2 Eb2 F1:y - - G1 Bb1
  .  G1 G1 G1  .  G1 G1 Bb1  .  G1 G1 G1  .  G1 F1:d -
  .  G1 G1 G1  .  G1 D2:y -  >F1 . G1 Bb1  .  D2:d - >G1`,
  // B: Overdrive. Octave leaps, a slide up in every bar, and the line moves
  // through C, E♭, F and D
  B: `
  .  G1 G2 G1  .  G1 Bb1 >C2 .  G1 G2 G1  .  F1 G1 Bb1
  .  G1 G2 G1  .  G1 D2:y -  >F2 . D2 C2  .  Bb1:d - .
  .  G1 G2 G1  .  G1 Bb1 >C2 .  G1 G2 G1  .  F1 G1 Bb1
  .  C2 C2 D2  .  C2 Eb2:y - >D2 . C2 Bb1 .  A1:u - -
  .  Eb2 Eb2 G1 . Eb2 G1 >Bb1 .  Eb2 Eb2 G1 . D2 Eb2 G1
  .  Eb2 Eb2 G1 . Eb2 G1:y - >Bb1 . D2 C2  .  Bb1:d - .
  .  F1 F2 F1  .  F1 A1 >C2  .  F1 F2 F1  .  F1 A1 C2
  .  D2 D2 D2  .  D2 F#1:y - >A1 . D2 C2  Bb1 A1:u - >D2`,
};
// Idle's second half: long notes for the filter to wobble, and a breath at the end
const IDLE = `
  G1:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >Bb1 - -  -
  Eb2:t - - -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >D2 -  -  -
  C2:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >D2 -  -  -
  G1:x - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:u - -  -  -  -  -  -  -  -  -  -  .  .  .  .`;
// The second bass: three stabs a dotted eighth apart in every other bar,
// where the rumble is plainest. Written in the sub's octave, played two up.
const ANSWER = `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  D2 .  .  C2 .  .  Bb1 . .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  D2 .  .  F2 .  .  D2 .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  Bb1 . .  C2 .  .  G1 .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  D2 .  .  C2 .  .  Bb1 . .  G1 -  .  .`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
const KICK = "X... x... x... x...";
const CLAP = ".... X... .... X...";
// Open hats on the off-beats; the pedal closes each one on the next beat
const OPEN_HATS = "..x. ..x. ..x. ..x.";
const PEDAL = "o... o... o... o...";
const SHAKER = "goxo goxo goxo goXo";
const RIM = ["...x ..o. .x.. ..o.", ".x.. ..o. .x.o ..x."];
// Congas: o an open tone (F3), S a slap on the high conga (B♭3), l the low conga (D3)
// (each tuned to a note of the key from what it rings at: about 137.5, 163 and 215 Hz)
const CONGAS = ["..o. .S.o ..o. S.l.", "o.o. .S.l ..oo S.ll"];
const CONGA_HITS = { o: ["conga", 0.65, 174.61 / 163], S: ["congaHigh", 0.7, 233.08 / 215], l: ["congaLow", 0.75, 146.83 / 137.5] };
// The son clave, three then two
const CLAVES = "x..x ..x. ..x. x...";
const RIDE = "x.o. x.o. x.o. x.oo";
// Toms: l the low tom on F2; t, h and H the high tom on A2, C3 and D3, so a
// run of them climbs
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOMS = ["l..t ..l. .h.. t.l.", "l..t ..l. H.h. t.ll"];
const TOM_HITS = { l: ["tomLow", 87.31 / 89.6, 0.8], t: ["tom", 110 / 108, 0.75], h: ["tom", 130.81 / 108, 0.7], H: ["tom", 146.83 / 108, 0.7] };
// The last bar of every eight: the toms run down and the clap doubles up
const FILL = { toms: ".... .... H.ht .tll", clap: ".... X... ..o. x.xX" };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; it closes again for Idle
const DRUM_CUTOFF = automation(
  [[0, 500], [8, 900], [14, 2500], [15.75, 6000], [16, 16000], [64, 16000], [64, 3000], [72, 4500], [79.75, 9000], [80, 16000]],
  { exponential: true },
);
// Where the rumble's filter rests; its notes' shapes move around it
const BASS_CUTOFF = automation(
  [
    [0, 150], [8, 170], [16, 240], [32, 300], [39.75, 900], [40, 420], [64, 420], [72, 220], [80, 260],
    [87.75, 950], [88, 470], [104, 470], [104, 520], [120, 520], [132, 170],
  ],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 240], [40, 20], [85, 20], [87.75, 240], [88, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [133, 1], [136, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, kit ─→ drumBus (lowpass in the intro) ───────┐
  //   sub, rumble, answer ─→ bassBus (ducks under every kick) ─┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small hard room, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.4, { bright: 5500, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.34, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a longer sine under it that falls to D2,
  // the key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.035,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("D2", 0.18, time, velocity);
    duckBass(time, 0.25, 0.2);
  }

  // Clap: the recorded clap with a soft snare under it for body, kept under
  // 5.5 kHz and well below the kick (a recorded clap is all peak)
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  clapTone.connect(toRoom(0.2));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), clapTone);
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(180, "highpass")), clapTone);
  function clap(time, velocity = 1) {
    clapKit.play("clap", time + 0.003, velocity);
    snareKit.play("snare", time, velocity * 0.6);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick and clap stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.07));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  // Open hats and the pedal share a kit, so the pedal closes the open hat
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const rimKit = part("drums", VOLUME.rim, 300, 0.3);
  rimKit.connect(toEcho(0.12));
  const congaKit = part("hand-percussion", VOLUME.congas, 220, -0.2);
  const tomKit = part("drums", VOLUME.toms, 220, 0.2);
  tomKit.connect(toRoom(0.1));
  const clavesKit = part("hand-percussion", VOLUME.claves, 600, 0.4);
  clavesKit.connect(toEcho(0.08));
  const rideKit = part("drums", VOLUME.ride, 350, -0.25);
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };

  // The beat. `level` scales everything; options switch parts on and off.
  // `stop` is the 16th where the band stops in this bar (a breath, or leaving
  // half a bar early): an open hat just before it would ring on through the
  // silence, as the pedal that closes it never comes, so it plays closed.
  function drums(time, bar, s, { kicks = true, claps = true, hats = 1, shaker = 1, rim = false, congas = false, claves = false, ride = false, toms = false, fill = false, level = 1, stop = Infinity } = {}) {
    const filling = fill && s >= 8;
    const k = velocityAt(KICK, s);
    if (kicks && k) kick(time, k * level);
    const c = velocityAt(filling ? FILL.clap : CLAP, s);
    if (claps && c) clap(time, c * level);
    if (hats > 0 && velocityAt(OPEN_HATS, s)) hatKit.play(s + 2 >= stop ? "hatPedal" : "hatOpen", time + late(3, bar, s, 14), hats * level * (0.55 + 0.15 * hash(bar, s, 15)));
    const p = velocityAt(PEDAL, s);
    if (hats > 0 && p) hatKit.play("hatPedal", time + late(3, bar, s, 16), hats * level * p * 0.7);
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    const r = velocityAt(RIM[bar % 2], s);
    if (rim && r) rimKit.play("rim", time + late(5, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const conga = CONGA_HITS[symbolAt(CONGAS[bar % 2], s)];
    if (congas && conga && !filling) congaKit.play(conga[0], time + late(5, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: conga[2] });
    if (claves && velocityAt(CLAVES, s)) clavesKit.play("claves", time + late(4, bar, s, 25), level * (0.6 + 0.15 * hash(bar, s, 26)));
    const rd = velocityAt(RIDE, s);
    if (ride && rd) rideKit.play("ride", time + late(4, bar, s, 27), level * rd * (0.55 + 0.15 * hash(bar, s, 28)));
    if (filling) tomHit(symbolAt(FILL.toms, s), time, bar, s, level);
    else if (toms) tomHit(symbolAt(TOMS[bar % 2], s), time, bar, s, level * 0.85);
  }

  // ── The basses: a sine sub, the rumble and the answer ───────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // A pulse, driven a little, then a resonant lowpass that its notes move
  const rumble = add(talkingBass({ volume: VOLUME.rumble, input: -14, cutoff: 420, q: 4, drive: 0.4, top: 2200, width: 0.4 }));
  rumble.out.connect(bassBus);
  // A reese two octaves above the sub, short and plucked, into the echo
  const answer = add(reeseBass({ volume: VOLUME.answer, cutoff: 900, q: 2, drive: 0.25, top: 1900, spread: 16 }));
  answer.out.connect(bassBus);
  answer.out.connect(toEcho(0.5));
  const VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 29) },
    { synth: rumble, pitch: (m) => m + 12 },
  ];
  const ANSWER_VOICE = [{ synth: answer, pitch: (m) => m + 24 }];

  // What the rumble's filter does across one note (see the shapes above RIFFS)
  function shapeTalk(shape, time, length, base) {
    const param = rumble.filter.frequency;
    // Never past 2.2 kHz: the resonance sweeping higher sounds like clicks
    const open = Math.min(base * 4.5, 2200);
    const shut = base * 0.55;
    param.cancelAndHoldAtTime(time);
    if (shape === "y") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open, time + length * 0.4);
      param.exponentialRampToValueAtTime(shut * 1.2, time + length);
    } else if (shape === "d") {
      param.linearRampToValueAtTime(open, time + 0.014);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "u") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open * 0.8, time + length);
    } else if (shape === "w" || shape === "t" || shape === "x") {
      const period = { w: 2, t: 4 / 3, x: 1 }[shape] * step;
      param.linearRampToValueAtTime(shut, time + 0.006);
      for (let t = 0; t + period / 2 <= length + 1e-6; t += period) {
        param.exponentialRampToValueAtTime(open * 0.8, time + t + period / 2);
        param.exponentialRampToValueAtTime(shut, time + Math.min(length, t + period));
      }
    } else {
      param.linearRampToValueAtTime(base * 2.8, time + 0.006);
      param.setTargetAtTime(base, time + 0.01, 0.045);
    }
  }
  // The note of a line that starts on this 16th, on the sub and the rumble (or that alone)
  function bassNote(time, line, index, { base, velocity = 1, withSub = true } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(withSub ? VOICES : VOICES.slice(1), event, time, step, { velocity });
    shapeTalk(event.shape, time, event.length * step, base);
  }
  // A long note on the sub alone
  function subHold(time, midi, bars, velocity) {
    playBass(VOICES.slice(0, 1), { midi, length: bars * 16, slides: [] }, time, step, { velocity, gap: 0.05 });
  }
  // The second bass's stab: its filter opens with the note and falls
  function answerNote(time, index, velocity = 0.9) {
    const event = bassAt(ANSWER, index);
    if (!event) return;
    playBass(ANSWER_VOICE, event, time, step, { velocity, gap: 0.03 });
    const param = answer.filter.frequency;
    param.cancelAndHoldAtTime(time);
    param.linearRampToValueAtTime(1500, time + 0.008);
    param.exponentialRampToValueAtTime(500, time + Math.max(0.12, event.length * step));
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the rumble's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Spin Up: the kick muffled, shaker and rim; the rumble behind a closed filter, the sub under it at 12
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    drums(time, bar, s, { claps: false, hats: sb >= 8 ? 0.8 : 0, rim: sb >= 4, toms: sb >= 12, fill: sb === 15, level: 0.85 });
    if (sb >= 8) bassNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.8, withSub: sb >= 12 });
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Clutch: the rumble's filter opens, claps and toms roll, and for the last
  // two bars the kick stops and the bass slides up an octave into a breath
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 6) {
      bassNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.85 + 0.15 * progress });
    } else if (sb === 6 && s === 0) {
      // One long G that climbs an octave, the filter opening as it goes.
      // The sub holds the low G under it: an octave up it would leave its register
      const event = { midi: 31, length: 28, slides: [{ at: 4, midi: 43 }], shape: "u" };
      playBass(VOICES.slice(1), event, time, step, { velocity: 0.95, gap: 0.03, glide: steps(22) });
      playBass(VOICES.slice(0, 1), { ...event, slides: [] }, time, step, { velocity: 0.95, gap: 0.03 });
      shapeTalk("u", time, steps(28), base);
    }
    drums(time, bar, s, { kicks: sb < 6, claps: sb < 4, hats: 0.8 + 0.2 * progress, rim: sb < 6, level: 0.9, stop: last ? 12 : Infinity });
    // The clap: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) clap(time, 0.35 + 0.55 * progress);
    // The toms climb under it for the last two bars
    if (sb >= 6 && s % 2 === 0) tomHit(["l", "l", "t", "t", "h", "h", "H", "H"][(sb - 6) * 4 + Math.floor(s / 4)], time, bar, s, 0.7 + 0.3 * progress);
  }

  // Belt Drive, Flywheel, Overdrive and Full Revolution (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const riff = section.riffs[Math.floor(sb / 8) % section.riffs.length];
    const nextType = info.sections[section.index + 1]?.type;
    // Into Idle the band stops half a bar early
    const leavingBar = isLastBar(section) && nextType === "breakdown";

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.75 : 0.5);
    if (leavingBar && s >= 8) {
      if (s === 8) {
        // A note still sounding from the line lets go here too
        sub.triggerRelease(time);
        rumble.triggerRelease(time);
        swellInto(time + steps(8), steps(8), 0.5);
      }
      return;
    }
    drums(time, bar, s, {
      claps: sb >= section.claps,
      rim: true,
      congas: section.congas && sb >= 4,
      claves: section.claves,
      ride: section.ride && sb >= 8,
      toms: section.toms,
      fill: pb === 7,
      level: section.quiet ? 0.92 : 1,
      stop: leavingBar ? 8 : Infinity,
    });
    bassNote(time, RIFFS[riff], index, { base });
    if (section.answer && sb >= 8) answerNote(time, index);
  }

  // Idle: no kick. Toms, congas and claves for eight bars over a held sub,
  // then the rumble alone with rim and shaker, wobbling, the kick feeling its way back
  function breakdown({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (sb < 8) {
      drums(time, bar, s, { kicks: false, claps: false, hats: 0, shaker: 0.8, congas: sb >= 2, claves: sb >= 4, toms: true, level: 0.9 });
      if (s === 0 && sb % 4 === 0) subHold(time, sb === 0 ? 31 : 39, 4, 0.7);
    } else {
      const last = isLastBar(section);
      if (last && s === 0) swellInto(time + steps(16), steps(16), 0.5);
      if (last && s >= 12) return;
      drums(time, bar, s, { kicks: sb >= 12 && s === 0, claps: false, hats: 0, shaker: 0.8, rim: true, claves: sb >= 12, level: 0.85, stop: last ? 12 : Infinity });
      bassNote(time, IDLE, (sb - 8) * 16 + s, { base, velocity: 0.85 });
    }
  }

  // Coast: the rumble closing, the kit thinning, one last hit
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 12) {
      if (sb > 12 || s !== 0) return;
      // The last hit: kick, crash and the sub on G, left to ring
      crash(time, 0.55);
      kick(time, 0.9);
      tomHit("l", time, bar, s, 0.9);
      subHold(time, 31, 2.5, 0.75);
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    const level = 1 - Math.max(0, sb - 8) * 0.04;
    // (the last bar's last open hat is played closed: the hit after it has no hat to close it)
    drums(time, bar, s, { claps: sb < 8, rim: sb < 10, congas: sb < 4, claves: sb < 8, toms: sb >= 8, fill: sb === 7 || sb === 11, level, stop: sb === 11 ? 16 : Infinity });
    bassNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.95, withSub: sb < 8 });
  }

  const PLAY = { intro, build, drop, breakdown, outro };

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
      if (first) rumble.filter.frequency.setValueAtTime(BASS_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: BASS_CUTOFF(position) });
    }),
  );

  return dispose;
}
