// ─────────────────────────────────────────────────────────────
//  Step Forward: motorik in D Mixolydian, 140 bpm, for drums and a bass
//  guitar alone.
//
//  The motorik beat: kick on one, on the "and" of two and on three, snare
//  on two and four, straight eighths on the hats, and almost no fills. It
//  leans forward and does not stop. Over it a bass guitar pulses in
//  eighths on one note for a long time, and then shifts: an octave, a new
//  note, a short climb, back to the pulse. The interest is in slow change,
//  so each section adds or takes away one thing. A rim or a snare is
//  thrown into a long echo now and then, as a dub engineer would. About
//  3:45 (bar numbers count from 0, like info.sections and the automation
//  lanes; the player shows +1):
//
//    0   Ignition       kick and hats, muffled; the bass pulse behind a closed filter at 4, the snare at 8, the sub at 12
//    16  Step Forward   the beat and the pulse on D; a shaker at 24
//    32  Second Gear    the pulse shifts to C and to G and back; a rim in the echo, toms doubling the pulse at 40
//    48  Open Road      back on D, the shaker out; a second bass guitar answers higher up at 56
//    64  Engine Alone   the drums alone, inside the echo, congas with them
//    72  Long Straight  the bass alone, its tone opening; the shaker and hats find it again
//    80  Overtake       the pulse in octaves, the ride over quieter hats; the answer at 88
//    96  Horizon        C and G again, ride and shaker; congas at 104
//    112 Full Tilt      octaves, toms, congas, woodblock, the answer: everything, pushing until one last hit
//
//  Harmony is the bass line's own: a long time on D, with C and G for two
//  bars each in the second line, and a climb A–B–C back to D.
//
//  The drums are recordings (a kit and hand percussion), with a short sine
//  body under the recorded kick. The bass is a recorded bass guitar, deep
//  and round: lowpassed, its own lows cut where a clean sine sub takes
//  over under it. A second copy of the bass guitar answers an octave or
//  two higher, darkened, mostly in the echo. The echo is a delay with a
//  filter in its feedback loop, so each repeat is darker than the last.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, hz, late, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The six sections with the beat and the pulse share one function. `riffs`
// names the bass line (see RIFFS). A part of the kit is named with the bar
// of the section where it comes in: `shaker: 8` is a shaker from the ninth
// bar, `ride: 0` a ride from the start.
export const info = {
  title: "Step Forward",
  description:
    "Motorik in D Mixolydian for drums and a bass guitar alone: the steady, forward-leaning beat, a deep round bass pulsing in eighths on one note and slowly shifting, a second bass guitar answering higher up, and a snare thrown into a long echo now and then.",
  style: "Motorik", // a short label for the song list
  bpm: 140,
  tags: ["uplifting", "retro", "rhythm-section", "hypnotic", "fable-5-2"],
  length: 132, // bars: 132 × 240 / 140 ≈ 3:46
  sections: [
    { name: "Ignition", start: 0, type: "intro" },
    { name: "Step Forward", start: 16, type: "drive", riffs: ["A"], quiet: true, shaker: 8 },
    { name: "Second Gear", start: 32, type: "drive", riffs: ["B"], shaker: 0, rim: 0, toms: 8 },
    { name: "Open Road", start: 48, type: "drive", riffs: ["A"], rim: 0, toms: 0, answer: 8 },
    { name: "Engine Alone", start: 64, type: "engine" },
    { name: "Long Straight", start: 72, type: "straight" },
    { name: "Overtake", start: 80, type: "drive", riffs: ["C"], ride: 0, rim: 0, answer: 8 },
    { name: "Horizon", start: 96, type: "drive", riffs: ["B"], ride: 0, shaker: 0, rim: 0, congas: 8 },
    { name: "Full Tilt", start: 112, type: "drive", riffs: ["C"], ride: 0, shaker: 0, rim: 0, congas: 0, toms: 0, answer: 0, block: 8, last: true },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -8.5, snare: -8.5, rim: -10, hats: -11, shaker: -14, ride: -15.5, block: -13, congas: -7.5, toms: -9, crash: -19, sub: -13, bass: -6.5, answer: -9.5 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Written where the bass guitar plays them; the sub
// folds every note into F♯1–F2. A note's shape (after the colon):
//   s  slides up into the note from a whole step below
const RIFFS = {
  // A: the pulse. Eighths on D; the octave at the end of the fourth bar
  // and a climb at the end of the eighth are all that happens
  A: `
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D3 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  E2 -   F#2 - A2 -`,
  // B: the shift. Two bars each on D, C and G, an octave marking each
  // second bar, and a climb A–B–C back to D
  B: `
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D3 -  D2 -
  C2 -  C2 -   C2 -  C2 -   C2 -  C2 -   C2 -  C2 -
  C2 -  C2 -   C2 -  C2 -   C2 -  C2 -   C3 -  C2 -
  G1 -  G1 -   G1 -  G1 -   G1 -  G1 -   G1 -  G1 -
  G1 -  G1 -   G1 -  G1 -   G1 -  G1 -   G2 -  G1 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   A1 -  B1 -   C2 -  C2:s -`,
  // C: the pulse in octaves, low and high in turn, and a climb in octaves at the end
  C: `
  D2 -  D3 -   D2 -  D3 -   D2 -  D3 -   D2 -  D3 -
  D2 -  D3 -   D2 -  D3 -   D2 -  D3 -   A2 -  D3 -
  D2 -  D3 -   D2 -  D3 -   D2 -  D3 -   D2 -  D3 -
  D2 -  D3 -   D2 -  D3 -   F#2 - A2 -   D3 -  >E3 -
  C2 -  C3 -   C2 -  C3 -   C2 -  C3 -   C2 -  C3 -
  C2 -  C3 -   C2 -  C3 -   C2 -  C3 -   G2 -  C3 -
  G1 -  G2 -   G1 -  G2 -   G1 -  G2 -   G1 -  G2 -
  G1 -  G2 -   A1 -  A2 -   B1 -  B2 -   C2 -  C3 -`,
};
// Long Straight: the bass alone. The pulse wanders up to G and back, and down to C
const STRAIGHT = `
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   E2 -  F#2 -
  G2 -  G2 -   G2 -  G2 -   G2 -  G2 -   G2 -  G2 -
  G2 -  G2 -   G2 -  G2 -   F#2 - F#2 -  E2 -  E2 -
  D2 -  D2 -   D2 -  D2 -   D2 -  D2 -   D2 -  D2 -
  D2 -  D2 -   D3 -  D2 -   D2 -  D2 -   D3 -  D2 -
  C2 -  C2 -   C2 -  C2 -   C2 -  C2 -   C2 -  C2 -
  C2 -  C2 -   C2 -  C2 -   A1 -  B1 -   C2 -  C2:s -`;
// The second bass guitar: long notes above the pulse, in the bars where the
// line itself does least. Written where it sounds.
const ANSWER = `
  A3 -  -  -   -  -  -  -   -  -  -  -   F#3 - -  -
  D3 -  -  -   -  -  -  -   -  -  -  -   .  .  .  .
  .  .  .  .   .  .  .  .   .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .   E3 -  -  -   F#3 - -  -
  A3 -  -  -   -  -  -  -   -  -  -  -   B3 -  -  -
  A3 -  -  -   -  -  -  -   -  -  -  -   .  .  .  .
  .  .  .  .   .  .  .  .   .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .   D4 -  -  -   C4 -  A3 -`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
// The motorik beat. Every other bar the kick adds a soft push into the next one.
const KICK = ["X... ..x. X... ....", "X... ..x. X... ..o."];
const SNARE = ".... X... .... X...";
const HATS = "X.x. X.x. X.x. X.x."; // straight eighths
const RIDE = "x.x. x.x. x.x. x.x.";
const SHAKER = "xoXo xoXo xoXo xoXo"; // shaken like a tambourine: the off-beat eighth leads
// Woodblock: h the higher note, l a fourth below it
const BLOCK = ["...h .... ..l. ....", ".... ..h. .... .l.h"];
const BLOCK_HITS = { h: 1, l: 2 ** (-5 / 12) };
// Congas: l the low conga (D3), o an open tone (F♯3), S a slap on the high conga (A3)
// (each tuned to a note of the key from what it rings at: about 137.5, 163 and 215 Hz)
const CONGAS = ["..o. ..oS ..o. l.l.", "..o. ..oS .o.o l.S."];
const CONGA_HITS = { l: ["congaLow", 0.8, 146.83 / 137.5], o: ["conga", 0.6, 185 / 163], S: ["congaHigh", 0.65, 220 / 215] };
// Toms double the bass's eighths: l the low tom on F♯2, t and h the high
// tom on A2 and C3
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOMS = ["l.l. l.t. l.l. l.t.", "l.l. l.t. l.l. t.h."];
const TOM_HITS = { l: ["tomLow", 92.5 / 89.6, 0.7], t: ["tom", 110 / 108, 0.7], h: ["tom", 130.81 / 108, 0.65] };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up
const DRUM_CUTOFF = automation([[0, 1800], [8, 3000], [14, 5000], [15.75, 7500], [16, 16000]], { exponential: true });
// The lowpass on the bass guitar. It opens a little with every section,
// closes for the bass's passage alone and opens all through it
const BASS_CUTOFF = automation(
  [
    [0, 260], [8, 320], [15.75, 480], [16, 600], [32, 720], [48, 850], [64, 850], [72, 420], [79.5, 1200], [80, 900],
    [96, 950], [112, 1100], [128, 1200],
  ],
  { exponential: true },
);
// How much of each repeat the echo feeds back: longer tails with the drums
// alone, the bass alone, and after the last hit
const ECHO_FEEDBACK = automation([[0, 0.45], [63, 0.45], [64, 0.62], [79, 0.62], [80, 0.45], [127, 0.45], [128, 0.7]]);
// The send from the whole kit (but the kick) to the echo: up for Engine Alone
const DRUM_SEND = automation([[0, 0.02], [64, 0.02], [65, 0.2], [70, 0.24], [72, 0.02]]);
// The last hit fades under its own echo (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.15], [129.5, 1.15], [132, 0.3]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "bass-electric"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ──────┐
  //   sub, bass, answer ─→ bassBus (ducks under every kick) ───┼→ out ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const out = add(new Tone.Gain(1).toDestination());

  // A dark room
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.8, { preDelay: 0.02, bright: 4500, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  // The echo: three eighth notes long, with a lowpass and a highpass inside
  // its feedback loop, so every repeat comes back darker and thinner
  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 }));
  const echoDelay = add(new Tone.Delay(steps(6), 2));
  const echoDark = add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 }));
  const echoThin = add(new Tone.Filter({ type: "highpass", frequency: 450, rolloff: -12 }));
  const echoFeedback = add(new Tone.Gain(0.45));
  echoIn.chain(echoDelay, echoDark, echoThin, add(new Tone.Gain(0.8)), out);
  echoThin.chain(echoFeedback, echoDelay);
  echoThin.connect(toRoom(0.25));
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to A1,
  // the key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.035,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("A1", 0.16, time, velocity);
    duckBass(time, 0.5, 0.17);
  }

  // Snare and rim go through `throwSend`, a send to the echo that is shut
  // except when a hit is thrown into it
  const backTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  backTone.connect(toRoom(0.18));
  const throwSend = toEcho(0);
  backTone.connect(throwSend);
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 160, rolloff: -24 })), backTone);
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  rimKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 })), backTone);
  // Opens the send for one hit and shuts it again before the next
  function throwInto(time, length = steps(2)) {
    const g = throwSend.gain;
    g.setValueAtTime(0, Math.max(0, time - 0.012));
    g.linearRampToValueAtTime(0.9, time);
    g.setValueAtTime(0.9, time + length - 0.03);
    g.linearRampToValueAtTime(0, time + length);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.07));
  const drumSend = toEcho(0.02);
  kitTone.connect(drumSend);
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const rideKit = part("drums", VOLUME.ride, 350, -0.25);
  const blockKit = part("hand-percussion", VOLUME.block, 400, 0.35);
  blockKit.connect(toEcho(0.2));
  const congaKit = part("hand-percussion", VOLUME.congas, 220, -0.2);
  congaKit.connect(toRoom(0.1));
  const tomKit = part("drums", VOLUME.toms, 220, 0.2);
  tomKit.connect(toRoom(0.1));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.6) => crashKit.play("crash", time, velocity);
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };

  // The beat. `level` scales everything; options switch parts on and off.
  //   throws  a rim on the last off-beat of every fourth bar, thrown into
  //           the echo; in the eighth bar the last snare is thrown instead
  //   push    the snare on every beat (the end of Full Tilt)
  function drums(time, bar, s, { kicks = true, snare = true, hats = 1, open = true, shaker = false, ride = false, block = false, congas = false, toms = false, throws = false, push = false, level = 1 } = {}) {
    const k = velocityAt(KICK[bar % 2], s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(SNARE, s) || (push && s % 4 === 0 ? 0.7 : 0);
    if (snare && sn) {
      snareKit.play("snare", time, sn * level * (0.78 + 0.1 * hash(bar, s, 12)));
      if (throws && bar % 8 === 7 && s === 12) throwInto(time);
    }
    if (throws && bar % 4 === 3 && bar % 8 !== 7 && s === 14) {
      rimKit.play("rim", time, level * 0.85);
      throwInto(time);
    }
    const h = velocityAt(HATS, s);
    // The one fill: every eighth bar the last eighth is an open hat (the
    // next bar's first hat closes it; `open` is false where there is none)
    if (hats > 0 && h) hatKit.play(open && bar % 8 === 7 && s === 14 ? "hatOpen" : "hat", time + late(3, bar, s, 14), hats * level * h * (0.55 + 0.12 * hash(bar, s, 15)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), level * sh * (0.7 + 0.25 * hash(bar, s, 18)));
    const rd = velocityAt(RIDE, s);
    if (ride && rd) rideKit.play(s === 0 ? "bell" : "ride", time + late(4, bar, s, 27), level * rd * (s === 0 ? 0.5 : 0.6 + 0.15 * hash(bar, s, 28)));
    const b = BLOCK_HITS[symbolAt(BLOCK[bar % 2], s)];
    if (block && b) blockKit.play("woodblock", time + late(5, bar, s, 19), level * (0.6 + 0.2 * hash(bar, s, 20)), { rate: b });
    const conga = CONGA_HITS[symbolAt(CONGAS[bar % 2], s)];
    if (congas && conga) congaKit.play(conga[0], time + late(5, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: conga[2] });
    if (toms) tomHit(symbolAt(TOMS[bar % 2], s), time, bar, s, level);
  }

  // ── The basses: a sine sub, the bass guitar and its answer ──
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // The bass guitar: its lows are cut where the sub takes over, and a
  // lowpass (moved by BASS_CUTOFF) keeps it round
  const bassTone = add(new Tone.Filter({ type: "lowpass", frequency: 800, rolloff: -24, Q: 0 }));
  const bass = add(sampler("bass-electric", { volume: VOLUME.bass }));
  bass.chain(add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24, Q: 0 })), bassTone, bassBus);
  bassTone.connect(toEcho(0.05));
  // The answer: a second bass guitar higher up, darkened, mostly heard in the echo
  const answer = add(sampler("bass-electric", { volume: VOLUME.answer, release: 0.3 }));
  answer.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 180, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 1900, rolloff: -24, Q: 0 })),
    bassBus,
  );
  answer.connect(toEcho(0.45));

  const SUB_LOW = 30; // the sub plays every note in F♯1–F2 (46–87 Hz)
  // A note of a line, on the bass guitar and the sub together. The player
  // is a few milliseconds late, leans on the beat's own eighth a little more
  // than the one after it, and never hits twice alike.
  function bassNote(time, line, index, bar, s, { velocity = 1, withSub = true } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    const at = time + late(7, bar, s, 31);
    const length = Math.max(0.08, event.length * step - 0.03);
    const accent = s % 4 === 0 ? 1 : 0.86;
    // [seconds, cents] from the note's start: a scoop into it, then its slides
    const bend = event.shape === "s" ? [[0, -200], [0.08, 0]] : [[0, 0]];
    for (const slide of event.slides) {
      const t = slide.at * step;
      bend.push([t, bend.at(-1)[1]], [Math.min(t + 0.1, length), (slide.midi - event.midi) * 100]);
    }
    bass.triggerAttackRelease(hz(event.midi), length, at, velocity * accent * (0.88 + 0.12 * hash(bar, s, 32)), bend.length > 1 ? { bend } : undefined);
    if (!withSub) return;
    // The sub follows at one level, folded into its octave: a slide goes to the folded note too
    let from = foldInto(event.midi, SUB_LOW);
    sub.triggerAttackRelease(hz(from), length, at, velocity);
    for (const slide of event.slides) {
      const to = foldInto(slide.midi, SUB_LOW);
      const start = at + slide.at * step;
      sub.frequency.setValueAtTime(hz(from), start);
      sub.frequency.exponentialRampToValueAtTime(hz(to), Math.min(start + 0.1, at + length));
      from = to;
    }
  }
  // A long note on the sub alone
  const subHold = (time, midi, bars, velocity) => sub.triggerAttackRelease(hz(foldInto(midi, SUB_LOW)), steps(bars * 16) - 0.05, time, velocity);
  function answerNote(time, index, bar, s, velocity = 0.85) {
    const event = bassAt(ANSWER, index);
    if (!event) return;
    answer.triggerAttackRelease(hz(event.midi), Math.max(0.1, event.length * step - 0.02), time + late(10, bar, s, 33), velocity * (0.85 + 0.15 * hash(bar, s, 34)));
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }: section.bar counts from the
  // start of the section.
  // Whether a part named in info.sections has come in by this bar of its section
  const on = (from, sb) => from !== undefined && sb >= from;

  // Ignition: kick and hats, muffled; then the bass pulse behind a closed
  // filter, then the snare; the sub comes in under the bass at 12
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    drums(time, bar, s, { snare: sb >= 8, throws: sb >= 8, level: 0.85 });
    if (sb >= 4) bassNote(time, RIFFS.A, ((sb + 4) % 8) * 16 + s, bar, s, { velocity: 0.8, withSub: sb >= 12 });
  }

  // Step Forward, Second Gear, Open Road, Overtake, Horizon and Full Tilt (see info.sections)
  function drive({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (section.last && sb >= 16) {
      if (sb > 16 || s !== 0) return;
      // The last hit: kick, snare and crash, thrown into the echo, and the sub on D
      crash(time, 0.6);
      kick(time, 0.95);
      snareKit.play("snare", time, 0.85);
      throwInto(time, steps(3));
      tomHit("l", time, bar, s, 1);
      bass.triggerAttackRelease(hz(38), steps(12), time, 0.9);
      subHold(time, 38, 1.5, 0.8);
      return;
    }
    const index = (sb % 8) * 16 + s;
    const riff = section.riffs[Math.floor(sb / 8) % section.riffs.length];
    if (s === 0 && sb % 8 === 0) crash(time, section.quiet ? 0.35 : sb === 0 ? 0.6 : 0.4);
    const ride = on(section.ride, sb);
    drums(time, bar, s, {
      hats: ride ? 0.5 : 1,
      ride,
      shaker: on(section.shaker, sb),
      block: on(section.block, sb),
      congas: on(section.congas, sb),
      toms: on(section.toms, sb),
      throws: on(section.rim, sb),
      push: section.last && sb >= 12,
      open: !(section.last && sb === 15),
      level: section.quiet ? 0.92 : 1,
    });
    bassNote(time, RIFFS[riff], index, bar, s, { velocity: section.quiet ? 0.88 : 1 });
    if (on(section.answer, sb)) answerNote(time, index, bar, s);
  }

  // Engine Alone: the bass stops and the drums go on, sent into the echo,
  // with toms and congas; a snare is thrown every other bar
  function engine({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.5);
    drums(time, bar, s, { shaker: true, congas: true, toms: true, open: section.bar < section.bars - 1, level: 1.15 });
    if (s === 12 && sb % 2 === 1) throwInto(time);
  }

  // Long Straight: the bass alone, its tone opening as it goes. The shaker
  // finds it after four bars, and the hats for the last two
  function straight({ time, bar, step: s, section }) {
    const sb = section.bar;
    drums(time, bar, s, { kicks: false, snare: false, hats: sb >= 6 ? 0.8 : 0, shaker: sb >= 4, level: 0.85 });
    if (sb % 4 === 0 && s === 4) {
      rimKit.play("rim", time, 0.75);
      throwInto(time);
    }
    bassNote(time, STRAIGHT, sb * 16 + s, bar, s, { velocity: 0.9 });
  }

  const PLAY = { intro, drive, engine, straight };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [BASS_CUTOFF, bassTone.frequency],
    [ECHO_FEEDBACK, echoFeedback.gain],
    [DRUM_SEND, drumSend.gain],
    [FADE_OUT, out.gain],
  ];
  let first = true; // the first step after (re)building: set the lanes, don't glide
  add(
    everyStep(({ time, bar, step: s }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + s / 16;

      // Follow the automation lanes. A lane is only sent when it moves, which
      // keeps the number of scheduled automation events (and the CPU) down.
      for (const [lane, param] of LANES) {
        const value = lane(position);
        if (first) param.setValueAtTime(value, time);
        else if (value !== lane(position - 1 / 16)) param.rampTo(value, step, time);
      }
      first = false;

      PLAY[section.type]({ time, bar, step: s, section });
    }),
  );

  return dispose;
}
