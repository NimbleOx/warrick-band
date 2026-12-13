// ─────────────────────────────────────────────────────────────
//  Mano a Mano: an Afro-Cuban descarga in G Mixolydian, 100 bpm, for hand
//  drums and a plucked upright bass alone.
//
//  A jam between two players: a conguero and a bassist, with the claves
//  keeping them honest. One bar of 16ths holds one son clave, three hits
//  then two. Around it go a cáscara on the rim or the woodblock, the conga
//  tumbao across three drums, maracas, a hand bell as the campana when it
//  gets loud, and high-tuned toms as the timbales. The bass plays an
//  anticipated tumbao: its notes land ahead of the beat and are tied over
//  the bar line, so the root of every chord arrives early. Each player
//  takes a solo, and the breaks (cierres) are in unison: everyone hits
//  together and stops. About 4:10 (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Llamada      the claves alone, then maracas, the cáscara on the rim and the congas
//    8   Tumbao       the bass comes in ahead of the beat: G, C, F, C
//    24  Montuno      a second bass line, a bar to each chord; woodblock and the bell; a cierre
//    40  Quinto       a conga solo over the bass and claves; a cierre
//    56  Contrabajo   the bass solo, over the claves and maracas; the cáscara joins it
//    72  Timbales     the drums alone: timbales over congas, claves and bell, and a roll
//    80  Mambo        the second line, everything, timbal fills; a cierre
//    96  Despedida    the first line once more, a last cierre and one hit together
//
//  Harmony is the bass line's own: G, C, F and C, half a bar each, in the
//  first line; G, F, C and G (D minor on the way back), a bar each, in
//  the second.
//
//  Everything is a recording: hand percussion, a drum kit's toms, rim and
//  crash, and the double bass, plucked. There is no synthesizer in this song
//  and no kick drum, so the bass carries the low end on its own.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, hash, hz, late, symbolAt, velocityAt } from "../lib/bass-music.js";

// Tumbao, Montuno and Mambo share one function: `line` names the bass
// line (see LINES), `cascara` says what plays the cáscara, and the rest
// switch parts on. `cierre` ends the section with the unison break.
export const info = {
  title: "Mano a Mano",
  description:
    "An Afro-Cuban descarga in G Mixolydian for hand drums and a plucked upright bass alone: son clave, cáscara, a conga tumbao and a bass that lands ahead of the beat, with a conga solo, a bass solo and unison breaks.",
  style: "Afro-Cuban descarga", // a short label for the song list
  bpm: 100,
  tags: ["playful", "acoustic", "global", "rhythm-section", "groovy", "fable-5-2"],
  length: 104, // bars: 104 × 240 / 100 ≈ 4:10
  sections: [
    { name: "Llamada", start: 0, type: "intro" },
    { name: "Tumbao", start: 8, type: "groove", line: "A", cascara: "rim", quiet: true },
    { name: "Montuno", start: 24, type: "groove", line: "B", cascara: "block", bell: 8, fills: true, cierre: true },
    { name: "Quinto", start: 40, type: "quinto" },
    { name: "Contrabajo", start: 56, type: "contrabajo" },
    { name: "Timbales", start: 72, type: "timbales" },
    { name: "Mambo", start: 80, type: "groove", line: "B", cascara: "block", bell: 0, fills: true, cierre: true },
    { name: "Despedida", start: 96, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { claves: -14, rim: -11, block: -14, shaker: -12, congas: 5.5, quinto: 2, bell: -17, timbales: -2, crash: -16, bass: -7 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Written where the bass plays them. A line that
// begins with holds is tied over from its own last note (or from the
// pickup that leads into it). A note's shape (after the colon):
//   s  slides up into the note from a whole step below
const LINES = {
  // A: the anticipated tumbao. Each chord's root is played on the last
  // eighth of the half-bar before it and held across; the fifth or third
  // comes on the "and" of two
  A: `
  -  -  -  D2   -  -  C2 -    -  -  -  G1   -  -  F1 -
  -  -  -  A1   -  -  C2 -    -  -  -  E2   -  D2 G1 -
  -  -  -  D2   -  -  C2 -    -  -  -  G1   -  -  F1 -
  -  -  -  A1   -  -  C2 -    -  -  E2 -   D2 -  G1 -
  -  -  -  D2   -  -  C2 -    -  -  -  G2   -  -  F2 -
  -  -  -  A1   -  -  C2 -    -  -  -  E2   -  D2 G1 -
  -  -  -  D2   -  -  C2 -    -  -  -  G1   -  -  F1 -
  -  -  -  A1   -  -  C2 -    -  B1 -  C2   -  D2 G1 -`,
  // B: Montuno and Mambo. A bar to each chord: the fifth, the octave on
  // the fourth beat's push, and the next root early
  B: `
  -  -  -  D2   -  -  G2 -    -  -  -  D2   -  -  F1 -
  -  -  -  C2   -  -  F2 -    -  -  -  A1   -  -  C2 -
  -  -  -  G1   -  -  C2 -    -  -  -  E2   -  -  G1 -
  -  -  -  B1   -  -  D2 -    -  F2 -  E2   -  D2 G1 -
  -  -  -  D2   -  -  G2 -    -  -  -  D2   -  -  F1 -
  -  -  -  C2   -  -  F2 -    -  -  -  A1   -  -  C2 -
  -  -  -  G1   -  -  C2 -    -  -  -  E2   -  -  D2 -
  -  -  -  A1   -  -  D2 -    -  F2 -  D2   -  B1 G1 -`,
  // The bass solo, first half: a singing phrase up the G chord and its answers
  S1: `
  G2 -  -  B2   -  D3 -  -    E3 -  D3 -   B2 -  .  .
  .  .  A2 -   C3 -  -  A2   -  F2 -  .   .  .  D2 E2
  G2 -  -  B2   -  D3 -  -    F3 -  E3 -   D3 -  .  .
  .  .  C3 -   B2 -  A2 -    G2 -  -  -   .  .  D2 -
  F2 -  -  A2   -  C3 -  -    D3 -  C3 -   A2 -  .  .
  .  .  E2 -   G2 -  -  C3   -  B2 -  .   .  .  A2 B2
  C3 -  -  E3   -  D3 -  -    >E3 - D3 -   B2 -  G2 -
  A2 -  B2 -   D3:s - - -    .  .  .  .   .  .  D2 F2`,
  // Second half: busier, with repeated notes, and a run up the scale to the top G
  S2: `
  G2 G2 .  D3   .  G2 B2 -    D3 -  -  .   F3 -  E3 D3
  C3 -  -  .   A2 -  C3 -    F2 -  -  -   .  .  .  .
  G2 G2 .  D3   .  G2 B2 -    D3 -  -  .   G3 -  F3 E3
  D3 -  -  .   B2 -  D3 -    G2 -  -  -   .  .  E2 F2
  F2 F2 .  C3   .  F2 A2 -    C3 -  -  .   E3 -  D3 C3
  C3:s - - -   G2 -  E2 -    C2 -  -  -   .  .  D2 E2
  F2 -  G2 -   A2 -  B2 -    C3 -  D3 -   E3 -  F3 -
  G3 -  -  -   D3 -  B2 -    G2 -  -  -   .  .  .  .`,
};
// The cierre: five hits together, a breath, and the bass alone leading back in
const CIERRE = { hits: "X..X ..X. ..XX ....", bass: `G2 .  .  G2   .  .  F2 .    .  .  F2 G2   .  .  G1 -` };
// The last one climbs the G chord and comes down to the final G (which has the crash)
const ULTIMO = { crash: false, hits: "X..X ..X. X.X. X.X.", bass: `G1 .  .  B1   .  .  D2 .    F2 .  E2 .   D2 .  B1 .` };

// ── Percussion ───────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
const CLAVES = "x..x ..x. ..x. x..."; // the son clave, three then two
// The cáscara (the pattern played on a timbale's shell), turned to fit the clave
const CASCARA = "X.xX .x.X x.X. xX.x";
const SHAKER = "X.xo X.xo X.xo X.xo"; // maracas
// The campana: X the bell's mouth, on the beats, x its body in between
const BELL = "X.xx X.xx X.x. X.xx";
// The conga tumbao: h heel and toe (the soft filler strokes), S a slap, o an
// open tone, l the low conga, which only speaks on the clave's three side
const TUMBAO = ["hhSh lloo hhSh hhoo", "hhSh lloo hhSh hSoo"];
// (the drums are tuned to the mode from what they ring at, about 163, 215 and
// 137.5 Hz: the conga on E3, the high conga on A3, the low one on C3)
const CONGA_HITS = { h: ["conga", 0.2, 164.81 / 163], S: ["congaHigh", 0.88, 220 / 215], o: ["conga", 0.72, 164.81 / 163], l: ["congaLow", 0.8, 130.81 / 137.5] };
// The conga solo, on a higher-tuned drum (the quinto), bar by bar: S a slap,
// o an open tone, l a lower tone, g a ghost, r a roll of two quick strokes.
// It starts sparse and fills up; its sixteenth bar is the cierre.
const SOLO = [
  "S... ..o. .... o.o.", "...S ..o. S... ....", "S... ..o. ..o. o.oS", "...S .oo. S..o ..l.",
  "o.oS ..o. o.oS ..l.", ".S.o .S.o .S.o lS..", "S..S ..S. .oo. S.ll", "..S. oooo S... rr..",
  "SooS ooSo oSoo Soo.", "S.l. S.l. SoSo S.l.", "rrS. ..rr S... ooS.", "oSoo Sooo SooS oo..",
  "S..S ..S. S..S ..S.", "oolo SSoo oolo SSll", "rrrr S.S. rrrr S.So",
];
// (the quinto is the high conga tuned up to C4; its lower tone is the conga on G3)
const QUINTO_HITS = { S: ["congaHigh", 0.95, 261.63 / 215], o: ["congaHigh", 0.6, 261.63 / 215], l: ["conga", 0.75, 196 / 163], g: ["congaHigh", 0.3, 261.63 / 215], r: ["congaHigh", 0.55, 261.63 / 215] };
// Timbales: one tom (it rings at about 108 Hz) tuned up to D3 and G3. H the
// high drum, L the low one, r a roll on the high one
const TIMBAL_HITS = { H: ["tom", 0.85, 196 / 108], L: ["tom", 0.85, 146.83 / 108], r: ["tom", 0.5, 196 / 108] };
// The timbal fill at the end of every fourth bar
const FILL = ".... .... .... HHL.";
// The timbales' eight bars with the drums alone; the last half-bar is the roll into Mambo
const TIMBALES = [
  "H..H ..L. ..H. L...", "..HH .L.. H.L. LL..", "H..H ..L. ..H. L.HH", "L.L. HH.L ..HL .HHL",
  "HLHL ..H. HLHL ..L.", "H.HL .HL. HHLL H.L.", "HHLL HHLL H.H. L.L.", "H.L. HHLL rrrr rrrr",
];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.

// The percussion starts a little covered and opens as the bass arrives
const DRUM_CUTOFF = automation([[0, 3500], [6, 5000], [8, 9000]], { exponential: true });
// The lowpass on the bass: rounder under the band, more of the string for its solo
const BASS_CUTOFF = automation([[0, 1800], [24, 1800], [26, 2200], [55, 2200], [56, 2600], [72, 2600], [80, 2300]], { exponential: true });
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.25], [103.4, 1.25], [104, 0.4]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "contrabass-pizz"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   percussion ─→ drumBus (a lowpass in the intro) ──┐
  //   bass ─→ bassBus ─────────────────────────────────┼→ out ─→ catcher ─→ speakers
  //   room ────────────────────────────────────────────┘
  // Hand drums and a plucked bass are nearly all attack: with nothing held
  // under them the mix would have to sit far below the other songs to keep
  // its peaks in. A fast compressor at the end catches the loudest slaps
  // and plucks. (A Web Audio compressor adds makeup gain of its own, 0.6 of
  // what it takes off at full level; the trim after it removes that.)
  const CATCH = { threshold: -4, ratio: 12 };
  const catchTrim = add(new Tone.Gain(Tone.dbToGain(0.6 * CATCH.threshold * (1 - 1 / CATCH.ratio))).toDestination());
  const catcher = add(new Tone.Compressor({ ...CATCH, knee: 0, attack: 0.002, release: 0.12 }).connect(catchTrim));
  const out = add(new Tone.Gain(1).connect(catcher));

  // A warm room, the size of a small club
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.3, { bright: 6000, dark: 1400 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  drumBus.connect(toRoom(0.1));
  const bassBus = add(new Tone.Gain(1).connect(out));

  // ── Percussion ──────────────────────────────────────────────
  // Every part is played by hand: a few milliseconds late, a different
  // amount each hit, and never twice at the same loudness.
  // Each part: its own copy of a kit, a highpass, and its place left to right
  const part = (name, volume, highpass, pan, lowpass = 9000) => {
    const k = add(kit(name, { volume }));
    k.chain(
      add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })),
      add(new Tone.Filter({ type: "lowpass", frequency: lowpass, rolloff: -12 })),
      add(new Tone.Panner(pan)),
      drumBus,
    );
    return k;
  };
  const clavesKit = part("hand-percussion", VOLUME.claves, 600, 0.35, 7000);
  const rimKit = part("drums", VOLUME.rim, 350, -0.3, 7000);
  const blockKit = part("hand-percussion", VOLUME.block, 400, -0.3, 7000);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 700, -0.4, 8000);
  // The low conga sits in the middle, cut under 110 Hz so its boom stays out
  // of the bass's way; the other two are a little to the left
  const congaKit = part("hand-percussion", VOLUME.congas, 260, -0.1, 6500);
  const tumbaKit = part("hand-percussion", VOLUME.congas, 110, 0, 6500);
  const congaFor = (hit) => (hit === "congaLow" ? tumbaKit : congaKit);
  const quintoKit = part("hand-percussion", VOLUME.quinto, 260, 0.2, 6500);
  quintoKit.connect(toRoom(0.12));
  const timbalKit = part("drums", VOLUME.timbales, 260, 0.25, 7000);
  timbalKit.connect(toRoom(0.12));
  // The hand bell rings for two seconds: a gate after it opens for each
  // stroke and closes again, like the hand that holds a campana damping it
  const bellGate = add(new Tone.Gain(0).connect(drumBus));
  const bellKit = add(kit("hand-percussion", { volume: VOLUME.bell }));
  bellKit.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 500, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })),
    add(new Tone.Panner(0.15)),
    bellGate,
  );
  function bell(time, velocity, mouth) {
    // One bell of the three recorded (it rings at about 1100 Hz), on D6 for the body and A5 for the mouth
    bellKit.play("handBell", time, velocity, { rate: (mouth ? 880 : 1174.66) / 1100, take: 0 });
    const g = bellGate.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.004));
    g.linearRampToValueAtTime(1, time);
    g.setTargetAtTime(0, time + (mouth ? 0.09 : 0.05), 0.045);
  }
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.6) => crashKit.play("crash", time, velocity);

  // One stroke from a table of [hit, velocity, rate]; "r" is two quick strokes.
  // `k` is a kit, or a function that picks the kit for a hit.
  function stroke(k, hits, symbol, time, bar, s, level, salt) {
    const hit = hits[symbol];
    if (!hit) return;
    const at = time + late(7, bar, s, salt);
    const velocity = level * hit[1] * (0.85 + 0.2 * hash(bar, s, salt + 1));
    const drum = typeof k === "function" ? k(hit[0]) : k;
    drum.play(hit[0], at, velocity, { rate: hit[2] });
    if (symbol === "r") drum.play(hit[0], at + step / 2, velocity * 0.85, { rate: hit[2] });
  }

  // The band's percussion. `level` scales everything; options switch parts
  // on and off. `cascara` is "rim", "block" or false; `fill` is the timbal
  // fill at the end of the bar.
  function percussion(time, bar, s, { claves = true, cascara = false, shaker = 1, congas = 1, bell: bells = false, fill = false, level = 1 } = {}) {
    if (claves && velocityAt(CLAVES, s)) clavesKit.play("claves", time + late(3, bar, s, 25), level * (0.62 + 0.12 * hash(bar, s, 26)));
    const c = velocityAt(CASCARA, s);
    if (cascara === "rim" && c) rimKit.play("rim", time + late(5, bar, s, 19), level * c * (0.6 + 0.2 * hash(bar, s, 20)));
    if (cascara === "block" && c) blockKit.play("woodblock", time + late(5, bar, s, 19), level * c * (0.6 + 0.2 * hash(bar, s, 20)), { rate: 1.12 });
    const sh = velocityAt(SHAKER, s);
    if (shaker > 0 && sh) shakerKit.play("shaker", time + late(6, bar, s, 17), shaker * level * sh * (0.7 + 0.25 * hash(bar, s, 18)));
    if (congas > 0) stroke(congaFor, CONGA_HITS, symbolAt(TUMBAO[bar % 2], s), time, bar, s, congas * level, 21);
    const b = velocityAt(BELL, s);
    if (bells && b) bell(time + late(4, bar, s, 29), level * (b === 1 ? 0.8 : 0.5 + 0.1 * hash(bar, s, 30)), b === 1);
    if (fill) stroke(timbalKit, TIMBAL_HITS, symbolAt(FILL, s), time, bar, s, level, 23);
  }

  // Everyone on one hit: the cierres and the last hit
  function together(time, bar, s, level = 1, last = false) {
    congaKit.play("congaHigh", time, level * 0.9, { rate: CONGA_HITS.S[2] });
    tumbaKit.play("congaLow", time, level * 0.8, { rate: CONGA_HITS.l[2] });
    timbalKit.play("tom", time, level * 0.85, { rate: TIMBAL_HITS.H[2] });
    timbalKit.play("tom", time, level * 0.8, { rate: TIMBAL_HITS.L[2] });
    blockKit.play("woodblock", time, level * 0.7, { rate: 1.12 });
    bell(time, level * 0.7, true);
    if (last) crash(time, 0.6);
  }

  // ── The bass: a double bass, plucked ────────────────────────
  // Nothing sits under it: only the rumble below its lowest string is cut,
  // a lowpass (moved by BASS_CUTOFF) keeps it warm, and a compressor evens
  // the plucks out and holds each note up a little longer
  const bassTone = add(new Tone.Filter({ type: "lowpass", frequency: 1500, rolloff: -12 }));
  const bass = add(sampler("contrabass-pizz", { volume: VOLUME.bass, release: 0.22 }));
  bass.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 36, rolloff: -24 })),
    bassTone,
    add(new Tone.Compressor({ threshold: -26, ratio: 4, knee: 6, attack: 0.01, release: 0.2 })),
    bassBus,
  );
  bassTone.connect(toRoom(0.07));

  // How many holds a line begins with: its last note is tied over that far
  const tieOf = (line) => {
    const tokens = line.trim().split(/[\s|]+/);
    const n = tokens.findIndex((token) => token !== "-");
    return n < 0 ? 0 : n;
  };
  // A note of a line. The pushes (the last eighth of each half-bar) are
  // leaned on; the player is a few milliseconds late and never hits twice
  // alike. `tie` is how far a note that ends the line is held into the next.
  // `cut` stops a note at the bar line: before a cierre, which takes the
  // place of the bar a push would be held into.
  function bassNote(time, line, index, bar, s, { velocity = 1, tie = tieOf(line), cut = false } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    const total = line.trim().split(/[\s|]+/).length;
    const tied = event.length + (index + event.length === total ? tie : 0);
    const held = cut ? Math.min(tied, 16 - s) : tied;
    const length = Math.max(0.1, held * step - 0.04);
    const accent = s % 8 === 6 ? 1 : s % 4 === 0 ? 0.92 : 0.84;
    // [seconds, cents] from the note's start: a scoop into it, then its slides
    const bend = event.shape === "s" ? [[0, -200], [0.09, 0]] : [[0, 0]];
    for (const slide of event.slides) {
      const t = slide.at * step;
      bend.push([t, bend.at(-1)[1]], [Math.min(t + 0.11, length), (slide.midi - event.midi) * 100]);
    }
    bass.triggerAttackRelease(hz(event.midi), length, time + late(9, bar, s, 31), velocity * accent * (0.88 + 0.12 * hash(bar, s, 32)), bend.length > 1 ? { bend } : undefined);
  }

  // A cierre bar: the hits together (a crash on the last of them), and
  // the bass with them. `tie` holds the bass's last note into the next
  // section's line.
  function cierre(time, bar, s, figure, { tie = 0, level = 1 } = {}) {
    const v = velocityAt(figure.hits, s);
    if (v) together(time, bar, s, level * v, figure.crash !== false && s === figure.hits.replace(/ /g, "").lastIndexOf("X"));
    if (velocityAt(CLAVES, s)) clavesKit.play("claves", time + late(3, bar, s, 25), 0.6);
    bassNote(time, figure.bass, s, bar, s, { velocity: 1, tie });
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }: section.bar counts from the
  // start of the section.
  const isLastBar = (section) => section.bar === section.bars - 1;
  // The bass's pickup into a tumbao: the root on the last eighth, tied over
  const pickup = (time, bar, s) => {
    if (s === 14) bass.triggerAttackRelease(hz(31), 5 * step - 0.04, time + late(9, bar, s, 31), 0.95);
  };

  // Llamada: the claves alone, then maracas, then the cáscara and the
  // congas; a timbal fill and the bass's pickup in the last bar
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    percussion(time, bar, s, { cascara: sb >= 4 && "rim", shaker: sb >= 2 ? 0.9 : 0, congas: sb >= 4 ? 0.75 : 0, fill: sb === 7, level: 0.9 });
    if (sb === 7) pickup(time, bar, s);
  }

  // Tumbao, Montuno and Mambo (see info.sections)
  function groove({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (section.cierre && isLastBar(section)) return cierre(time, bar, s, CIERRE, { tie: 3 });
    if (s === 0 && sb === 0 && !section.quiet) crash(time, 0.5);
    percussion(time, bar, s, {
      cascara: section.cascara,
      bell: section.bell !== undefined && sb >= section.bell,
      fill: section.fills && sb % 4 === 3,
      level: section.quiet ? 0.9 : 1,
    });
    bassNote(time, LINES[section.line], (sb % 8) * 16 + s, bar, s, { cut: Boolean(section.cierre) && sb === section.bars - 2 });
  }

  // Quinto: the conga solo. The bass and the tumbao sit back under it; the
  // last bar is a cierre, and the bass starts its solo on the next beat
  function quinto({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (isLastBar(section)) return cierre(time, bar, s, CIERRE, { tie: 0 });
    percussion(time, bar, s, { cascara: sb >= 8 && "rim", congas: 0.55, level: 0.9 });
    stroke(quintoKit, QUINTO_HITS, symbolAt(SOLO[sb], s), time, bar, s, 1, 41);
    bassNote(time, LINES.A, (sb % 8) * 16 + s, bar, s, { velocity: 0.85, cut: sb === section.bars - 2 });
  }

  // Contrabajo: the bass solo, over the claves and maracas; the cáscara
  // joins on the rim for the second half
  function contrabajo({ time, bar, step: s, section }) {
    const sb = section.bar;
    percussion(time, bar, s, { cascara: sb >= 8 && "rim", shaker: 0.8, congas: 0, level: 0.85 });
    bassNote(time, sb < 8 ? LINES.S1 : LINES.S2, (sb % 8) * 16 + s, bar, s, { velocity: 1, tie: 0 });
  }

  // Timbales: the drums alone. The timbales play over the congas, claves,
  // woodblock and bell, and roll into Mambo; the bass's pickup comes under the roll
  function timbales({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (s === 0 && sb === 0) crash(time, 0.45);
    percussion(time, bar, s, { cascara: "block", bell: sb >= 4, level: 1 });
    stroke(timbalKit, TIMBAL_HITS, symbolAt(TIMBALES[sb], s), time, bar, s, 0.85 + (isLastBar(section) ? 0.15 * (s / 16) : 0), 43);
    if (isLastBar(section)) pickup(time, bar, s);
  }

  // Despedida: the first line once more, thinner; a last cierre that climbs
  // the chord, and one hit together
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 7) {
      if (s !== 0) return;
      together(time, bar, s, 1, true);
      clavesKit.play("claves", time, 0.6);
      bass.triggerAttackRelease(hz(31), steps(14), time, 1);
      return;
    }
    if (sb === 6) return cierre(time, bar, s, ULTIMO);
    if (s === 0 && sb === 0) crash(time, 0.45);
    percussion(time, bar, s, { cascara: sb < 4 ? "block" : "rim", bell: sb < 2, level: 1 - sb * 0.02 });
    bassNote(time, LINES.A, (sb % 8) * 16 + s, bar, s, { tie: 0 });
  }

  const PLAY = { intro, groove, quinto, contrabajo, timbales, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [BASS_CUTOFF, bassTone.frequency],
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
