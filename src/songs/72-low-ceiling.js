// ─────────────────────────────────────────────────────────────
//  Low Ceiling: bass house in B minor, 126 bpm.
//
//  A basement club with the ceiling close enough to touch, the bass
//  pressing down from it. Four-on-the-floor, claps on two and four, open
//  hats on the off-beats, and over a clean sine sub a talking mid bass
//  that is the hook: short, bouncy notes, a "wow" in every bar where its
//  filter opens and closes, and slides between the notes. Piano and
//  string stabs answer it; in the breakdown a harmonium holds the chords.
//  About four and a quarter minutes (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Doors          the kick through a lowpass, shaker and rim; the riff behind a closed filter
//    16  Queue          the build: the riff's filter opens, a clap roll, a riser, a breath
//    24  Low Ceiling    the drop: the riff, the whole kit; piano stabs from 40
//    56  Cloakroom      no kick: harmonium chords, the piano picks out the riff's rhythm, strings
//    72  Smoke Machine  the build again
//    80  Strobe         a busier riff that slides, spiccato string stabs, congas
//    96  Back Room      the bass alone with the kit, its filter wobbling, a breath
//    104 Peak Time      the first riff and the busier one, piano and strings together
//    120 House Lights   the stabs leave, the riff closes, one last chord
//
//  Harmony: Bm9 for two bars, Gmaj9, A(add9), four bars a turn. The
//  breakdown goes Gmaj9 → A → F♯m7 → Bm9, then Em9 → Gmaj9 → A → F♯7,
//  two bars each, the F♯7 leaning into the build.
//
//  The kick, claps, hats, shaker, rim, congas, piano, strings and
//  harmonium are recordings; a synth body under the recorded kick gives it
//  a house kick's length. The sub and the talking bass are synths, from
//  src/lib/bass-music.js: a clean sine sub folded into F♯1–F2, and a
//  pulse driven a little before a resonant lowpass that does the talking,
//  then darkened and cut below 110 Hz. Every kick ducks them both.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, subBass, symbolAt, talkingBass, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `riffs` names the riff for each 8 bars
// (see RIFFS), `piano` and `strings` say, for each 16 bars, whether those
// stabs play, and `congas` adds the congas.
export const info = {
  title: "Low Ceiling",
  description:
    "Bass house in B minor: a talking, slightly driven bass riff bouncing between four-on-the-floor kicks over a clean sub, with piano and string stabs and a harmonium in the breakdown.",
  style: "Bass house", // a short label for the song list
  bpm: 126,
  tags: ["night", "bass-heavy", "dance", "groovy", "opus-5-5"],
  length: 136, // bars: 136 × 240 / 126 ≈ 4:19
  sections: [
    { name: "Doors", start: 0, type: "intro" },
    { name: "Queue", start: 16, type: "build" },
    { name: "Low Ceiling", start: 24, type: "drop", riffs: ["A"], piano: [false, true], strings: [false] },
    { name: "Cloakroom", start: 56, type: "breakdown" },
    { name: "Smoke Machine", start: 72, type: "build" },
    { name: "Strobe", start: 80, type: "drop", riffs: ["B"], piano: [false], strings: [true], congas: true },
    { name: "Back Room", start: 96, type: "bridge" },
    { name: "Peak Time", start: 104, type: "drop", riffs: ["A", "B"], piano: [true], strings: [true], congas: true },
    { name: "House Lights", start: 120, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -1, kickBody: -8, clap: -16, snare: -10, hats: -18.5, shaker: -22, rim: -22, congas: -16, crash: -22, sub: -10.8, midBass: -10.8, piano: -12, strings: -12, harmonium: -13, pad: -15, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, F♯1 to F2); keys: the stabs' voicing (piano
// and spiccato strings); low: the note the harmonium adds below them.
const CHORDS = {
  Bm: { root: 35, low: 47, keys: [62, 66, 69, 73] }, // B | D F♯ A C♯: Bm9
  G: { root: 31, low: 43, keys: [62, 66, 69, 71] }, // G | D F♯ A B: Gmaj9
  A: { root: 33, low: 45, keys: [61, 64, 69, 71] }, // A | C♯ E A B: A(add9)
  Em: { root: 40, low: 52, keys: [62, 66, 67, 71] }, // E | D F♯ G B: Em9
  Fsm: { root: 30, low: 42, keys: [61, 64, 66, 69] }, // F♯ | C♯ E F♯ A: F♯m7
  Fs7: { root: 30, low: 42, keys: [61, 64, 66, 70] }, // F♯ | C♯ E F♯ A♯: F♯7, back to B minor
};
// The drops, intro, builds and outro: four bars a turn, a chord a bar
const TURN = ["Bm", "Bm", "G", "A"];
// Cloakroom: two bars a chord
const CLOAKROOM = ["G", "G", "A", "A", "Fsm", "Fsm", "Bm", "Bm", "Em", "Em", "G", "G", "A", "A", "Fs7", "Fs7"];
const chordNameAt = (section, sb) => (section.type === "breakdown" ? CLOAKROOM[sb % 16] : TURN[sb % 4]);
const isFirstBarOfChord = (section, sb) => sb === 0 || chordNameAt(section, sb - 1) !== chordNameAt(section, sb);
function chordLength(section, sb) {
  const name = chordNameAt(section, sb);
  let n = 1;
  while (sb + n < section.bars && chordNameAt(section, sb + n) === name) n++;
  return n;
}

// ── The riff ─────────────────────────────────────────────────
// One note per 16th, eight bars (two turns): "-" holds, "." rests, ">B1"
// slides the sounding note there. Written in the sub's octave; the talking
// bass plays it an octave up, and the sub folds every note into F♯1–F2.
// A note's shape (after the colon) is what the talking bass's filter does:
//   y  "wow": closed, opens, closes again     d  opens at once and falls
//   u  opens slowly across the note           w  wobbles in eighths
//   t  in triplets   x  in sixteenths         (none) a pluck: opens and settles
// The kick is on every beat, so the notes mostly sit between kicks. A slide
// moves the sub by the line's own interval from where it folded, so the slides
// start on notes that keep it between A1 and F♯2: down from E to A, up from D to F♯.
const RIFFS = {
  // A: two short plucks off the beat, a "wow", a pluck, and a fall to end each bar
  A: `
  .  .  B1 B1 .  .  D2:y -  -  .  B1 .  .  B1 F#2:d .
  .  .  B1 B1 .  .  F#2:y - -  .  E2 .  D2 -  >B1 .
  .  .  G1 G1 .  .  B1:y -  -  .  G1 .  .  G1 D2:d .
  .  .  A1 A1 .  .  C#2:y - -  .  A1 .  E2:d - >A1 .
  .  .  B1 B1 .  .  D2:y -  -  .  B1 .  .  B1 F#2:d .
  .  .  B1 B1 .  .  F#2:y - -  .  A2 .  D2 -  >F#2 .
  .  .  G1 G1 .  .  B1:y -  -  .  G1 .  .  G1 D2:d .
  .  .  A1 A1 .  .  C#2:y - -  .  E2 E2 A1 .  A2:u -`,
  // B: Strobe. Quick notes on the off-16ths, a "wow" that slides up, and a
  // run down at the end of the bar
  B: `
  .  B1 .  B1 .  B1 D2:y -  >F#2 - .  B1 .  B2:d A2 F#2
  .  B1 .  B1 .  B1 E2:y -  >D2 -  .  B1 .  F#2:d - .
  .  G1 .  G1 .  G1 B1:y -  >D2 -  .  G1 .  G2:d F#2 D2
  .  A1 .  A1 .  A1 C#2:y - >E2 -  .  A1 .  E2:d -  .
  .  B1 .  B1 .  B1 D2:y -  >F#2 - .  B1 .  B2:d A2 F#2
  .  B1 .  B1 .  B1 E2:y -  >D2 -  .  B1 .  F#2:d - .
  .  G1 .  G1 .  G1 B1:y -  >D2 -  .  G1 .  G2:d F#2 D2
  .  A1 .  A1 .  A1 C#2:y - >E2 -  .  A1 E2:d -  >A1 .`,
};
// Back Room: long notes for the filter to wobble, two bars each, and a breath at the end
const BACK_ROOM = `
  B1:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >D2 -  -  -
  G1:t - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >B1 -  -  -
  A1:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >C#2 - -  -
  B1:x - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  B1:d - -  -  -  -  -  -  -  -  -  -  .  .  .  .`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
const KICK = "X... x... x... x...";
const CLAP = ".... X... .... X...";
// Open hats on the off-beats; the pedal closes each one on the next beat
const OPEN_HATS = "..x. ..x. ..x. ..x.";
const PEDAL = "o... o... o... o...";
// The shaker leans on the off-beat with the open hat
const SHAKER = "goxo goxo goxo goXo";
const RIM = ["...x ..o. .x.. ..o.", "...x ..o. .x.o ..x."];
// Congas: o an open tone, S a slap (the high conga), l the low conga
const CONGAS = ["..o. .S.o ..o. S.l.", "..o. .S.o .oo. S.ll"];
const CONGA_HITS = { o: ["conga", 0.65], S: ["congaHigh", 0.7], l: ["congaLow", 0.75] };
// The last bar of every eight: the congas run and the clap doubles up
const FILL = { congas: ".... .... o.Sl oSll", clap: ".... X... ..o. x.xX" };

// ── Stabs ────────────────────────────────────────────────────
// Piano: short chords across the beat, two bars a pattern
const PIANO_STABS = ["..x. ...x ..x. ....", "..x. ...x .... x.o."];
// Spiccato strings: the chord on the off-beat eighths
const STRING_STABS = ["..x. ..o. ..x. ..o.", "..x. ..o. ..x. .xo."];
// Cloakroom: the piano picks out the riff's rhythm on the chord's notes
const PIANO_RIFF = "..xo ..x. ..o. .x..";

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; the hats come back muffled in Cloakroom
const DRUM_CUTOFF = automation(
  [[0, 700], [6, 1000], [7.75, 3500], [8, 16000], [56, 16000], [56, 1400], [70, 2500], [71.75, 6000], [72, 16000]],
  { exponential: true },
);
// Where the talking bass's filter rests; its notes' shapes move around it
const BASS_CUTOFF = automation(
  [
    [0, 170], [8, 190], [15, 260], [16, 260], [23.75, 900], [24, 460], [56, 460], [72, 260], [79.75, 900],
    [80, 500], [96, 500], [96, 420], [104, 480], [120, 480], [128, 180],
  ],
  { exponential: true },
);
// The harmonium and strings: up in Cloakroom, faded for the breath, gone in the drops
// (held down into Strobe until the build's last chord has died away)
const KEYS_LEVEL = automation([[0, 1], [70, 1], [72, 0.7], [79.6875, 0.6], [79.75, 0.05], [80.5, 0.05], [81, 1]]);
// Thins the whole mix out at the end of each build and the Back Room, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[21, 20], [23.75, 240], [24, 20], [77, 20], [79.75, 240], [80, 20], [101, 20], [103.75, 200], [104, 20]],
  { exponential: true },
);
// The last chord fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [130, 1], [136, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "piano", "strings-spiccato", "strings", "harmonium"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, kit ─→ drumBus (lowpass in the intro) ─────────┐
  //   sub, talking bass ─→ bassBus (ducks under every kick) ─────┤
  //   piano, strings, harmonium ─→ musicBus (ducks a little) ────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo, riser ─────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small room (a basement), and an echo, fed by send gains
  const roomIn = add(new Tone.Filter(250, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(1.5, { bright: 5500, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(400, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a longer sine under it that falls to F♯1, the key's
  // fifth (on B1 it summed with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 4.5,
      envelope: { attack: 0.001, decay: 0.24, sustain: 0, release: 0.06 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("F#1", 0.22, time, velocity);
    duckBass(time, 0.25, 0.24);
    duckMusic(time, 0.7, 0.22);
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
  kitTone.connect(toRoom(0.06));
  // Open hats and the pedal share a kit, so the pedal closes the open hat
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(450, "highpass")), add(new Tone.Panner(0.15)), kitTone);
  const shakerKit = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shakerKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Panner(-0.3)), kitTone);
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  rimKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Panner(0.3)), kitTone);
  rimKit.connect(toEcho(0.1));
  const congaKit = add(kit("hand-percussion", { volume: VOLUME.congas }));
  congaKit.chain(add(new Tone.Filter(150, "highpass")), add(new Tone.Panner(-0.2)), kitTone);
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // The house beat. `level` scales everything; options switch parts on and off.
  // `stop` is the 16th where the band stops in this bar (a breath, or leaving
  // half a bar early): an open hat just before it would ring on through the
  // silence, as the pedal that closes it never comes, so it plays closed.
  function drums(time, bar, s, { kicks = true, claps = true, hats = 1, shaker = 1, rim = false, congas = false, fill = false, level = 1, stop = Infinity } = {}) {
    const k = velocityAt(KICK, s);
    if (kicks && k) kick(time, k * level);
    const c = velocityAt(fill && s >= 8 ? FILL.clap : CLAP, s);
    if (claps && c) clap(time, c * level);
    if (hats > 0 && velocityAt(OPEN_HATS, s)) hatKit.play(s + 2 >= stop ? "hatPedal" : "hatOpen", time + late(3, bar, s, 14), hats * level * (0.55 + 0.15 * hash(bar, s, 15)));
    const p = velocityAt(PEDAL, s);
    if (hats > 0 && p) hatKit.play("hatPedal", time + late(3, bar, s, 16), hats * level * p * 0.7);
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    const r = velocityAt(RIM[bar % 2], s);
    if (rim && r) rimKit.play("rim", time + late(5, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const conga = CONGA_HITS[symbolAt(fill && s >= 8 ? FILL.congas : CONGAS[bar % 2], s)];
    if ((congas || (fill && s >= 8)) && conga) congaKit.play(conga[0], time + late(5, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)));
  }

  // ── The basses: a sine sub under a talking bass ─────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // A pulse, driven a little, then a resonant lowpass that its notes move
  const midBass = add(talkingBass({ volume: VOLUME.midBass, input: -14, cutoff: 460, q: 5, drive: 0.38, top: 2400, width: 0.35 }));
  midBass.out.connect(bassBus);
  const VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 30) },
    { synth: midBass, pitch: (m) => m + 12 },
  ];

  // What the talking bass's filter does across one note (see the shapes above RIFFS)
  function shapeTalk(shape, time, length, base) {
    const param = midBass.filter.frequency;
    // Never past 2.2 kHz: the resonance sweeping higher sounded like clicks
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
  // The note of a line that starts on this 16th, on the sub and the talking bass (or that alone)
  function bassNote(time, line, index, { base, velocity = 1, withSub = true } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(withSub ? VOICES : VOICES.slice(1), event, time, step, { velocity });
    shapeTalk(event.shape, time, event.length * step, base);
  }
  // A long note on a chord's root, the sub alone
  function subHold(time, chord, bars, velocity) {
    playBass(VOICES.slice(0, 1), { midi: chord.root, length: bars * 16, slides: [] }, time, step, { velocity, gap: 0.05 });
  }

  // ── Piano and spiccato strings: the stabs ───────────────────
  const piano = add(sampler("piano", { release: 0.18, volume: VOLUME.piano }));
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 3800, rolloff: -12 }).connect(musicBus));
  piano.chain(add(new Tone.Filter(200, "highpass")), pianoTone);
  pianoTone.connect(toEcho(0.14));
  pianoTone.connect(toRoom(0.22));
  // A short chord, a little late, the top note a touch louder
  function pianoStab(time, bar, s, chord, velocity = 0.7) {
    const at = time + late(6, bar, s, 31);
    chord.keys.forEach((m, i) => piano.triggerAttackRelease(hz(m), steps(1.3), at + i * 0.002, velocity * (i === 3 ? 1 : 0.85) * (0.9 + 0.15 * hash(bar, s + i, 32))));
  }
  const spiccato = add(sampler("strings-spiccato", { release: 0.12, volume: VOLUME.strings }));
  const stringTone = add(new Tone.Panner(-0.1).connect(musicBus));
  spiccato.chain(add(new Tone.Filter(250, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -12 })), stringTone);
  stringTone.connect(toRoom(0.25));
  function stringStab(time, bar, s, chord, velocity = 0.7) {
    const at = time + late(7, bar, s, 33);
    chord.keys.forEach((m, i) => spiccato.triggerAttackRelease(hz(m), steps(1), at + i * 0.003, velocity * (0.9 + 0.15 * hash(bar, s + i, 34))));
  }

  // ── Harmonium and strings: the held chords ──────────────────
  // Through one level (KEYS_LEVEL), so they can fade for the breath
  const keysLevel = add(new Tone.Gain(1).connect(musicBus));
  keysLevel.connect(toRoom(0.3));
  const keysTone = add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 }).connect(keysLevel));
  const harmonium = add(sampler("harmonium", { attack: 0.2, release: 0.9, volume: VOLUME.harmonium }));
  harmonium.chain(add(new Tone.Filter(150, "highpass")), keysTone);
  const pad = add(sampler("strings", { attack: 0.5, release: 1.4, volume: VOLUME.pad }));
  pad.chain(add(new Tone.Filter(200, "highpass")), keysTone);
  function heldChord(time, chord, bars, { velocity = 0.55, strings = false } = {}) {
    const length = steps(bars * 16) - 0.08;
    harmonium.triggerAttackRelease([chord.low, ...chord.keys].map(hz), length, time + late(8, chord.root, bars, 35), velocity);
    if (strings) pad.triggerAttackRelease(chord.keys.map((m) => hz(m + 12)), length, time + 0.01, velocity * 0.85);
  }
  // Cloakroom's piano: the riff's rhythm on the chord's notes, high and soft, echoing
  function pianoRiff(time, bar, s, chord, velocity = 0.45) {
    const v = velocityAt(PIANO_RIFF, s);
    if (!v) return;
    const m = chord.keys[[1, 3, 2, 0][Math.floor(s / 4)]] + 12;
    piano.triggerAttackRelease(hz(m), steps(2), time + late(9, bar, s, 36), velocity * v * (0.9 + 0.2 * hash(bar, s, 37)));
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
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the talking bass's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Doors: the kick muffled, shaker and rim; the riff behind a closed filter, the sub under it at 12
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    drums(time, bar, s, { claps: sb >= 12, hats: sb >= 8 ? 0.8 : 0, rim: sb >= 4, level: 0.85 });
    if (sb >= 8) bassNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.8, withSub: sb >= 12 });
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Queue and Smoke Machine: the riff's filter opens, the clap rolls, a breath
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    const chord = CHORDS[chordNameAt(section, sb)];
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

    bassNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.85 + 0.15 * progress });
    // The second build keeps Cloakroom's harmonium under it, a chord a bar
    if (section.index > 1 && s === 0) heldChord(time, chord, 1, { velocity: 0.4 + 0.2 * progress });
    // The kick on every beat; the clap on two and four, then rolling
    drums(time, bar, s, { claps: sb < 4, hats: 0.8 + 0.2 * progress, rim: sb < 6, level: 0.9, stop: isLastBar(section) ? 12 : Infinity });
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) clap(time, 0.35 + 0.55 * progress);
  }

  // Low Ceiling, Strobe and Peak Time (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const half = Math.floor(sb / 16);
    const pick = (list) => list[half % list.length];
    const riff = section.riffs[Math.floor(sb / 8) % section.riffs.length];
    const chord = CHORDS[chordNameAt(section, sb)];
    const nextType = info.sections[section.index + 1]?.type;
    // Into Cloakroom and the Back Room the band stops half a bar early
    const leavingBar = isLastBar(section) && (nextType === "breakdown" || nextType === "bridge");
    const leaving = leavingBar && s >= 8;

    if (s === 0 && pb === 0) crash(time, sb === 0 ? 0.75 : 0.5);
    if (leaving) {
      if (s === 8) {
        // A note still sounding from the riff lets go here too
        sub.triggerRelease(time);
        midBass.triggerRelease(time);
        swellInto(time + steps(8), steps(8), 0.5);
      }
      return;
    }
    drums(time, bar, s, { rim: sb >= 8 || section.congas, congas: section.congas && sb >= 4, fill: pb === 7, stop: leavingBar ? 8 : Infinity });
    bassNote(time, RIFFS[riff], index, { base });
    if (pick(section.piano) && velocityAt(PIANO_STABS[bar % 2], s)) pianoStab(time, bar, s, chord, 0.7 * velocityAt(PIANO_STABS[bar % 2], s));
    if (pick(section.strings) && velocityAt(STRING_STABS[bar % 2], s)) stringStab(time, bar, s, chord, 0.75 * velocityAt(STRING_STABS[bar % 2], s));
  }

  // Cloakroom: no kick. The harmonium holds the chords, the piano picks out the
  // riff's rhythm, strings join at 8; the hats come back muffled
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = CHORDS[chordNameAt(section, sb)];
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (s === 0 && isFirstBarOfChord(section, sb)) {
      const bars = chordLength(section, sb);
      heldChord(time, chord, bars, { velocity: 0.55, strings: sb >= 8 });
      subHold(time, chord, bars, 0.6);
    }
    pianoRiff(time, bar, s, chord, sb < 8 ? 0.4 : 0.48);
    drums(time, bar, s, { kicks: false, claps: sb >= 12, hats: sb >= 8 ? 0.7 : 0, shaker: 0.7, rim: sb >= 4, level: 0.8 });
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Back Room: the talking bass alone with the kit, its filter wobbling; a breath at the end
  function bridge({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.55);
      if (s >= 12) return;
    }
    if (sb === 0 && s === 0) crash(time, 0.5);
    drums(time, bar, s, { rim: true, fill: sb === 3, level: 0.9, stop: isLastBar(section) ? 12 : Infinity });
    bassNote(time, BACK_ROOM, sb * 16 + s, { base, velocity: 0.75 });
  }

  // House Lights: the riff closing, the drums thinning, one last chord
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 12) {
      if (sb > 12 || s !== 0) return;
      // The last chord: everyone on B minor, left to ring
      crash(time, 0.55);
      kick(time, 0.9);
      heldChord(time, CHORDS.Bm, 3.5, { velocity: 0.55, strings: true });
      pianoStab(time, bar, s, CHORDS.Bm, 0.6);
      subHold(time, CHORDS.Bm, 3, 0.7);
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    const level = 1 - Math.max(0, sb - 8) * 0.04;
    drums(time, bar, s, { claps: sb < 10, rim: sb < 8, fill: sb === 7, level });
    if (sb < 8) bassNote(time, RIFFS.A, sb * 16 + s, { base, velocity: 0.95 });
    else if (s === 0 && isFirstBarOfChord(section, sb)) subHold(time, CHORDS[chordNameAt(section, sb)], chordLength(section, sb), 0.6);
  }

  const PLAY = { intro, build, drop, breakdown, bridge, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [KEYS_LEVEL, keysLevel.gain],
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
      if (first) midBass.filter.frequency.setValueAtTime(BASS_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: BASS_CUTOFF(position) });
    }),
  );

  return dispose;
}
