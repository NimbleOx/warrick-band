// Who's in the band: a song's tracks, sorted into players.
//
// A track is an instrument in the song's code (see src/tracks/record.js). A
// player is somebody on stage. They're not the same: the sub under a bass
// guitar is the bassist's, a kick's click and its body are one drum, every
// hi-hat, snare and tom belongs to the one drummer, and a string pad is a
// whole section.
//
// castBand() only decides; nothing here draws.

const wordsOf = (name) => name.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z\d]+/).filter(Boolean);
const says = (words, ...list) => words.some((word) => list.some((want) => word === want || word === `${want}s`));

// ── Recorded instruments: the recording says what it is ─────

const PITCHED = {
  piano: { role: "keys", model: "piano" },
  harpsichord: { role: "keys", model: "harpsichord" },
  "pipe-organ": { role: "keys", model: "organ" },
  harmonium: { role: "keys", model: "harmonium" },
  rhodes: { role: "keys", model: "rhodes" },
  wurlitzer: { role: "keys", model: "wurlitzer" },
  "fm-epiano": { role: "keys", model: "rhodes" },
  strings: { role: "strings" },
  "strings-spiccato": { role: "strings", short: true },
  "strings-pizzicato": { role: "strings", plucked: true },
  violin: { role: "violin" },
  cello: { role: "cello" },
  contrabass: { role: "upright" },
  "contrabass-pizz": { role: "upright", plucked: true },
  harp: { role: "harp" },
  "guitar-nylon": { role: "guitar", model: "nylon" },
  "guitar-acoustic": { role: "guitar", model: "acoustic" },
  "guitar-electric": { role: "guitar", model: "electric" },
  "bass-electric": { role: "bass" },
  trumpet: { role: "wind", model: "trumpet" },
  "trumpet-harmon": { role: "wind", model: "trumpet", muted: true },
  horn: { role: "wind", model: "horn" },
  trombone: { role: "wind", model: "trombone" },
  tuba: { role: "wind", model: "tuba" },
  "sax-tenor": { role: "wind", model: "sax" },
  oboe: { role: "wind", model: "oboe" },
  recorder: { role: "wind", model: "recorder" },
  flute: { role: "wind", model: "flute" },
  clarinet: { role: "wind", model: "clarinet" },
  bassoon: { role: "wind", model: "bassoon" },
  harmonica: { role: "wind", model: "harmonica" },
  marimba: { role: "mallets", model: "marimba" },
  vibraphone: { role: "mallets", model: "vibraphone" },
  glockenspiel: { role: "mallets", model: "glockenspiel" },
  xylophone: { role: "mallets", model: "xylophone" },
  "tubular-bells": { role: "mallets", model: "chimes" },
  kalimba: { role: "mallets", model: "kalimba" },
  timpani: { role: "orchestra", target: "timpani" },
};

// A kit's hits: which player, and what they hit
const DRUMS = { kick: "kick", snare: "snare", ghost: "snare", rim: "rim", hat: "hat", hatOpen: "hatOpen", hatPedal: "hatPedal", tom: "tom", tomLow: "tomLow", ride: "ride", bell: "bell", crash: "crash" };
const ORCHESTRA = { bassDrum: "bassDrum", cymbals: "cymbal", snare: "snareDrum", gong: "gong" };
const HANDS = {
  conga: "conga", congaLow: "congaLow", congaHigh: "congaHigh", cajonBass: "congaLow", cajonTone: "conga", cajonSlap: "congaHigh",
  frameDrum: "congaLow", frameDrumMuted: "conga", bongoHigh: "bongoHigh", bongoLow: "bongoLow",
  clap: "clap", claps: "clap", shaker: "shake", cabasa: "shake", sleighBells: "shake", tambourineShake: "shake", guiro: "shake", guiroTap: "shake",
  tambourine: "block", woodblock: "block", claves: "block", anvil: "bell", handBell: "bell", cowbell: "bell", agogoHigh: "bell", agogoLow: "bell",
  triangle: "bell", triangleMuted: "bell",
};

// Synthesized drums and noises have only their names to go by
function synthHit(words, median) {
  if (says(words, "riser", "sweep", "whoosh", "swell", "downlifter", "air", "fx", "crackle", "breath", "impact", "wash")) return null;
  if (says(words, "open")) return ["drums", "hatOpen"];
  if (says(words, "hat", "closed", "shut", "chick", "tick")) return ["drums", "hat"];
  if (says(words, "kick", "boom", "thump", "heart", "knock")) return ["drums", "kick"];
  if (says(words, "clap", "snap")) return ["percussion", "clap"];
  if (says(words, "snare", "brush", "swish")) return ["drums", "snare"];
  if (says(words, "rim", "clicker")) return ["drums", "rim"];
  if (says(words, "ride")) return ["drums", "ride"];
  if (says(words, "crash")) return ["drums", "crash"];
  if (says(words, "tom")) return ["drums", median !== null && median < 46 ? "tomLow" : "tom"];
  if (says(words, "shaker", "scratch")) return ["percussion", "shake"];
  if (says(words, "tock", "block", "clave")) return ["percussion", "block"];
  if (says(words, "noise")) return null;
  // Anything else that's struck: a hand drum, the lower the bigger
  return ["percussion", median === null ? "conga" : median < 50 ? "congaLow" : median < 62 ? "conga" : "congaHigh"];
}

const BASS_WORDS = ["bass", "sub", "reese", "wobble", "wub", "growl", "acid", "rumble"];
const VOICE_WORDS = ["voice", "choir", "chant", "talk", "vox", "vocal", "whistle", "sing", "singer"];
const CHORD_WORDS = ["pad", "chord", "stab", "organ", "ep", "saw", "gate", "sho", "bowl", "drone", "keys", "comp", "brass"];

const median = (numbers) => (numbers.length ? [...numbers].sort((a, b) => a - b)[numbers.length >> 1] : null);

// How many notes a track usually plays at once
function thickness(notes) {
  let groups = 0;
  let last = -Infinity;
  for (const note of notes) {
    if (note.start - last > 0.12) groups++;
    last = note.start;
  }
  return groups ? notes.length / groups : 1;
}

/** What one track is: { role, ...details } or null for one nobody plays (a riser, a noise sweep). */
function identify(track) {
  const words = wordsOf(track.name);
  const pitches = track.notes.map((note) => note.midi).filter((midi) => midi !== null);
  const mid = median(pitches);
  if (track.voice === "Kit") {
    if (track.sample === "drums" && DRUMS[track.name]) return { role: "drums", target: DRUMS[track.name], soft: track.name === "ghost" };
    if (track.sample === "orchestral-percussion" && ORCHESTRA[track.name]) return { role: "orchestra", target: ORCHESTRA[track.name] };
    if (HANDS[track.name]) return { role: "percussion", target: HANDS[track.name] };
    const [role, target] = synthHit(words, null) ?? ["percussion", "conga"];
    return { role, target };
  }
  if (track.sample && PITCHED[track.sample]) {
    const known = { ...PITCHED[track.sample] };
    // A string patch playing one named part
    if (known.role === "strings" && says(words, "cello")) return { ...known, role: "strings", low: true };
    return known;
  }
  if (track.kind === "hits") {
    const hit = synthHit(words, mid);
    return hit && { role: hit[0], target: hit[1], synth: true };
  }
  if (says(words, ...VOICE_WORDS) && (mid === null || mid >= 40)) return { role: "voice" };
  if (says(words, ...BASS_WORDS) || (mid !== null && mid < 50)) return { role: "lowSynth" };
  const chordal = says(words, ...CHORD_WORDS) || thickness(track.notes) > 1.35;
  const model = says(words, "organ") ? "organ" : says(words, "ep", "rhodes", "keys") ? "rhodes" : "synth";
  return { role: "synth", chordal, model };
}

// One list of notes from several tracks, in order, with two tracks' copies of a
// note (a sub under a bass, octaves apart) counted once.
function together(tracks, { fold = false } = {}) {
  const all = tracks.flatMap((track) => track.notes.map((note) => ({ ...note, from: track }))).sort((a, b) => a.start - b.start);
  if (!fold) return all;
  const out = [];
  for (const note of all) {
    const twin = out.findLast((other) => note.start - other.start < 0.08);
    if (twin && twin.midi !== null && note.midi !== null && (twin.midi - note.midi) % 12 === 0) {
      // Keep the one a bass player would play: the higher, the longer
      if (note.midi > twin.midi && note.midi <= 67) twin.midi = note.midi;
      twin.length = Math.max(twin.length, note.length);
      twin.velocity = Math.max(twin.velocity, note.velocity);
    } else out.push(note);
  }
  return out;
}

// How many players a part that's played by a section needs: as many as it has
// notes at once, most of the time.
function sectionSize(notes, most) {
  const sizes = [];
  let last = -Infinity;
  for (const note of notes) {
    if (note.start - last > 0.12) sizes.push(1);
    else sizes[sizes.length - 1]++;
    last = note.start;
  }
  if (!sizes.length) return 1;
  sizes.sort((a, b) => a - b);
  return Math.max(1, Math.min(most, sizes[Math.floor(sizes.length * 0.8)]));
}

const MOST = 13; // as many players as the stage holds

const READABLE = {
  drums: "drums", percussion: "percussion", orchestra: "timpani and percussion", bass: "bass guitar", upright: "double bass",
  strings: "strings", violin: "violin", cello: "cello", harp: "harp", voice: "voices", lowSynth: "bass synth",
};

/**
 * Sorts a song's tracks into players. Returns a list of parts:
 * { id, role, model, label, tracks, notes, players, ... }, where `notes` is
 * everything the part plays (each with `from`, its track, and for a hit
 * `target`, what's hit) and `players` is how many people play it.
 */
export function castBand(tracks) {
  const parts = new Map();
  const part = (id, role, extra = {}) => {
    if (!parts.has(id)) parts.set(id, { id, role, tracks: [], hits: [], players: 1, label: READABLE[role] ?? id, ...extra });
    return parts.get(id);
  };
  const lowSynths = [];
  for (const track of tracks) {
    const what = identify(track);
    if (!what || !track.notes.length) continue;
    const { role } = what;
    if (role === "drums" || role === "percussion" || role === "orchestra") {
      const to = part(role, role);
      to.tracks.push(track);
      // A backwards cymbal swells up by itself: nobody hits it
      for (const note of track.notes) {
        if (!note.reverse) to.hits.push({ ...note, target: what.target, soft: what.soft, synth: what.synth, from: track });
      }
    } else if (role === "lowSynth") lowSynths.push(track);
    else if (role === "wind") {
      const to = part(track.sample, "wind", { model: what.model, muted: what.muted, label: track.sample.replace(/-/g, " ") });
      to.tracks.push(track);
    } else if (role === "keys" || role === "guitar" || role === "mallets") {
      const to = part(track.sample, role, { model: what.model, label: track.sample.replace(/-/g, " ") });
      to.tracks.push(track);
    } else if (role === "synth") {
      const to = part(what.chordal ? "synth-chords" : "synth-lead", "keys", { model: what.model, label: what.chordal ? "synth" : "lead synth" });
      if (what.model !== "synth") to.model = what.model;
      to.tracks.push(track);
    } else if (role === "upright") {
      const to = part(what.plucked ? "upright" : "upright-bowed", "upright", { plucked: Boolean(what.plucked) });
      to.tracks.push(track);
    } else {
      const to = part(role, role);
      to.tracks.push(Object.assign(track, what.short ? { short: true } : what.plucked ? { plucked: true } : {}));
    }
  }

  // The low synths (a sub, a reese) go to whoever plays bass, if anybody does;
  // otherwise somebody plays them on a bass synth.
  if (lowSynths.length) {
    const bassist = parts.get("bass") ?? parts.get("upright") ?? part("bass-synth", "keys", { model: "bass-synth", label: "bass synth" });
    bassist.tracks.push(...lowSynths);
    bassist.layered = true;
  }
  // A plucked and a bowed double bass are one player, if there's no bass guitar between them
  if (parts.has("upright") && parts.has("upright-bowed")) {
    const bowed = parts.get("upright-bowed");
    parts.get("upright").tracks.push(...bowed.tracks.map((track) => Object.assign(track, { bowed: true })));
    parts.delete("upright-bowed");
  } else if (parts.has("upright-bowed")) {
    const bowed = parts.get("upright-bowed");
    for (const track of bowed.tracks) track.bowed = true;
    parts.delete("upright-bowed");
    parts.set("upright", { ...bowed, id: "upright" });
  }

  for (const made of parts.values()) {
    if (made.hits.length) {
      made.hits.sort((a, b) => a.start - b.start);
    }
    made.notes = together(made.tracks.filter((track) => track.kind === "notes" || made.role !== "drums"), { fold: Boolean(made.layered) || made.role === "bass" || made.role === "upright" });
    if (made.role === "strings") made.players = Math.max(2, sectionSize(made.notes, 3));
    if (made.role === "wind") {
      const plural = made.tracks.some((track) => /s$/.test(track.name) && track.name !== made.id);
      const section = { trumpet: 3, trombone: 3, horn: 3, harmonica: 1 }[made.model] ?? 2;
      made.players = Math.min(section, Math.max(plural ? 2 : 1, sectionSize(made.notes, section)));
    }
    if (made.role === "voice") made.players = Math.max(1, sectionSize(made.notes, 3));
    if (made.role === "percussion") {
      // Somebody with a shaker can't also play the congas: that's two people
      const shaken = made.hits.filter((hit) => hit.target === "shake").length;
      if (shaken >= 6 && made.hits.length - shaken >= 6) made.players = 2;
    }
  }
  // The timpani are notes, but they're hit
  const orchestra = parts.get("orchestra");
  // Toms with no kick or snare beside an orchestra's percussion are its drums, not a drum kit
  const kit = parts.get("drums");
  if (orchestra && kit && !kit.hits.some((hit) => ["kick", "snare", "hat"].includes(hit.target))) {
    const theirs = { tom: "tom", tomLow: "tomLow", rim: "snareDrum", crash: "cymbal", ride: "cymbal", bell: "cymbal" };
    for (const hit of kit.hits) if (theirs[hit.target]) orchestra.hits.push({ ...hit, target: theirs[hit.target] });
    orchestra.tracks.push(...kit.tracks);
    parts.delete("drums");
  }
  if (orchestra) {
    for (const track of orchestra.tracks) {
      if (track.sample === "timpani") for (const note of track.notes) orchestra.hits.push({ ...note, target: "timpani", from: track });
    }
    orchestra.hits.sort((a, b) => a.start - b.start);
    if (!orchestra.tracks.some((track) => track.sample === "timpani")) orchestra.label = "percussion";
  }

  // Too many for the stage: thin the sections, then share the synths
  const list = [...parts.values()].filter((made) => made.notes.length || made.hits.length);
  const count = () => list.reduce((sum, made) => sum + made.players, 0);
  while (count() > MOST) {
    // The biggest section loses a player (the strings last)
    const [biggest] = list.filter((made) => made.players > 1).sort((a, b) => b.players - (b.role === "strings" ? 0.5 : 0) - (a.players - (a.role === "strings" ? 0.5 : 0)));
    if (!biggest) break;
    biggest.players--;
  }
  return list;
}

// ── Where everybody stands ──────────────────────────────────

// Each kind of player: which row (0 the front), which side of the stage they
// like (-1 the audience's left, 1 their right), and how much room they take.
const SPOT = {
  drums: { row: 2, side: 0, wide: 2.3, deep: 2.0 },
  percussion: { row: 2, side: 0.75, wide: 1.9, deep: 1.3 },
  orchestra: { row: 2, side: -0.75, wide: 2.6, deep: 1.7 },
  mallets: { row: 1, side: -0.55, wide: 2.1, deep: 1.3 },
  keys: { row: 1, side: -0.8, wide: 1.6, deep: 1.3 },
  bass: { row: 1, side: 0.3, wide: 1.1, deep: 1.0 },
  upright: { row: 1, side: 0.35, wide: 1.2, deep: 1.1 },
  harp: { row: 1, side: -0.95, wide: 1.4, deep: 1.3 },
  strings: { row: 1, side: 0.7, wide: 1.05, deep: 1.2 },
  cello: { row: 1, side: 0.6, wide: 1.1, deep: 1.2 },
  guitar: { row: 0, side: -0.45, wide: 1.15, deep: 1.0 },
  violin: { row: 0, side: 0.25, wide: 1.0, deep: 1.0 },
  wind: { row: 0, side: 0.5, wide: 0.92, deep: 1.0 },
  voice: { row: 0, side: 0, wide: 0.95, deep: 1.0 },
};
const WIDER = { piano: 2.3, harpsichord: 2.0, organ: 1.9, marimba: 2.5, vibraphone: 2.0, xylophone: 1.9, glockenspiel: 1.4, kalimba: 1.0, chimes: 1.6 };

/**
 * Places a band on the stage. Returns { seats, rows, wide, deep }: a seat
 * for every player ({ part, index, x, z, y, yaw, wide }), and the size of the
 * ground the band covers, for the camera.
 */
export function seatBand(parts) {
  let seats = [];
  for (const [order, part] of parts.entries()) {
    const spot = SPOT[part.role] ?? SPOT.wind;
    for (let index = 0; index < part.players; index++) {
      seats.push({
        // A section stands together: its players sort next to each other
        part, index, row: spot.row, side: spot.side + (spot.side ? order * 0.004 + index * 0.0002 : 0),
        wide: (WIDER[part.model] ?? spot.wide) * (part.players > 1 ? 0.92 : 1), deep: WIDER[part.model] ? Math.max(spot.deep, 1.5) : spot.deep,
      });
    }
  }
  // A small band stands in fewer rows
  const used = () => [0, 1, 2].filter((row) => seats.some((seat) => seat.row === row));
  if (!seats.some((seat) => seat.row === 0)) for (const seat of seats) seat.row = Math.max(0, seat.row - 1);
  if (seats.length <= 4 && used().length === 3) for (const seat of seats) if (seat.row === 1) seat.row = 0;
  // A row that's too long gives its outermost players to the row behind (or in front)
  const LONGEST = [5.6, 6.8, 7.6];
  const widthOf = (row) => seats.filter((seat) => seat.row === row).reduce((sum, seat) => sum + seat.wide, 0);
  for (const [row, to] of [[0, 1], [1, 2], [2, 1], [1, 0]]) {
    while (widthOf(row) > LONGEST[row] && widthOf(to) + 1 < LONGEST[to]) {
      const movable = seats.filter((seat) => seat.row === row && seat.part.role !== "drums" && seat.part.players === 1);
      if (!movable.length) break;
      movable.sort((a, b) => Math.abs(b.side) - Math.abs(a.side))[0].row = to;
    }
  }

  const rows = used();
  const depth = [1.35, -0.55, -2.6]; // how far back each row is
  // With no front row, everything comes forward
  const forward = rows[0] === 1 ? 1.2 : rows[0] === 2 ? 2.2 : 0;
  let wide = 0;
  const sum = (line) => line.reduce((total, seat) => total + seat.wide, 0);
  for (const row of rows) {
    const line = seats.filter((seat) => seat.row === row).sort((a, b) => a.side - b.side);
    // A row with people behind it parts in the middle, so they can be seen;
    // a singer stands in the gap
    const middle = line.filter((seat) => seat.part.role === "voice" || (row === rows.at(-1) && seat.side === 0));
    const left = line.filter((seat) => !middle.includes(seat) && seat.side < 0);
    const right = line.filter((seat) => !middle.includes(seat) && seat.side >= 0);
    // As many on one side as the other, near enough
    while (left.length && sum(left) - sum(right) > left.at(-1).wide) right.unshift(left.pop());
    while (right.length && sum(right) - sum(left) > right[0].wide) left.push(right.shift());
    const behind = rows.some((other) => other > row);
    const gap = Math.max(sum(middle), behind && left.length && right.length ? (row === 0 ? 1.5 : 1.2) : 0);
    // The stage is as wide as its longer side, twice: the middle stays in the middle
    wide = Math.max(wide, gap + 2 * Math.max(sum(left), sum(right)));
    let x = -gap / 2 - sum(left);
    for (const seat of [...left, null, ...middle, null, ...right]) {
      if (!seat) {
        // Either side of the middle: whoever's there is centred in the gap
        x = x < 0 ? -sum(middle) / 2 : gap / 2;
        continue;
      }
      seat.x = x + seat.wide / 2;
      x += seat.wide;
      // The rows curve: the ends come forward and turn in towards the middle
      seat.z = depth[row] + forward + seat.x * seat.x * 0.035;
      seat.yaw = Math.atan2(-seat.x * 0.6, 9);
      seat.y = 0;
    }
  }
  // The drummer sits in the middle of the back row, on a riser
  return { seats, rows, wide, forward, back: depth[rows.at(-1)] + forward };
}
