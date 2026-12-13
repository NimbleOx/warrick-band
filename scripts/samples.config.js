// Which recordings `npm run samples` turns into public/samples/. Every source is
// pinned to a commit, so the build gives the same files every time.
//
// A pitched instrument has layers (soft to loud: a note's velocity picks one),
// each made of groups of files. A group names a folder in the source, a pattern
// for the files to take, and how to read a note from a file name (a pattern, or
// a function giving [note, cents sharp] for recordings the build can't check),
// and `skip` lists files to leave out. Notes are
// checked against the pitch the build hears, so a wrong octave shows up as an
// error rather than as a wrong note.
//
// A kit has hits (kick, snare, ...), each a set of files: the build sorts them
// soft to loud by the dynamic in the name (pp ... fff, v1 ... v9), and files at
// the same dynamic become round-robin alternatives.
//
// Each recording is levelled on its opening `level` seconds (0.4 by default, the
// strike of a plucked or struck note); bowed and blown notes use 1.5, since a soft
// one is still swelling at 0.4 and would be turned up too far. The soft section
// strings and soft violin keep swelling for seconds, by different amounts note to
// note (up to 13 dB), so those are levelled over their first 4 seconds.
//
// `release` (seconds) is how long a note takes to fade once let go; plucked and
// struck instruments get a long one so they ring on as they would. `origin` says
// who made a recording when the source collected it from someone else. `filter`
// is an ffmpeg audio filter the recordings go through before anything else.

const CC0 = { license: "CC0 1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", credit: false };
const CC_BY = { license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/", credit: true };
const CC_BY_4 = { license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/", credit: true };

export const SOURCES = {
  salamander: {
    name: "Salamander Grand Piano", by: "Alexander Holm", ...CC_BY,
    repo: "Tonejs/audio", ref: "efd8296360f9526e379bfbe5c1698ff54d6a1d34",
    note: "as hosted by Tone.js at https://tonejs.github.io/audio/salamander/",
  },
  vsco: {
    name: "VSCO 2 Community Edition", by: "Versilian Studios", ...CC0,
    repo: "sgossner/VSCO-2-CE", ref: "440300901dfe9275fd84e0b7763af1f8443ae62e",
  },
  vcsl: {
    name: "Versilian Community Sample Library", by: "Versilian Studios", ...CC0,
    repo: "sgossner/VCSL", ref: "c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e",
  },
  tonejsInstruments: {
    name: "tonejs-instruments", by: "Nicholaus Brosowsky", ...CC_BY,
    repo: "nbrosowsky/tonejs-instruments", ref: "622c2f1c32c8cfce4158ddc3eb26e518ddef37e5",
  },
  jRhodes: {
    name: "jRhodes3d", by: "Jeff Learman", ...CC_BY_4,
    repo: "sfzinstruments/jlearman.jRhodes3d", ref: "4508215a0ec6613a2af19d6f4dc7b329e0e7bba0",
  },
  sullivanEPianos: {
    name: "E-Pianos", by: "Greg Sullivan", ...CC_BY,
    repo: "sfzinstruments/GregSullivan.E-Pianos", ref: "8c3e581acda3594b553948ff0222d4f84a698376",
    note: "as mapped to SFZ by kinwie",
  },
};

// File names like "VlnEns_susVib_A3_v1.wav" or "KSHarp_C#5_mf.wav"
const NOTE = /_([A-G]#?)(-?\d)(?=[_.])/;
// File names like "A3.wav" or "Cs4.wav" (s for sharp)
const PLAIN_NOTE = /^([A-G]s?)(\d)\.wav$/;
// File names like "ab3mp.flac": a note (b for flat) and a dynamic
const NOTE_DYNAMIC = /^([a-g]b?)(\d)(?:pp|mp|ff|f)\.flac$/;

const group = (dir, match, more = {}) => ({ dir, match, note: NOTE, ...more });

// [note, cents sharp] of each timpano, for file names like "Timpani3_Hit_v1_rr1_Sum.wav"
const TIMPANI = (file) =>
  ({ 1: ["F2", 43], 2: ["B2", -14], 3: ["C#3", 48], 4: ["E3", 44], 5: ["G3", -45] })[file.match(/Timpani(\d)/)[1]];

// [note, cents sharp] of each kalimba tine, measured by hand: the instrument is
// tuned by ear, up to 44 cents sharp of equal temperament. VCSL names the tines an
// octave low. File names like "Mbira6_Normal_MainSpirit_G#3_k11_vl3_rr2.wav".
const KALIMBA = (file) =>
  ({ A4: ["A5", -36], B2: ["B3", -8], B3: ["B4", 18], "C#3": ["C#4", 20], "C#4": ["C#5", 20], "D#3": ["D#4", 10],
    "D#4": ["D#5", 27], "F#3": ["F#4", 15], "F#4": ["F#5", 36], "G#3": ["G#4", 44] })[file.match(/_([A-G]#?\d)_k/)[1]];

export const INSTRUMENTS = {
  // ── Keys ──
  piano: {
    title: "Grand piano (Yamaha C5)", source: "salamander",
    copy: { dir: "salamander", match: /\.mp3$/ }, // used exactly as Tone.js hosts them
  },
  harmonium: {
    title: "Harmonium (a reed organ; also stands in for bandoneon)", source: "tonejsInstruments", seconds: 4, level: 1.5,
    origin: "Recorded by donyaquick: https://freesound.org/people/donyaquick/sounds/330410/ (CC0)",
    layers: [{ groups: [{ dir: "samples/harmonium", match: /\.wav$/, note: PLAIN_NOTE }] }],
  },
  rhodes: {
    title: "Rhodes electric piano (a 1977 Mark I Stage 73)", source: "jRhodes", seconds: 6, release: 0.3,
    // Five layers in the source; the 2nd and 4th cover the whole keyboard. The
    // 5th barks harder, which the songs don't need.
    layers: [
      { name: "soft", groups: [group("jRhodes3d-mono", /__[A-G]\d_2\.flac$/)] },
      { name: "loud", groups: [group("jRhodes3d-mono", /__[A-G]\d_4\.flac$/)] },
    ],
  },
  wurlitzer: {
    title: "Wurlitzer electric piano (EP200)", source: "sullivanEPianos", seconds: 4, release: 0.3,
    layers: [
      { name: "soft", groups: [{ dir: "Wurlitzer EP200/Samples", match: /mp\.flac$/, note: NOTE_DYNAMIC }] },
      { name: "loud", groups: [{ dir: "Wurlitzer EP200/Samples", match: /\df\.flac$/, note: NOTE_DYNAMIC }] },
    ],
  },
  "fm-epiano": {
    // A recording of a hardware FM synth: for the 1980s FM electric piano sound
    title: "FM electric piano (Yamaha TX81Z)", source: "vcsl", seconds: 5, release: 0.4,
    layers: [
      { name: "soft", groups: [group("Electrophones/TX81Z/FM Piano", /_vl1\.wav$/, { from: "C1" })] },
      { name: "loud", groups: [group("Electrophones/TX81Z/FM Piano", /_vl3\.wav$/, { from: "C1" })] },
    ],
  },
  harpsichord: {
    title: "Harpsichord (Italian, one stop)", source: "vcsl", seconds: 4, release: 0.25,
    layers: [{ groups: [group("Chordophones/Zithers/Harpsichord, Italian/Sustains/stop1", /_1\.wav$/, { octave: 1 })] }],
  },
  "pipe-organ": {
    title: "Pipe organ, a quiet stop", source: "vcsl", seconds: 5, level: 1.5, release: 0.5,
    layers: [{ groups: [group("Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet", /_rr1\.wav$/, { octave: 1 })] }],
  },

  // ── Strings ──
  // VSCO names notes an octave low (its middle C is C3) for most instruments.
  strings: {
    title: "String section: cellos low, violas in the middle, violins on top", source: "vsco", seconds: 8, level: 4,
    layers: [
      { name: "soft", groups: [
        group("Strings/Cello Section/susvib", /_v1_1\.wav$/, { octave: 1, below: "D3" }),
        group("Strings/Viola Section/susvib", /_v1_1\.wav$/, { octave: 1, from: "D3", below: "G3" }),
        group("Strings/Violin Section/susVib", /_v1\.wav$/, { octave: 1, from: "G3" }),
      ] },
      { name: "loud", groups: [
        group("Strings/Cello Section/susvib", /_v3_1\.wav$/, { octave: 1, below: "D3" }),
        group("Strings/Viola Section/susvib", /_v2_1\.wav$/, { octave: 1, from: "D3", below: "G3" }),
        group("Strings/Violin Section/susVib", /_v2\.wav$/, { octave: 1, from: "G3" }),
      ] },
    ],
  },
  "strings-spiccato": {
    title: "String section, spiccato (short bounced strokes)", source: "vsco", seconds: 1, release: 0.15,
    layers: [
      { name: "soft", groups: [
        group("Strings/Cello Section/spic", /_v1_RR1\.wav$/, { octave: 1, below: "D3" }),
        group("Strings/Viola Section/spic", /_v1_rr1\.wav$/, { octave: 1, from: "D3", below: "G3" }),
        group("Strings/Violin Section/Spic", /_v1_rr1\.wav$/, { octave: 1, from: "G3" }),
      ] },
      { name: "loud", groups: [
        group("Strings/Cello Section/spic", /_v2_RR1\.wav$/, { octave: 1, below: "D3" }),
        group("Strings/Viola Section/spic", /_v2_rr1\.wav$/, { octave: 1, from: "D3", below: "G3" }),
        group("Strings/Violin Section/Spic", /_v2_rr1\.wav$/, { octave: 1, from: "G3" }),
      ] },
    ],
  },
  "strings-pizzicato": {
    title: "String section, plucked", source: "vsco", seconds: 2, release: 0.4,
    layers: [
      { name: "soft", groups: [
        group("Strings/Cello Section/pizzT", /_v1_RR1\.wav$/, { octave: 1, below: "D3" }),
        group("Strings/Viola Section/pizz", /_v1_rr1\.wav$/, { octave: 1, from: "D3", below: "G3" }),
        group("Strings/Violin Section/Pizz", /_v1_rr1\.wav$/, { octave: 1, from: "G3", skip: ["VlnEns_Pizz_D5_v1_rr1.wav"] }),
      ] },
      { name: "loud", groups: [
        group("Strings/Cello Section/pizzT", /_v2_RR1\.wav$/, { octave: 1, below: "D3" }),
        group("Strings/Viola Section/pizz", /_v2_rr1\.wav$/, { octave: 1, from: "D3", below: "G3" }),
        group("Strings/Violin Section/Pizz", /_v2_rr1\.wav$/, { octave: 1, from: "G3" }),
      ] },
    ],
  },
  cello: {
    title: "Solo cello", source: "tonejsInstruments", seconds: 5, level: 1.5,
    origin: "Recorded by flcellogrl: https://freesound.org/people/flcellogrl/packs/12408/ (CC BY 3.0)",
    layers: [{ groups: [{ dir: "samples/cello", match: /^[A-G]s?\d\.wav$/, note: PLAIN_NOTE }] }],
  },
  violin: {
    title: "Solo violin", source: "vsco", seconds: 6, level: 4,
    layers: [
      { name: "soft", groups: [group("Strings/Solo Violin/Arco Vib", /_p\.wav$/)] },
      { name: "loud", groups: [group("Strings/Solo Violin/Arco Vib", /_f\.wav$/)] },
    ],
  },
  contrabass: {
    title: "Double bass, bowed", source: "vsco", seconds: 6, level: 1.5,
    layers: [
      { name: "soft", groups: [group("Strings/Solo Contrabass/SusVib", /_v1_rr1\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Strings/Solo Contrabass/SusVib", /_v3_rr1\.wav$/, { octave: 1 })] },
    ],
  },
  "contrabass-pizz": {
    title: "Double bass, plucked (jazz, bossa and tango bass)", source: "vsco", seconds: 3, release: 1,
    layers: [{ groups: [group("Strings/Solo Contrabass/Pizz", /_v1_rr1\.wav$/, { octave: 1 })] }],
  },
  harp: {
    title: "Concert harp", source: "vsco", seconds: 5, release: 1,
    layers: [{ groups: [group("Strings/Harp", /\.wav$/)] }],
  },
  "guitar-nylon": {
    title: "Nylon-string guitar", source: "tonejsInstruments", seconds: 4, release: 1,
    origin: "Recorded by quartertone: https://freesound.org/people/quartertone/packs/11573/ (CC BY)",
    // D5.wav sounds D#5, so it is left out
    layers: [{ groups: [{ dir: "samples/guitar-nylon", match: /\.wav$/, note: PLAIN_NOTE, skip: ["D5.wav"] }] }],
  },
  "guitar-acoustic": {
    title: "Steel-string acoustic guitar", source: "tonejsInstruments", seconds: 4, release: 1,
    origin: "Recorded by the University of Iowa Electronic Music Studios: https://theremin.music.uiowa.edu/ (free to use)",
    layers: [{ groups: [{ dir: "samples/guitar-acoustic", match: /\.wav$/, note: PLAIN_NOTE }] }],
  },
  "guitar-electric": {
    title: "Electric guitar", source: "tonejsInstruments", seconds: 4, release: 0.2,
    origin: "Recorded by Karoryfer Samples: https://www.karoryfer.com/karoryfer-samples",
    layers: [{ groups: [{ dir: "samples/guitar-electric", match: /\.wav$/, note: PLAIN_NOTE }] }],
  },
  "bass-electric": {
    title: "Electric bass", source: "tonejsInstruments", seconds: 4, release: 0.12,
    origin: "Recorded by Karoryfer Samples: https://www.karoryfer.com/karoryfer-samples",
    // Recorded thin: the fundamentals sit about 10 dB under the harmonics
    // above them. This gives back the weight a bass line stands on.
    filter: "lowshelf=f=150:g=12",
    layers: [{ groups: [{ dir: "samples/bass-electric", match: /\.wav$/, note: PLAIN_NOTE }] }],
  },

  // ── Brass and woodwinds ──
  tuba: {
    title: "Tuba", source: "tonejsInstruments", seconds: 5, level: 1.5,
    origin: "From Versilian Studios' VSCO 2",
    layers: [{ groups: [{ dir: "samples/tuba", match: /\.wav$/, note: PLAIN_NOTE }] }],
  },
  "sax-tenor": {
    title: "Tenor saxophone", source: "vcsl", seconds: 5, level: 1.5,
    layers: [
      { name: "soft", groups: [group("Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato", /_vl2_rr1\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato", /_vl3_rr1\.wav$/, { octave: 1 })] },
    ],
  },
  oboe: {
    title: "Oboe", source: "vsco", seconds: 5, level: 1.5,
    layers: [
      { name: "soft", groups: [group("Woodwinds/Oboe/Vib", /_v1_Main\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Woodwinds/Oboe/Vib", /_v3_Main\.wav$/, { octave: 1 })] },
    ],
  },
  recorder: {
    title: "Alto recorder", source: "vcsl", seconds: 4, level: 1.5,
    layers: [{ groups: [group("Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/SusVib", /_rr1_Main\.wav$/, { octave: 1 })] }],
  },
  trumpet: {
    title: "Trumpet", source: "vsco", seconds: 5, level: 1.5,
    layers: [
      { name: "soft", groups: [group("Brass/Trumpet/susvib", /_v1_rr1\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Brass/Trumpet/susvib", /_v2_rr1\.wav$/, { octave: 1 })] },
    ],
  },
  "trumpet-harmon": {
    title: "Trumpet with a harmon mute", source: "vsco", seconds: 5, level: 1.5,
    // Only the soft recordings: the loud ones buzz with energy right up to 20 kHz,
    // which sounds harsh in a mix.
    layers: [{ groups: [group("Brass/Trumpet/harmonM-sus", /_v1_rr1\.wav$/, { octave: 1 })] }],
  },
  horn: {
    title: "French horn", source: "vsco", seconds: 6, level: 1.5,
    layers: [
      { name: "soft", groups: [group("Brass/F Horn/sus", /_v1_1\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Brass/F Horn/sus", /_v3_1\.wav$/, { octave: 1 })] },
    ],
  },
  trombone: {
    title: "Tenor trombone", source: "vsco", seconds: 5, level: 1.5,
    layers: [
      { name: "soft", groups: [group("Brass/Tenor Trombone/sus", /_v1_1\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Brass/Tenor Trombone/sus", /_v2_1\.wav$/, { octave: 1 })] },
    ],
  },
  flute: {
    title: "Flute", source: "vsco", seconds: 5, level: 1.5,
    layers: [{ groups: [group("Woodwinds/Flute/susvib", /_v1_1\.wav$/, { octave: 1 })] }],
  },
  clarinet: {
    title: "Clarinet", source: "vsco", seconds: 5, level: 1.5,
    // The top F# sounds F, so it is left out
    layers: [{ groups: [group("Woodwinds/Clarinet/susLong", /_v2_rr1_sum\.wav$/, { octave: 1, skip: ["DCClar_susLong_F#5_v2_rr1_sum.wav"] })] }],
  },
  bassoon: {
    title: "Bassoon", source: "vsco", seconds: 5, level: 1.5,
    layers: [{ groups: [group("Woodwinds/Bassoon/sus", /_v1_1\.wav$/, { octave: 1 })] }],
  },
  harmonica: {
    // A chromatic harmonica, held with the player's own vibrato: a free reed, so
    // the nearest recorded relative of a melodica
    title: "Chromatic harmonica (Hohner Super 64), with vibrato", source: "vcsl", seconds: 4, level: 1.5,
    layers: [{ groups: [group("Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/Vib", /_Vib_[A-G]\d\.wav$/, { octave: 1 })] }],
  },

  // ── Tuned percussion ──
  // VCSL names these an octave below how they sound: the marimba is a 4.5-octave
  // one (F2–C7), the vibraphone runs F3–F6, a glockenspiel sounds G5–C8, the
  // xylophone G4–C8. So do its harpsichord, pipe organ, recorder and kalimba. A
  // tubular bell's strike tone isn't one of its partials, so the build can't
  // check those; an octave up puts them at C4–E5, where tubular bells sound.
  marimba: {
    title: "Marimba", source: "vcsl", seconds: 3, release: 1,
    layers: [
      { name: "soft", groups: [group("Idiophones/Struck Idiophones/Marimba", /_soft_01\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Idiophones/Struck Idiophones/Marimba", /_loud_01\.wav$/, { octave: 1 })] },
    ],
  },
  vibraphone: {
    title: "Vibraphone, soft mallets", source: "vcsl", seconds: 5, release: 1,
    layers: [
      { name: "soft", groups: [group("Idiophones/Struck Idiophones/Vibraphone/Soft Mallets", /_v1_rr\d_Main\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Idiophones/Struck Idiophones/Vibraphone/Soft Mallets", /_v2_rr1_Main\.wav$/, { octave: 1 })] },
    ],
  },
  glockenspiel: {
    title: "Glockenspiel", source: "vcsl", seconds: 4, release: 1,
    layers: [
      { name: "soft", groups: [group("Idiophones/Struck Idiophones/Glockenspiel", /^glock_soft_/, { octave: 1 })] },
      { name: "loud", groups: [group("Idiophones/Struck Idiophones/Glockenspiel", /^glock_medium_/, { octave: 1 })] },
    ],
  },
  xylophone: {
    title: "Xylophone", source: "vcsl", seconds: 2, release: 0.6,
    layers: [
      { name: "soft", groups: [group("Idiophones/Struck Idiophones/Xylophone/Medium Mallets", /_pp_01_far\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Idiophones/Struck Idiophones/Xylophone/Medium Mallets", /_ff_01_far\.wav$/, { octave: 1 })] },
    ],
  },
  "tubular-bells": {
    title: "Tubular bells", source: "vcsl", seconds: 6, release: 1.5,
    layers: [
      { name: "soft", groups: [group("Idiophones/Struck Idiophones/Tubular Bells 1", /_(pp|p)_rr\d\.wav$/, { octave: 1 })] },
      { name: "loud", groups: [group("Idiophones/Struck Idiophones/Tubular Bells 1", /_(f|ff|fff)_rr\d\.wav$/, { octave: 1 })] },
    ],
  },
  kalimba: {
    title: "Kalimba (a Kenyan mbira)", source: "vcsl", seconds: 3, release: 1,
    // B4 sounds B4, the same as B3's tine: left out
    layers: [{ groups: [{ dir: "Idiophones/Plucked Idiophones/Kalimba, Kenya", match: /_rr2\.wav$/, note: KALIMBA,
      skip: ["Mbira6_Normal_MainSpirit_B4_k15_vl3_rr2.wav"] }] }],
  },
  timpani: {
    title: "Timpani", source: "vsco", seconds: 4, release: 1,
    // The file names number the drums instead of naming notes, and a drum's
    // overtones aren't harmonic, so the build can't hear its note. These were
    // measured by hand: the lowest strong partial, the one that gives a timpano
    // its pitch, and how many cents sharp of the note it sits.
    layers: [
      { name: "soft", groups: [{ dir: "Percussion/Timpani", match: /_Hit_v1_rr1_Sum\.wav$/, note: TIMPANI }] },
      { name: "loud", groups: [{ dir: "Percussion/Timpani", match: /_Hit_v3_rr1_Sum\.wav$/, note: TIMPANI }] },
    ],
  },

  // ── Drums and percussion ──
  drums: {
    title: "Drum kit: bass drum, snare, hi-hat, toms and a cymbal played as ride and crash",
    source: "vcsl", kind: "kit",
    choke: { hat: ["hatOpen"], hatPedal: ["hatOpen"] }, // a closed hi-hat stops an open one
    hits: {
      kick: { dir: "Membranophones/Struck Membranophones/Bass Drum 1", match: /_hit_v[2357]_rr\d_Sum\.wav$/, seconds: 1.2 },
      snare: { dir: "Membranophones/Struck Membranophones/Snare Drum, Modern 1", match: /_HitSN_v\d_rr\d_Mid\.wav$/, seconds: 1 },
      ghost: { dir: "Membranophones/Struck Membranophones/Snare Drum, Modern 1", match: /_taps_v\d_rr\d_Mid\.wav$/, seconds: 0.6 },
      rim: { dir: "Membranophones/Struck Membranophones/Snare Drum, Modern 2", match: /_Xstick_v\d_rr\d_Mid\.wav$/, seconds: 0.5 },
      hat: { dir: "Idiophones/Struck Idiophones/Hi-Hat Cymbal", match: /_HitC_v\d_rr\d_Mid\.wav$/, seconds: 0.8 },
      hatOpen: { dir: "Idiophones/Struck Idiophones/Hi-Hat Cymbal", match: /_HitO_rr\d_Mid\.wav$/, seconds: 3 },
      hatPedal: { dir: "Idiophones/Struck Idiophones/Hi-Hat Cymbal", match: /HiHat_Close_rr\d_Mid\.wav$/, seconds: 0.6 },
      tom: { dir: "Membranophones/Struck Membranophones/Tom 1/Stick", match: /_HitS_v\d_rr\d_Mid\.wav$/, seconds: 1.5 },
      tomLow: { dir: "Membranophones/Struck Membranophones/Tom 2/Stick", match: /_HitS_v\d_rr\d_Mid\.wav$/, seconds: 1.8 },
      ride: { dir: "Idiophones/Struck Idiophones/Suspended Cymbal 1", match: /_hit_stick_(pp|mp|f)1\.wav$/, seconds: 4 },
      bell: { dir: "Idiophones/Struck Idiophones/Suspended Cymbal 1", match: /_hit_bell_(pp|mf|fff)1\.wav$/, seconds: 3 },
      crash: { dir: "Idiophones/Struck Idiophones/Suspended Cymbal 1", match: /_hit_(pp|mp|f|fff)1\.wav$/, seconds: 5 },
    },
  },
  "orchestral-percussion": {
    title: "Orchestral percussion: bass drum, clash cymbals, snare and gong", source: "vcsl", kind: "kit",
    hits: {
      bassDrum: { dir: "Membranophones/Struck Membranophones/Bass Drum 2", match: /_hit_(pp1|mp1|mf1|f|ff)\.wav$/, seconds: 4 },
      cymbals: { dir: "Idiophones/Struck Idiophones/Clash Cymbals 1", match: /_crash1_(pp1|mp1|mf1|ff2)\.wav$/, seconds: 5 },
      snare: { dir: "Membranophones/Struck Membranophones/Snare Drum, Rope Tension/Hi", match: /_hi_sn_Main_vl\d_rr\d\.wav$/, seconds: 1.2 },
      gong: { dir: "Idiophones/Struck Idiophones/Gong 1", match: /gong_(p|mf|f|fff)\.wav$/, seconds: 8 },
    },
  },
  "hand-percussion": {
    title: "Hand percussion: cajón, claps, shaker, woodblock, claves, anvil and more", source: "vcsl", kind: "kit",
    hits: {
      cajonBass: { dir: "Idiophones/Struck Idiophones/Cajon", match: /_hit1_(mp|f|fff)_rr\d\.wav$/, seconds: 1 },
      cajonTone: { dir: "Idiophones/Struck Idiophones/Cajon", match: /_hit2_(pp|mp|f)_rr\d\.wav$/, seconds: 0.8 },
      cajonSlap: { dir: "Idiophones/Struck Idiophones/Cajon", match: /_hit3_(p|mp|f)_rr\d\.wav$/, seconds: 0.8 },
      claps: { dir: "Idiophones/Struck Idiophones/Claps", match: /^Clap_rr\d\.wav$/, seconds: 0.6 },
      clap: { dir: "Idiophones/Struck Idiophones/Claps", match: /^SoloClap_vl\d\.wav$/, seconds: 0.5 },
      shaker: { dir: "Idiophones/Struck Idiophones/Shaker, Small", match: /_ShakerDouble_(Down|Up)_rr\d\.wav$/, seconds: 0.4 },
      woodblock: { dir: "Idiophones/Struck Idiophones/Woodblock", match: /wood_click_(pp_rr\d|mp|f_rr\d|ff)\.wav$/, seconds: 0.5 },
      claves: { dir: "Idiophones/Struck Idiophones/Claves", match: /^Claves1_Hit_v\d_rr1_Mid\.wav$/, seconds: 0.5 },
      anvil: { dir: "Idiophones/Struck Idiophones/Anvil", match: /_Hit1_v\d_rr1_Mid\.wav$/, seconds: 2 },
      frameDrum: { dir: "Membranophones/Struck Membranophones/Frame Drum", match: /HDrumL_Hit_v\d_rr\d_Sum\.wav$/, seconds: 2 },
      frameDrumMuted: { dir: "Membranophones/Struck Membranophones/Frame Drum", match: /HDrumL_HitMuted_v\d_rr\d_Sum\.wav$/, seconds: 1 },
      handBell: { dir: "Idiophones/Struck Idiophones/Hand Bells, Nepalese", match: /HB_\d\.wav$/, seconds: 6 },
      conga: { dir: "Membranophones/Struck Membranophones/Conga", match: /^Conga_HitN_v\d_rr\d_Sum\.wav$/, seconds: 1 },
      congaLow: { dir: "Membranophones/Struck Membranophones/Conga", match: /^Tumba_HitN_v\d_rr\d_Sum\.wav$/, seconds: 1 },
      congaHigh: { dir: "Membranophones/Struck Membranophones/Conga", match: /^Quinto_HitN_v\d_rr\d_Sum\.wav$/, seconds: 1 },
    },
  },
  "hand-percussion-2": {
    title: "More hand percussion: bongos, cowbell, agogô, tambourine, triangle, guiro, cabasa and sleigh bells",
    source: "vcsl", kind: "kit",
    choke: { triangleMuted: ["triangle"] }, // a hand on the triangle stops it
    hits: {
      bongoHigh: { dir: "Membranophones/Struck Membranophones/Bongos", match: /^BongoH_Hit1_v\d_rr\d_Mid\.wav$/, seconds: 0.8 },
      bongoLow: { dir: "Membranophones/Struck Membranophones/Bongos", match: /^BongoL_Hit1_v\d_rr\d_Mid\.wav$/, seconds: 0.8 },
      cowbell: { dir: "Idiophones/Struck Idiophones/Cowbells", match: /^Cowbell1_Hit_v\d_rr1_Mid\.wav$/, seconds: 0.8 },
      agogoHigh: { dir: "Idiophones/Struck Idiophones/Agogo Bells", match: /^Agogo_High_v\d_rr1_Mid\.wav$/, seconds: 1 },
      agogoLow: { dir: "Idiophones/Struck Idiophones/Agogo Bells", match: /^Agogo_Low_v\d_rr1_Mid\.wav$/, seconds: 1.2 },
      tambourine: { dir: "Idiophones/Struck Idiophones/Tambourine 1", match: /^Tamb1_Hit_v\d_rr1_Mid\.wav$/, seconds: 1 },
      tambourineShake: { dir: "Idiophones/Struck Idiophones/Tambourine 1", match: /^Tamb1_Shake_rr\d_Mid\.wav$/, seconds: 0.6 },
      triangle: { dir: "Idiophones/Struck Idiophones/Triangles", match: /^Triangle1_Hit_v\d_rr\d_Mid\.wav$/, seconds: 4 },
      triangleMuted: { dir: "Idiophones/Struck Idiophones/Triangles", match: /^Triangle1_HitM_v1_rr\d_Mid\.wav$/, seconds: 0.4 },
      guiro: { dir: "Idiophones/Struck Idiophones/Guiro", match: /^Guiro_Fast_rr1_Mid\.wav$/, seconds: 0.8 },
      guiroTap: { dir: "Idiophones/Struck Idiophones/Guiro", match: /^Guiro_Hit_rr\d_Mid\.wav$/, seconds: 0.5 },
      cabasa: { dir: "Idiophones/Struck Idiophones/Cabasa", match: /^Cabasa1_Hit_rr\d_Mid\.wav$/, seconds: 0.5 },
      sleighBells: { dir: "Idiophones/Struck Idiophones/Sleigh Bells", match: /^Sleighbells_Hit_rr\d_Mid\.wav$/, seconds: 1.5 },
    },
  },
};
