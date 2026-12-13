// ─────────────────────────────────────────────────────────────
//  Bloco do Sol: sambass in A minor, 174 bpm.
//
//  "The sun's street band" (a bloco is a carnival band that plays
//  through the streets): a Rio morning that ends up on the beach. A
//  nylon guitar comps bossa chords over rolling breaks, a shaker, congas
//  and a two-tone woodblock keep samba time around them, and a flute
//  sings a hook that steps down the circle of fifths. Before the last
//  drop the breaks stop and the percussion takes over as a batucada.
//  About four and a quarter minutes (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Alvorada      dawn: the guitar alone, the percussion gathers, the breaks creep in
//    24  Concentração  the build (the band gathering): a snare roll on the dominant, a riser, a breath
//    32  Bloco do Sol  the drop: the warm reese, the breaks and the bossa; the flute's hook at 48
//    64  Beira-Mar     the switch (the seafront): a bouncier line, congas, the flute answers
//    80  Batucada      no breaks: surdos, caixa, tamborim and repinique, calls and a stop
//    104 Esquenta      the build again (the warm-up), the street band still playing
//    112 Carnaval      a line that glides root to root, the hook, then the answer with a trumpet
//    144 Sol a Pino    high noon: the first line, the hook in flute and trumpet, everything playing
//    160 Pôr do Sol    sunset: the bass leaves, then the drums; the guitar and flute play out
//
//  Harmony: down the circle of fifths, a bar each: Am9, D9, Gmaj7,
//  Cmaj7, Fmaj7, Bm7♭5, then two bars of E7♭9 pulling back to A minor.
//  The D9's F♯ is the sunny note (A Dorian), the E7♭9's F the wistful
//  one. The guitar's four fingers move a step at most from chord to
//  chord. The builds go Fmaj7 → Dm9 → Bm7♭5 → E7♭9, two bars each; the
//  batucada vamps on Am9 and D9.
//
//  The drums, the percussion, the guitar, the flute and the trumpet are
//  recordings. A short synth kick and snare body sit under the recorded
//  kick and snare. The hand-percussion kit stands in for the samba band:
//  the cajón's bass and the frame drum for the surdos, the woodblock
//  tuned two ways for the agogô, claves for the tamborim, the kit's
//  snare played softly for the caixa and a tom tuned up for the
//  repinique. The sub and the reese are synths, from
//  src/lib/bass-music.js: a clean sine under a gentle reese, cut below
//  110 Hz and darkened after its light drive, so it stays warm and round.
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

// The drops share one function: `bass` picks the line (see BASS), `congas`
// and `ride` add those, `flute` names the flute's line for each 16 bars (see
// FLUTES; null rests), and `trumpet` says, for each 16 bars, whether a
// trumpet doubles the flute an octave down.
export const info = {
  title: "Bloco do Sol",
  description:
    "Sambass in A minor: bossa chords on a nylon guitar and a sunny flute hook over rolling breaks and samba percussion, a warm sliding reese, and a street band taking over before the last drop.",
  style: "Sambass", // a short label for the song list
  bpm: 174,
  tags: ["uplifting", "bass-heavy", "global", "dance", "opus-5-5"],
  length: 184, // bars: 184 × 240 / 174 ≈ 4:14
  sections: [
    { name: "Alvorada", start: 0, type: "intro" },
    { name: "Concentração", start: 24, type: "build" },
    { name: "Bloco do Sol", start: 32, type: "drop", bass: "A", flute: [null, "A"] },
    { name: "Beira-Mar", start: 64, type: "drop", bass: "B", congas: true, ride: true, flute: ["B"] },
    { name: "Batucada", start: 80, type: "breakdown" },
    { name: "Esquenta", start: 104, type: "build", bateria: true },
    { name: "Carnaval", start: 112, type: "drop", bass: "C", congas: true, flute: ["A", "B"], trumpet: [false, true] },
    { name: "Sol a Pino", start: 144, type: "drop", bass: "A", congas: true, ride: true, flute: ["A"], trumpet: [true] },
    { name: "Pôr do Sol", start: 160, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -12, snare: -6, snareBody: -16, snap: -27, ghost: -12, hats: -24, ride: -25, crash: -21, clap: -27, shaker: -25, agogo: -21, congas: -13, surdo: -11, caixa: -14, tamborim: -27, repi: -14, sub: -13, reese: -1, guitar: -7, flute: -9, trumpet: -15, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, F1 to E2); thumb: the guitar's bass string,
// the root and then the fifth; fingers: the guitar's four-note grip.
const CHORDS = {
  Am9: { root: 33, thumb: [45, 52], fingers: [55, 59, 60, 64] }, // A E | G B C E
  D9: { root: 38, thumb: [50, 45], fingers: [54, 57, 60, 64] }, // D A | F♯ A C E
  Gmaj7: { root: 31, thumb: [43, 50], fingers: [54, 57, 59, 62] }, // G D | F♯ A B D
  Cmaj7: { root: 36, thumb: [48, 43], fingers: [52, 55, 59, 62] }, // C G | E G B D
  Fmaj7: { root: 29, thumb: [41, 48], fingers: [52, 55, 57, 60] }, // F C | E G A C
  Bm7b5: { root: 35, thumb: [47, 41], fingers: [53, 57, 59, 62] }, // B F | F A B D
  E7b9: { root: 40, thumb: [40, 47], fingers: [53, 56, 59, 62] }, // E B | F G♯ B D: the dominant
  Dm9: { root: 38, thumb: [50, 45], fingers: [53, 57, 60, 64] }, // D A | F A C E
};
// Down the circle of fifths, a bar each: the intro, the drops, the outro
const TURN = ["Am9", "D9", "Gmaj7", "Cmaj7", "Fmaj7", "Bm7b5", "E7b9", "E7b9"];
// The builds: two bars a chord, ending on the dominant
const BUILD = ["Fmaj7", "Fmaj7", "Dm9", "Dm9", "Bm7b5", "Bm7b5", "E7b9", "E7b9"];
// The batucada's two chords, a bar each
const VAMP = ["Am9", "D9"];
function chordNameAt(section, sb) {
  if (section.type === "build") return BUILD[sb % 8];
  if (section.type === "breakdown") return VAMP[sb % 2];
  if (section.type === "outro" && sb >= 16) return "Am9"; // the last chord, left to ring
  return TURN[sb % 8];
}
// How many bars the chord on this bar lasts, within its section
function chordLength(section, sb) {
  const name = chordNameAt(section, sb);
  let n = 1;
  while (sb + n < section.bars && chordNameAt(section, sb + n) === name) n++;
  return n;
}
const isFirstBarOfChord = (section, sb) => sb === 0 || chordNameAt(section, sb - 1) !== chordNameAt(section, sb);

// ── Bass ─────────────────────────────────────────────────────
// Eight bars a line (one turn of the chords), one note per 16th: "-" holds,
// "." rests, ">C2" slides the sounding note there. Written in the sub's
// octave; the reese plays it an octave up, and the sub folds it into F1–E2.
// The kick lands on the first 16th and the eleventh, and so does the line.
const BASS = {
  // A: the root long, the fifth on the "and" of two, the root again with
  // the second kick and a slide up to a chord tone; a walk home in the E7♭9
  A: `
  A1 -  -  -  -  -  -  E2 -  -  A1 -  -  -  >C2 -
  D2 -  -  -  -  -  -  A1 -  -  D2 -  .  C2 -  -
  G1 -  -  -  -  -  -  D2 -  -  G1 -  -  -  >B1 -
  C2 -  -  -  -  -  -  G1 -  -  C2 -  .  B1 -  -
  F1 -  -  -  -  -  -  C2 -  -  F1 -  -  -  >A1 -
  B1 -  -  -  -  -  -  F1 -  -  B1 -  .  A1 -  -
  E2 -  -  -  -  -  -  B1 -  -  E2 -  -  -  >D2 -
  E2 -  -  -  -  -  -  B1 -  -  D2 -  B1 -  G#1 -`,
  // B: the switch, bouncier, like a surdo: an octave pop after the root,
  // the fifth before the second kick, and a pickup at the end of each bar
  // that slides
  B: `
  A1 -  -  A2 -  .  A1 -  -  E2 A1 -  -  -  C2 >E2
  D2 -  -  D3 -  .  D2 -  -  A1 D2 -  -  -  A1 >C2
  G1 -  -  G2 -  .  G1 -  -  D2 G1 -  -  -  B1 >D2
  C2 -  -  C3 -  .  C2 -  -  G1 C2 -  -  -  G1 >B1
  F1 -  -  F2 -  .  F1 -  -  C2 F1 -  -  -  A1 >C2
  B1 -  -  B2 -  .  B1 -  -  F1 B1 -  -  -  A1 >F1
  E2 -  -  E3 -  .  E2 -  -  B1 E2 -  -  -  D2 >B1
  E2 -  -  E3 -  .  E2 -  D2 -  B1 -  G#1 - -  -`,
  // C: Carnaval. The root held, the fifth with the second kick, then a
  // glide down into the next chord's root, so the line never lets go
  C: `
  A1 -  -  -  -  -  -  -  -  -  E2 -  -  -  -  >D2
  -  -  -  -  -  -  -  -  -  -  A1 -  -  -  -  >G1
  -  -  -  -  -  -  -  -  -  -  D2 -  -  -  -  >C2
  -  -  -  -  -  -  -  -  -  -  G1 -  -  -  -  >F1
  -  -  -  -  -  -  -  -  -  -  C2 -  -  -  -  >B1
  -  -  -  -  -  -  -  -  -  -  F1 -  -  -  -  >E1
  -  -  -  -  -  -  -  -  -  -  B1 -  -  -  >D2 -
  E2 -  -  -  -  -  -  -  -  -  E2 -  D2 -  B1 -`,
};

// ── The flute ────────────────────────────────────────────────
// A: the hook. Two bars of a figure (a dotted eighth, a dotted eighth, a
// quarter, three eighths, then a long note falling a third), stepped down
// with the chords; the E7♭9 climbs back to the top.
const FLUTE_A = `
  E5 -  -  A5 -  -  C6 -  -  -  B5 -  A5 -  G5 -
  A5 -  -  -  -  -  F#5 - -  -  E5 -  -  -  .  .
  D5 -  -  G5 -  -  B5 -  -  -  A5 -  G5 -  F#5 -
  G5 -  -  -  -  -  E5 -  -  -  D5 -  -  -  .  .
  C5 -  -  F5 -  -  A5 -  -  -  G5 -  F5 -  E5 -
  F5 -  -  -  -  -  D5 -  -  -  B4 -  -  -  .  .
  B4 -  -  E5 -  -  G#5 - -  -  F5 -  E5 -  D5 -
  E5 -  -  -  -  -  -  -  .  .  G#4 - B4 -  D5 -`;
// B: the answer. High and late in each odd bar, falling across the bar line
const FLUTE_B = `
  .  .  .  .  .  .  .  .  E6 -  -  D6 -  -  C6 -
  -  -  -  -  B5 -  -  -  A5 -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  D6 -  -  C6 -  -  B5 -
  -  -  -  -  A5 -  -  -  G5 -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  C6 -  -  B5 -  -  A5 -
  -  -  -  -  G5 -  -  -  F5 -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  B5 -  -  A5 -  -  G#5 -
  -  -  -  -  F5 -  -  -  E5 -  -  -  G#5 - B5 -`;
const FLUTES = { A: FLUTE_A, B: FLUTE_B };
// The end: the hook's first bar, then its A held over the last chord
const FLUTE_LAST = `
  E5 -  -  A5 -  -  C6 -  -  -  B5 -  A5 -  G5 -
  A5 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -`;
// The apito, the band leader's whistle, played on the flute: two short and a long
const APITO = "E6 -  .  .  E6 -  .  .  E6 -  -  -  -  .  .  .";

// ── The guitar's bossa ───────────────────────────────────────
// T the thumb on the root, t on the fifth (one and three); the fingers pluck
// the chord on the bossa clave, turned around every other bar.
// X accent, x pluck, o soft.
const BOSSA = [
  { thumb: "T... .... t... ....", fingers: "x..x ..x. ..x. .o.." },
  { thumb: "T... .... t... ....", fingers: "..x. .x.. x..x ..o." },
];

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two-step: the kick on the
// first 16th and the eleventh, the snare on two and four.
const KICK = ["X... .... ..x. ....", "X... .... ..x. ..x.", "X... .... ..x. ....", "X.x. .... ..x. ...."];
const SNARE = ".... X... .... X...";
const GHOSTS = ["..g. ...o .o.. ..og", ".... .g.o .o.g ...o", "..g. ...o .og. ..o.", ".g.. ...o .o.. o.oo"];
const HATS = ["x.o. x.o. x.o. x.o.", "x.o. x.og x.o. x.oo"];
const RIDE = "x... x... x... x...";
// The last bar of every eight: the snare rolls into the next phrase
const FILL = { kick: "X... .... x... ....", snare: ".... X... oxo. xoxX" };

// ── Samba percussion ─────────────────────────────────────────
// The shaker in 16ths, leaning on the first and last of each beat
const SHAKER = "xgox xgox xgox xgoX";
// The agogô: H the high bell, L the low (the woodblock, tuned two ways),
// three, three, three, two, three, two across the bar
const AGOGO = ["H..L ..H. .L.H ..L.", "H..L ..H. .L.. H.L."];
// Congas: h the heel (barely there), o an open tone, S a slap (the high
// conga), l the low conga
const CONGAS = ["h.oo S.h. h.oo S.ll", "h.oo S.h. hSoo l.S."];
const CONGA_HITS = { h: ["conga", 0.22], o: ["conga", 0.7], S: ["congaHigh", 0.7], l: ["congaLow", 0.8] };
// The surdos in the drops: m the muted one on one and three, O the open
// one (the cajón's bass) on two and four, samba's heavy beat, under the snare
const SURDO = "m... O... m... O...";
// Samba's lilt: the second and fourth 16th of each beat sit a little late
const GINGA = [0, 0.007, 0.002, 0.005];

// ── The batucada ─────────────────────────────────────────────
// All three surdos: F the frame drum on one and three, O the cajón on two
// and four, m the muted frame drum cutting across them
const SURDOS = "F... O... F..m O.m.";
// Caixa: the snare's soft strokes in 16ths, leaning on the last of each beat
const CAIXA = "ogox ogoX ogox ogoX";
// Tamborim (claves)
const TAMBORIM = "x.xx .xx. x.xx .x.x";
// Repinique: a light figure, and the call that brings the band in
const REPI = ".... ...x .... .xx.";
const REPI_CALL = "X.x. X.xX .xX. X...";
// The paradinha: everyone on one figure, then a held breath
const PARADINHA = "X..X ..X. X... ....";
// Palmas: hand claps across the beat in the batucada's last eight bars
const PALMAS = "..x. .x.x ..x. .x..";

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The breaks come in muffled and open up; again in Esquenta under the batucada
const DRUM_CUTOFF = automation(
  [[0, 600], [16, 700], [22, 1800], [23.75, 5000], [24, 18000], [104, 18000], [104, 1000], [111.75, 5000], [112, 18000]],
  { exponential: true },
);
// The reese's lowpass: it opens through each build, sits a little wider in
// the switch and at high noon, and closes as the song ends. The conductor
// also swings it up and down every two bars by REESE_SWING octaves.
const REESE_CUTOFF = automation(
  [
    [24, 240], [31.5, 900], [32, 520], [64, 520], [64, 640], [80, 640], [104, 260], [111.5, 900], [112, 540],
    [144, 540], [144, 660], [160, 660], [168, 360],
  ],
  { exponential: true },
);
const REESE_SWING = automation([[0, 0.25], [64, 0.25], [64, 0.35], [80, 0.35], [112, 0.25], [144, 0.25], [144, 0.35], [160, 0.35], [168, 0.15]]);
// The guitar: up front alone, tucked under the drops, all but gone for
// the breath on the last beat of each build
const GUITAR_LEVEL = automation([
  [0, 1], [24, 1], [24, 0.85], [31.6875, 0.85], [31.75, 0.08], [32, 0.08], [32, 0.62], [79, 0.62], [80, 1], [104, 1],
  [104, 0.85], [111.6875, 0.85], [111.75, 0.08], [112, 0.08], [112, 0.62], [160, 0.62], [170, 0.95], [184, 1],
]);
// Its highpass: the thumb's low strings alone, cut where the bass plays
const GUITAR_LOW = automation(
  [[0, 80], [22, 80], [24, 200], [79, 200], [80, 80], [103, 80], [104, 200], [166, 200], [170, 80]],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[29, 20], [31.75, 260], [32, 20], [109, 20], [111.75, 260], [112, 20]],
  { exponential: true },
);
// The last chord fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [178, 1], [184, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "guitar-nylon", "flute", "trumpet"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ───┐
  //   hand percussion ─→ percTone ──────────────────────────┤
  //   sub, reese ─→ bassBus (ducks under kick and snare) ───┼→ out ─→ mixHighpass ─→ speakers
  //   guitar, flute, trumpet ─→ musicBus (a little) ────────┤
  //   room, echo, riser ────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One room and one echo, fed by send gains. The room is a convolution
  // reverb (src/lib/room.js), the same room every time, ready at once.
  const roomIn = add(new Tone.Filter(250, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(2.2, { bright: 6000, dark: 1300 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(350, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const percTone = add(new Tone.Filter({ type: "lowpass", frequency: 6500, rolloff: -12 }).connect(out));
  percTone.connect(toRoom(0.08));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to A1, the key's root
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
    kickBody.triggerAttackRelease("A1", 0.18, time, velocity);
    duckBass(time, 0.35, 0.13);
    duckMusic(time, 0.75, 0.2);
  }

  // Snare: the recorded snare, a pitched body under it and a short crack of
  // noise over it, kept below 6 kHz
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.14));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.015,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
      volume: VOLUME.snareBody,
    }).connect(snareTone),
  );
  const snap = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.03 },
      volume: VOLUME.snap,
    }),
  );
  snap.chain(add(new Tone.Filter(1500, "highpass")), snareTone);
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity);
    snareBody.triggerAttackRelease("A3", 0.1, time, velocity);
    snap.triggerAttackRelease(0.08, time, velocity);
    duckBass(time, 0.6, 0.09);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit, like a drummer; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.05));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(kitTone));
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Panner(0.18)), kitTone);
  const rideKit = add(kit("drums", { volume: VOLUME.ride }));
  rideKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Panner(-0.22)), kitTone);
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // ── Hand percussion: the samba side ─────────────────────────
  // Each instrument gets a highpass to keep it out of the bass's way, then
  // a place on the stage; the surdos, the low end of the band, stay central.
  function place(pan, low) {
    const highpass = add(new Tone.Filter(low, "highpass"));
    highpass.chain(add(new Tone.Panner(pan)), percTone);
    return highpass;
  }
  const shakerKit = add(kit("hand-percussion", { volume: VOLUME.shaker }).connect(place(0.35, 600)));
  const agogoKit = add(kit("hand-percussion", { volume: VOLUME.agogo }).connect(place(0.3, 400)));
  const congaKit = add(kit("hand-percussion", { volume: VOLUME.congas }).connect(place(-0.2, 140)));
  const surdoKit = add(kit("hand-percussion", { volume: VOLUME.surdo }).connect(place(0, 45)));
  const tamborimKit = add(kit("hand-percussion", { volume: VOLUME.tamborim }).connect(place(-0.35, 500)));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), place(0.1, 700));
  const caixaKit = add(kit("drums", { volume: VOLUME.caixa }).connect(place(0.12, 250)));
  const repiKit = add(kit("drums", { volume: VOLUME.repi }).connect(place(-0.12, 180)));

  // The two-step beat. `level` scales everything; options switch parts on and off.
  function drums(time, bar, s, { kicks = true, snares = true, ghosts = true, hats = 1, ride = false, claps = false, fill = false, level = 1 } = {}) {
    const kickGrid = fill && s >= 8 ? FILL.kick : KICK[bar % 4];
    const snareGrid = fill && s >= 8 ? FILL.snare : SNARE;
    const k = velocityAt(kickGrid, s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(snareGrid, s);
    if (snares && sn) {
      // The roll's ghost notes are the recorded ghost, not the full snare
      if (sn < 0.5) ghostKit.play("ghost", time + late(5, bar, s, 11), sn * level * 1.3);
      else snare(time, sn * level);
    }
    // Now and then a clap on the last backbeat of four bars, a hair late
    if (claps && snares && !fill && s === 12 && bar % 4 === 3) clapKit.play("clap", time + 0.006, level * 0.8);
    if (ghosts && !(fill && s >= 8)) {
      const g = velocityAt(GHOSTS[bar % 4], s);
      if (g) ghostKit.play("ghost", time + late(6, bar, s, 12), g * level * (0.85 + 0.3 * hash(bar, s, 13)));
    }
    const h = velocityAt(HATS[bar % 2], s);
    if (hats > 0 && h) hatKit.play("hat", time + late(4, bar, s, 14), hats * level * h * (0.75 + 0.25 * hash(bar, s, 15)));
    if (ride && velocityAt(RIDE, s)) rideKit.play("ride", time + late(5, bar, s, 16), level * (0.5 + 0.15 * hash(bar, s, 17)));
  }

  // The samba percussion around the breaks: each part's level, 0 for silent.
  // The players lean on samba's lilt as well as being a little late.
  function percussion(time, bar, s, { shaker = 0, agogo = 0, surdo = 0, congas = 0, level = 1 } = {}) {
    const at = (salt) => time + GINGA[s % 4] + late(4, bar, s, salt);
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", at(41), level * shaker * sh * (0.75 + 0.25 * hash(bar, s, 42)));
    const a = symbolAt(AGOGO[bar % 2], s);
    if (agogo && (a === "H" || a === "L")) {
      agogoKit.play("woodblock", at(43), level * agogo * (0.7 + 0.2 * hash(bar, s, 44)), { rate: a === "H" ? 1.3 : 1 });
    }
    const su = symbolAt(SURDO, s);
    if (surdo && su === "O") surdoKit.play("cajonBass", at(45), level * surdo * (0.8 + 0.1 * hash(bar, s, 46)));
    else if (surdo && su === "m") surdoKit.play("frameDrumMuted", at(45), level * surdo * 0.6);
    const c = CONGA_HITS[symbolAt(CONGAS[bar % 2], s)];
    if (congas && c) congaKit.play(c[0], at(47), level * congas * c[1] * (0.85 + 0.2 * hash(bar, s, 48)));
  }

  // The batucada's drums: all three surdos, the caixa, tamborim and repinique
  // (the agogô and shaker come from percussion()). `call` plays the
  // repinique's call, `stop` the paradinha and nothing after it.
  function bateria(time, bar, s, { caixa = true, tamborim = true, terceira = true, call = false, stop = false, palmas = false, level = 1 } = {}) {
    const at = (salt) => time + GINGA[s % 4] + late(4, bar, s, salt);
    if (stop) {
      const v = velocityAt(PARADINHA, s);
      if (!v) return;
      surdoKit.play("cajonBass", at(51), level * v * 0.9);
      caixaKit.play("snare", at(52), level * v * 0.5);
      repiKit.play("tom", at(53), level * v * 0.75, { rate: 1.35 });
      tamborimKit.play("claves", at(54), level * v * 0.7);
      return;
    }
    const su = symbolAt(SURDOS, s);
    if (su === "O") surdoKit.play("cajonBass", at(55), level * (0.82 + 0.1 * hash(bar, s, 56)));
    else if (su === "F") surdoKit.play("frameDrum", at(55), level * 0.7);
    else if (su === "m" && terceira) surdoKit.play("frameDrumMuted", at(55), level * 0.55);
    const cx = velocityAt(CAIXA, s);
    if (caixa && cx) caixaKit.play("snare", at(57), level * cx * 0.42 * (0.85 + 0.25 * hash(bar, s, 58)));
    const tb = velocityAt(TAMBORIM, s);
    if (tamborim && tb) tamborimKit.play("claves", at(59), level * tb * (0.6 + 0.2 * hash(bar, s, 60)));
    const r = velocityAt(call ? REPI_CALL : REPI, s);
    if (r) repiKit.play("tom", at(61), level * r * (call ? 0.85 : 0.5), { rate: 1.35 });
    if (palmas && velocityAt(PALMAS, s)) clapKit.play("clap", at(62), level * (0.55 + 0.15 * hash(bar, s, 63)));
  }

  // ── Bass: a sine sub under a gentle reese ───────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  const reese = add(reeseBass({ volume: VOLUME.reese, input: -16, cutoff: 520, q: 0.8, drive: 0.14, top: 1800, spread: 16 }));
  reese.out.connect(bassBus);
  const BASS_VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 29) },
    { synth: reese, pitch: (m) => m + 12 },
  ];
  // The note of a line that starts on this 16th (index counts 16ths from the line's start)
  function bassline(time, name, index, velocity = 1) {
    const event = bassAt(BASS[name], index);
    if (event) playBass(BASS_VOICES, event, time, step, { velocity });
  }
  // A long note on a chord's root: the sub alone, or with the reese
  function bassHold(time, chord, bars, velocity, withReese = false) {
    const event = { midi: chord.root, length: bars * 16, slides: [] };
    playBass(withReese ? BASS_VOICES : BASS_VOICES.slice(0, 1), event, time, step, { velocity, gap: 0.05 });
  }

  // ── The nylon guitar ────────────────────────────────────────
  // Its highpass follows GUITAR_LOW (the thumb's strings only when it's
  // alone), its level GUITAR_LEVEL. In the middle: its low strings stay mono.
  const guitarLow = add(new Tone.Filter({ type: "highpass", frequency: 80, rolloff: -12 }));
  const guitarLevel = add(new Tone.Gain(1).connect(musicBus));
  const guitar = add(sampler("guitar-nylon", { release: 0.3, volume: VOLUME.guitar }));
  guitar.chain(guitarLow, add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 })), guitarLevel);
  guitarLevel.connect(toRoom(0.22));
  guitarLevel.connect(toEcho(0.06));
  // One 16th of the bossa: the thumb on one and three, the fingers on the clave
  function bossa(time, bar, s, name, { thumb = true, level = 1 } = {}) {
    const chord = CHORDS[name];
    const pattern = BOSSA[bar % 2];
    const at = time + late(9, bar, s, 31);
    const t = symbolAt(pattern.thumb, s);
    if (thumb && (t === "T" || t === "t")) {
      guitar.triggerAttackRelease(hz(chord.thumb[t === "T" ? 0 : 1]), steps(7), at, level * 0.7 * (0.9 + 0.2 * hash(bar, s, 32)));
    }
    const f = velocityAt(pattern.fingers, s);
    if (!f) return;
    const v = level * f * (0.8 + 0.25 * hash(bar, s, 33));
    // The four fingers pluck together, a hair apart, the top note a touch louder
    chord.fingers.forEach((m, i) => guitar.triggerAttackRelease(hz(m), steps(2.6), at + 0.004 + i * 0.005, v * (i === 3 ? 0.95 : 0.8)));
  }
  // A strummed chord, down from the thumb's string or up from the top
  function strum(time, bar, s, name, velocity, { down = true, length = 2 } = {}) {
    const chord = CHORDS[name];
    const notes = down ? [chord.thumb[0], ...chord.fingers] : [...chord.fingers].reverse();
    const at = time + late(6, bar, s, 34);
    notes.forEach((m, i) => guitar.triggerAttackRelease(hz(m), steps(length), at + i * 0.011, velocity * (0.85 + 0.15 * hash(bar, s + i, 35))));
  }

  // ── Flute and trumpet ───────────────────────────────────────
  const fluteOut = add(new Tone.Panner(0.12).connect(musicBus));
  fluteOut.connect(toEcho(0.2));
  fluteOut.connect(toRoom(0.25));
  const flute = add(sampler("flute", { attack: 0.02, release: 0.35, volume: VOLUME.flute }));
  flute.chain(add(new Tone.Filter(250, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), fluteOut);
  const trumpet = add(sampler("trumpet", { attack: 0.01, release: 0.25, volume: VOLUME.trumpet }));
  const trumpetOut = add(new Tone.Panner(-0.12).connect(musicBus));
  trumpet.chain(add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -12 })), trumpetOut);
  trumpetOut.connect(toRoom(0.25));
  // Plays the note of `line` that starts on this 16th, a little late and never
  // twice as loud, with a breath of a scoop into the longer notes. `double`
  // adds the trumpet an octave down.
  function melody(line, index, time, velocity = 0.6, { double = false } = {}) {
    const n = lineAt(line, index);
    if (!n) return;
    const m = Tone.Frequency(n.note).toMidi();
    const v = velocity * (0.9 + 0.2 * hash(index, m, 21));
    const at = time + late(8, index, m, 22);
    const bend = n.length >= 4 ? [[0, -35], [0.07, 0]] : undefined;
    flute.triggerAttackRelease(hz(m), steps(n.length) * 0.95, at, v, { bend });
    if (double) trumpet.triggerAttackRelease(hz(m - 12), steps(n.length) * 0.9, at + 0.005, v * 0.8);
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
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Alvorada: the guitar alone, then the percussion gathers; the breaks creep in under the lowpass
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const name = chordNameAt(section, sb);
    bossa(time, bar, s, name, { level: 0.9 });
    // The shaker from bar 4, the agogô and surdo at 8, the congas at 12
    percussion(time, bar, s, {
      shaker: sb >= 4 ? Math.min(1, 0.45 + (sb - 4) * 0.08) : 0,
      agogo: sb >= 8 ? 0.8 : 0,
      surdo: sb >= 8 ? 0.65 : 0,
      congas: sb >= 12 ? 0.8 : 0,
    });
    // The flute tries the hook's figure twice, far off: its first two bars over
    // Am9 and D9, then the same figure stepped down over Fmaj7 and Bm7♭5
    if (sb >= 8 && sb < 16 && sb % 4 < 2) melody(FLUTE_A, (sb % 8) * 16 + s, time, 0.45);
    // The breaks under the lowpass: kick and hats, the snare at 20
    if (sb >= 16) drums(time, bar, s, { snares: sb >= 20, hats: 0.8, level: sb >= 20 ? 0.95 : 0.85, fill: sb === 23 });
    // The sub hints at the roots
    if (sb >= 16 && s === 0 && isFirstBarOfChord(section, sb)) bassHold(time, CHORDS[name], chordLength(section, sb), 0.55);
  }

  // Concentração and Esquenta: eight bars on the way to the dominant, the snare doubling up
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const name = chordNameAt(section, sb);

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

    // The guitar: the bossa, then strummed on the beat, then on the eighths
    if (sb < 4) bossa(time, bar, s, name, { thumb: false, level: 0.85 });
    else if (s % (sb < 6 ? 4 : 2) === 0) strum(time, bar, s, name, 0.45 + 0.3 * progress, { down: s % 4 === 0, length: sb < 6 ? 3 : 1.6 });
    // (the last one lets go for the breath)
    if (s === 0 && sb % 2 === 0) bassHold(time, CHORDS[name], sb === 6 ? 1.75 : 2, 0.55 + 0.3 * progress, true);

    // The street band plays on through the second build
    if (section.bateria) {
      bateria(time, bar, s, { level: 0.8 + 0.2 * progress, palmas: sb >= 4 });
      percussion(time, bar, s, { shaker: 1, agogo: 1, congas: 0.8 });
    } else percussion(time, bar, s, { shaker: 0.9, agogo: 0.8, surdo: sb < 4 ? 0.7 : 0 });

    // The beat for four bars; then the kick on the beat under the roll
    if (sb < 4) drums(time, bar, s, { ghosts: sb >= 2, level: 0.9 });
    else if (s % 4 === 0) kick(time, 0.75 + 0.15 * progress);
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, 0.35 + 0.5 * progress);
    if (sb >= 4 && s % 2 === 0) hatKit.play("hat", time + late(4, bar, s, 14), 0.4 + 0.3 * progress);
  }

  // Bloco do Sol, Beira-Mar, Carnaval and Sol a Pino (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn of the chords
    const index = hb * 16 + s;
    const half = Math.floor(sb / 16);
    const nextType = info.sections[section.index + 1]?.type;
    // Into the batucada the drums and bass stop half a bar early
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && hb === 0) crash(time, sb === 0 ? 0.75 : 0.5);
    if (!leaving) {
      drums(time, bar, s, { ride: section.ride, claps: sb >= 8, fill: hb === 7 });
      percussion(time, bar, s, {
        shaker: 1,
        agogo: section.congas || sb >= 8 ? 0.9 : 0,
        surdo: 0.7,
        congas: section.congas || sb >= 24 ? 0.9 : 0,
      });
      bassline(time, section.bass, index);
    } else if (s === 8) {
      // A note still sounding from the line lets go here too
      sub.triggerRelease(time);
      reese.triggerRelease(time);
      swellInto(time + steps(8), steps(8), 0.5);
    }

    bossa(time, bar, s, chordNameAt(section, sb), { thumb: false, level: 0.85 });
    const line = section.flute[half % section.flute.length];
    if (line) melody(FLUTES[line], index, time, 0.62, { double: section.trumpet?.[half % section.trumpet.length] });
  }

  // Batucada: the street band alone with the guitar, a call to bring each
  // eight in, a paradinha, and the apito calling the band on
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const name = chordNameAt(section, sb);
    const call = sb % 8 === 7; // the repinique calls the next eight in
    const stop = sb === 11 || sb === 19; // the paradinhas
    if (sb === 0 && s === 0) crash(time, 0.4);
    bossa(time, bar, s, name, { level: sb < 8 ? 0.9 : 0.8 });
    // The sub joins under the vamp once the whole band is playing
    if (sb >= 8 && s === 0) bassHold(time, CHORDS[name], 1, 0.6);
    // The surdos alone with the agogô and shaker; the caixa, tamborim and
    // the third surdo from 8; palmas in the last eight
    bateria(time, bar, s, {
      caixa: sb >= 8,
      tamborim: sb >= 8,
      terceira: sb >= 16,
      palmas: sb >= 16,
      call,
      stop,
      level: sb < 8 ? 0.95 : 1,
    });
    if (!stop) percussion(time, bar, s, { shaker: 1, agogo: 0.9, congas: sb >= 8 ? 0.8 : 0 });
    else if (s < 8) percussion(time, bar, s, { shaker: 0.8 });
    if (sb === 15 || sb === 23) melody(APITO, s, time, 0.45);
  }

  // Pôr do Sol: the line once more, then the drums and bass leave, and the
  // guitar and flute play the sun down
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const name = chordNameAt(section, sb);
    if (sb >= 16) {
      if (sb === 16 && s === 0) {
        // The last chord: everyone on A minor, left to ring
        crash(time, 0.55);
        kick(time, 0.8);
        strum(time, bar, s, "Am9", 0.7, { length: 40 });
        bassHold(time, CHORDS.Am9, 3, 0.65);
      }
      if (sb < 18) melody(FLUTE_LAST, (sb - 16) * 16 + s, time, 0.5);
      // The guitar alone, plucking the last chord softly as it fades
      if (sb >= 19 && sb < 23) bossa(time, bar, s, "Am9", { level: 0.6 - (sb - 19) * 0.08 });
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    const level = 1 - Math.max(0, sb - 8) * 0.03;
    drums(time, bar, s, { ride: sb < 8, ghosts: sb < 12, hats: sb < 12 ? 1 : 0.7, fill: sb % 8 === 7, level });
    percussion(time, bar, s, { shaker: level, agogo: sb < 12 ? 0.8 : 0, surdo: sb < 8 ? 0.7 : 0, congas: sb < 8 ? 0.8 : 0 });
    if (sb < 8) bassline(time, "A", sb * 16 + s, 0.95);
    else if (s === 0 && isFirstBarOfChord(section, sb)) bassHold(time, CHORDS[name], chordLength(section, sb), 0.55);
    bossa(time, bar, s, name, { thumb: sb >= 8, level: 0.85 });
    if (sb < 8) melody(FLUTE_B, sb * 16 + s, time, 0.55);
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [GUITAR_LEVEL, guitarLevel.gain],
    [GUITAR_LOW, guitarLow.frequency],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  // The reese's filter: its lane, swung up and down every two bars
  const reeseCutoff = (position) => REESE_CUTOFF(position) * 2 ** (REESE_SWING(position) * Math.sin((2 * Math.PI * position) / 2));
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
      if (first) reese.filter.frequency.setValueAtTime(reeseCutoff(position), time);
      else reese.filter.frequency.rampTo(reeseCutoff(position), step, time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
