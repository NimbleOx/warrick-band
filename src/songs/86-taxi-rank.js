// ─────────────────────────────────────────────────────────────
//  Taxi Rank: gqom in F minor, 127 bpm, for drums and a bowed double bass.
//
//  A minibus rank after dark: engines idling, doors sliding, the rank
//  filling up and emptying. Gqom is Durban club music, raw and patient,
//  and it has no four-on-the-floor: the kick lurches along in threes
//  against the bar's four (the 16ths 0, 3, 6, 10 and 12), low toms and
//  frame drums answer it, a dry shaker counts its own threes on top, and
//  there is a lot of room between the hits. The bass is a double bass
//  played with the bow: long dark notes that swell, and short hard
//  strokes that answer the kick, with a clean sine sub under it for the
//  weight. There is no melody: it builds by drums piling up and dropping
//  out. About 3:47 (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   Engines Idle   shaker and frame drums; the kick from 8 and the bass bowed softly
//    16  First Fares    the lurching kick, toms answering, a long bowed F and three hard strokes; claps at 24
//    32  Doors Slide    the build: toms climbing, the frame drum in 16ths, the bass sliding up a fifth
//    40  Full Load      the drop: everything, with holes knocked in it
//    56  Night Shift    the drums alone, stacking up four bars at a time
//    72  Low Beams      the bass alone: slow soft bowing and slides, the shaker far off
//    80  Doors Again    the build again
//    88  Main Road      a busier line: pairs of hard strokes, octave pops and slides, the kick in threes
//    104 Last Round     the first line once more with everything on
//    112 Rank Empties   the kit thins out, one last stroke
//
//  Harmony is the bass line's own: F for four bars, D♭ falling to C for
//  two, back to F; a G♭ leans on the F now and then.
//
//  Everything but the sub and the kick's body is a recording: the kit's
//  kick, rim and toms (the toms tuned down), frame drums, shaker, claps
//  and woodblock from the hand percussion, an orchestral bass drum and a
//  gong. The bass is a bowed double bass, recorded soft and loud: a quiet
//  note plays the soft recording, a hard stroke the loud one. It goes
//  through a little drive and a lowpass that opens as a note swells, and
//  is cut below 95 Hz, where the sine sub (E1–E♭2) takes over. The kick
//  ducks both.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The three drops share one function: `line` names the bass line (see
// LINES), `kicks` the kick pattern for each bar of four (see KICK), and the
// rest switch parts of the kit on. `stack` makes the kit pile up two bars
// at a time over the first eight bars.
export const info = {
  title: "Taxi Rank",
  description:
    "Gqom in F minor for drums and a bowed double bass: a kick that lurches in threes against the bar, low toms and frame drums answering it, a dry shaker, and long dark bowed notes and hard short strokes over a clean sub.",
  style: "Gqom", // a short label for the song list
  bpm: 127,
  tags: ["dark", "night", "bass-heavy", "rhythm-section", "hypnotic", "fable-5-2"],
  length: 120, // bars: 120 × 240 / 127 ≈ 3:47
  sections: [
    { name: "Engines Idle", start: 0, type: "intro" },
    { name: "First Fares", start: 16, type: "drop", line: "A", kicks: "aaab", stack: true, quiet: true },
    { name: "Doors Slide", start: 32, type: "build" },
    { name: "Full Load", start: 40, type: "drop", line: "A", kicks: "abac", rattle: true },
    { name: "Night Shift", start: 56, type: "drums" },
    { name: "Low Beams", start: 72, type: "alone" },
    { name: "Doors Again", start: 80, type: "build" },
    { name: "Main Road", start: 88, type: "drop", line: "B", kicks: "caca", rattle: true, wood: true },
    { name: "Last Round", start: 104, type: "drop", line: "A", kicks: "abac", rattle: true, wood: true },
    { name: "Rank Empties", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -8, toms: -5, frame: -1, bassDrum: -5, shaker: -9, rattle: -11, clap: -15, rim: -11, wood: -10, gong: -17, sub: -14, bow: -2 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Written in the sub's octave; the bowed bass plays
// them an octave up. A note's shape (after the colon) is the bow stroke:
//   s  a swell: starts quiet and dark, grows and opens across the note
//   h  a hard short stroke (the loud recording)
//   p  bowed softly (the soft recording, which speaks slowly)
//   (none) a plain firm stroke
const LINES = {
  // A: a long F that swells for a bar and a half, then three hard strokes
  // in the gaps the kick leaves
  A: `
  F1:s -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  .  .  Ab1:h . .  G1:h . .  F1:h .
  F1:s -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  .  .  C2:h . .  Bb1:h . .  Ab1 >G1
  Db2:s - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  >C2 - .  .  .  C2:h . .  C2:h .
  F1:s -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  .  .  Eb2:h . .  Db2:h . C2:h Gb1 >F1`,
  // B: a pair of hard strokes just after the kick, an octave pop, and a
  // bowed note that slides, twice round
  B: `
  .  F1:h F1:h . .  .  .  F2:h Ab1 - -  >G1 .  .  F1:h .
  .  F1:h F1:h . .  .  .  F2:h Bb1 - -  >C2 .  .  Ab1:h G1:h
  .  F1:h F1:h . .  .  .  F2:h Ab1 - -  >G1 .  .  F1:h .
  .  C2:h C2:h . .  .  .  C2:h Db2:s - - -  -  -  >C2 -
  .  Db2:h Db2:h . . .  .  Db2:h Ab1 - - >Bb1 . .  Db2:h .
  .  Db2:h Db2:h . . .  .  Db2:h C2 - -  >Bb1 . .  Ab1:h G1:h
  .  F1:h F1:h . .  .  .  F2:h Ab1 - -  >G1 .  .  F1:h .
  .  Eb2:h Eb2:h . . .  .  Eb2:h Db2:s - - -  >C2 - Gb1 >F1`,
  // Low Beams: the bass alone, bowed softly, sliding a long way slowly
  ALONE: `
  F1:p -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  >Ab1 - -  -  .  .
  G1:p -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >Gb1 - -  -  >F1 -  .  .
  Db2:s - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >C2 -  -  -  -  -  .  .
  F1:s -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  .  .  .  .`,
  // Engines Idle: soft long notes, and two of the strokes once at the end
  IDLE: `
  F1:p -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  F1:p -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >Gb1 - -  -  >F1 -  .  .
  F1:p -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  F1:s -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  .  .  Ab1:h . .  G1:h . .  .  .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
// The kick, never four on the floor: a the lurch (0, 3, 6, 10, 12), b the
// same with a push at the end, c threes all the way, d the bare bones
const KICK = { a: "X..x ..x. ..x. x...", b: "X..x ..x. ..x. x.x.", c: "X..x ..x. .x.. x..x", d: "X... ..x. .... x..." };
// Low toms answering in the kick's gaps, tuned down onto the key's notes
// (the low tom rings at about 89.6 Hz, the high tom at 108): L and l the
// low tom on C2 and E♭2, t and T the high tom on F2 and A♭2
const TOMS = [".... .... l... ..L.", ".... .l.. l... .tlL"];
const TOM_HITS = { L: ["tomLow", 65.4 / 89.6, 0.9], l: ["tomLow", 77.8 / 89.6, 0.8], t: ["tom", 87.3 / 108, 0.75], T: ["tom", 103.8 / 108, 0.7] };
// Frame drums: f the open drum, m muted
const FRAME = ["..m. f... .m.. ..m.", "..m. f..m .m.. f.m."];
// The shaker counts threes against the four: an accent, a rest, a ghost
const SHAKER = "X.oX .oX. oX.o X.oX";
// A rattle: three quick shakes of a slowed-down shaker
const RATTLE = [".... .... .... ....", ".... ...x .... ....", ".... .... .... ....", ".... ...x .... ..x."];
// Claps and rims off the beat, never on two and four
const CLAP = [".... ...x .... .x..", ".... ...x .... .x.x"];
const RIM = [".x.. .... .x.. ....", ".x.. .... .x.. ..x."];
// The woodblock, two notes: h as recorded, l a fourth down
const WOOD = ["...h ..l. .... h...", "...h ..l. .h.. l..h"];
const WOOD_RATES = { h: 1, l: 2 ** (-5 / 12) };
// The last bar of every eight: the kick stops and the toms roll down into a hole
const FILL = { toms: "T.t. T.tl t.ll LL..", clap: ".... ...x ..x. x..." };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; it is far off in Low Beams
const DRUM_CUTOFF = automation(
  [[0, 4000], [8, 4500], [14, 6000], [15.75, 9000], [16, 16000], [72, 16000], [72, 2200], [79.75, 5000], [80, 16000]],
  { exponential: true },
);
// How dark the bowed bass is: a factor on its lowpass, under the bow strokes' own moves
const BOW_TONE = automation([[0, 0.55], [16, 0.8], [32, 0.85], [40, 1], [72, 1], [72, 0.7], [80, 0.85], [88, 1], [112, 1], [118, 0.6]]);
// Thins the whole mix out at the end of a build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 220], [40, 20], [85, 20], [87.75, 220], [88, 20]],
  { exponential: true },
);
// The last stroke fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.12], [118.5, 1.12], [120, 0.15]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "orchestral-percussion", "contrabass"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, kit ─→ drumBus (lowpass in the intro) ─────────────┐
  //   sub, bowed bass ─→ bassBus (ducks under every kick) ─────┼→ out ─→ mixHighpass ─→ speakers
  //   room ────────────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A concrete room, short and dark, fed by send gains. The song is nearly dry.
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 280, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.1, { bright: 4500, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a long sine under it that falls to C2, the
  // key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("C2", 0.26, time, velocity);
    duckBass(time, 0.3, 0.2);
  }

  // The rest of the kit is played by hand: a few milliseconds behind the
  // beat, a different amount each hit. Dark: nothing above 7 kHz.
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.08));
  // Each part of the kit: its own copy, a highpass, and its place left to
  // right (the low drums stay in the middle)
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const tomKit = part("drums", VOLUME.toms, 60, 0);
  tomKit.connect(toRoom(0.1));
  const frameKit = part("hand-percussion", VOLUME.frame, 90, 0);
  frameKit.connect(toRoom(0.12));
  const boomKit = part("orchestral-percussion", VOLUME.bassDrum, 40, 0);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 700, -0.3);
  const rattleKit = part("hand-percussion", VOLUME.rattle, 500, 0.35);
  const clapKit = part("hand-percussion", VOLUME.clap, 500, 0.1);
  clapKit.connect(toRoom(0.25));
  const rimKit = part("drums", VOLUME.rim, 300, 0.3);
  rimKit.connect(toRoom(0.15));
  const woodKit = part("hand-percussion", VOLUME.wood, 400, -0.35);
  woodKit.connect(toRoom(0.15));
  // The gong marks the drops, low and quiet, and swells backwards into them
  const gongKit = add(kit("orchestral-percussion", { volume: VOLUME.gong }));
  gongKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 150, rolloff: -24 })), add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })), drumBus);
  const gong = (time, velocity = 0.5) => gongKit.play("gong", time, velocity);
  const swellInto = (time, length, velocity = 0.5) => gongKit.play("gong", Math.max(0, time - length), velocity, { reverse: length });

  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(6, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };
  // Three quick shakes, a 32nd apart, dying away
  const rattle = (time, bar, s, level = 1) => {
    for (let i = 0; i < 3; i++) rattleKit.play("shaker", time + (i * step) / 2 + late(4, bar, s, 30 + i), level * (0.85 - 0.22 * i), { rate: 0.62 });
  };

  // The beat. `level` scales everything; options switch parts on and off.
  // `kicks` is a pattern's letter (see KICK) or false.
  function drums(time, bar, s, { kicks = "a", toms = true, frame = false, shaker = 1, rattles = false, claps = false, rim = false, wood = false, fill = false, level = 1 } = {}) {
    if (fill) {
      // The kick stops after the one, the toms roll down, and the last two 16ths are a hole
      if (s === 0) kick(time, level);
      tomHit(symbolAt(FILL.toms, s), time, bar, s, level * (0.8 + 0.012 * s));
      // The roll ends in 32nds
      if (s === 12 || s === 13) tomHit("L", time + step / 2, bar, s + 16, level * 0.7);
      if (claps && velocityAt(FILL.clap, s)) clapKit.play("claps", time + late(4, bar, s, 26), level * 0.8);
      if (shaker && s < 14 && velocityAt(SHAKER, s)) shakerKit.play("shaker", time + late(5, bar, s, 17), shaker * level * velocityAt(SHAKER, s) * 0.8);
      return;
    }
    const k = kicks ? velocityAt(KICK[kicks], s) : 0;
    if (k) kick(time, k * level);
    if (toms) tomHit(symbolAt(TOMS[bar % 2], s), time, bar, s, level);
    const f = symbolAt(FRAME[bar % 2], s);
    if (frame && (f === "f" || f === "m")) frameKit.play(f === "f" ? "frameDrum" : "frameDrumMuted", time + late(6, bar, s, 21), level * (f === "f" ? 0.8 : 0.6) * (0.85 + 0.2 * hash(bar, s, 22)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(5, bar, s, 17), shaker * level * sh * (0.7 + 0.25 * hash(bar, s, 18)));
    if (rattles && velocityAt(RATTLE[bar % 4], s)) rattle(time, bar, s, level);
    if (claps && velocityAt(CLAP[bar % 2], s)) clapKit.play("claps", time + late(4, bar, s, 26), level * (0.7 + 0.15 * hash(bar, s, 27)));
    const r = velocityAt(RIM[bar % 2], s);
    if (rim && r) rimKit.play("rim", time + late(5, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const w = WOOD_RATES[symbolAt(WOOD[bar % 2], s)];
    if (wood && w) woodKit.play("woodblock", time + late(5, bar, s, 28), level * (0.6 + 0.2 * hash(bar, s, 29)), { rate: w });
  }

  // ── The basses: a sine sub and the bowed double bass ────────
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.09 }));
  sub.connect(bassBus);
  const SUB_VOICE = [{ synth: sub, pitch: (m) => foldInto(m, 28) }];

  // The double bass → a little drive, like a small amp pushed (a bowed
  // string's wave is all spikes: this rounds them off and adds some growl)
  // → a gain that the swells move → a highpass that leaves the bottom to the
  // sub → a lowpass that keeps it dark → its level. Dry, but for a breath of
  // the room. (The recordings are mono. The drive sets its own level
  // whatever goes in, so the level is set after it.)
  const bow = add(sampler("contrabass", { release: 0.14, volume: 6 }));
  const bowSwell = add(new Tone.Gain(1));
  const bowTone = add(new Tone.Filter({ type: "lowpass", frequency: 1400, rolloff: -24, Q: 0 }));
  const bowOut = add(new Tone.Volume(VOLUME.bow).connect(bassBus));
  bow.chain(
    add(new Tone.Distortion({ distortion: 0.1, oversample: "4x" })),
    bowSwell,
    add(new Tone.BiquadFilter({ type: "highpass", frequency: 95, Q: -3.01 })),
    add(new Tone.BiquadFilter({ type: "highpass", frequency: 95, Q: -3.01 })),
    bowTone,
    bowOut,
  );
  bowOut.connect(toRoom(0.06));

  // The note of a line that starts on this 16th, on the bowed bass and the
  // sub (or the bass alone). `tone` is how open the bass's lowpass is (0–1).
  function bassNote(time, line, index, { tone = 1, velocity = 1, withSub = true, subLevel = 1 } = {}) {
    const event = bassAt(LINES[line], index);
    if (!event) return;
    const { shape } = event;
    const hard = shape === "h";
    // The bow takes a moment to bite, so a stroke starts a little ahead of its beat
    const at = Math.max(0, time - (hard ? 0.035 : 0.02));
    // A hard stroke is a 16th and a half long whatever the line says
    const length = (hard ? Math.max(1.5, event.length) : event.length) * step - 0.02 + (time - at);
    // Slides: the recording is bent, in cents from the note it started on
    const bend = [];
    let from = 0;
    for (const slide of event.slides) {
      const start = time - at + slide.at * step;
      const cents = (slide.midi - event.midi) * 100;
      bend.push([start, from], [Math.min(start + (shape === "p" || shape === "s" ? 2 : 0.7) * step, length), cents]);
      from = cents;
    }
    // Soft notes play the soft recording, everything else the loud one
    const strike = shape === "p" ? 0.5 : hard ? 0.9 : shape === "s" ? 0.8 : 0.85;
    bow.triggerAttackRelease(hz(event.midi + 12), length, at, strike * velocity, bend.length ? { bend } : {});

    // The swell: quiet and dark, growing and opening for three quarters of the note
    const gain = bowSwell.gain;
    const cutoff = bowTone.frequency;
    gain.cancelAndHoldAtTime(at);
    cutoff.cancelAndHoldAtTime(at);
    if (shape === "s") {
      gain.linearRampToValueAtTime(0.4, at + 0.02);
      gain.linearRampToValueAtTime(1, at + length * 0.75);
      cutoff.linearRampToValueAtTime(700 * tone, at + 0.02);
      cutoff.exponentialRampToValueAtTime(2000 * tone, at + length * 0.75);
    } else {
      gain.linearRampToValueAtTime(hard ? 1 : 0.9, at + 0.02);
      cutoff.linearRampToValueAtTime((hard ? 2100 : shape === "p" ? 1000 : 1500) * tone, at + 0.02);
    }

    // The sub under it: one steady level; under a hard stroke it holds for two 16ths
    if (withSub) playBass(SUB_VOICE, hard && event.length < 2 ? { ...event, length: 2 } : event, time, step, { velocity: subLevel, gap: 0.03, glide: shape === "p" || shape === "s" ? 2 * step : 0.7 * step });
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, tone }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and tone is how open the bowed bass's lowpass is just now.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Engines Idle: the shaker and frame drums, the big drum on the ones from 4, the
  // kick's bare bones and the bass bowed softly at 8 (the sub at 12), the rim at 12
  function intro({ time, bar, step: s, section, tone }) {
    const sb = section.bar;
    drums(time, bar, s, { kicks: sb >= 8 && "d", toms: sb >= 12, frame: true, shaker: 0.8, rim: sb >= 12, fill: sb === 15, level: 0.85 });
    if (sb >= 4 && sb < 8 && s === 0) boomKit.play("bassDrum", time, 0.6);
    if (sb >= 8) bassNote(time, "IDLE", (sb - 8) * 16 + s, { tone, velocity: 0.9, withSub: sb >= 12 });
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // Doors Slide: the drums pile up (toms climbing, the frame drum in 16ths,
  // claps) while one long note slides up a fifth; then the kick stops, and a breath
  function build({ time, bar, step: s, section, progress, tone }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.55);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 4) bassNote(time, "A", (sb % 2) * 16 + s, { tone });
    else if (sb === 4 && s === 0) {
      // Two long bows on F, harder and harder; the second climbs to C
      bow.triggerAttackRelease(hz(41), steps(32), time, 0.85);
      bowSwell.gain.cancelAndHoldAtTime(time);
      bowSwell.gain.linearRampToValueAtTime(0.35, time + 0.02);
      bowSwell.gain.linearRampToValueAtTime(1, time + steps(56));
      bowTone.frequency.cancelAndHoldAtTime(time);
      bowTone.frequency.linearRampToValueAtTime(500 * tone, time + 0.02);
      bowTone.frequency.exponentialRampToValueAtTime(2100 * tone, time + steps(56));
      playBass(SUB_VOICE, { midi: 29, length: 60, slides: [{ at: 32, midi: 36 }] }, time, step, { velocity: 1, gap: 0.03, glide: steps(26) });
    } else if (sb === 6 && s === 0) {
      bow.triggerAttackRelease(hz(41), steps(28), time, 1, { bend: [[0, 0], [steps(26), 700]] });
    }
    drums(time, bar, s, { kicks: sb < 6 && (sb % 2 ? "b" : "a"), toms: sb < 4, frame: sb < 4, shaker: 0.8 + 0.2 * progress, rim: sb >= 2 && sb < 6, level: 0.9 });
    // The frame drum: eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 2 : 1;
    if (every && s % every === 0) frameKit.play(s % 4 === 0 ? "frameDrum" : "frameDrumMuted", time + late(5, bar, s, 31), 0.35 + 0.5 * progress);
    // The toms climb under it for the last four bars, a step every two beats
    if (sb >= 4 && (s % 4 === 0 || s % 4 === 3)) tomHit(["L", "L", "l", "l", "t", "t", "T", "T"][(sb - 4) * 2 + Math.floor(s / 8)], time, bar, s, 0.6 + 0.4 * progress);
    if (sb >= 6 && s % 4 === 2) clapKit.play("claps", time, 0.4 + 0.4 * progress);
  }

  // First Fares, Full Load, Main Road and Last Round (see info.sections)
  function drop({ time, bar, step: s, section, tone }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const phrase = Math.floor(sb / 8);
    const index = pb * 16 + s;
    // The kit piles up two bars at a time when the section says so
    const on = (fromBar) => !section.stack || sb >= fromBar;
    // A hole in the fourth bar of a phrase: the kick and toms stop for its second half
    const hole = pb === 3 && s >= 8 && !section.quiet;
    // The last bar of a phrase: the toms roll down and leave a hole that only the bass plays through
    const fill = pb === 7;

    if (s === 0 && pb === 0) gong(time, section.quiet ? 0.35 : 0.55);
    // The big drum under the first kick of every other bar, once the phrase is going
    if (s === 0 && pb % 2 === 0 && !section.quiet) boomKit.play("bassDrum", time, 0.55);
    drums(time, bar, s, {
      kicks: !hole && section.kicks[pb % 4],
      toms: !hole,
      frame: on(2),
      rattles: section.rattle && (phrase > 0 || section.bars <= 8),
      claps: section.stack ? sb >= 8 : pb >= 2 || phrase > 0,
      rim: on(4),
      wood: section.wood && (phrase > 0 || pb >= 4 || section.bars <= 8),
      fill,
      level: section.quiet ? 0.92 : 1,
    });
    bassNote(time, section.line, index, { tone });
  }

  // Night Shift: the drums alone. Frame drums, toms, shaker and woodblock
  // with the big drum on the ones; the kick's bare bones and the rim at 4;
  // the kick in threes and the claps at 8; rattles at 12
  function drumsAlone({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) gong(time, 0.45);
    if (s === 0 && (sb < 8 || sb % 2 === 0)) boomKit.play("bassDrum", time, sb >= 8 ? 0.6 : 0.8);
    drums(time, bar, s, {
      kicks: sb >= 8 ? (sb % 2 ? "a" : "c") : sb >= 4 && "d",
      frame: true,
      rattles: sb >= 12 || sb % 4 === 3,
      claps: sb >= 8,
      rim: sb >= 4,
      wood: true,
      fill: sb === 7 || sb === 15,
      level: 1.05,
    });
  }

  // Low Beams: the bass alone, bowed softly, the shaker far off from 4,
  // the frame drum finding its way back at 6
  function alone({ time, bar, step: s, section, tone }) {
    const sb = section.bar;
    bassNote(time, "ALONE", sb * 16 + s, { tone, subLevel: 0.7 });
    if (sb >= 4) drums(time, bar, s, { kicks: false, toms: false, frame: sb >= 6, shaker: 0.7, level: 0.8 });
  }

  // Rank Empties: the first line as the kit thins out, then one last stroke
  function outro({ time, bar, step: s, section, tone }) {
    const sb = section.bar;
    if (sb >= 6) {
      if (sb > 6 || s !== 0) return;
      // The last stroke: kick, the big drum, the gong, and a hard F left to ring
      gong(time, 0.5);
      kick(time, 0.9);
      boomKit.play("bassDrum", time, 0.6);
      bow.triggerAttackRelease(hz(41), steps(20), time, 1);
      bowSwell.gain.cancelAndHoldAtTime(time);
      bowSwell.gain.linearRampToValueAtTime(1, time + 0.02);
      playBass(SUB_VOICE, { midi: 29, length: 20, slides: [] }, time, step, { velocity: 0.8, gap: 0.05 });
      return;
    }
    if (s === 0 && sb === 0) gong(time, 0.45);
    // The line stops two beats before the last stroke
    if (sb < 5 || s < 8) bassNote(time, "A", (sb % 4) * 16 + s, { tone, withSub: sb < 4 });
    drums(time, bar, s, { kicks: sb < 5 ? "a" : "d", toms: sb < 4, frame: sb < 5, shaker: 1 - sb * 0.1, claps: sb < 2, rim: sb < 3, level: 1 - sb * 0.04 });
  }

  const PLAY = { intro, build, drop, drums: drumsAlone, alone, outro };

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
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, tone: BOW_TONE(position) });
    }),
  );

  return dispose;
}
