// ─────────────────────────────────────────────────────────────
//  Negative Space: minimal drum & bass in B♭ minor, 170 bpm, for drums
//  and a plucked upright bass alone.
//
//  In a drawing, negative space is the paper left bare around the
//  figure, and here it is most of the bar. The bass is a recorded
//  upright bass played pizzicato: a few plucked notes, each left to ring
//  into the gap after it, some of them sliding to the next note the way
//  a finger slides up the string. Under the long notes, and only those,
//  a clean sine sub takes over the bottom octave and holds after the
//  pluck has died away. The kit is as spare: a kick, a rimshot or a soft
//  snare, ghost notes, and hat and claves ticks. Half-time passages (the
//  rim alone on the third beat) are set against full two-step ones, and
//  every eighth bar empties out in its second half. Section by section a
//  part is added and another taken away. About 3:45 (bar numbers count
//  from 0, like info.sections and the automation lanes; the player shows
//  +1):
//
//    0   Blank Page         claves and hat ticks, a rimshot on three; single plucked notes; the kick at 8, the sub at 12
//    16  Outline            half-time: kick, rim, ticks; the first line, ghost notes at 24
//    32  Figure             two-step: a soft snare on two and four, off-beat hats; the second line, with answers an octave up
//    48  Ground             half-time again and barer: two-bar notes that slide while the sub holds them
//    64  Margin             drums alone at full two-step, a part added every four bars
//    80  White Space        the bass alone: the upright's own tune; ticks and a rim under its second half
//    96  Silhouette         two-step, the second line, a low tom at 104
//    112 Contour            the long sliding notes under four bars of half-time, then four of two-step, and again
//    128 Figure and Ground  the first and second lines, eight bars each, with all the kit there is
//    144 Erasure            half-time; a part is rubbed out every four bars; one last note
//
//  Harmony is the bass line's own, in B♭ minor: B♭, with G♭, A♭ and F
//  under it, and D♭, E♭ and F above.
//
//  The drums and the bass are recordings (a kit, hand percussion, and an
//  upright bass plucked on every other note from E1 to B3), with a short
//  synth body under the recorded kick. The sub is a sine, in F1–E2 (one
//  slide in the figure dips a step below, to E♭1). The
//  notes it plays under have the upright cut below about 95 Hz, so the two
//  don't double; the other notes carry their own lows.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassLine, ducker, foldInto, hash, hz, late, playBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The grooves share one function. `feel` is "half" (rim on the third
// beat), "two" (two-step: snare on two and four) or "both" (four bars of
// each, turn about); `lines` names the bass line for each 8 bars (see
// LINES). The rest say from which bar of the section a part plays; a part
// not named stays out.
export const info = {
  title: "Negative Space",
  description:
    "Minimal drum & bass in B♭ minor for a spare kit and a plucked upright bass: a few notes left to ring and slide into the gaps, a clean sine sub under the long ones, half-time against two-step, and silence as part of the groove.",
  style: "Minimal drum & bass", // a short label for the song list
  bpm: 170,
  tags: ["chill", "night", "acoustic", "rhythm-section", "hypnotic", "fable-5-2"],
  length: 160, // bars: 160 × 240 / 170 ≈ 3:46
  sections: [
    { name: "Blank Page", start: 0, type: "intro" },
    { name: "Outline", start: 16, type: "groove", feel: "half", lines: ["A"], ticks: 0, ghosts: 8 },
    { name: "Figure", start: 32, type: "groove", feel: "two", lines: ["B"], hats: 0, ghosts: 0, ticks: 8 },
    { name: "Ground", start: 48, type: "groove", feel: "half", lines: ["C"], ticks: 8 },
    { name: "Margin", start: 64, type: "drums" },
    { name: "White Space", start: 80, type: "solo" },
    { name: "Silhouette", start: 96, type: "groove", feel: "two", lines: ["B"], hats: 0, ghosts: 0, ticks: 0, toms: 8 },
    { name: "Contour", start: 112, type: "groove", feel: "both", lines: ["C"], hats: 0, ghosts: 0, ticks: 4, shaker: 8 },
    { name: "Figure and Ground", start: 128, type: "groove", feel: "two", lines: ["A", "B"], hats: 0, ghosts: 0, ticks: 0, shaker: 0, toms: 0 },
    { name: "Erasure", start: 144, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -9, snare: -5, rim: -6, ghost: -5.5, hats: -7, ticks: -7.5, shaker: -10, toms: -2, crash: -20, sub: -12.5, upright: 1.5 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">Db2" slides the
// sounding note there. Written where the upright plays them. A plucked
// note rings on through the rests after it, until the next note; the
// written length only says how long the note is meant, and a note meant for
// three 16ths or more gets the sine sub under it (folded into F1–E2),
// which holds for exactly that long.
// A letter after a note's colon says how long its slides take:
//   (none) a finger's quick slide     s  a beat     l  half a bar
const LINES = {
  // A: the outline. One long B♭, then almost nothing; a pluck or two in
  // the next bar, and a slide up to end each four
  A: `
  Bb1 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  Db2 .  .  .  .  .  Ab1 -  -  -
  Bb1 -  -  -  -  -  .  .  .  .  .  .  .  .  F2 .
  .  .  .  .  .  .  .  .  Gb1 - -  -  >Ab1 - - -
  Bb1 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  Db2 .  .  .  .  .  Eb2 -  -  -
  Gb1 -  -  -  -  -  -  -  .  .  .  .  .  .  Bb2 .
  F1 -  -  -  -  -  >Ab1 - - -  .  .  .  .  .  .`,
  // B: the figure. The kick's two notes on B♭, a third above, and in the
  // even bars an answer an octave up that slides down a step
  B: `
  Bb1 -  -  .  .  .  .  Bb1 .  .  Db2 -  .  .  .  .
  .  .  .  .  .  .  F2 .  Eb2 .  .  .  Db2 - >C2 -
  Bb1 -  -  .  .  .  .  Bb1 .  .  Ab1 -  .  .  Bb2 Ab2
  .  .  .  .  .  .  .  .  Gb1 - -  -  -  -  >F1 -
  Eb2 -  -  .  .  .  .  Eb2 .  .  Db2 -  .  .  .  .
  .  .  .  .  .  .  Bb2 .  Ab2 .  .  .  F2 -  >Eb2 -
  Gb1 -  -  .  .  .  .  Gb1 .  .  Ab1 -  .  .  Db3 Bb2
  .  .  .  .  .  .  .  .  F1 -  -  -  -  -  >C2 -`,
  // C: the ground. Notes two bars long: the pluck starts each and the sub
  // carries it, sliding slowly near the end
  C: `
  Bb1:s - - -  -  -  -  -  -  -  -  -  >Db2 - - -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  Gb1:s - - -  -  -  -  -  -  -  -  -  >F1 - -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  Ab1 .
  Bb1:l - - -  -  -  -  -  >F1 - -  -  -  -  -  -
  -  -  -  -  >Ab1 - - -  .  .  .  .  .  .  .  .
  Eb2:s - - -  -  -  -  -  >Db2 - - -  -  -  -  -
  >C2 - -  -  -  -  -  -  .  .  .  .  F2 .  Db2 .`,
  // D: White Space. The upright's own tune, up to F and back, with two
  // slow slides and a last note left to ring for a bar and a half
  D: `
  Bb1 -  -  -  .  .  Db2 .  F2 -  -  .  .  .  Eb2 Db2
  Bb1 -  -  -  -  -  -  -  .  .  .  .  Ab1 .  Bb1 .
  Gb1 -  -  -  .  .  Bb1 .  Db2 - -  .  .  .  Eb2 F2
  Ab1:s - - -  >Bb1 - - -  .  .  .  .  .  .  .  .
  Bb1 -  -  -  .  .  Db2 .  F2 -  -  .  .  .  Ab2 F2
  Eb2 -  -  -  -  -  -  -  .  .  .  .  Db2 .  C2 .
  Gb1:l - - -  -  -  -  -  >F1 - -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .`,
};
// How long a note's slides take, in 16ths (see above); without a letter, 0.13 s
const SLIDE_STEPS = { s: 4, l: 8 };
// A note meant for at least this many 16ths gets the sub under it
const SUB_FROM = 3;
// What the upright's compressor takes off is put back after it, in dB
const UPRIGHT_MAKEUP = 0.5;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two bars each.
// Ticks are claves: l as recorded, h a fourth higher.
// Half-time: a kick on one, the rimshot alone on three
const HALF = {
  kick: ["X... .... .... ....", "X... .... ..x. ...."],
  backbeat: ".... .... X... ....",
  ghost: [".... ..g. .... .g..", ".... ..g. .... ..og"],
  hat: [".... x... .... x...", ".... x... .... x.o."],
  ticks: ["..h. .... .... ..l.", "..h. .... .l.. ...."],
  toms: [".... .... .... ....", ".... .... .... .l.."],
};
// Two-step: kicks on one and the "and" of three, a soft snare on two and four
const TWO = {
  kick: ["X... .... ..x. ....", "X... .... ..x. ...x"],
  backbeat: ".... X... .... X...",
  ghost: [".... ..g. .g.. ...g", ".g.. ..g. .... .g.o"],
  hat: ["..x. ..x. ..x. ..x.", "..x. ..xo ..x. ..x."],
  ticks: [".... .... ...h ....", "...l .... .... ...."],
  toms: [".... .... .... ....", ".... .... .... .l.."],
};
const TICK_RATES = { l: 1, h: 2 ** (5 / 12) };
const SHAKER = "g.gg g.gg g.gg g.go";
// The second half of every eighth bar is left empty but for four ghost
// notes that get louder into the next downbeat
const ROLL = [0.28, 0.36, 0.48, 0.62];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit starts a little muffled and opens up
const DRUM_CUTOFF = automation(
  [[0, 2600], [12, 5000], [15.75, 9000], [16, 16000]],
  { exponential: true },
);
// The upright's lowpass: fingers only at first, the string's full tone from Outline on
const UPRIGHT_TONE = automation(
  [[0, 700], [12, 1100], [16, 2400], [144, 2400], [158, 900]],
  { exponential: true },
);
// The passage for drums alone is turned up: a kit this spare would sound
// small without its bass (the jumps fall in the gaps around it)
const DRUM_LEVEL = automation([[0, 1], [63.75, 1], [64, 1.35], [79.75, 1.35], [80, 1]]);
// The last note fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [158.5, 1], [160, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "contrabass-pizz"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, rim, kit ─→ drumBus (lowpass in the intro) ─┐
  //   upright, sub ─→ bassBus (dips under every kick) ─────────┼→ out ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const out = add(new Tone.Gain(1).toDestination());

  // A dark room with a long tail (there is space for it), and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(2.4, { bright: 4500, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 450, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.45, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to F2,
  // the key's fifth and above where the sub plays
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("F2", 0.14, time, velocity);
    duckBass(time, 0.3, 0.14);
  }

  // The backbeat. Two-step: the recorded snare played softly (its soft
  // recordings, not a loud one turned down) with a rimshot on top.
  // Half-time: the rimshot alone, into the room and the echo.
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.25));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(160, "highpass")), snareTone);
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  const rimTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  rimKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 })), rimTone);
  rimTone.connect(toRoom(0.3));
  rimTone.connect(toEcho(0.22));
  // The basses dip a little under either, for a moment: a rimshot's spike
  // on top of a ringing bass note is the mix's highest peak
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity * 0.55);
    rimKit.play("rim", time + 0.002, velocity * 0.5);
    duckBass(time, 0.7, 0.07);
  }
  function rimshot(time, velocity = 1) {
    rimKit.play("rim", time, velocity);
    duckBass(time, 0.6, 0.07);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick and the backbeat stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.1));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const ghostKit = part("drums", VOLUME.ghost, 200, 0.1);
  const hatKit = part("drums", VOLUME.hats, 500, 0.25);
  const tickKit = part("hand-percussion", VOLUME.ticks, 600, -0.35);
  tickKit.connect(toEcho(0.35));
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, 0.35);
  const tomKit = part("drums", VOLUME.toms, 220, -0.15);
  tomKit.connect(toRoom(0.2));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.4));
  // A reversed crash that swells up into `time`: the only cymbal in the song
  const swellInto = (time, length, velocity = 0.4) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  const ghost = (time, bar, s, velocity) => ghostKit.play("ghost", time + late(6, bar, s, 21), velocity * (0.8 + 0.3 * hash(bar, s, 22)));

  // The beat. `feel` picks half-time or two-step; the options switch parts
  // on and off; `level` scales everything. `hole` empties the second half of
  // the bar: no kick or backbeat, and the ghost notes' roll on the last beat.
  function beat(time, bar, s, { feel = "half", kicks = true, backbeat = true, ghosts = false, hats = false, ticks = false, shaker = false, toms = false, hole = false, level = 1 } = {}) {
    const g = feel === "two" ? TWO : HALF;
    const b = bar % 2;
    const empty = hole && s >= 8;
    const k = velocityAt(g.kick[b], s);
    if (kicks && k && !empty) kick(time, k * level);
    const bb = velocityAt(g.backbeat, s);
    if (backbeat && bb && !empty) (feel === "two" ? snare : rimshot)(time, bb * level);
    if (empty) {
      if (s >= 12) ghost(time, bar, s, ROLL[s - 12] * level);
      return;
    }
    const gh = velocityAt(g.ghost[b], s);
    if (ghosts && gh) ghost(time, bar, s, gh * level);
    const h = velocityAt(g.hat[b], s);
    if (hats && h) hatKit.play("hat", time + late(3, bar, s, 14), level * h * (0.4 + 0.2 * hash(bar, s, 15)));
    const rate = TICK_RATES[symbolAt(g.ticks[b], s)];
    if (ticks && rate) tickKit.play("claves", time + late(4, bar, s, 25), level * (0.55 + 0.2 * hash(bar, s, 26)), { rate });
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), level * sh * (0.8 + 0.3 * hash(bar, s, 18)));
    if (toms && symbolAt(g.toms[b], s) === "l") tomKit.play("tomLow", time + late(5, bar, s, 23), level * (0.65 + 0.15 * hash(bar, s, 24)), { rate: 87.31 / 89.6 }); // on F2, the key's fifth
  }

  // ── The bass: a plucked upright and a sine sub ──────────────
  // The upright is two copies of the same recordings. Notes that have the
  // sub under them play on `uprightThin`, cut below 95 Hz so the two don't
  // double; the rest play on `uprightFull` and carry their own lows. (Two
  // fixed filters, because moving one under a ringing note makes a thump.)
  // Then, for both: a little less boom and a broad lift around 800 Hz,
  // where the fingers and the wood are (the recording is dark, and would
  // vanish on small speakers), and a lowpass for the string's tone
  const uprightFull = add(sampler("contrabass-pizz", { volume: VOLUME.upright, release: 0.3 }));
  const uprightThin = add(sampler("contrabass-pizz", { volume: VOLUME.upright, release: 0.3 }));
  const uprightIn = add(new Tone.Gain(1));
  uprightFull.chain(add(new Tone.Filter({ type: "highpass", frequency: 38, rolloff: -24 })), uprightIn);
  uprightThin.chain(add(new Tone.Filter({ type: "highpass", frequency: 95, rolloff: -24 })), uprightIn);
  const uprightBoom = add(new Tone.Filter({ type: "lowshelf", frequency: 220, gain: -3 }));
  const uprightWood = add(new Tone.Filter({ type: "peaking", frequency: 800, Q: 0.7, gain: 10 }));
  const uprightTone = add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 }));
  // A compressor, as on any recorded bass: it holds the pluck's spike down
  // and lets the ring after it come up, so the notes last into the gaps
  const uprightSqueeze = add(new Tone.Compressor({ threshold: -28, ratio: 4, attack: 0.004, release: 0.15, knee: 8 }));
  const uprightLevel = add(new Tone.Gain(Tone.dbToGain(UPRIGHT_MAKEUP)));
  uprightIn.chain(uprightBoom, uprightWood, uprightTone, uprightSqueeze, uprightLevel, bassBus);
  uprightLevel.connect(toRoom(0.12));
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.12 }));
  sub.envelope.attack = 0.02;
  sub.connect(bassBus);
  const SUB_VOICE = [{ synth: sub, pitch: (m) => foldInto(m, 29) }];

  // How many 16ths until the next note of a line starts (the line goes
  // round): a plucked note rings that long
  function ringOf(events, index) {
    for (let n = 1; n <= 32; n++) if (events[(index + n) % 128]) return n;
    return 32;
  }
  // The note of a line that starts on this 16th. The upright plays it a few
  // milliseconds late and never twice at the same strength, and lets it
  // ring until the next note. A slide is a bend of the recording, as far in
  // cents as the line moves. A long note (see SUB_FROM) gets the sub.
  function bassNote(time, bar, s, line, index, { velocity = 1, withSub = true } = {}) {
    const events = bassLine(line);
    const event = events[index];
    if (!event) return;
    const at = time + late(9, bar, s, 31);
    const glide = SLIDE_STEPS[event.shape] ? SLIDE_STEPS[event.shape] * step : 0.13;
    const bend = [];
    let cents = 0;
    event.slides.forEach((slide, i) => {
      const start = slide.at * step;
      const until = (event.slides[i + 1]?.at ?? event.length) * step;
      bend.push([start, cents]);
      cents = (slide.midi - event.midi) * 100;
      bend.push([Math.max(start + 0.01, Math.min(start + glide, until)), cents]);
    });
    const ring = Math.max(event.length, Math.min(ringOf(events, index), 20)) * step - 0.02;
    // The upright gives up its bottom octave to the sub where the sub plays
    const long = withSub && event.length >= SUB_FROM;
    (long ? uprightThin : uprightFull).triggerAttackRelease(hz(event.midi), ring, at, velocity * (0.78 + 0.22 * hash(bar, s, 32)), bend.length ? { bend } : undefined);
    if (long) playBass(SUB_VOICE, event, at, step, { velocity, gap: 0.03, glide });
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }: section.bar counts from the
  // start of the section.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Blank Page: claves and hat ticks, a rimshot on three from bar 4; the
  // first line on the upright alone, its tone closed; the kick at 8, the
  // sub at 12
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    beat(time, bar, s, { kicks: sb >= 8, backbeat: sb >= 4, hats: true, ticks: true, ghosts: sb >= 12, hole: sb === 7 || sb === 15, level: 0.8 });
    bassNote(time, bar, s, LINES.A, (sb % 8) * 16 + s, { velocity: 0.6, withSub: sb >= 12 });
  }

  // Outline, Figure, Ground, Silhouette, Contour and Figure and Ground (see info.sections)
  function groove({ time, bar, step: s, section }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const feel = section.feel === "both" ? (Math.floor(sb / 4) % 2 === 0 ? "half" : "two") : section.feel;
    const line = LINES[section.lines[Math.floor(sb / 8) % section.lines.length]];
    const on = (from) => from !== undefined && sb >= from;
    // Into the passage for drums alone, a swell fills the empty half bar
    if (isLastBar(section) && s === 8 && info.sections[section.index + 1]?.type === "drums") swellInto(time + steps(8), steps(8), 0.35);
    beat(time, bar, s, { feel, ghosts: on(section.ghosts), hats: on(section.hats), ticks: on(section.ticks), shaker: on(section.shaker), toms: on(section.toms), hole: pb === 7 });
    bassNote(time, bar, s, line, pb * 16 + s);
  }

  // Margin: drums alone at full two-step. Kick and snare; ghost notes and
  // hats at 4; ticks and the tom at 8; the shaker at 12
  function drums({ time, bar, step: s, section }) {
    const sb = section.bar;
    beat(time, bar, s, { feel: "two", ghosts: sb >= 4, hats: sb >= 4, ticks: sb >= 8, toms: sb >= 8, shaker: sb >= 12, hole: sb % 8 === 7 });
  }

  // White Space: the upright's tune twice, alone, then with ticks and a
  // rimshot on three; a swell into Silhouette
  function solo({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.4);
    if (sb >= 8) beat(time, bar, s, { kicks: false, backbeat: sb < 15, ticks: true, level: 0.85 });
    bassNote(time, bar, s, LINES.D, (sb % 8) * 16 + s, { velocity: 0.95 });
  }

  // Erasure: half-time and the first line; a part is rubbed out every four
  // bars; one last note, left to ring
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb >= 14) {
      if (sb > 14 || s !== 0) return;
      // The last note: a kick, a pluck and the sub on B♭
      kick(time, 0.9);
      bassNote(time, bar, s, "Bb1 - - - - - - - - - - - - - - - - - - - - - - -", 0, { velocity: 0.95 });
      return;
    }
    beat(time, bar, s, { kicks: sb < 12, hats: sb < 4, ghosts: sb < 8, ticks: sb < 8, hole: sb % 8 === 7, level: 1 - sb * 0.02 });
    bassNote(time, bar, s, LINES.A, (sb % 8) * 16 + s, { velocity: 0.95, withSub: sb < 12 });
  }

  const PLAY = { intro, groove, drums, solo, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [DRUM_LEVEL, drumBus.gain],
    [UPRIGHT_TONE, uprightTone.frequency],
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
