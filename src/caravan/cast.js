// Give every recorded track a place on the city. The recorded instrument
// comes first (a "lead" might be a vibraphone); a synthesizer is placed by
// the name the song gave it and by how low it plays.

// How many of each fixture the city is built with (see city.js, works.js).
export const SITES = {
  // Rhythm: the legs, and the machinery along the flanks and rails.
  kick: 1, piston: 12, hammer: 10, wheel: 10, chime: 10, flare: 4,
  // Bass: the furnace in the hull and the great joints.
  furnace: 3, joint: 3,
  // Melody: one district each, lit note by note.
  windows: 4, strings: 4, sails: 4, banners: 5, lanterns: 5, glass: 3, spire: 3,
  // Pads and voices colour the smoke and the sky.
  smoke: 3,
};

// The colour of light each district burns, with variations for a second
// and third instrument of the same family.
export const LIGHTS = {
  kick: [[1, 0.62, 0.3]],
  piston: [[1, 0.86, 0.7], [1, 0.74, 0.62], [0.95, 0.9, 0.82]],
  hammer: [[1, 0.5, 0.22], [1, 0.62, 0.2], [0.98, 0.4, 0.26]],
  wheel: [[0.9, 0.82, 0.6], [0.8, 0.86, 0.7]],
  chime: [[0.7, 0.95, 0.85], [1, 0.9, 0.6], [0.85, 0.85, 1]],
  flare: [[1, 0.93, 0.8]],
  furnace: [[1, 0.3, 0.07], [1, 0.42, 0.1], [1, 0.22, 0.12]],
  joint: [[1, 0.55, 0.16], [1, 0.4, 0.3], [0.95, 0.68, 0.2]],
  windows: [[1, 0.72, 0.32], [1, 0.82, 0.48], [1, 0.62, 0.26], [1, 0.76, 0.56]],
  strings: [[1, 0.42, 0.56], [1, 0.54, 0.74], [0.96, 0.36, 0.4], [1, 0.62, 0.62]],
  sails: [[1, 0.46, 0.18], [1, 0.6, 0.16], [1, 0.36, 0.22], [0.98, 0.52, 0.3]],
  banners: [[1, 0.3, 0.14], [1, 0.42, 0.1], [0.98, 0.22, 0.24], [1, 0.5, 0.2], [0.95, 0.3, 0.32]],
  lanterns: [[0.36, 1, 0.8], [0.56, 1, 0.62], [0.3, 0.9, 1], [0.7, 1, 0.74], [0.42, 0.96, 0.9]],
  glass: [[0.3, 0.72, 1], [0.42, 0.6, 1], [0.3, 0.86, 0.96]],
  spire: [[0.62, 0.84, 1], [0.78, 0.72, 1], [0.6, 0.96, 0.98]],
  smoke: [[0.74, 0.46, 1], [1, 0.5, 0.78], [0.46, 0.62, 1]],
};

const MELODIC = ["windows", "strings", "sails", "banners", "lanterns", "glass", "spire"];

const median = (notes) => {
  const pitches = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  return pitches.length ? pitches[pitches.length >> 1] : null;
};

export function familyOf({ kind, sample, name, notes = [] }) {
  if (kind === "hits") {
    if (notes.length && notes.filter((n) => n.reverse).length > notes.length / 2) return "flare";
    if (/kick|bassDrum|boom|thump|stomp/i.test(name)) return "kick";
    if (/snare|clap|snap|rim|ghost|backbeat/i.test(name)) return "piston";
    if (/crash|cymbal|riser|whoosh|sweep|gong|splash|china|impact|noise/i.test(name)) return "flare";
    if (/tom|conga|bongo|cajon|frame|djembe|taiko|surdo|timbale|tabla|drum/i.test(name)) return "hammer";
    if (/hat|ride|shaker|tambourine|maraca|cabasa|guiro|brush/i.test(name)) return "wheel";
    return "chime";
  }
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (sample === "timpani") return "hammer";
  if (/pad|drone|wash|atmos/i.test(name) || /choir|voice|vocal|chant|hum$|siren|bowl/.test(instrument)) return "smoke";
  const middle = median(notes);
  if (/contrabass|tuba/.test(instrument)) return "joint";
  if (!sample) {
    if (/sub|808|lowvoice/.test(instrument) || (middle != null && middle < 40)) return "furnace";
    if (/reese|wobble|wub|growl|acid|rumble|grit|bass(?!oon)|donk/.test(instrument) || (middle != null && middle < 50)) return "joint";
  }
  if (/bass(?!oon)/.test(instrument)) return "joint";
  if (/piano|rhodes|wurlitzer|organ|harmonium|harpsichord|keys|clav|accordion|bandoneon/.test(instrument)) return "windows";
  if (/horn|trumpet|trombone|brass|sax|cornet|bugle/.test(instrument)) return "banners";
  if (/pizz|spiccato|guitar|harp|pluck|koto|banjo|mandolin|sitar|oud|ukulele|cavaquinho/.test(instrument)) return "sails";
  if (/string|violin|viola|cello|fiddle|erhu/.test(instrument)) return "strings";
  if (/flute|oboe|bassoon|clarinet|recorder|harmonica|whistle|vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|musicbox|steel|pipe|ocarina/.test(instrument)) return "lanterns";
  if (/chord|arp|stab|accent|comp|seq|saws|organ/.test(instrument)) return "glass";
  return "spire";
}

/**
 * One entry per track, in the recorder's order: { family, index, of, colour,
 * wide }. `index` counts within the family and `of` is how many it has.
 */
export function castTracks(tracks) {
  const parts = tracks.map((track) => ({ family: familyOf(track), pitch: median(track.notes ?? []) }));
  // The engine always has a driver: with no sub, the lowest bass stokes it.
  if (!parts.some((p) => p.family === "furnace")) {
    const basses = parts.filter((p) => p.family === "joint");
    const lowest = basses.sort((a, b) => (a.pitch ?? 99) - (b.pitch ?? 99))[0];
    if (lowest) lowest.family = "furnace";
  }
  const seen = {};
  for (const part of parts) {
    const n = seen[part.family] = (seen[part.family] ?? 0) + 1;
    const palette = LIGHTS[part.family];
    part.index = n - 1;
    part.colour = palette[(n - 1) % palette.length];
  }
  // A lone melodic instrument has the whole city to itself.
  const melodic = parts.filter((p) => MELODIC.includes(p.family));
  for (const part of parts) {
    part.wide = melodic.length === 1 && part === melodic[0];
    part.of = seen[part.family];
    delete part.pitch;
  }
  return parts;
}

/**
 * Which tracks play at each of a family's sites: [[track, turn, turns]].
 * A family with fewer instruments than sites spreads over all of them, so
 * the whole district is in use, and `turn` of `turns` says which of an
 * instrument's sites this is. With more instruments than sites, the last
 * ones share.
 */
export function seating(parts, family) {
  const tracks = parts.map((part, i) => part.family === family ? i : -1).filter((i) => i >= 0);
  const sites = SITES[family];
  return Array.from({ length: sites }, (_, site) => {
    if (!tracks.length) return [];
    if (tracks.length <= sites) {
      const which = site % tracks.length;
      const turns = Math.floor((sites - 1 - which) / tracks.length) + 1;
      return [[tracks[which], Math.floor(site / tracks.length), turns]];
    }
    return tracks.filter((_, i) => i % sites === site).map((track) => [track, 0, 1]);
  });
}
