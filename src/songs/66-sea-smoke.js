// ─────────────────────────────────────────────────────────────
//  Sea Smoke: atmospheric drum & bass in E♭ minor, 172 bpm.
//
//  Dawn over open water, with the mist still lying on it. Strings that
//  take their time, a harp figure blooming in a big room, and soft
//  rolling breaks over a deep reese that moves in long notes: the
//  patient, misty end of drum & bass. The harp's figure is the hook. It
//  is there far off in the first bars and comes back in every section:
//  slowed to half speed when the drums leave, doubled by the glockenspiel
//  in the second drop, and only near the end does a flute find a line
//  above it. About four and a half minutes (bar numbers count from 0,
//  like info.sections and the automation lanes; the player shows +1):
//
//    0   Mist         strings and the harp's figure, far off; the glockenspiel at 8;
//                     ride and ghost notes under a lowpass at 16; the kit and the sub at 24
//    32  Swell        the build: strings climb to B♭, the snare rolls, a riser, a breath
//    40  Sea Smoke    the drop: the reese in long notes under soft two-step breaks;
//                     the figure from 48, the glockenspiel answering it from 56
//    72  Slack Tide   no drums: the turn at half speed and the figure slowed with it;
//                     the sub at 80, the reese and high strings at 88, the glockenspiel at 96
//    104 Swell Again  the build again
//    112 High Water   the second drop, fuller: a busier reese line, a shaker, harp and
//                     glockenspiel in octaves; the flute appears at 128
//    144 Open Water   everything at once, the flute up high
//    160 Ebb          the reese leaves at 168, the drums and sub at 176; a last E♭ minor
//                     chord at 184 with the figure over it, left to ring
//
//  Harmony: E♭m9 for two bars, C♭maj7♯11 for two, G♭maj9 for two, then
//  D♭6/9 and A♭m9, eight bars a turn (sixteen in Slack Tide, where the
//  turn goes at half speed). The builds climb C♭ → D♭ → A♭m → B♭7sus4 →
//  B♭7, which leans back to E♭ minor.
//
//  The drums are a recorded kit, with a short synth kick under the
//  recorded kick for weight. The strings, harp, glockenspiel and flute
//  are recordings. The sub and the reese are synths, from
//  src/lib/bass-music.js: a clean sine under a reese that is cut below
//  110 Hz and darkened after its drive. The riser is filtered noise.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, bassLine, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `bass` picks the line (see BASS), and `parts`
// says what plays over it in each eight bars: "hook" the harp's figure,
// "double" the glockenspiel an octave above it, "answer" the glockenspiel's
// reply, "flute" the flute's line, "high" the high strings, "shaker" a shaker.
export const info = {
  title: "Sea Smoke",
  description:
    "Atmospheric drum & bass in E♭ minor: slow strings and a harp figure blooming in a big room over soft rolling breaks and a deep reese, like mist lifting off open water at dawn.",
  style: "Atmospheric drum & bass", // a short label for the song list
  bpm: 172,
  tags: ["dreamy", "bass-heavy", "dance", "hypnotic", "opus-5-5"],
  length: 192, // bars: 192 × 240 / 172 ≈ 4:28
  sections: [
    { name: "Mist", start: 0, type: "intro" },
    { name: "Swell", start: 32, type: "build" },
    { name: "Sea Smoke", start: 40, type: "drop", bass: "A", parts: ["", "hook", "hook answer", "hook answer high"] },
    { name: "Slack Tide", start: 72, type: "breakdown" },
    { name: "Swell Again", start: 104, type: "build" },
    { name: "High Water", start: 112, type: "drop", bass: "B", parts: ["hook double", "hook double high shaker", "hook flute shaker", "hook flute answer high shaker"] },
    { name: "Open Water", start: 144, type: "drop", bass: "A", parts: ["hook double flute high shaker", "hook double flute answer high shaker"] },
    { name: "Ebb", start: 160, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -4, kickBody: -13, snare: -8, ghost: -9, hats: -25, ride: -20, shaker: -30, crash: -22, sub: -13, reese: -1, strings: -10, high: -15, harp: -9, glockenspiel: -19, flute: -11, riser: -32 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, E♭1 to D2); pad: the strings' voicing. The high
// strings double the voicing's top two notes an octave up.
const CHORDS = {
  Ebm: { root: 27, pad: [51, 54, 58, 61, 65] }, // E♭ G♭ B♭ D♭ F: E♭m9
  Cb: { root: 35, pad: [51, 54, 59, 65, 70] }, // E♭ G♭ C♭ F B♭ over C♭: C♭maj7♯11
  Gb: { root: 30, pad: [49, 54, 58, 65, 68] }, // D♭ G♭ B♭ F A♭: G♭maj9
  Db: { root: 37, pad: [49, 53, 58, 63, 68] }, // D♭ F B♭ E♭ A♭: D♭6/9
  Abm: { root: 32, pad: [51, 56, 59, 66, 70] }, // E♭ A♭ C♭ G♭ B♭: A♭m9
  Bbsus: { root: 34, pad: [51, 53, 56, 63, 70] }, // E♭ F A♭ E♭ B♭: B♭7sus4
  Bb: { root: 34, pad: [50, 53, 56, 62, 70] }, // D F A♭ D B♭: B♭7, which leans back to E♭ minor
};
// One chord per bar
const TURN = ["Ebm", "Ebm", "Cb", "Cb", "Gb", "Gb", "Db", "Abm"];
const SLOW_TURN = TURN.flatMap((name) => [name, name]); // Slack Tide: the same turn at half speed
const BUILD = ["Cb", "Cb", "Db", "Db", "Abm", "Abm", "Bbsus", "Bb"];
// How many bars the chord on bar i of a progression lasts, from there on
function span(list, i) {
  let n = 1;
  while (i + n < list.length && list[i + n] === list[i]) n++;
  return n;
}
const startsChord = (list, i) => i === 0 || list[i - 1] !== list[i];

// ── Bass ─────────────────────────────────────────────────────
// Eight bars a line (one turn), one note per 16th: "-" holds, "." rests,
// ">Gb1" slides the sounding note there. Written in the sub's octave, E♭1 to
// D2; the reese plays it an octave up. The kick lands on the first 16th and
// the eleventh, and the line strikes again with it.
const BASS = {
  // A: long notes on the roots, gliding down from C♭ to G♭
  A: `
  Eb1 -  -  -  -  -  -  -  -  -  Eb1 - -  -  -  -
  -   -  -  -  -  -  -  -  -  -  Eb1 - -  -  Bb1 -
  B1  -  -  -  -  -  -  -  -  -  B1 -  -  -  -  -
  -   -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  >Gb1 - -  -  -  -  -  -  -  -  Gb1 - -  -  -  -
  -   -  -  -  -  -  -  -  -  -  Gb1 - -  -  Ab1 -
  Db2 -  -  -  -  -  -  -  -  -  Db2 - -  -  -  -
  Ab1 -  -  -  -  -  -  -  -  -  -  -  >Bb1 - - -`,
  // B: the second drop. The same roots, with one long C♭ that wanders up to
  // D♭, down through B♭ and lands on G♭ without being struck again.
  B: `
  Eb1 -  -  -  -  -  -  -  -  -  Eb1 - -  -  -  -
  -   -  -  -  -  -  Gb1 - -  -  Eb1 - -  -  Bb1 -
  B1  -  -  -  -  -  -  -  -  -  B1 -  -  -  -  -
  -   -  -  -  -  -  >Db2 - - -  -  -  -  -  >Bb1 -
  >Gb1 - -  -  -  -  -  -  -  -  Gb1 - -  -  -  -
  -   -  -  -  -  -  >Ab1 - - -  Gb1 - -  -  Ab1 -
  Db2 -  -  -  -  -  -  -  -  -  Db2 - -  -  Ab1 -
  Ab1 -  -  -  -  -  Gb1 - -  -  Ab1 - -  -  >Bb1 -`,
};

// ── The harp's figure (the hook) ─────────────────────────────
// Three notes climbing a dotted quarter apart, then a long one, over each
// chord of the turn. It ends on C♭, which falls a semitone to the B♭ it
// starts on.
const HOOK = `
  Bb4 -  -  -  -  -  Db5 -  -  -  -  -  F5 -  -  -
  Gb5 -  -  -  -  -  -  -  -  -  F5 -  -  -  Db5 -
  Eb5 -  -  -  -  -  Gb5 -  -  -  -  -  Bb5 -  -  -
  Ab5 -  -  -  -  -  Gb5 -  -  -  -  -  F5 -  -  -
  Db5 -  -  -  -  -  F5 -  -  -  -  -  Ab5 -  -  -
  Bb5 -  -  -  -  -  -  -  -  -  Ab5 -  -  -  F5 -
  Eb5 -  -  -  -  -  Db5 -  -  -  -  -  Ab4 -  -  -
  B4  -  -  -  -  -  -  -  -  -  -  -  .  .  .  .`;
// The glockenspiel's answer: three high notes while the harp holds its long
// one, on the odd bars
const ANSWER = `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  F6 -  -  Db6 - -  Bb5 - -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  Gb6 - -  -  -  -  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  Ab6 - -  F6 -  -  Db6 - -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  Eb6 - -  B5 -  -  Bb5 - -  -  .  .  .  .`;
// The flute, late in the song: long notes a third or so above the figure,
// coming in where the harp holds
const FLUTE = `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  Bb5 - -  -  -  -  -  -  Db6 - -  -
  Eb6 - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  Db6 - -  -  -  -  -  -  Bb5 - -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  .  .  .  .  Db6 - -  -  -  -  -  -  F6 -  -  -
  Eb6 - -  -  -  -  -  -  Db6 - -  -  -  -  -  -
  B5 -  -  -  -  -  -  -  Bb5 - -  -  -  -  -  -`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two-step, played softly:
// the kick on the first 16th and the eleventh, the snare on two and four,
// and ghost notes all around it so the beat rolls rather than hits.
const KICK = ["X... .... ..x. ....", "X... .... ..x. ....", "X... .... ..x. ....", "X... ..g. ..x. ...."];
const SNARE = ".... x... .... x...";
const GHOSTS = [".... ...o .o.g ..o.", "..g. ...o .og. .o.o", ".g.. ...o .o.g ..og", "..g. .g.o .o.. .ooo"];
const HATS = ["..o. ..og ..o. ..o.", "..o. ..o. ..og .go."];
// The ride carries the time: eighths, the off-beats softer
const RIDE = ["x.o. x.o. x.o. x.o.", "x.o. x.o. x.o. xoo."];
const SHAKER = "xgog xgog xgog xgox";
// The last bar of every eight: a soft roll into the next turn
const FILL = { kick: "X... .... x... ....", snare: ".... x... .oo. o.ox" };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The drums come in muffled and open up, and close again as the song ends
const DRUM_CUTOFF = automation(
  [[0, 700], [16, 700], [24, 1200], [30, 2400], [31.75, 6000], [32, 16000], [168, 16000], [176, 1400]],
  { exponential: true },
);
// The reese's lowpass: deep in the first drop, opening through each build,
// a little wider in the second drop. The conductor also swings it up and
// down every four bars by REESE_SWING octaves.
const REESE_CUTOFF = automation(
  [
    [24, 300], [32, 300], [39.5, 900], [40, 500], [72, 500], [88, 330], [104, 360], [111.5, 1000], [112, 580],
    [144, 580], [144, 660], [160, 660], [168, 420],
  ],
  { exponential: true },
);
const REESE_SWING = automation([[0, 0.35], [112, 0.35], [112, 0.45], [160, 0.45], [168, 0.3]]);
// The strings: up front without drums, tucked under them in the drops, and
// all but gone for the breath on the last beat of each build
const PAD_LEVEL = automation([
  [0, 1.15], [24, 1.15], [32, 1], [32, 0.8], [39.6875, 0.9], [39.75, 0.05], [39.9375, 0.05], [40, 0.45], [72, 0.45], [72, 1],
  [104, 1], [104, 0.8], [111.6875, 0.9], [111.75, 0.05], [111.9375, 0.05], [112, 0.45], [160, 0.45], [176, 0.85],
]);
// Their lowpass, which also swells and settles every eight bars (see the conductor)
const PAD_CUTOFF = automation(
  [
    [0, 750], [8, 1000], [24, 1600], [32, 1600], [39.75, 3000], [40, 1800], [72, 1800], [72, 1100], [96, 2200],
    [104, 2200], [111.75, 3000], [112, 2000], [160, 2000], [192, 900],
  ],
  { exponential: true },
);
// The room's return: the big tail drops away for the breath, so it's quiet
const ROOM_LEVEL = automation([[0, 1], [39.6875, 1], [39.75, 0.08], [39.9375, 0.08], [40, 1], [111.6875, 1], [111.75, 0.08], [111.9375, 0.08], [112, 1]]);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 220], [40, 20], [109, 20], [111.75, 220], [112, 20]],
  { exponential: true },
);
// The last chord fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 0.97], [186, 0.97], [192, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "strings", "harp", "glockenspiel", "flute"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ───┐
  //   sub, reese ─→ bassBus (ducks under kick and snare) ───┤
  //   strings, harp, glockenspiel, flute ─→ musicBus ───────┼→ out ─→ mixHighpass ─→ speakers
  //   room (big), echo, riser ──────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One big room and one echo, fed by send gains. The room is a convolution
  // reverb (src/lib/room.js), dark and nearly five seconds long: the mist.
  const roomIn = add(new Tone.Filter(220, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(4.8, { preDelay: 0.03, bright: 5000, dark: 900 })));
  const roomLevel = add(new Tone.Gain(1));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), roomLevel, out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(400, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.42, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2800, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to E♭1, the key's root
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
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
    kickBody.triggerAttackRelease("Eb1", 0.18, time, velocity);
    duckBass(time, 0.35, 0.14);
    duckMusic(time, 0.8, 0.22);
  }

  // Snare: the recorded snare alone, played softly, a hair behind the beat
  // and kept below 5.5 kHz, with more of the room than the rest of the kit
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.2));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  function snare(time, bar, s, velocity = 0.8) {
    snareKit.play("snare", time + late(4, bar, s, 10), velocity);
    duckBass(time, 0.6, 0.1);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit, like a drummer
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.08));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(kitTone));
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Panner(0.25)), kitTone);
  const rideKit = add(kit("drums", { volume: VOLUME.ride }));
  rideKit.chain(add(new Tone.Filter(350, "highpass")), add(new Tone.Panner(-0.25)), kitTone);
  const shakerKit = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shakerKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 6000 })), add(new Tone.Panner(0.4)), kitTone);
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.35));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.5) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // The two-step beat. `level` scales everything; options switch parts on and off.
  function drums(time, bar, s, { kicks = true, snares = true, ghosts = true, hats = 1, ride = 1, shaker = false, fill = false, level = 1 } = {}) {
    const rolling = fill && s >= 8;
    const k = velocityAt(rolling ? FILL.kick : KICK[bar % 4], s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(rolling ? FILL.snare : SNARE, s);
    if (snares && sn) {
      // The roll's soft strokes are the recorded ghost note, not the full snare
      if (sn < 0.5) ghostKit.play("ghost", time + late(6, bar, s, 11), sn * level * 1.3);
      else snare(time, bar, s, sn * level);
    }
    if (ghosts && !rolling) {
      const g = velocityAt(GHOSTS[bar % 4], s);
      if (g) ghostKit.play("ghost", time + late(7, bar, s, 12), g * level * (0.8 + 0.35 * hash(bar, s, 13)));
    }
    const h = velocityAt(HATS[bar % 2], s);
    if (hats > 0 && h) hatKit.play("hat", time + late(5, bar, s, 14), hats * level * h * (0.7 + 0.3 * hash(bar, s, 15)));
    const r = velocityAt(RIDE[bar % 2], s);
    if (ride > 0 && r) rideKit.play("ride", time + late(6, bar, s, 16), ride * level * r * (0.75 + 0.25 * hash(bar, s, 17)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(5, bar, s, 18), level * sh * (0.7 + 0.3 * hash(bar, s, 19)));
  }

  // ── Bass: a sine sub under a deep reese ─────────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  const reese = add(reeseBass({ volume: VOLUME.reese, cutoff: 500, q: 1.1, drive: 0.24, top: 1800, spread: 30 }));
  reese.out.connect(bassBus);
  const BASS_VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 27) },
    { synth: reese, pitch: (m) => m + 12 },
  ];
  const SUB_ONLY = BASS_VOICES.slice(0, 1);
  // The note sounding on this 16th of a line, cut to start here: for coming
  // in partway through a line, where a note began before (or slid here)
  function bassFrom(text, index) {
    const events = bassLine(text);
    for (let i = index; i >= 0; i--) {
      const event = events[i];
      if (!event) continue;
      const passed = index - i;
      if (passed >= event.length) return null; // a rest
      let midi = event.midi;
      for (const slide of event.slides) if (slide.at <= passed) midi = slide.midi;
      const slides = event.slides.filter((slide) => slide.at > passed).map((slide) => ({ ...slide, at: slide.at - passed }));
      return { midi, length: event.length - passed, slides };
    }
    return null;
  }
  // The note of a line that starts on this 16th (index counts 16ths from the
  // line's start). `stretch` slows the line down; `entering` picks up a note
  // already sounding.
  function bassline(time, name, index, { velocity = 1, stretch = 1, withReese = true, entering = false } = {}) {
    const event = entering ? bassFrom(BASS[name], index) : bassAt(BASS[name], index);
    if (event) playBass(withReese ? BASS_VOICES : SUB_ONLY, event, time, step * stretch, { velocity });
  }
  // A long note on a chord's root: the sub alone, or with the reese
  function bassHold(time, chord, bars, velocity, withReese = false) {
    const event = { midi: chord.root, length: bars * 16, slides: [] };
    playBass(withReese ? BASS_VOICES : SUB_ONLY, event, time, step, { velocity, gap: 0.05 });
  }

  // ── Strings ─────────────────────────────────────────────────
  // Bowed chords, slow to speak and slow to let go, through a lowpass that
  // breathes. Cut below 170 Hz: the bass has that. The high strings double
  // the top of each chord an octave up, a little to the right.
  const padTone = add(new Tone.Filter({ type: "lowpass", frequency: 1600, rolloff: -12 }));
  const padLevel = add(new Tone.Gain(1));
  padTone.chain(padLevel, musicBus);
  padLevel.connect(toRoom(0.45));
  const strings = add(sampler("strings", { attack: 0.7, release: 2.4, volume: VOLUME.strings }));
  strings.chain(add(new Tone.Filter(170, "highpass")), padTone);
  const highStrings = add(sampler("strings", { attack: 1.4, release: 2.4, volume: VOLUME.high }));
  highStrings.chain(add(new Tone.Filter(400, "highpass")), add(new Tone.Panner(0.3)), padTone);
  // Strikes the chord on bar i of a progression on the first bar it's heard
  // (or on a section's first bar), held for as long as it lasts. `cut` stops
  // it that many 16ths early.
  function chord(time, list, i, s, velocity, { first = false, high = false, cut = 0 } = {}) {
    if (s !== 0 || !(first || startsChord(list, i))) return;
    const { pad } = CHORDS[list[i]];
    const length = steps(span(list, i) * 16 - cut) - 0.05;
    const v = velocity * (0.92 + 0.16 * hash(i, pad[0], 51));
    strings.triggerAttackRelease(pad.map(hz), length, time, v);
    if (high) highStrings.triggerAttackRelease(pad.slice(-2).map((m) => hz(m + 12)), length, time + 0.04, v * 0.85);
  }

  // ── Harp, glockenspiel and flute ────────────────────────────
  // All three bloom into the big room and a dotted-eighth echo
  const harpTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(musicBus));
  harpTone.connect(toRoom(0.5));
  harpTone.connect(toEcho(0.22));
  const harp = add(sampler("harp", { release: 1.5, volume: VOLUME.harp }).connect(harpTone));
  const glockTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(musicBus));
  glockTone.connect(toRoom(0.6));
  glockTone.connect(toEcho(0.3));
  const glockenspiel = add(sampler("glockenspiel", { release: 1.2, volume: VOLUME.glockenspiel }).connect(glockTone));
  const fluteTone = add(new Tone.Filter({ type: "lowpass", frequency: 4800, rolloff: -12 }).connect(musicBus));
  fluteTone.connect(toRoom(0.45));
  fluteTone.connect(toEcho(0.12));
  const flute = add(sampler("flute", { attack: 0.08, release: 0.6, volume: VOLUME.flute }).connect(fluteTone));
  // Plays the note of `line` that starts on this 16th, a little late, never
  // twice as loud, and left to ring. `stretch` slows the line down.
  function play(instrument, line, index, time, velocity, { transpose = 0, stretch = 1, ring = 1, salt = 0 } = {}) {
    const n = lineAt(line, index);
    if (!n) return;
    const m = Tone.Frequency(n.note).toMidi() + transpose;
    const v = velocity * (0.9 + 0.2 * hash(index, m, 61 + salt));
    instrument.triggerAttackRelease(hz(m), steps(n.length * stretch) + ring, time + late(9, index, m, 62 + salt), v);
  }
  // The builds: the harp climbs each chord's voicing an octave up, in eighths
  function harpClimb(time, pad, bar, s, velocity) {
    const m = pad[((bar % 2) * 8 + s / 2) % pad.length] + 12;
    harp.triggerAttackRelease(hz(m), steps(4), time + late(7, bar, s, 71), velocity * (0.85 + 0.3 * hash(bar, s, 72)));
  }

  // ── Riser: noise through a rising bandpass ──────────────────
  // It stops at about 3 kHz, so it never hisses.
  const riserFilter = add(new Tone.Filter({ type: "bandpass", frequency: 260, Q: 1.2 }));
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
  // Whether this eight bars of a drop has a part (see info.sections)
  const has = (section, part) => (section.parts?.[Math.floor(section.bar / 8)] ?? "").split(" ").includes(part);
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Mist: strings and the figure far off; then the breaks creep in under the lowpass
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8;
    const index = hb * 16 + s;
    chord(time, TURN, hb, s, 0.55, { first: sb === 0 });
    // The figure's climbing halves alone at first, far off; then all of it
    if (sb >= 8 || hb % 2 === 0) play(harp, HOOK, index, time, sb < 8 ? 0.4 : sb < 16 ? 0.46 : 0.5);
    if (sb >= 8 && sb < 24) play(glockenspiel, ANSWER, index, time, 0.32);
    // Ride and ghost notes, then the whole kit, all under the lowpass
    if (sb >= 16 && sb < 24) drums(time, bar, s, { kicks: false, snares: false, hats: 0, level: 0.8 });
    if (sb >= 24) drums(time, bar, s, { snares: sb >= 26, hats: 0.7, fill: sb === 31, level: 0.9 });
    // The sub hints at the roots
    if (sb >= 24 && s === 0 && startsChord(TURN, hb)) bassHold(time, CHORDS[TURN[hb]], span(TURN, hb), 0.55);
  }

  // Swell: eight bars on the way to B♭, the snare doubling up
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    // The breath before the drop: the last beat is silent but for the swell
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.5);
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
      riserGain.gain.setValueAtTime(0.05, time);
      riser.triggerAttack(time);
      riserOn = true;
    }
    riserGain.gain.rampTo(0.05 + 0.95 * progress ** 1.7, step, time);
    riserFilter.frequency.rampTo(260 * 2 ** (progress * 3.6), step, time);

    // (the last chord lets go before the breath)
    chord(time, BUILD, sb, s, 0.55 + 0.25 * progress, { first: sb === 0, high: true, cut: sb === 7 ? 6 : 0 });
    if (sb < 6 && s % 2 === 0) harpClimb(time, CHORDS[BUILD[sb]].pad, bar, s, 0.32 + 0.2 * progress);
    // The bass holds each chord, B♭ through both of its bars until the breath
    const hold = { 0: 2, 2: 2, 4: 2, 6: 1.75 }[sb];
    if (s === 0 && hold) bassHold(time, CHORDS[BUILD[sb]], hold, 0.6 + 0.3 * progress, true);

    // The beat for four bars; then the kick on the beat under the roll
    if (sb < 4) drums(time, bar, s, { ghosts: sb >= 2, level: 0.9 });
    else if (s % 4 === 0) kick(time, 0.7 + 0.15 * progress);
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, bar, s, 0.3 + 0.45 * progress);
    if (sb >= 4 && s % 2 === 0) rideKit.play("ride", time + late(6, bar, s, 16), 0.35 + 0.25 * progress);
  }

  // Sea Smoke, High Water and Open Water (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn
    const index = hb * 16 + s;
    const part = (name) => has(section, name);
    const nextType = info.sections[section.index + 1]?.type;
    // Into Slack Tide the drums and bass stop half a bar early
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && hb === 0) crash(time, sb === 0 ? 0.7 : 0.45);
    if (!leaving) {
      drums(time, bar, s, { shaker: part("shaker"), fill: hb === 7 });
      bassline(time, section.bass, index);
    } else if (s === 8) {
      // A note still sounding from the line lets go here too
      sub.triggerRelease(time);
      reese.triggerRelease(time);
      swellInto(time + steps(8), steps(8), 0.45);
    }

    chord(time, TURN, hb, s, 0.55, { first: sb === 0, high: part("high") });
    if (part("hook")) play(harp, HOOK, index, time, 0.55);
    if (part("double")) play(glockenspiel, HOOK, index, time, 0.34, { transpose: 12, salt: 3 });
    if (part("answer")) play(glockenspiel, ANSWER, index, time, 0.38);
    if (part("flute")) play(flute, FLUTE, index, time, 0.5, { ring: 0.15, salt: 5 });
  }

  // Slack Tide: no drums. The turn at half speed, everything moving with it.
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const tb = sb % 16; // the bar within the slow turn
    if (sb === 0 && s === 0) crash(time, 0.4);
    chord(time, SLOW_TURN, tb, s, sb < 16 ? 0.6 : 0.68, { first: sb === 0, high: sb >= 16 });
    // A note every other 16th, twice as long: the line and the figure at half speed
    if (s % 2 === 0) {
      const index = (tb * 16 + s) / 2;
      play(harp, HOOK, index, time, 0.5, { stretch: 2 });
      if (sb >= 24) play(glockenspiel, HOOK, index, time, 0.3, { transpose: 12, stretch: 2, salt: 3 });
      // The sub from bar 8 (coming in on a note that slid there), the reese with it from 16
      if (sb >= 8) bassline(time, "A", index, { velocity: sb < 16 ? 0.5 : 0.55, stretch: 2, withReese: sb >= 16, entering: sb === 8 && s === 0 });
    }
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // Ebb: the reese leaves, then the drums and the sub, and the figure rings out
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8;
    const index = hb * 16 + s;
    if (sb >= 24) {
      // The last chord, E♭ minor, left to ring, and the figure's first bars over it twice
      if (sb === 24 && s === 0) {
        strings.triggerAttackRelease(CHORDS.Ebm.pad.map(hz), steps(5 * 16), time, 0.55);
        bassHold(time, CHORDS.Ebm, 4, 0.5);
      }
      if (sb < 26 || (sb >= 28 && sb < 30)) play(harp, HOOK, (sb % 2) * 16 + s, time, sb < 28 ? 0.46 : 0.36);
      // then a last low E♭ and B♭ on the harp, the glockenspiel's B♭ far above them
      if (sb === 30 && s === 0) {
        harp.triggerAttackRelease([hz(51), hz(58)], steps(32), time + 0.01, 0.42);
        glockenspiel.triggerAttackRelease(hz(94), steps(16), time + 0.03, 0.25);
      }
      return;
    }
    if (s === 0 && hb === 0 && sb < 16) crash(time, sb === 0 ? 0.5 : 0.35);
    chord(time, TURN, hb, s, 0.55, { first: sb === 0, high: sb < 8 });
    play(harp, HOOK, index, time, 0.5);
    if (sb < 8) {
      drums(time, bar, s, { fill: hb === 7 });
      bassline(time, "A", index, { velocity: 0.95 });
      play(glockenspiel, ANSWER, index, time, 0.34);
    } else if (sb < 16) {
      // The drums thin out under the closing lowpass; the sub alone on the roots
      drums(time, bar, s, { kicks: hb % 2 === 0, hats: 0.5, level: 0.85 - (sb - 8) * 0.03 });
      if (s === 0 && startsChord(TURN, hb)) bassHold(time, CHORDS[TURN[hb]], span(TURN, hb), 0.6);
      play(flute, FLUTE, index, time, 0.42, { ring: 0.15, salt: 5 });
    } else {
      play(glockenspiel, ANSWER, index, time, 0.3);
    }
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [PAD_LEVEL, padLevel.gain],
    [ROOM_LEVEL, roomLevel.gain],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  // The two filters that breathe: the reese's every four bars, the strings' every eight
  const reeseCutoff = (position) => REESE_CUTOFF(position) * 2 ** (REESE_SWING(position) * Math.sin((2 * Math.PI * position) / 4));
  const padCutoff = (position) => PAD_CUTOFF(position) * 2 ** (0.3 * Math.sin((2 * Math.PI * position) / 8));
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
      if (first) {
        reese.filter.frequency.setValueAtTime(reeseCutoff(position), time);
        padTone.frequency.setValueAtTime(padCutoff(position), time);
      } else {
        reese.filter.frequency.rampTo(reeseCutoff(position), step, time);
        padTone.frequency.rampTo(padCutoff(position), step, time);
      }
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
