// ─────────────────────────────────────────────────────────────
//  Velvet Hour: neo-soul in E flat major, 78 bpm, swung 16ths.
//
//  Candlelight, late at night, nobody in a hurry. The drums sit
//  "behind the beat": the snares, ghost notes and offbeat hats land
//  a few milliseconds late on purpose, which is what makes the groove
//  feel lazy. A warm, round bass slides into its notes, a Rhodes-style
//  FM electric piano plays lush maj9, 11th and 13th chords through a
//  stereo tremolo, soft "ooh" voices hum in the background, and a
//  gliding lead sings the tune.
//
//  The hook (Bb C Eb, then a long D) is the 5th, 6th, root and major
//  7th of E flat: it keeps reaching for home and stopping just short.
//
//  Form (80 bars at 78 bpm, about 4:06):
//     0  Intro         the Rhodes alone: the chorus changes, then a hint of the hook
//     8  Verse         the band comes in; the lead sings the verse, and in the
//                      second half the oohs creep in and the drums get busier
//    24  Chorus        the hook, the oohs, open hats, a busier sliding bass
//    32  Verse 2       busier drums, and the Rhodes answers the lead
//    40  Chorus 2      ends with the whole band stopping dead on the last chord
//    48  Bridge        reharmonized: the hook's shape climbs down through B, A flat
//                      and G flat major over rimshots, then the drums build back
//    56  Final Chorus  twice through, with a flugelhorn counter-melody and a
//                      higher climax the second time
//    72  Outro         the band thins out, the lead sings the hook one last time,
//                      and the Rhodes fades out alone
//
//  The drums and the bass are recordings, and a recorded French horn,
//  soft and mellow, stands in for the flugelhorn (see src/lib/samples.js).
//  The Rhodes, the oohs and the lead are synthesized: the library has no
//  electric piano or voices, and the lead's glides are a synth's.
//
//  Like Gravity Well, one conductor function (at the bottom) runs on
//  every 16th note and works everything out from the bar and step, so
//  you can jump to any section and it plays right. Slow changes are
//  automation lanes.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, hit, lineAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Velvet Hour",
  description:
    "Neo-soul in E flat major: lazy behind-the-beat drums, a sliding bass, Rhodes maj9 and 13th chords, soft oohs and a gliding lead.",
  style: "Neo-soul", // a short label for the song list
  bpm: 78,
  swing: 0.3,
  length: 80, // bars: 80 × 240 / 78 = 4:06
  tags: ["chill", "night", "jazzy", "groovy", "opus-5-5-extra"],
  // Each section names the data it uses: chords (PROGRESSIONS), comp (COMP),
  // bass (BASS), grooves (GROOVES), lead (LEAD lines, two bars each) and
  // answers (Rhodes licks on given section bars, see ANSWERS).
  sections: [
    { name: "Intro", start: 0, type: "intro", chords: "intro", comp: "intro", bass: "intro" },
    {
      name: "Verse", start: 8, type: "verse", chords: "verse", comp: "verse", bass: "verse",
      grooves: ["verse", "verse2"],
      lead: ["VA1", "VA2", "VA3", "VA4", "VB1", "VB2", "VB3", "VB4"],
      answers: { 3: "turn", 7: "turn", 11: "turn" },
    },
    { name: "Chorus", start: 24, type: "chorus", chords: "chorus", comp: "chorus", bass: "chorus", lead: ["CH1", "CH2", "CH3", "CH4"] },
    {
      name: "Verse 2", start: 32, type: "verse", chords: "verse", comp: "verse2", bass: "verse2",
      grooves: ["verse2"],
      lead: ["VA1", "VB2", "VB3", "VA4"],
      answers: { 1: "gb", 3: "turn", 5: "c13", 7: "turn" },
    },
    { name: "Chorus 2", start: 40, type: "chorus", chords: "chorus2", comp: "chorus", bass: "chorus2", lead: ["CH1", "CH2", "CH3", "CH4B"] },
    { name: "Bridge", start: 48, type: "bridge", chords: "bridge", comp: "bridge", bass: "bridge", lead: ["BR1", "BR2", "BR3", "BR4"] },
    {
      name: "Final Chorus", start: 56, type: "chorus", chords: "final", comp: "chorus", bass: "chorus",
      lead: ["CH1", "CH2", "CH3", "CH4", "CH1", "CH2", "CH3H", "CH4E"],
      counter: true,
    },
    { name: "Outro", start: 72, type: "outro", chords: "outro", comp: "outro", bass: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
//   root   the bass note
//   keys   the Rhodes voicing: the root and 7th (or 5th) in the left hand,
//          the colour notes (9ths, 11ths, 13ths) in the right
//   pad    three notes for the "oohs"
//   q      the chord quality, which tells the bass where its 5th and 7th are
const CHORDS = {
  Ebmaj9: { root: "Eb2", q: "maj", keys: ["Eb3", "Bb3", "D4", "F4", "G4"], pad: ["Bb3", "D4", "G4"] },
  Dm7b5: { root: "D2", q: "hdim", keys: ["D3", "Ab3", "C4", "F4"], pad: ["Ab3", "C4", "F4"] },
  // A dark dominant (the b13 is E flat); the melody adds the bluesy #9 (B flat)
  G7b13: { root: "G1", q: "dom", keys: ["G2", "F3", "B3", "Eb4"], pad: ["F3", "B3", "Eb4"] },
  Cm11: { root: "C2", q: "min", keys: ["C3", "Bb3", "D4", "Eb4", "G4"], pad: ["Bb3", "Eb4", "G4"] },
  Bbm9: { root: "Bb1", q: "min", keys: ["Bb2", "Ab3", "C4", "Db4", "F4"], pad: ["Ab3", "Db4", "F4"] },
  Eb13: { root: "Eb2", q: "dom", keys: ["Eb3", "Db4", "F4", "G4", "C5"], pad: ["G3", "Db4", "F4"] },
  Abmaj9: { root: "Ab1", q: "maj", keys: ["Ab2", "G3", "Bb3", "C4", "Eb4"], pad: ["G3", "C4", "Eb4"] },
  Db13: { root: "Db2", q: "dom", keys: ["Db3", "B3", "Eb4", "F4", "Bb4"], pad: ["B3", "F4", "Bb4"] },
  F13: { root: "F1", q: "dom", keys: ["F2", "Eb3", "A3", "D4", "G4"], pad: ["A3", "Eb4", "G4"] },
  Fm9: { root: "F1", q: "min", keys: ["F2", "Eb3", "G3", "Ab3", "C4"], pad: ["Ab3", "C4", "Eb4"] },
  Bb13sus: { root: "Bb1", q: "dom", keys: ["Bb2", "Ab3", "C4", "Eb4", "G4"], pad: ["Ab3", "Eb4", "G4"] },
  Bb13: { root: "Bb1", q: "dom", keys: ["Bb2", "Ab3", "C4", "D4", "G4"], pad: ["Ab3", "D4", "G4"] },
  Gm11: { root: "G1", q: "min", keys: ["G2", "F3", "Bb3", "C4", "D4"], pad: ["Bb3", "D4", "F4"] },
  Gb13: { root: "Gb1", q: "dom", keys: ["Gb2", "E3", "Bb3", "Eb4", "Ab4"], pad: ["Bb3", "Db4", "Ab4"] },
  C13: { root: "C2", q: "dom", keys: ["C3", "Bb3", "E4", "A4"], pad: ["Bb3", "E4", "A4"] },
  "F#13": { root: "F#1", q: "dom", keys: ["F#2", "E3", "A#3", "D#4", "G#4"], pad: ["A#3", "E4", "G#4"] },
  "E9#11": { root: "E2", q: "dom", keys: ["E3", "G#3", "D4", "F#4", "A#4"], pad: ["G#3", "D4", "F#4"] },
  // The bridge's borrowed and far-away chords
  Bmaj9: { root: "B1", q: "maj", keys: ["B2", "A#3", "C#4", "D#4", "F#4"], pad: ["A#3", "D#4", "F#4"] },
  Abm9: { root: "Ab1", q: "min", keys: ["Ab2", "Gb3", "Bb3", "B3", "Eb4"], pad: ["B3", "Eb4", "Bb4"] },
  Gbmaj9: { root: "Gb1", q: "maj", keys: ["Gb2", "F3", "Ab3", "Bb3", "Db4"], pad: ["Bb3", "Db4", "Ab4"] },
  Fm11: { root: "F1", q: "min", keys: ["F2", "Eb3", "Ab3", "Bb3", "C4"], pad: ["Ab3", "Eb4", "Bb4"] },
  "Bb7#9": { root: "Bb1", q: "dom", keys: ["Bb2", "Ab3", "D4", "G4", "Db5"], pad: ["Ab3", "D4", "Db5"] },
  // The last chord: E flat major with a dreamy raised 11th on top
  "Ebmaj9#11": { root: "Eb2", q: "maj", keys: ["Eb3", "G3", "D4", "F4", "A4"], pad: ["G3", "D4", "A4"] },
};
const QUALITY = {
  maj: { fifth: 7, seventh: 11 },
  min: { fifth: 7, seventh: 10 },
  dom: { fifth: 7, seventh: 10 },
  hdim: { fifth: 6, seventh: 10 },
};

// One string per bar, one token per beat: a chord name starts a chord,
// "-" keeps the one before. "Cm11 - Bbm9 Eb13" is two beats of Cm11,
// then a beat each of Bbm9 and Eb13.
// Verse: starts away from home on the IV chord, with a chromatic
// passing chord (Gb13) sliding down to Fm9.
const VERSE = [
  "Abmaj9 - - -", "Gm11 - Gb13 -", "Fm9 - - -", "Bb13sus - Bb13 -",
  "Abmaj9 - - -", "Gm11 - C13 -", "Fm9 - - -", "Bb13sus - Bb13 -",
];
// Chorus: lands on Ebmaj9, then winds back home through ii-V moves.
// The last bar changes with where the song goes next.
const CHORUS = [
  "Ebmaj9 - - -", "Dm7b5 - G7b13 -", "Cm11 - Bbm9 Eb13", "Abmaj9 - Db13 -",
  "Ebmaj9 - - -", "Dm7b5 - G7b13 -", "Cm11 - F13 -",
];
const PROGRESSIONS = {
  intro: [...CHORUS, "Fm9 - Bb13 -"],
  verse: VERSE,
  chorus: [...CHORUS, "Fm9 - Bb13 -"], // back to the verse
  chorus2: [...CHORUS, "Fm9 - F#13 -"], // F#13 is the door to the bridge's B major
  // The bridge reharmonizes: B major, then ii-V's down a whole step at a time
  // (to A flat, then G flat), then the bass climbs back up to Bb.
  bridge: [
    "Bmaj9 - - -", "Bbm9 - Eb13 -", "Abmaj9 - - -", "Abm9 - Db13 -",
    "Gbmaj9 - - -", "Fm11 - - -", "Gm11 - Abmaj9 -", "Bb13sus - Bb7#9 -",
  ],
  final: [...CHORUS, "Fm9 - Bb13 -", ...CHORUS, "Fm9 - E9#11 -"], // E9#11 slips down to E flat
  outro: [
    "Ebmaj9 - - -", "Cm11 - - -", "Abmaj9 - - -", "Abm9 - Db13 -",
    "Ebmaj9 - - -", "Abmaj9 - Abm9 -", "Ebmaj9#11 - - -", "Ebmaj9#11 - - -",
  ],
};

// ── Melodies ─────────────────────────────────────────────────
// One token per 16th note, two bars per line: a note name starts a note,
// "-" holds it, "." is silence. Notes that touch glide into each other.
const LEAD = {
  // Verse A: low and conversational
  VA1: ". . . . Eb4 - F4 - G4 - - - - - Bb4 - | - - G4 - F4 - - - Eb4 - - - - - . .",
  VA2: ". . C4 - Eb4 - F4 - Ab4 - - - G4 - - - | - - - - F4 - Eb4 - D4 - - - - - . .",
  VA3: ". . . . Eb4 - F4 - G4 - - - Bb4 - C5 - | Bb4 - - - G4 - F4 - E4 - - - G4 - - -",
  VA4: ". . Ab4 - G4 - F4 - Eb4 - - - C4 - - - | Eb4 - - - - - - - D4 - - - - - . .",
  // Verse B: the same shape, reaching higher
  VB1: ". . . . Eb4 - F4 - G4 - - - - - C5 - | Bb4 - - - G4 - - - Bb4 - Ab4 - Eb4 - - -",
  VB2: ". . C5 - Eb5 - - - C5 - Ab4 - G4 - F4 - | - - - - Eb4 - F4 - D4 - - - - - . .",
  VB3: ". . . . Eb5 - D5 - C5 - - - Bb4 - G4 - | Bb4 - - - - - F4 - G4 - - - E4 - - -",
  VB4: ". . Ab4 - C5 - Eb5 - - - D5 - C5 - Ab4 - | G4 - - - F4 - - - D4 - - - . . . .",
  // Chorus: the hook (5, 6, 1, 7 of E flat) and its answers
  CH1: ". . Bb4 - C5 - Eb5 - - - D5 - - - - - | C5 - - Bb4 - - Ab4 - G4 - Bb4 - B4 - - -",
  CH2: "C5 - - - - - Eb5 - Db5 - - - C5 - - - | - - Bb4 - C5 - Eb5 - - - F5 - Eb5 - - -",
  CH3: ". . Bb4 - C5 - Eb5 - - - G5 - - - - - | F5 - - Eb5 - - D5 - B4 - - - D5 - F5 -",
  CH4: "Eb5 - - - - - D5 - C5 - - - A4 - - - | Ab4 - - - G4 - - - F4 - - - - - . .",
  CH4B: "Eb5 - - - - - D5 - C5 - - - A4 - - - | Ab4 - - - G4 - - - A#4 - - - - - . .", // into the bridge
  CH3H: ". . Bb4 - C5 - Eb5 - - - G5 - - - Bb5 - | Ab5 - - G5 - - F5 - D5 - - - F5 - - -", // the climax
  CH4E: "Eb5 - - - - - D5 - C5 - - - A4 - - - | Ab4 - - - G4 - - - F#4 - - - G#4 - - -", // into the outro
  // Bridge: the hook's shape in B, then A flat, then G flat major,
  // then a climb back up to the final chorus
  BR1: ". . F#4 - G#4 - B4 - - - A#4 - - - - - | - - - - Ab4 - F4 - G4 - - - - - . .",
  BR2: ". . Eb4 - F4 - Ab4 - - - G4 - - - - - | Gb4 - - - - - Eb4 - F4 - - - - - . .",
  BR3: ". . Db4 - Eb4 - Gb4 - - - F4 - - - - - | - - - - Ab4 - Bb4 - C5 - - - Eb5 - - -",
  BR4: "D5 - - - - - Bb4 - C5 - - - Eb5 - - - | F5 - - - - - - - - - - - . . . .",
};

// The lead's goodbye in the outro (four bars): G (home), then the hook,
// left hanging on the major 7th.
const OUTRO_LEAD =
  "G4 - - - - - - - - - - - . . . . | . . Bb4 - C5 - Eb5 - - - D5 - - - - - | " +
  "- - - - - - - - - - - - - - - - | . . . . . . . . . . . . . . . .";

// The flugelhorn counter-melody (Final Chorus): long notes under the lead
// that move while it holds, in thirds and sixths below it.
const COUNTER = [
  "G4 - - - - - - - - - F4 - - - G4 - | Ab4 - - - - - F4 - - - - - - - - -",
  "Eb4 - - - - - G4 - F4 - - - G4 - - - | Eb4 - - - - - G4 - F4 - - - - - - -",
  "G4 - - - - - - - - - Bb4 - - - - - | Ab4 - - - - - - - G4 - - - F4 - - -",
  "G4 - - - - - - - F4 - - - - - - - | Eb4 - - - - - - - D4 - - - - - - -",
];

// The Rhodes on its own. The intro teases the hook (bars 4-7), with a
// little lick at the end of bar 3; the outro plays it one last time.
const INTRO_LICK = ". . . . . . . . . . . . F5 Eb5 Bb4 -";
const INTRO_HOOK =
  ". . Bb4 - C5 - Eb5 - - - D5 - - - - - | C5 - - Bb4 - - Ab4 - G4 - Bb4 - B4 - - - | " +
  "C5 - - - - - - - . . . . A4 - C5 - | Eb5 - - - C5 - - - D5 - - - - - . .";
const OUTRO_KEYS =
  ". . Bb4 - C5 - Eb5 - - - D5 - - - - - | - - - - . . . . . . Eb5 - B4 - Bb4 - | " +
  ". . . . . . . . . . . . . . . . | . . . . . . . . . . . . . . . .";

// Rhodes answers between the lead's phrases (one bar each)
const ANSWERS = {
  turn: ". . . . . . . . . . F5 - D5 C5 Bb4 -", // over Bb13
  gb: ". . . . . . . . . . . . Bb4 Db5 Eb5 -", // over Gb13
  c13: ". . . . . . . . . . . . Eb5 E5 G5 -", // over C13: a bluesy slide from the #9 up to the 3rd
};

// ── Rhodes comping: one string per bar ───────────────────────
//   x  play the chord        o  play it softly
//   n  push: play the NEXT chord early (an 8th or 16th before it starts)
//   -  hold. When the chord changes under a "-", the Rhodes plays the
//      new chord, unless it was pushed already.
//   .  silence
const COMP = {
  // The intro: each chord rolled and left to ring, with a soft second
  // touch on the "and" of 3 in the one-chord bars
  intro: [
    "---- ---- --o- ----", "---- ---- ---- ----", "---- ---- ---- ----", "---- ---- ---- ----",
    "---- ---- --o- ----", "---- ---- ---- ----", "---- ---- ---- ----", "---- ---- ---- ----",
  ],
  verse: [
    "---- ---- --o- ----",
    "---- --.. ---- -.n-",
    "---- ---- -.o- ----",
    "---- ---- ---- ----",
    "---- ---- --o- ----",
    "---- --.. ---- -.n-",
    "---- ---- -.o- ----",
    "---- ---- ---- -.n-",
  ],
  verse2: [
    "---- -.o- ---- -.o-",
    "---- --.. ---- -.n-",
    "---- -.o- --.. o---",
    "---- ---- ---- ----",
    "---- -.o- ---- -.o-",
    "---- --.. ---- -.n-",
    "---- -.o- --.. o---",
    "---- ---- ---- -.n-",
  ],
  // The chorus pushes almost every change an 8th early
  chorus: [
    "---- ---- --o- --n-",
    "---- --n- ---- --n-",
    "---- --n- ---- ----",
    "---- --n- ---- --n-",
    "---- ---- --o- --n-",
    "---- --n- ---- --n-",
    "---- --n- ---- --n-",
    "---- --n- ---- ----",
  ],
  bridge: ["---- ---- ---- ----", "---- ---- ---- ----", "---- ---- -.o- ----", "---- ---- ---- ----"],
  outro: [
    "---- ---- --o- ----", "---- ---- --o- ----", "---- ---- --o- ----", "---- ---- ---- ----",
    "---- ---- ---- ----", "---- ---- ---- ----", "---- ---- ---- ----", "---- ---- ---- ----",
  ],
};

// ── Bass: one string per bar ─────────────────────────────────
//   r  root    o  root an octave up    f  fifth    s  seventh
//   n  the next chord's root, played early
//   a  approach: a semitone below the next chord's root
//   CAPITALS   the same, but slid into from a whole step below
//   -  hold. When the chord changes under a held note, the bass slides
//      up or down to the new root without playing it again.
//   .  silence
const BASS_VERSE_A = [
  "R--- ---- --o. f-a-",
  "r--- ---- ---- -.a-", // G slides down to G flat on beat 3
  "r--- -.f- -.r- o-s-",
  "r--- ---- -.r- f-a-",
];
const BASS_VERSE_B = [
  "R--- --o- -.r- f-a-",
  "r--- --.r ---- -.a-",
  "r--- -.f- -.R- o-s-",
  "r--- ---- -.r- O-a-",
];
const BASS_CHORUS = [
  "R--- --.o -.r- f-a-",
  "r--- -.o- R--- -.a-",
  "r--- --f- r--- r-a-",
  "R--- -.o- r--- -.a-",
  "R--- --.o -.r- f-a-",
  "r--- -.o- R--- -.a-",
  "r--- --f- r--- -.a-",
  "r--- -.o- r--- -.a-",
];
const BASS = {
  intro: [...Array(7).fill("................"), ".... .... .... R-a-"], // a pickup into the verse
  verse: [...BASS_VERSE_A, ...BASS_VERSE_A, ...BASS_VERSE_B, ...BASS_VERSE_B],
  verse2: [...BASS_VERSE_B, ...BASS_VERSE_B],
  chorus: BASS_CHORUS,
  // Chorus 2 stops dead: the bass pushes F#13 and holds it
  chorus2: [...BASS_CHORUS.slice(0, 7), "r--- --n- ---- ----"],
  bridge: [
    "R--- ---- ---- -.a-",
    "r--- ---- r--- -.a-",
    "R--- ---- --f- ----",
    "r--- ---- ---- -.a-", // A flat slides up to D flat
    "R--- ---- --f- ----",
    "r--- ---- --o- -.a-",
    "r--- ---- r--- -.a-",
    "r--- ---- r-.r o-a-",
  ],
  outro: [
    "R--- ---- --o. f-a-",
    "r--- ---- --f- -.a-",
    "R--- ---- ---- -.a-",
    "r--- ---- ---- --..",
    ...Array(4).fill("................"), // the Rhodes alone
  ],
};

// ── Drums: one bar per string, x = hit, o = soft ─────────────
// Each part has two bars that alternate. Ghost notes are the quiet
// snare taps between the backbeats.
const GROOVES = {
  // The verse: kick on 1 and the "and" of 3, lazy backbeat, a few ghosts
  verse: {
    kick: ["x... .... ..x. ....", "x... ...o ..x. ...."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..o. ...o .... .o..", ".... ..o. .o.. ...o"],
    hat: ["x.o. x.o. x.o. x.o.", "x.o. x.o. x.o. x.oo"],
    open: [".... .... .... ....", ".... .... .... ...."],
  },
  // Second half of the verse, and Verse 2: more ghosts, skipping 16th hats
  verse2: {
    kick: ["x... ...x ..x. ....", "x... .... ..x. .x.."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..o. .o.o ..o. .o..", ".o.. ..o. .oo. ..o."],
    hat: ["x.ox x.o. x.ox x.o.", "x.ox x.o. x.ox x.oo"],
    open: [".... .... .... ....", ".... .... .... ...."],
  },
  // The chorus: a fuller kick and an open hat into every other bar
  chorus: {
    kick: ["x... ..x. ..x. ....", "x..x ..x. ..x. ..o."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..o. ...o .o.. ..o.", ".o.. ..o. ...o .o.."],
    hat: ["x.ox x.o. x.ox x.o.", "x.ox x.ox x.ox x..."],
    open: [".... .... .... ..x.", ".... .... .... ...."],
  },
};

// Fills replace parts of the groove for one bar.
const FILLS = {
  // A run of ghost notes at the end of a 4-bar phrase
  pickup: { ghost: "..o. ...o .o.o oooo" },
  // A snare run into a new section
  roll: {
    kick: "x... ..x. .... ....",
    snare: ".... x... ..o. xoxo",
    ghost: "..o. ...o o... ....",
    hat: "x.o. x.o. x... ....",
    open: ".... .... .... ....",
  },
  // Chorus 2: everyone stops on the "and" of 2 (see chorus())
  stop: {
    kick: "x... ..x. .... ....",
    snare: ".... x.x. .... ....",
    ghost: "..o. .... .... ....",
    hat: "x.o. x... .... ....",
    open: ".... .... .... ....",
  },
};

// Bridge: cross-stick rimshots (x) and soft taps (o)
const RIMS = [".... x... ..o. x...", "..o. x... .... x.o."];

// How far behind the beat things land, in seconds
const LAG = { snare: 0.018, ghost: 0.011, hat: 0.008 };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.

// Rhodes brightness: warm in the intro, opening up for each chorus
const KEYS_CUTOFF = automation(
  [
    [0, 1900], [7, 2400], [8, 2600], [23, 2800], [24, 3300], [32, 2700], [40, 3300],
    [48, 2300], [55, 2900], [56, 3500], [72, 3000], [76, 2200], [80, 1200],
  ],
  { exponential: true },
);
// Rhodes tremolo depth: deepest when it plays alone and in the bridge
const TREMOLO = automation([
  [0, 0.5], [8, 0.35], [24, 0.28], [32, 0.35], [40, 0.28], [48, 0.55], [56, 0.28], [72, 0.38], [76, 0.55],
]);
// Rhodes level: turned up when it plays alone, so the intro and outro
// aren't too quiet, and eased back a little under the bridge's oohs
const KEYS_LEVEL = automation([
  [0, 1.5], [7, 1.5], [8, 1], [47, 1], [48, 0.85], [55, 0.85], [56, 1], [75, 1], [76, 1.5],
]);
// Rhodes reverb: more room when it's alone
const KEYS_SPACE = automation([[0, 0.4], [7, 0.4], [8, 0.2], [48, 0.32], [56, 0.18], [72, 0.25], [76, 0.45]]);
// The oohs: creep in halfway through the verse, full in the choruses,
// strongest in the bridge, gone before the Rhodes plays alone
const PAD_LEVEL = automation([
  [0, 0], [16, 0], [18, 0.35], [23, 0.5], [24, 1.3], [31, 1.3], [32, 0.45], [39, 0.55],
  [40, 1.3], [47, 1.3], [48, 0.8], [55, 0.95], [56, 1.35], [71, 1.45], [72, 1], [74, 0.4], [76, 0],
]);
// Drum level: the verses sit back, the choruses lean in
const DRUM_LEVEL = automation([
  [8, 0.78], [16, 0.84], [23.75, 0.86], [24, 1], [31.75, 1], [32, 0.84], [39.75, 0.86], [40, 1],
  [47.75, 1], [48, 0.85], [55.75, 0.9], [56, 1.05], [71.75, 1.05], [72, 0.85], [76, 0.7],
]);
// Bass level: sits back in the verses, leans in for the choruses, and
// steps aside in the bridge so the oohs and the lead carry it
const BASS_LEVEL = automation([
  [0, 0.9], [8, 0.85], [23.75, 0.9], [24, 1], [31.75, 1], [32, 0.85], [39.75, 0.9], [40, 1],
  [47.75, 1], [48, 0.6], [55, 0.7], [56, 1.05], [71.75, 1.05], [72, 0.85],
]);
// The final fade on the Rhodes
const FADE = automation([[0, 1], [76, 1], [78, 0.75], [80, 0.02]], { exponential: true });

// ── Helpers ──────────────────────────────────────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();

// A small deterministic hash: the same numbers always give the same
// "random" value from 0 to 1, so every bar plays the same way each time.
function hash(...values) {
  let h = 0x9e3779b9;
  for (const v of values) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Patterns without their spaces and bar lines
const cleaned = new Map();
function grid(pattern) {
  if (!cleaned.has(pattern)) cleaned.set(pattern, pattern.replace(/[\s|]/g, ""));
  return cleaned.get(pattern);
}

// Everything below takes n, the 16th note counted from the start of the
// song, so it can look across bar and section lines.
const clampBar = (n) => Math.max(0, Math.min(Math.floor(n / 16), info.length - 1));

const chordNames = new Map();
function chordNameAt(n) {
  if (!chordNames.has(n)) {
    const bar = clampBar(n);
    const section = sectionAt(info, bar);
    const bars = PROGRESSIONS[section.chords];
    const beats = bars[section.bar % bars.length].split(" ");
    let beat = n >= info.length * 16 ? 3 : Math.floor((Math.max(0, n) % 16) / 4);
    while (beats[beat] === "-") beat--;
    chordNames.set(n, beats[beat]);
  }
  return chordNames.get(n);
}
const chordAt = (n) => CHORDS[chordNameAt(n)];

// A chord starts at the top of every section, and wherever the harmony changes.
function chordStartsAt(n) {
  if (n < 0 || n % 4 !== 0 || n >= info.length * 16) return false;
  if (n % 16 === 0 && sectionAt(info, n / 16).bar === 0) return true;
  return chordNameAt(n) !== chordNameAt(n - 1);
}
function nextChange(n) {
  let m = n + 1;
  while (m < n + 64 && !chordStartsAt(m)) m++;
  return m;
}

// The comp or bass symbol at any 16th of the song
function symbolAt(part, key, n) {
  if (n < 0 || n >= info.length * 16) return ".";
  const section = sectionAt(info, Math.floor(n / 16));
  const patterns = part[section[key]];
  return patterns ? grid(patterns[section.bar % patterns.length])[n % 16] : ".";
}

// Was the chord that starts at n pushed (played early with "n")?
function pushed(n) {
  for (let k = 1; k <= 3; k++) {
    const s = symbolAt(COMP, "comp", n - k);
    if (s === "n") return true;
    if (s !== "-") return false;
  }
  return false;
}

// How long a Rhodes chord rings: until the next symbol, or a chord change
// that the Rhodes plays.
function compLength(n) {
  let m = n + 1;
  while (m < n + 64 && symbolAt(COMP, "comp", m) === "-" && !(chordStartsAt(m) && !pushed(m))) m++;
  return m - n;
}
// How long a bass note rings: until the next symbol (it slides through chord changes)
function bassLength(n) {
  let m = n + 1;
  while (m < n + 64 && symbolAt(BASS, "bass", m) === "-") m++;
  return m - n;
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "horn", "bass-electric"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
// ghost is set against the snare.
const VOLUME = { kick: -2.5, snare: -10, ghost: -16, hats: -32, rim: -14.5, crash: -27, horn: -4.5, bass: -4 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   drums ─→ drumBus ─┐
  //   bass ─→ bassBus ─→ bassLevel ─┤ (bassBus ducks under the kick, bassLevel follows BASS_LEVEL)
  //   keys, pad, lead, counter, cymbals, reverb, echo ─┴→ music ─→ glue ─→ warmth ─→ fader ─→ speakers
  // One shared reverb and one shared echo, fed by send gains.
  const fader = add(new Tone.Gain(1).toDestination());
  const warmth = add(new Tone.Filter({ type: "lowpass", frequency: 10000, rolloff: -12 }).connect(fader));
  // Gentle glue: holds the band together without squashing the dynamics
  const glue = add(
    new Tone.Compressor({ threshold: -18, ratio: 2, knee: 10, attack: 0.02, release: 0.25 }).connect(warmth),
  );
  const music = add(new Tone.Gain(1).connect(glue));

  const reverb = add(new Tone.Reverb({ decay: 3.8, preDelay: 0.025, wet: 1 }).connect(music));
  const reverbSend = (amount) => add(new Tone.Gain(amount).connect(reverb));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  const echoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2200, rolloff: -12 }));
  echo.chain(echoTone, music);
  echoTone.connect(reverbSend(0.3));
  const echoSend = (amount) => add(new Tone.Gain(amount).connect(echo));

  // Mono synths throw if they're started twice at the same time, so every
  // drum goes through this check (it skips a hit that would land on top
  // of the last one).
  const lastHit = new Map();
  function fresh(synth, time) {
    if (time <= (lastHit.get(synth) ?? -1) + 1e-4) return false;
    lastHit.set(synth, time);
    return true;
  }

  // ── Drums ───────────────────────────────────────────────────
  const drumBus = add(new Tone.Gain(0.85).connect(music));

  // The recorded kit. Kick dry; the snare and its ghost notes dark, with
  // a little room
  const kick1 = add(kit("drums", { volume: VOLUME.kick }).connect(drumBus));
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 4800, rolloff: -12 }).connect(drumBus));
  snareTone.connect(reverbSend(0.22));
  const snares = add(kit("drums", { volume: VOLUME.snare, levels: { ghost: VOLUME.ghost } }).connect(snareTone));

  // Hats: a little to the left, kept quiet and smooth
  const hatTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }));
  hatTone.chain(add(new Tone.Panner(-0.25)), drumBus);
  const hats = add(kit("drums", { volume: VOLUME.hats }));
  hats.chain(add(new Tone.Filter(500, "highpass")), hatTone);

  // Cross-stick: a little to the right
  const rimPan = add(new Tone.Panner(0.2).connect(drumBus));
  rimPan.connect(reverbSend(0.3));
  const crossStick = add(kit("drums", { volume: VOLUME.rim }).connect(rimPan));

  // Crash: soft and dark, mostly reverb
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000 }).connect(music));
  crashTone.connect(reverbSend(0.45));
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  crashes.chain(add(new Tone.Filter(400, "highpass")), crashTone);

  // Swell: a reversed-cymbal whoosh into the next section
  const swellFilter = add(new Tone.Filter(400, "highpass"));
  const swellTop = add(new Tone.Filter({ type: "lowpass", frequency: 6500 }).connect(music));
  swellFilter.connect(swellTop);
  swellTop.connect(reverbSend(0.4));
  const swellSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 1, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.06 },
      volume: -31,
    }).connect(swellFilter),
  );

  // ── Bass: a recorded electric bass, warm under a lowpass ─────
  const bassLevel = add(new Tone.Gain(0.9).connect(music));
  const bassBus = add(new Tone.Gain(1).connect(bassLevel));
  const bass = add(sampler("bass-electric", { volume: VOLUME.bass }));
  bass.chain(add(new Tone.Filter({ type: "lowpass", frequency: 1100, rolloff: -24, Q: 0.7 })), bassBus);

  // A gentle dip under each kick, so the low end stays clean
  function duck(time, amount = 1) {
    const g = bassBus.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    g.linearRampToValueAtTime(1 - 0.35 * amount, time);
    g.linearRampToValueAtTime(1, time + 0.16);
  }

  // ── Rhodes: FM electric piano. The modulator fades fast, so each
  //    note starts with a bell-like bark and settles into a warm
  //    tone, then a stereo tremolo, like an old suitcase piano ──────
  const keysGain = add(new Tone.Gain(1).connect(music));
  const tremolo = add(new Tone.Tremolo({ frequency: 3.6, depth: 0.4, spread: 150 }).connect(keysGain).start());
  const keysSpace = add(new Tone.Gain(0.4).connect(reverb));
  tremolo.connect(keysSpace);
  tremolo.connect(echoSend(0.08));
  const keysTone = add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 }).connect(tremolo));
  const keys = add(
    new Tone.PolySynth({
      voice: Tone.FMSynth,
      maxPolyphony: 24,
      volume: -5, // FM voices come out quiet, so this sits high
      options: {
        harmonicity: 1,
        modulationIndex: 3.2,
        oscillator: { type: "sine" },
        modulation: { type: "sine" },
        envelope: { attack: 0.004, decay: 2.6, sustain: 0.25, release: 0.75 },
        modulationEnvelope: { attack: 0.003, decay: 0.5, sustain: 0.15, release: 0.5 },
      },
    }).connect(keysTone),
  );

  // ── Pad "oohs": soft saws through two bandpass filters at the
  //    formants of an "oo" vowel, then a slow stereo chorus ────────
  const padGain = add(new Tone.Gain(0).connect(music));
  padGain.connect(reverbSend(0.5));
  const padChorus = add(
    new Tone.Chorus({ frequency: 0.7, delayTime: 3.5, depth: 0.5, spread: 180, wet: 0.6 }).connect(padGain).start(),
  );
  const padBody = add(new Tone.Filter({ type: "lowpass", frequency: 2000, rolloff: -12 }).connect(padChorus));
  const formant1 = add(new Tone.Filter({ type: "bandpass", frequency: 380, Q: 2 }).connect(padBody));
  const formant2 = add(new Tone.Filter({ type: "bandpass", frequency: 900, Q: 3 }).connect(padBody));
  const padVoice = add(new Tone.Gain(1).connect(formant1));
  padVoice.connect(add(new Tone.Gain(0.55).connect(formant2)));
  const pad = add(
    new Tone.PolySynth({
      voice: Tone.Synth,
      maxPolyphony: 18,
      volume: -12,
      options: {
        oscillator: { type: "fatsawtooth", count: 3, spread: 16 },
        envelope: { attack: 0.8, decay: 0.6, sustain: 0.85, release: 1.6 },
      },
    }).connect(padVoice),
  );

  // ── Lead: two voices blended (a triangle, and a saw filtered soft
  //    and a little detuned), with a glide between touching notes and
  //    a vibrato that blooms as each note is held ─────────────────
  const leadGain = add(new Tone.Gain(1).connect(music));
  leadGain.connect(reverbSend(0.3));
  leadGain.connect(echoSend(0.15));
  const leadTone = add(new Tone.Filter({ type: "lowpass", frequency: 3400, rolloff: -12 }).connect(leadGain));
  const lead = add(
    new Tone.DuoSynth({
      harmonicity: 1.004, // the second voice sits 7 cents sharp: a slow, soft shimmer
      vibratoAmount: 0.15,
      vibratoRate: 5.1,
      portamento: 0.07,
      volume: -14.5,
      voice0: {
        oscillator: { type: "triangle" },
        envelope: { attack: 0.045, decay: 0.3, sustain: 0.85, release: 0.4 },
        filter: { type: "lowpass", rolloff: -12, Q: 0.5 },
        filterEnvelope: { attack: 0.05, decay: 0.4, sustain: 0.8, release: 0.4, baseFrequency: 1400, octaves: 1 },
      },
      voice1: {
        oscillator: { type: "sawtooth" },
        volume: -9,
        envelope: { attack: 0.09, decay: 0.4, sustain: 0.7, release: 0.4 },
        filter: { type: "lowpass", rolloff: -24, Q: 0.6 },
        filterEnvelope: { attack: 0.12, decay: 0.5, sustain: 0.45, release: 0.4, baseFrequency: 450, octaves: 1.7 },
      },
    }).connect(leadTone),
  );

  // ── Flugelhorn (a soft French horn): the Final Chorus counter-melody,
  //    a little right ─────────────────────────────────────────────
  const counterPan = add(new Tone.Panner(0.3).connect(music));
  counterPan.connect(reverbSend(0.4));
  const counter = add(sampler("horn", { attack: 0.06, release: 0.5, volume: VOLUME.horn }).connect(counterPan));

  // ── Playing things ──────────────────────────────────────────
  function kick(time, velocity = 1) {
    if (!fresh(kick1, time)) return;
    kick1.play("kick", time, velocity);
    duck(time, velocity);
  }
  function snare(time, velocity = 1) {
    if (fresh(snares, time)) snares.play("snare", time, velocity);
  }
  const ghost = (time, velocity) => snares.play("ghost", time, velocity);
  function hat(time, velocity, open = false) {
    if (fresh(hats, time)) hats.play(open ? "hatOpen" : "hat", time, velocity * (open ? 0.7 : 1));
  }
  const rim = (time, velocity) => crossStick.play("rim", time, velocity);
  const crash = (time, velocity = 0.7) => crashes.play("crash", time, velocity);
  function swell(time, length, velocity = 0.8) {
    if (!fresh(swellSynth, time)) return;
    swellSynth.envelope.attack = length;
    const f = swellFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.linearRampToValueAtTime(400, time + 0.01);
    f.exponentialRampToValueAtTime(5000, time + length);
    swellSynth.triggerAttackRelease(length, time, velocity);
  }

  // One bar of the groove. The backbeat, ghosts and offbeat hats land a
  // little late (LAG), and every hit is a little different in level.
  function drums(time, bar, step, groove, { fill = null, ghosts = true } = {}) {
    const p = bar % 2;
    const f = fill ? FILLS[fill] : {};
    const human = (salt) => 0.86 + 0.14 * hash(bar, step, salt);

    const k = hit(f.kick ?? groove.kick[p], step);
    const s = hit(f.snare ?? groove.snare[p], step);
    if (k) kick(time, k * human(1));
    if (s) {
      const rising = fill === "roll" && step >= 10 ? 0.7 + (step - 10) * 0.06 : 1;
      snare(time + LAG.snare + 0.006 * hash(bar, step, 2), s * human(3) * rising);
    } else if (ghosts) {
      const g = hit(f.ghost ?? groove.ghost[p], step);
      if (g) ghost(time + LAG.ghost + 0.006 * hash(bar, step, 4), 1.5 * g * human(5));
    }
    const open = hit(f.open ?? groove.open[p], step);
    const h = open || hit(f.hat ?? groove.hat[p], step);
    if (h) {
      // Offbeat and soft hats drag a few milliseconds; the downbeats stay on the grid.
      const late = step % 2 === 1 || h < 1 ? 0.003 + LAG.hat * hash(bar, step, 6) : 0;
      hat(time + late, h * human(7), open > 0);
    }
  }

  function rims(time, bar, step) {
    const r = hit(RIMS[bar % 2], step);
    if (r) rim(time + LAG.snare + 0.005 * hash(bar, step, 8), r * (0.85 + 0.15 * hash(bar, step, 9)));
  }

  // The bass. Slides: capitals start a whole step low and slide up in
  // 70 ms; a held note slides to the new root when the chord changes.
  // Both are bends of the note, worked out when it starts.
  let first = true; // the first 16th since playback started (wherever that is)
  function bassStep(n, time, level = 1) {
    const sym = symbolAt(BASS, "bass", n);
    const chord = chordAt(n);
    if (sym === "." || sym === "-") return;
    const q = QUALITY[chord.q];
    const nextRoot = chordAt(nextChange(n)).root;
    const interval = { r: 0, o: 12, f: q.fifth, s: q.seventh }[sym.toLowerCase()];
    const frequency =
      sym === "a" ? transpose(nextRoot, -1)
      : sym === "n" ? transpose(nextRoot, 0)
      : transpose(chord.root, interval);
    const slide = sym !== sym.toLowerCase();
    const accent = { r: 0.9, f: 0.78, o: 0.72, s: 0.75, a: 0.7, n: 0.85 }[sym.toLowerCase()];
    const velocity = level * accent * (0.9 + 0.1 * hash(n, 31));
    const length = bassLength(n);
    // [seconds, cents] from the note's start: the scoop, then a 160 ms
    // slide to each new root that arrives while the note is held
    const bend = slide ? [[0, -200], [0.07, 0]] : [[0, 0]];
    for (let m = n + 1; m < n + length; m++) {
      if (!chordStartsAt(m)) continue;
      const at = steps(m - n);
      bend.push([at, bend.at(-1)[1]], [at + 0.16, 1200 * Math.log2(transpose(chordAt(m).root, 0) / frequency)]);
    }
    bass.triggerAttackRelease(frequency, steps(length), time, velocity, { bend: bend.length > 1 ? bend : undefined });
  }

  // A chord on the Rhodes, rolled from the bottom up like a real hand
  // (roll = seconds between the notes).
  function strike(chord, time, length, velocity, seed, roll) {
    chord.keys.forEach((note, k) => {
      const v = velocity * (0.86 + 0.14 * hash(seed, k, 11));
      keys.triggerAttackRelease(note, Math.max(0.1, length - k * roll), time + k * roll, v);
    });
  }

  function comp(n, time, roll = 0.01, level = 1) {
    const sym = symbolAt(COMP, "comp", n);
    if (sym === ".") return;
    if (sym === "-" && !first && !(chordStartsAt(n) && !pushed(n))) return;
    let target = n;
    if (sym === "n" && nextChange(n) <= n + 3) target = nextChange(n);
    const velocity = { x: 0.66, o: 0.46, n: 0.62, "-": 0.6 }[sym] * level;
    strike(chordAt(target), time, steps(compLength(n)), velocity, n, roll);
  }

  // A melody line played on the Rhodes
  function keyLine(line, i, time, velocity) {
    const note = lineAt(line, i);
    if (note) keys.triggerAttackRelease(note.note, steps(note.length), time, velocity * (0.9 + 0.1 * hash(i, 41)));
  }

  function sing(line, i, time, velocity = 0.85) {
    const note = lineAt(line, i);
    if (!note) return;
    const length = steps(note.length);
    // Long notes sing out a little more.
    lead.triggerAttackRelease(note.note, length, time, velocity * (0.88 + 0.12 * Math.min(1, note.length / 8)));
    // The vibrato starts narrow and opens up as the note is held.
    const depth = lead.vibratoAmount;
    depth.cancelAndHoldAtTime(time);
    depth.linearRampToValueAtTime(0.1, time + 0.06);
    depth.linearRampToValueAtTime(0.42, time + 0.06 + Math.min(0.9, length * 0.7));
  }

  function playCounter(line, i, time, velocity) {
    const note = lineAt(line, i);
    if (note) counter.triggerAttackRelease(note.note, steps(note.length), time, velocity);
  }

  // The oohs follow the harmony, one chord at a time
  function padChord(n, time) {
    const m = nextChange(n);
    if (Math.max(PAD_LEVEL(n / 16), PAD_LEVEL(m / 16)) < 0.02) return;
    pad.triggerAttackRelease(chordAt(n).pad, steps(m - n) + 0.1, time, 0.55);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, n }: section.bar counts from
  // the start of the section, n counts 16ths from the start of the song.
  const lineIndex = (sb, step) => (sb % 2) * 16 + step; // position in a two-bar line

  function intro({ time, step, section, n }) {
    const sb = section.bar;
    comp(n, time, 0.035, 0.95); // slow, rolled chords
    if (sb === 3) keyLine(INTRO_LICK, step, time, 0.5);
    if (sb >= 4) keyLine(INTRO_HOOK, (sb - 4) * 16 + step, time, 0.62);
    bassStep(n, time); // only a pickup in the last bar
    if (sb === section.bars - 1 && step === 0) swell(time, steps(16), 0.6);
  }

  function verse({ time, bar, step, section, n }) {
    const sb = section.bar;
    const last = sb === section.bars - 1;
    const groove = GROOVES[section.grooves[Math.floor(sb / 8) % section.grooves.length]];
    drums(time, bar, step, groove, { fill: last ? "roll" : sb % 4 === 3 ? "pickup" : null });
    if (sb === 0 && step === 0) crash(time, 0.45);
    bassStep(n, time);
    comp(n, time);
    sing(LEAD[section.lead[Math.floor(sb / 2)]], lineIndex(sb, step), time, 0.82);
    // The Rhodes answers the lead between phrases
    const answer = section.answers[sb];
    if (answer) keyLine(ANSWERS[answer], step, time, 0.4);
    if (last && step === 8) swell(time, steps(8), 0.7);
  }

  function chorus({ time, bar, step, section, n }) {
    const sb = section.bar;
    const last = sb === section.bars - 1;
    const stop = last && info.sections[section.index + 1]?.type === "bridge";

    // Drums: a crash every eight bars, fills at the ends of phrases,
    // and in Chorus 2 the whole band stops on the "and" of 2.
    if (step === 0 && sb % 8 === 0) crash(time, sb === 0 ? 0.8 : 0.65);
    let fill = null;
    if (stop) fill = "stop";
    else if (last || sb % 8 === 7) fill = "roll";
    else if (sb % 4 === 3) fill = "pickup";
    if (!(stop && step > 6)) drums(time, bar, step, GROOVES.chorus, { fill });
    if (stop && step === 6) crash(time, 0.85);
    if (last && !stop && step === 8) swell(time, steps(8), 0.75);

    bassStep(n, time);
    comp(n, time, 0.01, 1.05);
    sing(LEAD[section.lead[Math.floor(sb / 2)]], lineIndex(sb, step), time, 0.9);
    if (section.counter) playCounter(COUNTER[Math.floor(sb / 2) % COUNTER.length], lineIndex(sb, step), time, 0.7);
  }

  function bridge({ time, bar, step, section, n }) {
    const sb = section.bar;
    const last = sb === section.bars - 1;
    // Rimshots only. The kick creeps back in halfway, then the hats,
    // and the last bar builds with a snare roll into the final chorus.
    if (!last) {
      rims(time, bar, step);
      if (sb >= 4 && hit(sb < 6 ? "x... .... .... ...." : "x... .... ..x. ....", step)) kick(time, 0.5);
      if (sb === 6 && step % 2 === 0) hat(time + (step % 4 ? 0.006 : 0), step % 4 ? 0.3 : 0.45);
    } else {
      if (step === 0) swell(time, steps(16), 0.85);
      if (hit("x... .... x... ....", step)) kick(time, 0.7);
      if (step >= 2 && step < 12 && step % 2 === 0) ghost(time + LAG.ghost, 0.35 + step * 0.04);
      if (step >= 12) snare(time + LAG.snare, 0.45 + (step - 12) * 0.12);
    }
    bassStep(n, time, 0.85);
    comp(n, time, 0.03, 0.9);
    sing(LEAD[section.lead[Math.floor(sb / 2)]], lineIndex(sb, step), time, 0.72);
  }

  function outro({ time, bar, step, section, n }) {
    const sb = section.bar;
    if (sb === 0 && step === 0) crash(time, 0.55);
    // The band thins out: two bars of the verse groove, then rimshots and
    // a soft kick, then the Rhodes alone.
    if (sb < 2) drums(time, bar, step, GROOVES.verse, { fill: sb === 1 ? "pickup" : null });
    else if (sb < 4) {
      rims(time, bar, step);
      if (step === 0) kick(time, 0.45);
    }
    if (sb < 4) {
      bassStep(n, time, 0.85);
      sing(OUTRO_LEAD, sb * 16 + step, time, 0.78);
    } else {
      keyLine(OUTRO_KEYS, (sb - 4) * 16 + step, time, 0.55);
    }
    comp(n, time, sb >= 4 ? 0.04 : 0.012, sb >= 4 ? 0.9 : 1);
  }

  const PLAY = { intro, verse, chorus, bridge, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;
      const n = bar * 16 + step;

      // Follow the automation lanes.
      const glide = steps(1);
      keysTone.frequency.rampTo(KEYS_CUTOFF(position), glide, time);
      tremolo.depth.rampTo(TREMOLO(position), glide, time);
      keysSpace.gain.rampTo(KEYS_SPACE(position), glide, time);
      keysGain.gain.rampTo(KEYS_LEVEL(position), glide, time);
      padGain.gain.rampTo(PAD_LEVEL(position), glide, time);
      drumBus.gain.rampTo(DRUM_LEVEL(position), glide, time);
      bassLevel.gain.rampTo(BASS_LEVEL(position), glide, time);
      fader.gain.rampTo(FADE(position), glide, time);

      if (chordStartsAt(n)) padChord(n, time);
      PLAY[section.type]({ time, bar, step, section, n });
      first = false;
    }),
  );

  return dispose;
}
