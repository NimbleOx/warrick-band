// ─────────────────────────────────────────────────────────────
//  Vigil: deep dubstep in F♯ minor, 140 bpm.
//
//  A night watch by lamplight in a concrete room. The sub is the voice:
//  long sine notes that rise and fall by slow slides, with silence
//  between them. Around it a half-step beat (the kick on one, the snare
//  and a rim on three) and a few hand drums keep a slow pulse, and an
//  electric guitar plays one chord on the off-beat and lets the dub echo
//  carry it away, each repeat darker than the last. Nothing above the
//  low mids is ever loud. About four minutes (bar numbers count from 0,
//  like info.sections and the automation lanes; the player shows +1):
//
//    0   Lamplight   a frame drum heartbeat, the guitar thrown into the echo, the sub low on the roots
//    16  Vigil       the half-step beat and the sub's tune; congas, then a dark hum under it, then rims
//    48  Hollow      the drums leave: felt piano, the heartbeat, the sub holding and sliding into each chord
//    64  Procession  a second tune that slides further; rims and congas in the echo
//    96  Stillness   almost nothing: the sub now and then, a piano note in its silences, one echoed chord
//    112 Last Watch  both tunes again, with everything that has played (still sparse)
//    128 Embers      the drums leave one by one; a last F♯ slides down an octave into the dark
//
//  Harmony: F♯m for four bars, D for two, E, then C♯m back to F♯m, eight
//  bars a turn. Hollow and Stillness go F♯m → D → Bm → C♯m, then
//  F♯m → D → E → C♯m, two bars each.
//
//  Recorded: the kit (kick, snare, rim), the frame drum, congas and shaker,
//  the electric guitar and the piano. A short synth kick sits under the
//  recorded kick. The sub is a synth from src/lib/bass-music.js, and so is
//  the hum (a talking bass held almost shut), which is all the mid bass
//  the song has. The echo is built here: a delay whose repeats come back
//  through a band of mids, so they grow darker as they fade.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, hash, hz, late, playBass, subBass, symbolAt, talkingBass, velocityAt } from "../lib/bass-music.js";

// The drops share one function. `turns` says what plays in each eight bars:
// `line` the sub's tune (see LINES), `congas`, `rims`, `hum` the dark mid
// bass under the sub, `twice` a second guitar chord in each bar. The
// breakdowns name their sub line, and Hollow has the piano.
export const info = {
  title: "Vigil",
  description:
    "Deep dubstep in F♯ minor: long sine notes sliding slowly over a half-step beat, off-beat guitar chords thrown into a dub echo, frame drum, congas, rim and shaker, and a great deal of silence.",
  style: "Deep dubstep", // a short label for the song list
  bpm: 140,
  tags: ["night", "bass-heavy", "half-time", "hypnotic", "opus-5-5"],
  length: 144, // bars: 144 × 240 / 140 ≈ 4:07
  sections: [
    { name: "Lamplight", start: 0, type: "intro" },
    {
      name: "Vigil", start: 16, type: "drop",
      turns: [
        { line: "A" },
        { line: "A", congas: true },
        { line: "A", congas: true, hum: true, twice: true },
        { line: "A", congas: true, hum: true, rims: true },
      ],
    },
    { name: "Hollow", start: 48, type: "breakdown", line: "H", piano: true },
    {
      name: "Procession", start: 64, type: "drop",
      turns: [
        { line: "B", rims: true },
        { line: "B", rims: true, congas: true, hum: true },
        { line: "A", rims: true, congas: true, hum: true, twice: true },
        { line: "B", rims: true, congas: true, hum: true, twice: true },
      ],
    },
    { name: "Stillness", start: 96, type: "breakdown", line: "S" },
    {
      name: "Last Watch", start: 112, type: "drop",
      turns: [
        { line: "A", rims: true, congas: true, hum: true, twice: true },
        { line: "B", rims: true, congas: true, hum: true, twice: true },
      ],
    },
    { name: "Embers", start: 128, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -13, snare: -5, rim: -15, frame: -10, conga: -13, shaker: -29, sub: -11.5, hum: -10, guitar: -7, piano: -10, swell: -18 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note when it holds a chord (MIDI); skank: the guitar's
// chord; keys: the felt piano's.
const CHORDS = {
  "F#m": { root: 30, skank: [57, 61, 66], keys: [49, 54, 57, 64] }, // F♯ minor: A C♯ F♯ | C♯ F♯ A E
  D: { root: 38, skank: [57, 62, 66], keys: [50, 57, 61, 66] }, // D: A D F♯ | D A C♯ F♯
  E: { root: 40, skank: [56, 59, 64], keys: [52, 56, 59, 66] }, // E: G♯ B E | E G♯ B F♯
  "C#m": { root: 37, skank: [56, 61, 64], keys: [49, 56, 59, 64] }, // C♯ minor: G♯ C♯ E | C♯ G♯ B E
  Bm: { root: 35, skank: [54, 59, 62], keys: [47, 54, 57, 62] }, // B minor: F♯ B D | B F♯ A D
};
// One chord per bar
const TURN = ["F#m", "F#m", "F#m", "F#m", "D", "D", "E", "C#m"];
const PROGRESSION = {
  intro: TURN,
  drop: TURN,
  breakdown: ["F#m", "F#m", "D", "D", "Bm", "Bm", "C#m", "C#m", "F#m", "F#m", "D", "D", "E", "E", "C#m", "C#m"],
  outro: [...TURN, "F#m", "F#m", "F#m", "F#m", "F#m", "F#m", "F#m", "F#m"],
};
const chordName = (type, i) => PROGRESSION[type][i % PROGRESSION[type].length];
const chordOf = (type, i) => CHORDS[chordName(type, i)];
// Whether a chord starts on this bar, and how many bars it lasts from there
const chordStarts = (type, i) => i % PROGRESSION[type].length === 0 || chordName(type, i - 1) !== chordName(type, i);
function chordBars(type, i) {
  const length = PROGRESSION[type].length;
  let n = 1;
  while ((i % length) + n < length && chordName(type, i + n) === chordName(type, i)) n++;
  return n;
}

// ── The sub's lines ──────────────────────────────────────────
// One note per 16th: "-" holds, "." rests, ">A1" slides the sounding note
// there, slowly (a third of a second). Written where the sub plays them,
// F♯1 (46 Hz) to G♯2 (104 Hz): the sub is the lead, so its tunes keep
// their shape rather than folding into one octave. The hum plays the same
// notes an octave up.
const LINES = {
  // A: the tune. A long F♯, then up to A, down through G♯; C♯ falling to A;
  // D lifting to E and back; E down to B; C♯ down to G♯.
  A: `
  F#1 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  F#1 -  -  -  >A1 -  -  -  -  -
  -  -  -  -  -  -  -  -  >G#1 - -  -  -  -  .  .
  C#2 - -  -  -  -  >B1 -  -  -  -  -  >A1 - -  -
  D2 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  D2 -  -  -  >E2 -  -  -  >D2 -
  E2 -  -  -  -  -  -  -  -  -  -  -  >B1 -  -  -
  C#2 - -  -  -  -  -  -  >G#1 - -  -  -  -  .  .`,
  // B: Procession. The same chords, with slides that reach further: up a
  // fifth, up a seventh, down a fifth, up to the third and back.
  B: `
  F#1 -  -  -  -  -  -  >C#2 - -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >A1 -  -  -  -  -  .  .
  .  .  .  .  F#1 -  -  -  -  -  -  -  >E2 -  -  -
  -  -  -  -  >C#2 - -  -  -  -  -  -  .  .  .  .
  D2 -  -  -  -  -  -  -  -  >A1 -  -  -  -  -  -
  -  -  -  -  -  -  .  .  .  .  D2 -  -  -  >F#2 -
  E2 -  -  -  -  -  -  >G#2 - -  -  -  -  -  >E2 -
  -  -  -  .  .  .  C#2 -  -  -  -  -  >G#1 - -  -`,
  // H: Hollow. Each chord held, sliding into the next on the last 16th, so
  // the glide lands just after the change; silence after every other chord.
  H: `
  F#1 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  >D2
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  B1 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  >C#2
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  F#1 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  D2 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  >E2
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  >C#2
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .`,
  // S: Stillness. One long note on each chord and a bar of nothing after it,
  // until the last two chords, which slide into each other and on into the drop.
  S: `
  F#1 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  D2 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  B1 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  C#2 - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  F#1 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  D2 -  -  -  -  -  -  -  -  -  -  -  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  E2 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  >C#2
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >F#1 -  -  -`,
  // The end: F♯ an octave up, gliding down to the low F♯ over two bars
  // (Embers plays it with a long glide)
  END: `
  F#2 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  >F#1 - -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Half-step: the kick on the
// first 16th, the snare and a rim together on the ninth (beat three).
const KICK = ["X... .... .... ....", "X... .... .... ..x.", "X... .... .... ....", "X... .... ..x. ...."];
const SNARE = ".... .... X... ....";
const RIMS = [".... ..x. .... ...o", ".... .... ..o. .x..", ".... ..x. .... ....", "...o .... .... x..."];
// The frame drum's heartbeat: open, then muted just after (see frameHit())
const FRAME = ["x..o .... .... ....", "x..o .... ..o. ...."];
const CONGA_HIGH = ["...o ..x. .... ..o.", ".... ..x. ...o .x.."];
const CONGA_LOW = [".... .... ..x. ....", "..o. .... ..x. ...."];
const SHAKER = "x.o. x.o. x.o. x.oo";
// The guitar's chord: on beat four, or on beats two and four with `twice`
const SKANK = { once: ".... .... .... x...", twice: ".... x... .... x..." };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The drums' lowpass: the heartbeat far off at first, and never bright
const DRUM_CUTOFF = automation([[0, 1600], [12, 2600], [16, 7000], [128, 7000], [144, 2500]], { exponential: true });
// How much of each echo comes back: longer tails where the drums leave
const ECHO_FEEDBACK = automation([[0, 0.55], [16, 0.48], [48, 0.48], [48, 0.6], [64, 0.48], [96, 0.48], [96, 0.62], [112, 0.48], [128, 0.5], [144, 0.62]]);
// The echo's darkness: each repeat passes through this lowpass again
const ECHO_TONE = automation([[0, 1600], [16, 2100], [48, 2100], [48, 1500], [64, 2100], [96, 2100], [96, 1400], [112, 2100], [128, 2100], [144, 1300]], { exponential: true });
// The last notes fade under their own echo (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [139, 1], [144, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "guitar-electric", "piano"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, hand drums ─→ drumBus (lowpass) ──┐
  //   sub, hum ─→ bassBus (dips under the kick) ─────┤
  //   guitar, piano ─→ musicBus ─────────────────────┼→ out ─→ speakers
  //   room, the dub echo, the swells ────────────────┘
  const out = add(new Tone.Gain(1).toDestination());

  // A big dark room, fed by send gains (a convolution reverb, src/lib/room.js),
  // cut steeply below 220 Hz so its stereo tail never reaches the low end
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 220, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(3.4, { bright: 4200, dark: 900 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  // The dub echo: a dotted-eighth delay whose repeats come back through a
  // band of mids (and the ECHO_TONE lowpass), so each is darker and thinner
  // than the last, the way a tape echo fades. Its return sits a little left.
  const echoIn = add(new Tone.Gain(1));
  const echoDelay = add(new Tone.Delay({ delayTime: "8n.", maxDelay: 2 }));
  const echoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2100, rolloff: -12 }));
  const echoBand = add(new Tone.Filter({ type: "highpass", frequency: 380, rolloff: -24 }));
  const echoFeedback = add(new Tone.Gain(0.48));
  echoIn.connect(echoDelay);
  echoDelay.chain(echoTone, echoBand, echoFeedback, echoDelay);
  const echoOut = add(new Tone.Panner(-0.25).connect(out));
  echoBand.connect(echoOut);
  echoOut.connect(toRoom(0.25));
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to F♯1
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.26, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("F#1", 0.22, time, velocity);
    // The sub makes room for the kick, but only a little: it's the lead
    duckBass(time, 0.5, 0.2);
  }

  // Snare and rim together on beat three, in a big dark room; at the end of
  // every eight bars the snare is thrown into the echo too
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.32));
  const snareThrow = add(new Tone.Gain(0));
  snareTone.connect(snareThrow);
  snareThrow.connect(echoIn);
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  const rimTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -12 }));
  rimKit.chain(add(new Tone.Filter(350, "highpass")), rimTone, add(new Tone.Panner(0.2)), drumBus);
  rimTone.connect(toEcho(0.3));
  function snare(time, velocity = 1, thrown = false) {
    snareKit.play("snare", time, velocity);
    rimKit.play("rim", time + 0.003, velocity * 0.8);
    snareThrow.gain.setValueAtTime(thrown ? 0.5 : 0, time);
  }

  // The hand drums sit a few milliseconds behind the beat, a different
  // amount each hit, like a player; the kick and snare stay on the grid
  const handTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  handTone.connect(toRoom(0.12));
  const frameKit = add(kit("hand-percussion", { volume: VOLUME.frame }));
  frameKit.chain(add(new Tone.Filter(110, "highpass")), handTone);
  const congaKit = add(kit("hand-percussion", { volume: VOLUME.conga }));
  const congaPan = add(new Tone.Panner(0.22));
  congaKit.chain(add(new Tone.Filter(160, "highpass")), congaPan, handTone);
  congaPan.connect(toEcho(0.1));
  const shakerKit = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shakerKit.chain(add(new Tone.Filter(700, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 4500 })), add(new Tone.Panner(-0.3)), handTone);
  const frameHit = (time, bar, s, symbol, velocity) =>
    frameKit.play(symbol === "x" ? "frameDrum" : "frameDrumMuted", time + late(8, bar, s, 21), velocity * (0.85 + 0.15 * hash(bar, s, 22)));
  // A reversed snare that swells up into `time`, through its own lowpass
  const swellKit = add(kit("drums", { volume: VOLUME.swell }));
  swellKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })), drumBus);
  swellKit.connect(toRoom(0.3));
  const swellInto = (time, length, velocity = 0.7) => swellKit.play("snare", time - length, velocity, { reverse: length });

  // The beat. `level` scales everything; options switch parts on and off.
  function drums(time, bar, s, { kicks = true, snares = true, frame = true, shaker = true, congas = false, rims = false, thrown = false, level = 1 } = {}) {
    const k = velocityAt(KICK[bar % 4], s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(SNARE, s);
    if (snares && sn) snare(time, sn * level, thrown);
    const f = velocityAt(FRAME[bar % 2], s);
    if (frame && f) frameHit(time, bar, s, symbolAt(FRAME[bar % 2], s), f * level);
    const r = velocityAt(RIMS[bar % 4], s);
    if (rims && r) rimKit.play("rim", time + late(6, bar, s, 23), level * r * (0.75 + 0.25 * hash(bar, s, 24)));
    if (congas) {
      const hi = velocityAt(CONGA_HIGH[bar % 2], s);
      const lo = velocityAt(CONGA_LOW[bar % 2], s);
      if (hi) congaKit.play("congaHigh", time + late(9, bar, s, 25), level * hi * (0.8 + 0.2 * hash(bar, s, 26)));
      if (lo) congaKit.play("congaLow", time + late(9, bar, s, 27), level * lo * (0.8 + 0.2 * hash(bar, s, 28)));
    }
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(5, bar, s, 29), level * sh * (0.7 + 0.3 * hash(bar, s, 30)));
  }

  // ── The sub, and the hum ────────────────────────────────────
  // The sub: a sine, with a softer start and a longer tail than usual, as
  // it sings long notes
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.25 }));
  sub.envelope.attack = 0.02;
  sub.connect(bassBus);
  // The hum: a talking bass held almost shut, an octave over the sub, cut
  // below 110 Hz and darkened to under 1 kHz: just enough for the sub's tune
  // to come through on small speakers, which can't play the sub itself
  const hum = add(talkingBass({ volume: VOLUME.hum, input: -18, cutoff: 400, q: 1.2, drive: 0.15, top: 1000, width: 0.45 }));
  hum.out.connect(bassBus);
  const SUB = [{ synth: sub }];
  const SUB_AND_HUM = [{ synth: sub }, { synth: hum, pitch: (m) => m + 12, velocity: 0.8 }];
  // The note of a line that starts on this 16th, gliding slowly
  function subLine(time, name, index, { velocity = 1, withHum = false, glide = 0.33 } = {}) {
    const event = bassAt(LINES[name], index);
    if (event) playBass(withHum ? SUB_AND_HUM : SUB, event, time, step, { velocity, glide, gap: 0.03 });
  }
  // A long note on a chord's root
  function subHold(time, chord, bars, velocity = 0.7) {
    playBass(SUB, { midi: chord.root, length: bars * 16, slides: [] }, time, step, { velocity, gap: 0.08 });
  }

  // ── Guitar: one chord on the off-beat, into the echo ────────
  // Short and choked, an upstroke (the top string first), a little right.
  // How much of each chord goes into the echo is set chord by chord.
  const guitarTone = add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 }));
  const guitar = add(sampler("guitar-electric", { release: 0.08, volume: VOLUME.guitar }));
  guitar.chain(add(new Tone.Filter(260, "highpass")), guitarTone, add(new Tone.Panner(0.15)), musicBus);
  const guitarThrow = add(new Tone.Gain(0.3));
  guitarTone.connect(guitarThrow);
  guitarThrow.connect(echoIn);
  guitarTone.connect(toRoom(0.15));
  function skank(time, bar, s, chord, { velocity = 0.6, thrown = false } = {}) {
    const at = time + late(8, bar, s, 31);
    guitarThrow.gain.setValueAtTime(thrown ? 0.85 : 0.3, at);
    const v = velocity * (0.9 + 0.2 * hash(bar, s, 32));
    [...chord.skank].reverse().forEach((midi, i) => guitar.triggerAttackRelease(hz(midi), 0.1, at + i * 0.007, v * (i === 0 ? 1 : 0.85)));
  }
  // The guitar's part for a bar: on beat four (and two), the last of every four bars thrown
  function guitarBar(time, bar, s, chord, { twice = false, velocity = 0.6 } = {}) {
    if (!velocityAt(twice ? SKANK.twice : SKANK.once, s)) return;
    skank(time, bar, s, chord, { velocity, thrown: bar % 4 === 3 && s === 12 });
  }

  // ── Felt piano, for Hollow ──────────────────────────────────
  // The recorded grand, darkened until it's soft as felt, in the big room.
  // Its recordings are stereo: summed to mono here, so nothing low is wide.
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 1500, rolloff: -12 }).connect(musicBus));
  pianoTone.connect(toRoom(0.4));
  pianoTone.connect(toEcho(0.12));
  const piano = add(sampler("piano", { release: 1.2, volume: VOLUME.piano }));
  piano.chain(add(new Tone.Mono()), pianoTone);
  // The chord broken upward, once a bar: the bottom two notes, then the
  // third and the fourth, each left to ring
  function pianoBar(time, bar, s, chord, velocity = 0.4) {
    const [a, b, c, d] = chord.keys;
    const notes = { 0: [a, b], 6: [c], 10: [d] }[s];
    if (!notes) return;
    const v = velocity * (s === 0 ? 1 : 0.8) * (0.9 + 0.2 * hash(bar, s, 41));
    piano.triggerAttackRelease(notes.map(hz), steps(16 - s), time + late(12, bar, s, 42), v);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Lamplight: the heartbeat and the guitar in the echo, the sub low on the
  // roots, then its tune; the shaker, then the rim
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordOf("intro", sb);
    drums(time, bar, s, { kicks: false, snares: false, shaker: sb >= 4, rims: sb >= 12, level: 0.8 + 0.15 * (sb / 16) });
    guitarBar(time, bar, s, chord, { velocity: 0.5 });
    if (sb < 8) {
      if (s === 0 && chordStarts("intro", sb)) subHold(time, chord, chordBars("intro", sb), 0.42);
    } else subLine(time, "A", (sb % 8) * 16 + s, { velocity: 0.62 });
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.6);
  }

  // Vigil, Procession and Last Watch (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn of the chords
    const turn = section.turns[Math.floor(sb / 8) % section.turns.length];
    const chord = chordOf("drop", hb);
    const nextType = info.sections[section.index + 1]?.type;
    // Into a breakdown the beat stops on its last snare; the sub plays on
    const leaving = isLastBar(section) && nextType === "breakdown" && s > 8;

    if (!leaving) drums(time, bar, s, { congas: turn.congas, rims: turn.rims, thrown: hb === 7 });
    else if (s === 12) swellInto(time + steps(4), steps(4), 0.5);
    subLine(time, turn.line, hb * 16 + s, { withHum: turn.hum });
    guitarBar(time, bar, s, chord, { twice: turn.twice });
  }

  // Hollow and Stillness: the drums leave. The sub holds on, the heartbeat
  // stays, and either the felt piano plays (Hollow) or almost nothing does
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordOf("breakdown", sb);
    subLine(time, section.line, sb * 16 + s, { velocity: section.piano ? 0.62 : 0.72 });
    drums(time, bar, s, { kicks: false, snares: false, shaker: section.piano ? sb >= 8 : true, level: section.piano ? 0.75 : 0.9 });
    if (section.piano) {
      pianoBar(time, bar, s, chord, sb < 8 ? 0.38 : 0.44);
      if (sb >= 8) guitarBar(time, bar, s, chord, { velocity: 0.45 });
    } else if (sb % 2 === 1 && s === 12) {
      // One chord every two bars, every one of them thrown into the echo
      skank(time, bar, s, chord, { velocity: 0.5, thrown: true });
    } else if (sb % 2 === 1 && sb < 12 && s === 0) {
      // In the sub's silences, one soft piano note (the chord's root or fifth)
      piano.triggerAttackRelease(hz(chord.keys[1] + 12), steps(12), time + late(12, bar, s, 43), 0.3);
    }
    // Into the drop: a reversed snare swells up over the last beat
    if (isLastBar(section) && s === 12) swellInto(time + steps(4), steps(4), 0.6);
  }

  // Embers: the tune once more as the drums leave one by one, then the last
  // F♯ an octave up, gliding down into the dark
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordOf("outro", sb);
    if (sb < 8) {
      drums(time, bar, s, { congas: sb < 2, rims: sb < 4, frame: true, shaker: sb < 6, kicks: sb < 7, snares: sb < 7, level: 1 - sb * 0.04 });
      subLine(time, "A", sb * 16 + s, { velocity: 0.9, withHum: sb < 4 });
      guitarBar(time, bar, s, chord, { velocity: 0.55 });
      return;
    }
    // The end, gliding over a bar and a half
    if (sb < 13) subLine(time, "END", (sb - 8) * 16 + s, { velocity: 0.8, glide: steps(24) });
    if (sb < 12) drums(time, bar, s, { kicks: false, snares: false, shaker: false, level: 0.7 - (sb - 8) * 0.08 });
    if (sb === 8 && s === 12) skank(time, bar, s, chord, { velocity: 0.5, thrown: true });
  }

  const PLAY = { intro, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [ECHO_FEEDBACK, echoFeedback.gain],
    [ECHO_TONE, echoTone.frequency],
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
