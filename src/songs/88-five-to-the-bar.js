// ─────────────────────────────────────────────────────────────
//  Five to the Bar: Jersey club in F♯ minor, 140 bpm, for drums and an
//  808-style bass alone.
//
//  Jersey club counts five kicks to the bar where house counts four: on
//  the 16ths 0, 4, 8, 11 and 14, so the last two fall early and the bar
//  trips forward into the next one. Everything here hangs off that. Claps
//  on two and four, hats and a shaker, a woodblock and a rim poking
//  through, and tuned toms that roll at the ends of phrases, the rolls
//  and the kick stuttering in 32nds. The arrangement keeps stopping and
//  starting: half a bar of nothing, then back in. The bass is one voice
//  in two layers, like a drum machine's long tuned kick: a clean sine
//  that drops onto each note from above and slides between some, and a
//  driven layer an octave up so the line is still there on small
//  speakers. It follows the kicks, then answers them. About 3:26 (bar
//  numbers count from 0, like info.sections and the automation lanes;
//  the player shows +1):
//
//    0   Count In         claps, shaker and off-beat hats; the five kicks from 4; the bass's top layer alone from 8
//    16  First Five       the kit opens, the first bass line on the kicks
//    32  Wind Up          the build: the kick doubles up, eighths, 16ths, 32nds; toms climb; the bass slides up
//    40  Bounce           the drop: the first line, then a second that answers the kicks
//    56  Hands Only       the drums alone: claps, toms, woodblock, the kick finding its five again
//    64  Low End          the bass alone: long notes that fall and slide
//    72  Wind Up Again    the build again
//    80  Five to the Bar  the second line, then the first, the toms' tune under it, more stops
//    96  Run It Back      both lines, everything on, hats rolling
//    112 Last Count       the kit thins out, one last hit
//
//  Harmony is the bass line's own: F♯ minor (or F♯ and B, or F♯ and A)
//  for four bars, D for two, then E and C♯.
//
//  The kick, claps, hats, shaker, rim, woodblock, toms and crash are
//  recordings; the kick has a short synth body under it. The bass is two
//  synths built below: the sine (E1–E♭2), never driven, and a saw an
//  octave above it, driven and then darkened. The kick ducks both.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, hz, late, playBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The four drops share one function: `riffs` names the bass line for each
// 8 bars (see RIFFS), `kicks` the kick pattern for each bar of four (see
// KICK), `chop` adds the one-beat stops, and the rest switch parts of the
// kit on.
export const info = {
  title: "Five to the Bar",
  description:
    "Jersey club in F♯ minor for drums and an 808-style bass alone: five kicks to every bar, claps on two and four, tom rolls and kicks that stutter in 32nds, sudden half-bar stops, and a long sine bass with a driven layer on top that drops onto its notes, follows the kicks and answers them.",
  style: "Jersey club", // a short label for the song list
  bpm: 140,
  tags: ["playful", "bass-heavy", "rhythm-section", "dance", "groovy", "fable-5-2"],
  length: 120, // bars: 120 × 240 / 140 ≈ 3:26
  sections: [
    { name: "Count In", start: 0, type: "intro" },
    { name: "First Five", start: 16, type: "drop", riffs: ["A"], kicks: "ffpf", quiet: true },
    { name: "Wind Up", start: 32, type: "build" },
    { name: "Bounce", start: 40, type: "drop", riffs: ["A", "B"], kicks: "ffpf", wood: true },
    { name: "Hands Only", start: 56, type: "drums" },
    { name: "Low End", start: 64, type: "alone" },
    { name: "Wind Up Again", start: 72, type: "build" },
    { name: "Five to the Bar", start: 80, type: "drop", riffs: ["B", "A"], kicks: "ffpf", chop: true, toms: true },
    { name: "Run It Back", start: 96, type: "drop", riffs: ["A", "B"], kicks: "ffpf", chop: true, toms: true, wood: true, roll: true },
    { name: "Last Count", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3.5, kickBody: -9, clap: -20.5, snare: -12.5, hats: -11, shaker: -14, rim: -13, wood: -12, toms: -6, crash: -19, sub: -12, mid: -4.5 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">B1" slides the
// sounding note there. Written in the sine's octave; the driven layer
// plays an octave up. Every note drops onto its pitch from a fourth above
// in a few hundredths of a second, like a tuned kick drum. A note marked
// ":f" falls: its slide takes two or three 16ths instead of a moment.
const RIFFS = {
  // A: on the five kicks, with an answer at the end of every other bar
  A: `
  F#1 - -  .  F#1 - .  .  F#1 - .  F#1 - .  A1 -
  F#1 - -  .  F#1 - .  C#2 >B1 - . A1 -  .  G#1 -
  F#1 - -  .  F#1 - .  .  F#1 - .  F#1 - .  A1 -
  B1 -  -  .  B1 -  .  D2 >C#2 - - -  .  .  .  .
  D2 -  -  .  D2 -  .  .  D2 -  .  D2 -  .  C#2 -
  D2 -  -  .  D2 -  .  F#2 >E2 - . D2 -  .  C#2 -
  E1 -  -  .  E1 -  .  .  E1 -  .  E1 -  .  G#1 -
  C#2 - -  .  C#2 - .  .  C#2:f - >G#1 - .  .  .  .`,
  // B: on the one, then in the gaps between the kicks
  B: `
  F#1 - A1 -  .  .  F#1 - .  C#2 - .  B1 -  .  .
  F#1 - A1 -  .  .  F#1 - .  C#2 >E2 . C#2 B1 . G#1
  F#1 - A1 -  .  .  F#1 - .  C#2 - .  B1 -  .  .
  A1 -  C#2 - .  .  A1 -  .  G#1:f - >E1 - .  .  .
  D2 -  F#1 - .  .  D2 -  .  A1 -  .  D2 -  .  .
  D2 -  F#1 - .  .  D2 -  .  C#2 >B1 . A1 F#1 . E1
  E1 -  G#1 - .  .  E1 -  .  B1 -  .  E2 -  .  .
  C#2 - F1 -  .  .  C#2 - .  G#1 - -  .  .  .  .`,
  // Low End: the bass alone. Long notes that fall, and a short reply
  C: `
  F#1:f - - -  -  -  -  -  -  -  -  -  >A1 - -  -
  -  -  .  .  C#2 - >B1 - A1 -  -  -  .  .  .  .
  F#1:f - - -  -  -  -  -  -  -  -  -  >E1 - -  -
  -  -  .  .  G#1 - >A1 - B1 -  -  -  .  .  .  .
  D2:f - -  -  -  -  -  -  -  -  -  -  >C#2 - - -
  -  -  .  .  A1 -  >B1 - C#2 - -  -  .  .  .  .
  E1:f - -  -  -  -  -  -  -  -  -  -  >G#1 - - -
  -  -  .  .  C#2 - -  -  >G#1 - - -  .  .  .  .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
// The five kicks (f); p pushes a sixth in at the end, s leaves out the second
// (the drops push in their third and seventh bars, where no stop or extra clap is in the way)
const KICK = { f: "X... x... x..x ..x.", p: "X... x... x..x ..xx", s: "X... .... x..x ..x." };
// Claps on two and four, with an extra one after the four every other bar
const CLAP = [".... X... .... X...", ".... X... .... X..o"];
// Hats in eighths, or only the off-beats
const HATS = { eighths: "x.X. x.X. x.X. x.X.", offbeat: "..x. ..x. ..x. ..x." };
const SHAKER = "goxo goxo goxo goxo";
const RIM = ["...x .... .x.. ....", "...x .... .x.. ...x"];
// The woodblock, two notes: h a fourth above l
const WOOD = ["..h. ..h. .... ..l.", "..h. ..h. ..hh ..l."];
const WOOD_RATES = { h: 2 ** (5 / 12), l: 1 };
// The toms' tune: one tom (it rings at A2) tuned onto F♯2, G♯2, B2, C♯3 and E3
const TOM_TUNE = { a: -3, b: -1, c: 2, d: 4, e: 7 };
const TOMS = ["..c. .... ..a. ....", "..c. ...d ..a. .b.."];
// The roll at the end of every eight bars: the second half of the bar,
// 16ths down the tune, the last four of them doubled into 32nds
const ROLL = "edcd cbaa";
// Hands Only: a second pair of hands clapping round the kicks
const HANDS = ["x..x ..x. ..x. x...", "x..x ..x. .x.x ..x."];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; it is closed a little for Low End
const DRUM_CUTOFF = automation(
  [[0, 4000], [8, 4500], [14, 6000], [15.75, 9000], [16, 16000], [64, 16000], [64, 3500], [71.75, 7000], [72, 16000]],
  { exponential: true },
);
// The lowpass after the driven layer: closed in the intro, opening into each drop
const MID_CUTOFF = automation(
  [
    [0, 500], [8, 500], [16, 900], [32, 1100], [39.75, 2100], [40, 1700], [56, 1900], [64, 1100], [72, 1200],
    [79.75, 2100], [80, 1800], [96, 2000], [112, 2000], [118, 600],
  ],
  { exponential: true },
);
// Thins the whole mix out at the end of a build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 220], [40, 20], [77, 20], [79.75, 220], [80, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.04], [118.5, 1.04], [120, 0.15]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, kit ─→ drumBus (lowpass in the intro) ───────┐
  //   sine, driven layer ─→ bassBus (ducks under every kick) ──┼→ out ─→ mixHighpass ─→ speakers
  //   room ────────────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small hard room, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(0.9, { bright: 5500, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to C♯2,
  // the key's fifth (on the root it would sum with the bass into peaks).
  // Short, so five of them (and the stutters) stay apart.
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.13, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("C#2", 0.11, time, velocity);
    duckBass(time, 0.35, 0.12);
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
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.07));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const rimKit = part("drums", VOLUME.rim, 300, 0.3);
  const woodKit = part("hand-percussion", VOLUME.wood, 500, -0.35);
  woodKit.connect(toRoom(0.12));
  // The second pair of hands: several people clapping, to the left
  const handsKit = part("hand-percussion", VOLUME.clap, 500, -0.2);
  handsKit.connect(toRoom(0.2));
  const tomKit = part("drums", VOLUME.toms, 220, 0.1);
  tomKit.connect(toRoom(0.12));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const semitones = TOM_TUNE[symbol];
    if (semitones !== undefined) tomKit.play("tom", time + late(4, bar, s, 23), level * 0.8 * (0.85 + 0.2 * hash(bar, s, 24)), { rate: 2 ** (semitones / 12) });
  };

  // A stutter: `count` hits inside one 16th (2 makes 32nds). play(time, i) plays each.
  const stutter = (time, count, play) => {
    for (let i = 0; i < count; i++) play(time + (i * step) / count, i);
  };
  // The tom roll over the second half of a bar (see ROLL), louder as it goes
  function roll(time, bar, s, level = 1) {
    const symbol = symbolAt(ROLL, s - 8);
    const loud = level * (0.6 + 0.05 * (s - 8));
    stutter(time, s >= 12 ? 2 : 1, (t, i) => tomHit(symbol, t, bar, s + 16 * i, loud * (i ? 0.85 : 1)));
  }
  // The kick stuttering back in over the last two 16ths of a bar: four 32nds, each harder
  function kickStutter(time, s, level = 1) {
    if (s >= 14) stutter(time, 2, (t, i) => kick(t, level * (0.45 + 0.15 * ((s - 14) * 2 + i))));
  }

  // The beat. `level` scales everything; options switch parts on and off.
  // `kicks` is a pattern's letter (see KICK) or false; `hats` a pattern's
  // name (see HATS) or false.
  function drums(time, bar, s, { kicks = "f", claps = true, hats = "eighths", hatRoll = false, shaker = 1, rim = false, wood = false, tune = false, hands = false, level = 1 } = {}) {
    const k = kicks ? velocityAt(KICK[kicks], s) : 0;
    if (k) kick(time, k * level);
    const c = velocityAt(CLAP[bar % 2], s);
    if (claps && c) clap(time, c * level);
    const h = hats ? velocityAt(HATS[hats], s) : 0;
    // With hatRoll, the hats double into 32nds over the bar's last two 16ths
    if (hatRoll && s >= 14) stutter(time, 2, (t, i) => hatKit.play("hat", t, level * (0.35 + 0.08 * ((s - 14) * 2 + i))));
    else if (h) hatKit.play("hat", time + late(3, bar, s, 14), level * h * (0.55 + 0.15 * hash(bar, s, 15)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    const r = velocityAt(RIM[bar % 2], s);
    if (rim && r) rimKit.play("rim", time + late(4, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const w = WOOD_RATES[symbolAt(WOOD[bar % 2], s)];
    if (wood && w) woodKit.play("woodblock", time + late(4, bar, s, 25), level * (0.6 + 0.2 * hash(bar, s, 26)), { rate: w });
    if (tune) tomHit(symbolAt(TOMS[bar % 2], s), time, bar, s, level * 0.8);
    if (hands && velocityAt(HANDS[bar % 2], s)) handsKit.play("claps", time + late(6, bar, s, 27), level * (0.65 + 0.2 * hash(bar, s, 28)));
  }

  // ── The bass: a sine, and a driven layer an octave above ────
  // The sine: on quickly and held at one level, like a long tuned kick.
  // Never driven, and always in the middle.
  const sub = add(
    new Tone.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.005, decay: 0.1, sustain: 1, release: 0.07 }, volume: VOLUME.sub }).connect(bassBus),
  );
  // The top layer: a saw, a touch slower to speak → drive → a flat lowpass that the song opens
  // and closes → a highpass that leaves the bottom to the sine → its level.
  // (The drive evens out what goes into it, so the level is set after it. A
  // lowpass or highpass Q is in dB and flat is -3; Tone.Filter refuses a
  // negative Q, so these are plain biquads.)
  const flat = (type, frequency) => add(new Tone.BiquadFilter({ type, frequency, Q: -3.01 }));
  const mid = add(new Tone.Synth({ oscillator: { type: "sawtooth" }, envelope: { attack: 0.012, decay: 0.25, sustain: 0.5, release: 0.06 }, volume: -8 }));
  const midTone = [flat("lowpass", 1700), flat("lowpass", 1700), flat("lowpass", 1700)];
  // The highpass takes the fundamental out of the layer's lowest notes and leaves
  // the higher ones whole, so a gain after it makes up the difference, note by note
  const midEven = add(new Tone.Gain(1));
  mid.chain(add(new Tone.Distortion({ distortion: 0.5, oversample: "4x" })), ...midTone, flat("highpass", BASS_SPLIT), flat("highpass", BASS_SPLIT), midEven, add(new Tone.Volume(VOLUME.mid)), bassBus);
  // Up to 4 dB more for a note at or under F♯2, none from D3 up
  const evenOut = (midi) => 10 ** ((4 * Math.min(1, Math.max(0, (hz(50) - hz(midi)) / (hz(50) - hz(42))))) / 20);
  const VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 28) },
    { synth: mid, pitch: (m) => m + 12 },
  ];

  // One bass note on both layers. Each drops onto its pitch from a fourth
  // above in 35 ms; a note that falls (":f") takes its slides slowly.
  function boom(time, event, velocity = 1, glide = event.shape === "f" ? 2.5 * step : 0.08) {
    playBass(VOICES, event, time, step, { velocity, gap: 0.02, glide });
    midEven.gain.setTargetAtTime(evenOut(event.midi + 12), time, 0.004);
    for (const { synth, pitch } of VOICES) {
      const to = hz(pitch(event.midi));
      synth.frequency.setValueAtTime(to * 2 ** (5 / 12), time);
      synth.frequency.exponentialRampToValueAtTime(to, time + 0.035);
    }
  }
  // The note of a line that starts on this 16th
  function bassNote(time, line, index, { velocity = 1, top = false } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    if (!top) return boom(time, event, velocity);
    // The top layer alone (the intro)
    playBass(VOICES.slice(1), event, time, step, { velocity, gap: 0.02 });
    midEven.gain.setTargetAtTime(evenOut(event.midi + 12), time, 0.004);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Count In: claps, shaker and off-beat hats; the five kicks and the rim at 4; the
  // bass's top layer alone, behind its closed filter, at 8
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
    if (sb >= 8) bassNote(time, RIFFS.A, (sb - 8) * 16 + s, { velocity: 0.85, top: true });
    // The first roll, into First Five
    if (sb === 15 && s >= 8) return roll(time, bar, s, 0.8);
    drums(time, bar, s, { kicks: sb >= 4 && (sb % 4 === 3 ? "p" : "f"), hats: "offbeat", shaker: 0.8, rim: sb >= 4, level: 0.85 });
  }

  // Wind Up: the first line, then the root on every kick while the kick
  // doubles up (eighths, 16ths, 32nds) and the toms climb; the bass slides
  // up a fifth, and a breath
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 4) {
      bassNote(time, RIFFS.A, sb * 16 + s);
      drums(time, bar, s, { kicks: "f", rim: true, level: 0.9 });
      return;
    }
    const loud = 0.5 + 0.5 * progress;
    if (last && s >= 8) {
      // Half a bar for the slide: F♯ up to C♯
      if (s === 8) boom(time, { midi: 30, length: 4, slides: [{ at: 0.4, midi: 37 }] }, 1, 3.2 * step);
      return;
    }
    // The kick and the bass together: every eighth for two bars, every 16th for one, then 32nds
    const every = sb < 6 ? 2 : 1;
    if (s % every === 0) {
      stutter(time, last ? 2 : 1, (t) => kick(t, loud * (last ? 0.7 : 0.85)));
      boom(time, { midi: 30, length: every, slides: [] }, 0.8 + 0.2 * progress);
    }
    if (s % 8 === 4) clap(time, loud);
    if (velocityAt(HATS.eighths, s)) hatKit.play("hat", time + late(3, bar, s, 14), 0.5 + 0.3 * progress);
    // The toms climb the tune for the last two bars
    if (sb >= 6 && s % 2 === 0) tomHit(["a", "a", "b", "c", "c", "d", "d", "e"][(sb - 6) * 4 + Math.floor(s / 4)], time, bar, s, 0.6 + 0.3 * progress);
  }

  // First Five, Bounce, Five to the Bar and Run It Back (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const phrase = Math.floor(sb / 8);
    const index = pb * 16 + s;
    const riff = section.riffs[phrase % section.riffs.length];
    const level = section.quiet ? 0.92 : 1;

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.7 : 0.5);
    // The bass plays through the stops (its lines have rests of their own there)
    bassNote(time, RIFFS[riff], index);

    // The stops. In the fourth bar, half a bar of nothing, and the kick stutters back in
    if (pb === 3 && s >= 8) return kickStutter(time, s, level);
    // In the eighth bar, the toms roll through the second half, with a clap on the four
    if (pb === 7 && s >= 8) {
      if (s === 8) kick(time, level);
      if (s === 12) clap(time, 0.9 * level);
      return roll(time, bar, s, level);
    }
    // With `chop`, the last beat of the second and sixth bars is only claps, doubling into 32nds
    if (section.chop && pb % 4 === 1 && s >= 12) {
      if (s === 12) clap(time, level);
      else if (s >= 14) stutter(time, 2, (t, i) => clapKit.play("clap", t, level * (0.3 + 0.1 * ((s - 14) * 2 + i))));
      return;
    }
    drums(time, bar, s, {
      kicks: section.kicks[pb % 4],
      hats: section.quiet && sb < 8 ? "offbeat" : "eighths",
      hatRoll: section.roll && pb % 4 === 2, // the third and seventh bars, which no stop cuts short
      rim: !section.quiet || sb >= 8,
      wood: section.wood && phrase % 2 === 1,
      tune: section.toms && phrase % 2 === 1,
      level,
    });
  }

  // Hands Only: the drums alone. A second pair of hands, the toms' tune and
  // the woodblock round a kick that leaves out its second beat; the five
  // kicks at 4; the same stops as the drops
  function drumsAlone({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.5);
    // With no bass over them the drums can be played harder
    const level = 1.25;
    if (sb === 3 && s >= 8) return kickStutter(time, s, level);
    if (sb === 7 && s >= 8) {
      if (s === 8) kick(time, level);
      if (s === 12) clap(time, 0.9 * level);
      return roll(time, bar, s, level);
    }
    drums(time, bar, s, { kicks: sb < 4 ? "s" : sb % 2 ? "p" : "f", rim: true, wood: true, tune: true, hands: true, hatRoll: sb >= 4 && sb % 2 === 1, level });
  }

  // Low End: the bass alone, long notes that fall; a clap on the four and
  // off-beat hats find it at 4, and the kick stutters into the build
  function alone({ time, bar, step: s, section }) {
    const sb = section.bar;
    bassNote(time, RIFFS.C, sb * 16 + s, { velocity: 0.65 });
    if (sb >= 4) {
      if (s === 12) clap(time, 0.6);
      if (velocityAt(HATS.offbeat, s)) hatKit.play("hat", time + late(3, bar, s, 14), 0.5);
    }
    if (isLastBar(section)) kickStutter(time, s, 0.9);
  }

  // Last Count: the first line as the kit thins out, then one last hit
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb >= 6) {
      if (sb > 6 || s !== 0) return;
      // The last hit: kick, clap, crash, a low tom, and the bass on F♯ left to ring
      crash(time, 0.5);
      kick(time, 0.9);
      clap(time, 0.7);
      tomHit("a", time, bar, s, 0.9);
      boom(time, { midi: 30, length: 20, slides: [] }, 0.9);
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    // The line's last two bars come round early, then the kick stutters into the last hit
    bassNote(time, RIFFS.A, (sb < 4 ? sb : sb + 2) * 16 + s);
    if (sb === 5 && s >= 8) return kickStutter(time, s, 0.9);
    drums(time, bar, s, { kicks: sb < 4 ? "f" : "s", claps: sb < 5, hats: sb < 4 ? "eighths" : "offbeat", shaker: sb < 2 ? 1 : 0, rim: sb < 3, level: 1 - sb * 0.04 });
  }

  const PLAY = { intro, build, drop, drums: drumsAlone, alone, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    ...midTone.map((filter) => [MID_CUTOFF, filter.frequency]),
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
