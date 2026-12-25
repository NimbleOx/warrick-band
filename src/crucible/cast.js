// Which piece of the foundry plays each recorded track, and where it stands.
// Pure data: the scene builds the machines from it (works.js) and the tests
// check that no track goes without one.

export const FAMILIES = {
  hammer: "Drop-hammer", anvil: "Trip hammer", chain: "Chain hoist", valve: "Steam valve", rivet: "Rivet gun",
  fall: "Furnace fall", wheel: "Paddle wheel",
  ladle: "Ladle", wire: "Wire tower", ingots: "Ingot rack", furnace: "Furnace", flue: "Flame stacks", tap: "Tap",
};

const median = (notes) => {
  const pitches = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  return pitches.length ? pitches[pitches.length >> 1] : null;
};

// The recorded instrument comes first (a "lead" may be a vibraphone). For a
// synthesizer the song's own name for it says which part it plays.
export function familyOf({ kind, sample, name = "", notes = [] }) {
  if (kind === "hits") {
    if (/kick|tom|boom|bassDrum|thump|timp/i.test(name)) return "hammer";
    if (/snare|clap|snap|rim|ghost/i.test(name)) return "anvil";
    if (/hat|closed|open|shut/i.test(name)) return "chain";
    if (/crash|cymbal|ride|shaker|gong|splash|tamb|cabasa|maraca|noise|riser|sweep/i.test(name)) return "valve";
    return "rivet";
  }
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (/timpani/.test(instrument)) return "hammer";
  if (/pad/i.test(name)) return "furnace";
  if (/horn|trumpet|trombone|tuba|brass|stab|accent/.test(instrument)) return "ladle";
  if (/strings?|violin|viola|cello|contrabass|spiccato|guitar|harp$|pluck|koto|banjo|sitar|mandolin/.test(instrument)) return "wire";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|piccolo|accordion|melodica|voice|choir|vocal|chant|vox|hum|siren/.test(instrument)) return "flue";
  if (/vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|musicbox|piano|rhodes|wurlitzer|harpsichord|keys|clav|steelpan/.test(instrument)) return "ingots";
  if (/reese|wobble|wub|growl|acid|rumble|grit|basselectric|bassmid|midbass|^mid$|donk/.test(instrument)) return "wheel";
  if (/bass|sub|808|lowvoice/.test(instrument)) return "fall";
  if (/drone|chord|organ|harmonium|saws|bowl|swell|atmos|wash/.test(instrument)) return "furnace";
  // An untagged synth that lives below the staff is a bass, whatever it is called.
  const middle = median(notes);
  if (!sample && middle != null && middle < 46) return "fall";
  return "tap";
}

export const isDrum = (family) => ["hammer", "anvil", "chain", "valve", "rivet"].includes(family);

// The hall, seen from above. The bell stands at the origin inside a moat. The
// river runs to it from a pool under the falls at the back (-z) and on out
// through the gate at the front (+z), where the camera comes in. Three
// stepped tiers wrap round the bell like the seats of a theatre, open to the
// front, and every big machine stands on the lip of one facing the casting.
const DEG = Math.PI / 180;
export const HALL = {
  moat: [9.5, 13], channel: 3.2, ring: 16.5,
  tiers: [{ r: 19, y: 1.5 }, { r: 27, y: 7 }, { r: 35, y: 12.5 }],
  rim: 43, open: 35 * DEG, apse: 150 * DEG, back: -45, front: 78, wide: 34,
};

// Bearings round the bell, in degrees from the gate. Upper tiers stand in
// the gaps of the tier below so their runners reach the moat between machines.
const BAYS = [[78, 52, 104, 130], [68, 91, 45, 114, 137], [72, 92, 52, 112, 132]];
const bay = (tier, bearing) => ({ tier, bearing });
// The heaviest machines flank the bell. Melodic stations take the bays between
// them, nearest the casting first, so a trio still surrounds it.
const WANTS = {
  hammer: [bay(0, 78), bay(0, 130), bay(1, 91), bay(1, 45)],
  anvil: [bay(0, 52), bay(0, 104), bay(1, 68), bay(1, 114)],
  melodic: [bay(0, 104), bay(0, 52), bay(0, 130), bay(0, 78)],
};
const EVERY = BAYS.flatMap((bearings, tier) => bearings.map((bearing) => bay(tier, bearing)));

/**
 * One placement per track, in recorder order: { index, family, slot, name,
 * x, y, z, side, tier, yaw }. `yaw` turns the machine's own +x axis (its
 * working side) to face where it pours, `slot` counts it within its family.
 */
export function assign(tracks) {
  const taken = new Set();
  const used = { "-1": 0, 1: 0 };
  const counts = {};
  const spare = { chain: 0, valve: 0, rivet: 0, fall: 0, wheel: 0 };
  let upstairs = 0;
  // Facing the bell from (x, z).
  const inward = (x, z) => Math.atan2(z, -x);

  function stand(order) {
    // Keep the two sides balanced, then take the first free bay.
    const sides = used[-1] <= used[1] ? [-1, 1] : [1, -1];
    for (const { tier, bearing } of order) {
      for (const side of sides) {
        const key = [tier, bearing, side].join();
        if (taken.has(key)) continue;
        taken.add(key);
        used[side]++;
        const { r, y } = HALL.tiers[tier];
        const x = side * r * Math.sin(bearing * DEG), z = r * Math.cos(bearing * DEG);
        return { x, y, z, side, tier, yaw: inward(x, z) };
      }
    }
    // Every bay full: a gallery bracketed off the wall takes the rest.
    const n = upstairs++;
    const side = n % 2 ? 1 : -1, row = n >> 1;
    const bearing = (46 + 13 * (row % 8)) * DEG, r = HALL.rim - 1.5;
    const x = side * r * Math.sin(bearing), z = r * Math.cos(bearing);
    return { x, y: 19 + 8 * Math.floor(row / 8), z, side, tier: 3, yaw: inward(x, z) };
  }

  // Big machines choose first, whatever order the recorder lists them in.
  const order = tracks.map((track, index) => ({ track, index, family: familyOf(track) }));
  const rank = ({ family }) => family === "hammer" ? 0 : family === "anvil" ? 1 : 2;
  const places = [];
  for (const { track, index, family } of order.slice().sort((a, b) => rank(a) - rank(b) || a.index - b.index)) {
    const slot = counts[family] = (counts[family] ?? -1) + 1;
    let site;
    if (family === "hammer" || family === "anvil") site = stand(WANTS[family].concat(EVERY));
    else if (family === "fall") {
      // Spouts along the back wall, outward from the centre line.
      const n = spare.fall++;
      const side = n % 2 ? 1 : -1;
      site = { x: side * (8 + 7 * (n >> 1)), y: 25 - 3 * (n >> 1), z: HALL.back + 1, side, tier: 0, yaw: -Math.PI / 2 };
    } else if (family === "wheel") {
      // Wheels straddle the moat either side of the mould.
      const n = spare.wheel++;
      const side = n % 2 ? 1 : -1;
      const bearing = side * [62, 118, 90, 152][(n >> 1) % 4] * DEG, r = (HALL.moat[0] + HALL.moat[1]) / 2;
      const x = r * Math.sin(bearing), z = r * Math.cos(bearing);
      site = { x, y: 0, z, side, tier: 0, yaw: inward(x, z) };
    } else if (family === "rivet") {
      // Plates round the foot of the mould, front quarter first.
      const n = spare.rivet++;
      const bearing = [0.42, -0.42, 1.25, -1.25, 2.1, -2.1, 0, Math.PI][n % 8] + 0.19 * Math.floor(n / 8);
      const x = 8.6 * Math.sin(bearing), z = 8.6 * Math.cos(bearing);
      site = { x, y: 2, z, side: bearing < 0 ? -1 : 1, tier: 0, yaw: inward(x, z) + Math.PI };
    } else if (family === "chain") {
      // Fire pots hang on chains from the roof over both banks of the river.
      const n = spare.chain++;
      const side = n % 2 ? 1 : -1, row = n >> 1;
      site = { x: side * (8.5 + 3.5 * Math.floor(row / 7)), y: 0, z: 16.5 + 5.5 * (row % 7), side, tier: 0, yaw: side > 0 ? Math.PI : 0 };
    } else if (family === "valve") {
      // Steam valves stand at the front ends of the tiers.
      const n = spare.valve++;
      const side = n % 2 ? -1 : 1, row = n >> 1;
      const tier = Math.min(2, Math.floor(row / 2)), bearing = (41 + 4 * Math.floor(row / 6)) * DEG;
      const r = HALL.tiers[tier].r + 4 + 3 * (row % 2);
      const x = side * r * Math.sin(bearing), z = r * Math.cos(bearing);
      site = { x, y: HALL.tiers[tier].y, z, side, tier, yaw: inward(x, z) + (side > 0 ? 1 : -1) * 0.9 };
    } else site = stand(WANTS.melodic.concat(EVERY));
    places[index] = { index, family, slot, name: label(track), ...site };
  }
  return places;
}

// A solo piano would leave the hall to one machine. Give each register of
// the keyboard its own, as if three players shared the instrument.
export function parts(tracks) {
  if (tracks.length !== 1 || tracks[0].sample !== "piano") return tracks;
  const [solo] = tracks;
  return [["low", (m) => m < 55], ["middle", (m) => m >= 55 && m < 68], ["high", (m) => m >= 68]]
    .map(([register, within]) => ({ ...solo, name: solo.name + " " + register, notes: solo.notes.filter((n) => within(n.midi)) }))
    .filter((part) => part.notes.length);
}

// "leadSynth" → "lead", plus the recorded instrument when it says more.
export function label({ name = "", sample, kind }) {
  const readable = name.replace(/(.)(Synth|Sampler)$/, "$1")
    .replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  const recorded = kind !== "hits" && sample?.replaceAll("-", " ");
  return recorded && recorded !== readable ? readable + " · " + recorded : readable;
}
