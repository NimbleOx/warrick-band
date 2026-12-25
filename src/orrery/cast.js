// Give every recorded track one mechanism. The family decides its kind, so
// a part can be told from its neighbours by shape as well as by colour:
//
//   kick                the great pendulum
//   snare, toms, claps  trip hammers on bronze bowls
//   hats, shakers       ticking escape wheels
//   cymbals             hung gongs
//   bass                the heavy outer rings, with a furnace port per pitch
//   keys                steel rods      bells, leads   cup bells
//   strings, guitars    plucked wires   brass, winds   tall tubes
//   pads, voices        the armillary rings around the core
//
// Everything here is plain data, so the layout can be tested without WebGL.

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

const words = ({ name = "", sample }) => `${sample ?? ""} ${name}`.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase();

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[sorted.length >> 1] ?? 0;
}

/** The kind of mechanism a track drives. */
export function familyOf(track) {
  if (track.kind === "hits") {
    // A kit's own name ("percussion") says nothing about the piece.
    const text = words({ name: track.name });
    if (/kick|boom|thump|bass ?drum|808/.test(text)) return "kick";
    if (/crash|cymbal|ride|gong|splash|china|riser|sweep|swell|whoosh|impact/.test(text)) return "gong";
    if (/snare|clap|tom|rim|conga|bongo|timbal|snap|ghost/.test(text)) return "hammer";
    if (/hat|closed|open|shut|shaker|tick|click|tamb|cabasa|maraca|guiro|clave|stick|bell|block|triangle|perc|noise/.test(text)) return "escapement";
    return "hammer";
  }
  const text = words(track);
  if (/timpani/.test(text)) return "hammer";
  const pitches = track.notes.map((n) => n.midi).filter((m) => m != null);
  if (!pitches.length) return "escapement";
  if (/contrabass|bass(?!oon)|sub|reese|wobble|growl|wub|808|donk|rumble/.test(text)) return "bass";
  if (!track.sample && median(pitches) < 48) return "bass";
  if (/pad|drone|choir|voice|vocal|chant|hum|organ|harmonium|atmos|wash|swell|bowl|siren/.test(text)) return "pad";
  if (/harpsichord|piano|rhodes|wurlitzer|clav|keys|chord|stab/.test(text)) return "rods";
  // Long bowed or blown notes glow and turn. Nobody strikes them.
  const lengths = track.notes.map((n) => n.length ?? 0);
  if (lengths.length > 1 && median(lengths) >= 8) return "pad";
  if (/string|violin|viola|cello|spiccato|pizz|guitar|harp|pluck|koto|banjo|mandolin|sitar|oud|kora|lute|ukulele/.test(text)) return "wires";
  if (/horn|trumpet|trombone|tuba|brass|sax|flute|oboe|bassoon|clarinet|recorder|harmonica|whistle|pipe|accordion|melodica/.test(text)) return "tubes";
  return "bells";
}

// Jewel and enamel hues (degrees) for each family, then saturation and
// lightness. Neighbours of one family step through its hues.
const palette = {
  kick: [[44], 0.75, 0.6],
  hammer: [[48, 38, 56], 0.55, 0.66],
  escapement: [[188, 172, 204], 0.45, 0.7],
  gong: [[28, 18], 0.8, 0.58],
  bass: [[16, 4, 26], 0.9, 0.52],
  pad: [[268, 244, 292, 226], 0.7, 0.64],
  rods: [[192, 214, 178], 0.8, 0.6],
  bells: [[42, 54, 30], 0.92, 0.58],
  wires: [[140, 160, 104], 0.75, 0.56],
  tubes: [[354, 12, 330], 0.82, 0.6],
};

function hsl(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** sRGB colour of the nth part of a family. */
export function colourOf(family, n = 0) {
  const [hues, s, l] = palette[family];
  return hsl(hues[n % hues.length], s, l - 0.05 * (Math.floor(n / hues.length) % 2));
}

function readable({ name, sample, kind }) {
  const plain = name.replace(/(.)(Synth|Sampler)$/, "$1").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  const recorded = kind !== "hits" && sample?.replaceAll("-", " ");
  return recorded && recorded !== plain ? `${plain} · ${recorded}` : plain;
}

// How far apart chimes of each kind stand along their arc, in metres.
const spacing = { rods: 0.2, bells: 0.4, wires: 0.17, tubes: 0.3, bass: 0.62 };
const ARC = 3.3; // the front of each ring that holds chimes, in radians
const INNER = 2.7; // the platform under the armillary
const BASE = 0.9; // tread of the outermost ring above the floor

/**
 * One chime per pitch while they fit on the arc, lowest on the left. A part
 * with a wider range shares them out evenly, so a rising line still climbs.
 */
export function chimes(notes, most) {
  const pitches = [...new Set(notes.map((n) => n.midi).filter((m) => m != null))].sort((a, b) => a - b);
  if (!pitches.length) return { pitches: [60], slotOf: () => 0 };
  if (pitches.length <= most) {
    const index = new Map(pitches.map((midi, i) => [midi, i]));
    return { pitches, slotOf: (midi) => index.get(midi) ?? 0 };
  }
  const lo = pitches[0], span = pitches.at(-1) - lo;
  return {
    pitches: Array.from({ length: most }, (_, i) => lo + (span * i) / (most - 1)),
    slotOf: (midi) => (midi == null ? 0 : clamp(Math.round(((midi - lo) / span) * (most - 1)), 0, most - 1)),
  };
}

/** Lay the machine out for a song's tracks. */
export function castMachine(tracks) {
  let sources = tracks.map((track, index) => ({ ...track, index }));
  // One instrument on its own would leave a bare machine: give each
  // register of a solo piano a ring.
  if (tracks.length === 1 && tracks[0].kind === "notes" && familyOf(tracks[0]) === "rods") {
    const [solo] = sources;
    sources = [
      { ...solo, name: `${solo.name} bass`, family: "bass", notes: solo.notes.filter((n) => n.midi < 52) },
      { ...solo, name: `${solo.name} tenor`, notes: solo.notes.filter((n) => n.midi >= 52 && n.midi < 67) },
      { ...solo, name: `${solo.name} treble`, notes: solo.notes.filter((n) => n.midi >= 67) },
    ].filter((part) => part.notes.length);
  }
  const counts = {};
  let pendulum = null;
  const parts = sources.filter((track) => track.notes.length).map((track) => {
    let family = track.family ?? familyOf(track);
    if (family === "kick") {
      if (pendulum) family = "hammer";
      else family = "pendulum";
    }
    const n = counts[family] = (counts[family] ?? -1) + 1;
    const pitches = track.notes.map((note) => note.midi).filter((m) => m != null);
    const part = {
      track: track.index, family, notes: track.notes, label: readable(track),
      colour: colourOf(family === "pendulum" ? "kick" : family, n),
      pitch: pitches.length ? pitches.reduce((a, b) => a + b, 0) / pitches.length : 0,
    };
    if (family === "pendulum") pendulum = part;
    return part;
  });

  // Rings step down and outwards from the highest part to the bass, so the
  // riser behind each row of chimes is dark and nothing stands in front.
  const melodic = parts.filter((p) => ["rods", "bells", "wires", "tubes"].includes(p.family)).sort((a, b) => b.pitch - a.pitch);
  const bass = parts.filter((p) => p.family === "bass").sort((a, b) => b.pitch - a.pitch);
  const rows = melodic.concat(bass);
  const weight = melodic.length + 1.5 * bass.length;
  const width = clamp(6.4 / Math.max(1, weight), 0.55, 1.1);
  const rise = clamp(7.2 / Math.max(1, rows.length), 0.6, 1.05);
  let r = INNER;
  const tiers = rows.map((part, i) => {
    const heavy = part.family === "bass";
    const w = heavy ? Math.max(0.95, width * 1.5) : width;
    const tier = { part, kind: part.family, rIn: r, rOut: r + w, riser: heavy ? rise * 0.85 : rise, turns: rows.length - i };
    const at = r + (heavy ? 0.04 : 0.2 * w);
    const { pitches, slotOf } = chimes(part.notes, Math.max(3, Math.floor((at * ARC) / spacing[tier.kind])));
    const gap = Math.min(spacing[tier.kind] * (heavy ? 1.5 : 1.45), (at * ARC) / pitches.length);
    Object.assign(tier, { at, pitches, slotOf, slots: pitches.length, gap: gap / at });
    r += w;
    return tier;
  });
  let y = BASE;
  for (let i = tiers.length - 1; i >= 0; i--) {
    tiers[i].y = y;
    y += tiers[i].riser;
  }
  const top = tiers.length ? y : BASE + 0.8;
  const radius = Math.max(r, INNER + 1.6);

  const pads = parts.filter((p) => p.family === "pad");
  const step = Math.min(0.34, 1.25 / Math.max(1, pads.length - 1));
  const rings = pads.map((part, i) => ({ part, radius: 1.55 + i * step, turns: tiers.length + pads.length - i, tilt: i }));

  // Drums stand on the floor either side of the stair, the busiest nearest
  // the middle, leaving the front clear for the light of the alignment.
  const drums = parts.filter((p) => ["hammer", "escapement", "gong"].includes(p.family));
  const perSide = Math.ceil(drums.length / 2);
  const fan = Math.min(0.25, 1.15 / Math.max(1, perSide));
  const stations = drums.map((part, i) => {
    const side = i % 2 ? 1 : -1, place = i >> 1;
    return { part, kind: part.family, angle: side * (0.5 + fan * place), radius: radius + 2.1 + 0.5 * (place % 2), side };
  });

  // The heart stands above the stair, clear of its widest ring.
  const reach = (rings.at(-1)?.radius ?? 1.45) + 0.32;
  const centre = top + reach + 1.35;
  return { parts, tiers, rings, stations, pendulum, radius, top, reach, centre, height: centre + reach + 0.3 };
}

/** Angle of a chime on its tier: the lowest note on the left as seen from the front. */
export const chimeAngle = (tier, slot) => (slot - (tier.slots - 1) / 2) * tier.gap;
