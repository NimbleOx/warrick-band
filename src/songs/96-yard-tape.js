// ─────────────────────────────────────────────────────────────
//  Yard Tape: digital dancehall in A major, 98 bpm, for drums and bass alone.
//
//  A 1980s-style digital riddim, as if off a sound-system cassette: sunny
//  and bouncing. The kick is on one and three; the rim and snare go round
//  it in threes and a two (sixteenths 3, 6, 11 and 14), with toms, a
//  cowbell, claves and a shaker. The bass instrument is a square-wave
//  "digital" bass, the kind a home keyboard has: a plain square with
//  only its first dozen harmonics, held at one level, darkened by a
//  lowpass, down in the sub's own octave with a clean sine sub under it.
//  The same square answers itself two octaves up, short, through an echo.
//  The mixing is dub's: the drums drop out and leave the bass alone, a
//  rim hit is thrown into the echo, the bass drops out and comes back.
//  About 3:35 (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   Press Play     rim, hats and kick behind a lowpass; the riff at 4, muffled, no sub
//    8   Riddim         the riff and the beat, rims only; the snare, claps and cowbell at 16
//    24  Version        the bass alone on a slower line, rims thrown into the echo; then the kit alone, the toms playing a tune under the cowbell
//    40  Sunsplash      a busier riff with octave jumps; shaker, claves, the answers at 48
//    56  Dubplate       the first riff again, mixed live: the bass drops out and the toms play, the kit thins, the drums drop out
//    64  Yard Tape      both riffs, eight bars each, everything on
//    80  Tape Runs Out  the kit thins, the bass closes, one last hit
//
//  Harmony is the riff's own, a bar each: A, D, A, E. The busier riff
//  goes A, F♯ minor, D, E.
//
//  The drums are recordings (a kit and hand percussion), with a synth
//  body under the recorded kick; the cowbell is the recorded hand bell
//  slowed down to A and gated short. The basses are synthesized here:
//  band-limited squares (Tone's "square12" and "square8"), no drive, and a
//  sine sub folded into E1–D♯2 (a slide can carry it to the E above). Every
//  kick ducks them.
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

// The drops share one function: `riffs` names the bass line for each 8 bars
// (see RIFFS), and the rest switch parts of the kit on (a number is the bar
// of the section where that part comes in). `bassOut` lists bars of the
// section where the bass is pulled out of the mix.
export const info = {
  title: "Yard Tape",
  description:
    "Digital dancehall in A major for drums and bass alone: a sunny square-wave keyboard bass over a clean sub, rims and snare going round the kick in threes, and dub mixing that drops the drums or the bass out and throws a rim into the echo.",
  style: "Digital dancehall", // a short label for the song list
  bpm: 98,
  tags: ["uplifting", "playful", "retro", "rhythm-section", "groovy", "fable-5-2"],
  length: 88, // bars: 88 × 240 / 98 ≈ 3:35
  sections: [
    { name: "Press Play", start: 0, type: "intro" },
    { name: "Riddim", start: 8, type: "drop", riffs: ["A"], snares: 8, claps: 8, bell: 8, quiet: true },
    { name: "Version", start: 24, type: "version" },
    { name: "Sunsplash", start: 40, type: "drop", riffs: ["B"], snares: 0, claps: 0, shaker: 0, claves: 0, answer: 8, toms: 8 },
    { name: "Dubplate", start: 56, type: "dub" },
    { name: "Yard Tape", start: 64, type: "drop", riffs: ["A", "B"], snares: 0, claps: 0, shaker: 0, bell: 0, claves: 8, answer: 0, toms: 8, bassOut: [3] },
    { name: "Tape Runs Out", start: 80, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3.5, kickBody: -8.5, snare: -7, rim: -7, clap: -15, hats: -9, shaker: -11, toms: -5.5, bell: -9, claves: -10, crash: -19, sub: -11.5, square: -12, answer: -17 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C#2" slides the
// sounding note there. The square plays them where they are written (E1 to
// B2), and the sub folds every note into E1–D♯2 (a slide moves it by the
// line's own interval from there, so a slide is never written downward
// from a note that folds low).
const RIFFS = {
  // A: the riddim. Three notes in the rim's rhythm (three, three and two),
  // then two that step up or down the chord; a bar each of A, D, A and E
  A: `
  A1 -  .  A1   -  .  A1 -    .  .  C#2 -   E2 -  .  .
  D2 -  .  D2   -  .  D2 -    .  .  F#2 -   E2 -  C#2 -
  A1 -  .  A1   -  .  A1 -    .  .  C#2 -   E2 -  .  .
  E2 -  .  E2   -  .  E2 -    .  .  D2 -    C#2 - B1 -
  A1 -  .  A1   -  .  A1 -    .  .  C#2 -   E2 -  .  .
  D2 -  .  D2   -  .  D2 -    .  .  F#2 -   A2 -  F#2 -
  A1 -  .  A1   -  .  A2 -    .  .  E2 -    C#2 - A1 .
  E2 -  .  E2   -  .  E2 -    .  B1 >C#2 -  D2 -  E2 -`,
  // B: Sunsplash. The root jumps to its octave (or its fifth) and back, then
  // a falling answer; A, F♯ minor, D, E, and a swoop up an octave at the end
  B: `
  A1 .  A2 .    .  A1 .  .    E2 -  .  C#2  -  .  A1 .
  F#1 . F#2 .   .  F#1 . .    C#2 - .  A1   -  .  F#1 .
  D2 .  A2 .    .  D2 .  .    F#2 - .  D2   -  .  A1 .
  E2 .  B2 .    .  E2 .  .    G#2 - .  E2   -  .  B1 >C#2
  A1 .  A2 .    .  A1 .  .    E2 -  .  C#2  -  .  A1 .
  F#1 . F#2 .   .  F#1 . .    A1 -  .  C#2  -  .  E2 .
  D2 .  A2 .    .  D2 .  .    F#2 - .  A2   -  .  F#2 .
  E2 -  -  -    .  .  E2 .    .  .  E1 -    -  -  >E2 -`,
};
// Version: the bass alone. Long notes that slide, and two bars that stop
// half-way for the echo to fill
const VERSION = `
  A1 -  -  -    -  -  .  .    E2 -  -  -    C#2 -  .  .
  D2 -  -  -    -  -  .  .    F#1 - -  -    >A1 -  .  .
  A1 -  -  -    -  -  .  A1   C#2 - -  E2   -  -  .  .
  E2 -  -  -    -  -  .  .    B1 -  >C#2 -  D2 -  E2 -
  A1 -  .  A1   -  .  A1 -    .  .  .  .    .  .  .  .
  D2 -  .  D2   -  .  D2 -    .  .  .  .    .  .  .  .
  A1 -  -  -    -  -  .  .    A2 -  -  -    >E2 -  C#2 -
  E2 -  -  -    -  -  -  -    -  -  -  -    .  .  .  .`;
// The square's answers, two octaves up (so nothing here is written above
// F♯2): two short notes in the riffs' gaps
const ANSWERS = {
  A: `
  .  .  .  .    .  .  .  .    .  .  .  .    .  .  C#2 E2
  .  .  .  .    .  .  .  .    F#2 D2 . .    .  .  .  .
  .  .  .  .    .  .  .  .    .  .  .  .    .  .  E2 C#2
  .  .  .  .    .  .  .  .    E2 B1 .  .    .  .  .  .
  .  .  .  .    .  .  .  .    .  .  .  .    .  .  C#2 E2
  .  .  .  .    .  .  .  .    D2 F#2 . .    .  .  .  .
  .  .  .  .    .  .  .  .    C#2 E2 . .    .  .  .  .
  .  .  .  .    .  .  .  .    .  .  .  .    .  .  .  .`,
  B: `
  .  .  .  .    .  .  C#2 E2  .  .  .  .    .  .  .  .
  .  .  .  .    .  .  A1 C#2  .  .  .  .    .  .  .  .
  .  .  .  .    .  .  F#2 D2  .  .  .  .    .  .  .  .
  .  .  .  .    .  .  E2 B1   .  .  .  .    .  .  .  .
  .  .  .  .    .  .  C#2 E2  .  .  .  .    .  .  .  .
  .  .  .  .    .  .  C#2 A1  .  .  .  .    .  .  .  .
  .  .  .  .    .  .  D2 F#2  .  .  .  .    .  .  .  .
  .  .  .  .    .  .  .  .    .  .  .  .    .  .  .  .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two bars each.
const KICK = "X... .... x... ....";
// The rim: three, three and two around the kick, twice a bar
const RIM = ["...x ..x. ...x ..x.", "...x ..x. ...x ..xx"];
// The snare takes the second and fourth of those hits (the rim keeps the others)
const SNARE = [".... ..X. .... ..X.", ".... ..X. ..o. ..X."];
// A clap on the bar's last snare
const CLAP = ".... .... .... ..X.";
// Hats in eighths, the accent on the off-beat like a skank
const HATS = "o.X. o.X. o.X. o.X.";
const SHAKER = "goxo goxo goxo goxo";
// Toms: l the low tom on E2; t, h and H the high tom on A2, C♯3 and E3, so
// their runs are the key's chord
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOMS = ["..l. .... ..t. .h..", ".... l... ..t. h.H."];
const TOM_HITS = { l: ["tomLow", 82.41 / 89.6, 0.8], t: ["tom", 110 / 108, 0.75], h: ["tom", 138.59 / 108, 0.7], H: ["tom", 164.81 / 108, 0.7] };
// Version's second half: the toms' tune, four bars
const TOM_TUNE = [".l.t ..h. ..t. .l..", ".l.t ..h. .H.h ..t.", ".l.t ..h. ..t. .l..", "H.h. t.h. t.l. tl.."];
// The cowbell: x the low bell (o the same, softer, on the downbeat where
// the kick and the bass already are), h the high one. The hand bell rings
// F♯7 and C♯8; 21 semitones down that is A5 and E6, the key's root and
// fifth. The high bell is a major third above.
const BELL = ["o... ..x. .... x...", "o... ..x. ..h. x.h."];
const BELL_LOW = 2 ** (-21 / 12);
const BELL_HITS = { x: [BELL_LOW, 0.8], o: [BELL_LOW, 0.55], h: [BELL_LOW * 2 ** (4 / 12), 0.8] };
const CLAVES = ["..x. .... .... .x..", ".... ..x. .x.. ...."];
// Fills: from step `from` they replace the rim, snare and toms, and from
// step `roll` the snare doubles up to 32nds
const FILLS = [
  { from: 12, snare: ".... .... .... xxxX", toms: ".... .... .... ....", roll: 12 },
  { from: 8, snare: ".... .... .... ..xX", toms: ".... .... H.h. t.l.", roll: 16 },
  { from: 10, snare: ".... .... .... ...X", toms: ".... .... ..Hh tHtl", roll: 16 },
];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up
const DRUM_CUTOFF = automation([[0, 4000], [4, 4500], [7, 6000], [7.75, 9000], [8, 16000]], { exponential: true });
// A dub move: the kit thinned out through a highpass in the middle of Dubplate
const DRUM_HIGHPASS = automation([[58, 20], [59, 450], [59.75, 450], [60, 20]], { exponential: true });
// The lowpass on the square: how dark the bass is
const BASS_CUTOFF = automation(
  [[0, 260], [4, 300], [8, 900], [24, 900], [24, 650], [32, 650], [40, 1100], [56, 1100], [56, 800], [61.75, 500], [62, 1400], [64, 1200], [80, 1100], [86, 300]],
  { exponential: true },
);
// Thins the whole mix out just before Sunsplash and Yard Tape, so they land harder
const MIX_HIGHPASS = automation(
  [[38.5, 20], [39.75, 200], [40, 20], [62.5, 20], [63.75, 200], [64, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.04], [86.5, 1.04], [88, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (highpass, lowpass) ─────────┐
  //   sub, square, answer ─→ bassBus (ducks under every kick) ─┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small room, and the dub echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 280, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.3, { bright: 5000, dark: 1100 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  // The echo: dotted eighths that go round several times, darker each time
  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 450, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.5, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumThin = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).connect(drumTone));
  const drumBus = add(new Tone.Gain(1).connect(drumThin));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a round sine under it that falls to E2,
  // the key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.035,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("E2", 0.18, time, velocity);
    duckBass(time, 0.35, 0.2);
  }

  // Snare and clap, under 6 kHz (a recorded clap is all peak, so it stays low)
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.16));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(170, "highpass")), snareTone);
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), snareTone);
  const snare = (time, velocity = 1) => snareKit.play("snare", time, velocity);
  const clap = (time, velocity = 1) => clapKit.play("clap", time + 0.003, velocity);

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.07));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan, into = kitTone) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), into);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const tomKit = part("drums", VOLUME.toms, 220, 0.2);
  tomKit.connect(toRoom(0.12));
  const clavesKit = part("hand-percussion", VOLUME.claves, 600, -0.35);
  clavesKit.connect(toEcho(0.12));
  // The rim has a send of its own into the echo: a little all the time, and
  // opened wide for one hit when the hit is "thrown"
  const rimKit = part("drums", VOLUME.rim, 300, 0.25);
  const rimSend = add(new Tone.Gain(0.08).connect(echoIn));
  rimKit.connect(rimSend);
  const rim = (time, velocity = 1) => rimKit.play("rim", time, velocity);
  function thrownRim(time, velocity = 1) {
    rimSend.gain.setValueAtTime(0.9, Math.max(0, time - 0.01));
    rimSend.gain.setValueAtTime(0.08, time + 0.12);
    rim(time, velocity);
  }
  // The cowbell: the hand bell slowed down rings for seconds, so a gate
  // opens on each hit and shuts within a quarter of a second
  // (one kit and gate for each of its two pitches: a hit would otherwise
  // open the gate onto the other pitch, still ringing behind it)
  const bellGates = [0, 1].map(() => add(new Tone.Gain(0).connect(kitTone)));
  const bellKits = bellGates.map((gate) => part("hand-percussion", VOLUME.bell, 220, 0.35, gate));
  function cowbell(time, bar, s, level = 1) {
    const hit = BELL_HITS[symbolAt(BELL[bar % 2], s)];
    if (!hit) return;
    const at = time + late(3, bar, s, 31);
    const which = hit[0] === BELL_LOW ? 0 : 1;
    bellKits[which].play("handBell", at, level * hit[1] * (0.85 + 0.15 * hash(bar, s, 32)), { rate: hit[0], take: 0 }); // one bell of the three recorded, so its pitch holds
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
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };

  // The beat. `level` scales everything; options switch parts on and off.
  function beat(time, bar, s, { kicks = true, rims = true, snares = false, claps = false, hats = 1, shaker = false, toms = false, bell = false, claves = false, fill = null, level = 1 } = {}) {
    const b = bar % 2;
    const filling = fill && s >= fill.from;
    const k = velocityAt(KICK, s);
    if (kicks && k) kick(time, k * level);
    if (filling) {
      const sn = velocityAt(fill.snare, s);
      if (sn) snare(time, sn * level * 0.85);
      // The roll: a second, softer hit half-way to the next 16th
      if (s >= fill.roll) snare(time + step / 2, level * (0.4 + 0.05 * (s - fill.roll)));
      tomHit(symbolAt(fill.toms, s), time, bar, s, level);
    } else {
      const sn = snares ? velocityAt(SNARE[b], s) : 0;
      if (sn) snare(time, sn * level);
      // The rim plays its pattern wherever the snare doesn't take the hit
      const r = velocityAt(RIM[b], s);
      if (rims && r && sn < 0.6) rim(time + late(4, bar, s, 19), level * r * (0.8 + 0.2 * hash(bar, s, 20)));
      if (claps && velocityAt(CLAP, s)) clap(time, level);
      if (toms) tomHit(symbolAt(TOMS[b], s), time, bar, s, level * 0.85);
    }
    const h = velocityAt(HATS, s);
    if (hats > 0 && h) hatKit.play("hat", time + late(3, bar, s, 14), hats * level * h * (0.6 + 0.15 * hash(bar, s, 15)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    if (bell) cowbell(time, bar, s, level);
    if (claves && velocityAt(CLAVES[b], s)) clavesKit.play("claves", time + late(4, bar, s, 25), level * (0.6 + 0.15 * hash(bar, s, 26)));
  }

  // ── The basses: a sine sub and the square ───────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // The digital bass: a square wave built from its first twelve harmonics
  // (so it has no fizz to begin with), held at one level like a keyboard
  // key, then a lowpass that the song moves, and a highpass that leaves the
  // fundamental to the sub. No drive: it should sound plain.
  const square = add(
    new Tone.Synth({
      oscillator: { type: "square12" },
      envelope: { attack: 0.005, decay: 0.2, sustain: 0.85, release: 0.04 },
      volume: VOLUME.square,
    }),
  );
  const squareTone = add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -24 }));
  square.chain(squareTone, add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 })), bassBus);
  // The same wave two octaves up, plucked and short, mostly into the echo
  const answer = add(
    new Tone.Synth({
      oscillator: { type: "square8" },
      envelope: { attack: 0.004, decay: 0.12, sustain: 0.15, release: 0.06 },
      volume: VOLUME.answer,
    }),
  );
  const answerOut = add(new Tone.Filter({ type: "highpass", frequency: 200, rolloff: -24 }));
  answer.chain(add(new Tone.Filter({ type: "lowpass", frequency: 1800, rolloff: -24 })), answerOut, bassBus);
  answerOut.connect(toEcho(0.5));
  const SUB_VOICE = { synth: sub, pitch: (m) => foldInto(m, 28) };
  const ANSWER_VOICE = [{ synth: answer, pitch: (m) => m + 24 }];

  // The note of a line that starts on this 16th, on the sub and the square (or the square alone)
  function bassNote(time, line, index, { velocity = 1, withSub = true } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    // Above E2 more and more of the square's fundamental gets past the
    // highpass, so the higher notes are played softer to keep the line even
    const even = Math.max(0.5, 1 - Math.max(0, event.midi - 40) * 0.08);
    const voices = [{ synth: square, velocity: even }];
    if (withSub) voices.push(SUB_VOICE);
    playBass(voices, event, time, step, { velocity, gap: 0.02, glide: 0.09 });
  }
  function answerNote(time, line, index, velocity = 0.9) {
    const event = line && bassAt(line, index);
    if (event) playBass(ANSWER_VOICE, event, time, step, { velocity, gap: 0.03 });
  }
  // The bass is pulled out of the mix: whatever is sounding lets go
  function bassOff(time) {
    sub.triggerRelease(time);
    square.triggerRelease(time);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;
  const from = (bar, sb) => bar !== undefined && sb >= bar;

  // Press Play: rim and hats, the kick at 2, one rim thrown into the echo;
  // the riff at 4 behind a nearly closed lowpass, no sub
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 3 && s === 14) thrownRim(time, 0.9);
    else beat(time, bar, s, { kicks: sb >= 2, bell: sb >= 6, fill: sb === 7 ? FILLS[0] : null, level: 0.85 });
    if (sb >= 4) bassNote(time, RIFFS.A, (sb - 4) * 16 + s, { velocity: 0.8, withSub: false });
    if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // Riddim, Sunsplash and Yard Tape (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const phrase = Math.floor(sb / 8);
    const riff = section.riffs[phrase % section.riffs.length];

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.7 : 0.5);
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.45);
    // A dub move at the end of the first eight bars: a rim is thrown into the
    // echo and the drums drop out for the rest of the bar; the bass carries on
    const dropOut = pb === 7 && phrase % 2 === 0;
    if (dropOut && s === 3) thrownRim(time, 1);
    else if (!(dropOut && s > 3)) {
      beat(time, bar, s, {
        snares: from(section.snares, sb),
        claps: from(section.claps, sb),
        shaker: from(section.shaker, sb),
        toms: from(section.toms, sb),
        bell: from(section.bell, sb),
        claves: from(section.claves, sb),
        fill: pb === 7 ? FILLS[(phrase + section.index) % FILLS.length] : pb === 3 && from(section.snares, sb) ? FILLS[0] : null,
        level: section.quiet ? 0.9 : 1,
      });
    }
    // The other move: the bass pulled out for a bar, a thrown rim in its place
    if (section.bassOut?.includes(sb)) {
      if (s === 0) bassOff(time);
      if (s === 6) thrownRim(time, 0.9);
      return;
    }
    bassNote(time, RIFFS[riff], index, { velocity: section.quiet ? 0.92 : 1 });
    if (from(section.answer, sb)) answerNote(time, ANSWERS[riff], index);
  }

  // Version: eight bars of the bass alone on its slower line; from bar 3 a
  // rim thrown into each gap, hats ticking from bar 4; then eight of the kit alone, the
  // toms playing their tune, cowbell and claves
  function version({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (sb < 8) {
      bassNote(time, VERSION, sb * 16 + s, { velocity: 0.8 });
      if (s === 6 && sb >= 3 && sb !== 6) thrownRim(time, 0.9);
      if (s === 11 && (sb === 4 || sb === 5)) thrownRim(time, 0.8);
      const h = velocityAt(HATS, s);
      if (sb >= 4 && h) hatKit.play("hat", time + late(3, bar, s, 14), 0.5 * h);
      return;
    }
    const b = sb - 8;
    const last = isLastBar(section);
    if (b === 0 && s === 0) bassOff(time);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    beat(time, bar, s, { snares: b >= 2, claps: b >= 4, shaker: true, bell: true, claves: b >= 4, fill: last ? FILLS[2] : null, level: 1.05 });
    if (!(last && s >= FILLS[2].from)) tomHit(symbolAt(TOM_TUNE[b % 4], s), time, bar, s, 0.95);
  }

  // Dubplate: the first riff, mixed live. Bars 2–3 the bass is pulled out,
  // the kit thins through a highpass and the toms play; at 4 it all comes back; bars 6–7
  // the drums are pulled out and the bass plays alone under thrown rims
  function dub({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (s === 0 && (sb === 0 || sb === 4)) crash(time, 0.5);
    if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    if (sb < 6) beat(time, bar, s, { snares: true, claps: sb >= 4, shaker: sb < 2 || sb >= 4, bell: sb >= 4, level: sb < 2 ? 1 : 0.9 });
    else if (s === 3 || (sb === 7 && s === 11)) thrownRim(time, 1);
    if (sb === 2 || sb === 3) {
      // The toms' tune and the cowbell fill the space the bass leaves
      if (sb === 2 && s === 0) bassOff(time);
      if (s === 14) thrownRim(time, 0.9);
      tomHit(symbolAt(TOM_TUNE[sb - 2], s), time, bar, s, 0.95);
      cowbell(time, bar, s);
      return;
    }
    // The breath before Yard Tape: the last beat is silent but for the swell and the echo
    if (sb === 7 && s >= 12) {
      if (s === 12) bassOff(time);
      return;
    }
    bassNote(time, RIFFS.A, sb * 16 + s);
    if (sb >= 4 && sb < 6) answerNote(time, ANSWERS.A, sb * 16 + s);
  }

  // Tape Runs Out: the riddim with the kit thinning and the bass closing, then one last hit
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb >= 6) {
      if (sb > 6 || s !== 0) return;
      // The last hit: kick, a thrown rim, a low tom, and the bass on A, left to ring
      crash(time, 0.5);
      kick(time, 0.9);
      thrownRim(time, 0.9);
      tomHit("l", time, bar, s, 0.9);
      playBass([{ synth: square }, SUB_VOICE], { midi: 33, length: 20, slides: [] }, time, step, { velocity: 0.8, gap: 0.05 });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    beat(time, bar, s, { snares: sb < 4, claps: sb < 2, shaker: sb < 4, bell: sb < 2, hats: 1 - sb * 0.1, fill: sb === 5 ? FILLS[1] : null, level: 1 - sb * 0.03 });
    bassNote(time, RIFFS.A, sb * 16 + s, { velocity: 0.95, withSub: sb < 5 });
  }

  const PLAY = { intro, drop, version, dub, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [DRUM_HIGHPASS, drumThin.frequency],
    [BASS_CUTOFF, squareTone.frequency],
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
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
