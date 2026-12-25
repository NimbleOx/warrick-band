// Who stands where. Every pitched track gets a monolith on the ring around
// the plate; the kit plays the floor itself. No graphics in here.

// Shape and inlay colour per family. Use the recorded instrument first (a
// "lead" might be a vibraphone); the song's own name for a synthesizer says
// which part it plays.
export const FAMILIES = {
  bass: { label: "Bass", shape: "slab", colors: [0xff5a26, 0xff7a3c] },
  grit: { label: "Growl bass", shape: "shard", colors: [0xc6ff3a, 0xf2ff5a] },
  keys: { label: "Keys", shape: "stele", colors: [0xffd070, 0xfff0b8] },
  strings: { label: "Strings", shape: "blade", colors: [0x30ecd2, 0x58c8ff] },
  brass: { label: "Brass", shape: "horn", colors: [0xffa02c, 0xffc24a] },
  winds: { label: "Winds", shape: "reed", colors: [0x5a9cff, 0x8ab8ff] },
  mallets: { label: "Mallets and bells", shape: "drums", colors: [0x5cffa2, 0xa6ff7a] },
  voices: { label: "Voices and pads", shape: "fork", colors: [0xb088ff, 0xd8a2ff] },
  lead: { label: "Lead", shape: "obelisk", colors: [0xff5aa8, 0xff8a7a] },
};
const ORDER = Object.keys(FAMILIES);

export function familyOf({ sample, name }) {
  if (/pad|drone/i.test(name)) return "voices";
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (/reese|wobble|wub|growl|acid|rumble|grit|bassmid|midbass|^mid$|donk/.test(instrument)) return "grit";
  if (/contrabass|bass(?!oon)|sub|808|lowvoice/.test(instrument)) return "bass";
  if (/horn|trumpet|trombone|tuba|brass/.test(instrument)) return "brass";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|pipe/.test(instrument)) return "winds";
  if (/vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|timpani|steel|bowl/.test(instrument)) return "mallets";
  if (/strings?|violin|viola|cello|spiccato|guitar|harp$|pluck|koto|sitar|banjo/.test(instrument)) return "strings";
  if (/piano|rhodes|wurlitzer|organ|harmonium|harpsichord|clav|keys/.test(instrument)) return "keys";
  if (/voice|choir|vocal|chant|hum|siren|saws|chord/.test(instrument)) return "voices";
  return "lead";
}

/** What a kit piece does to the floor. */
export function strikeOf({ name }) {
  if (/kick|tom|boom|bassDrum|thump|taiko|surdo|conga|timbal/i.test(name)) return "jolt";
  if (/snare|clap|snap|rim/i.test(name)) return "ring";
  return "tremor";
}

const readable = (text) => text.replace(/(.)(Synth|Sampler)$/, "$1")
  .replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();

/**
 * The pitched parts of a recording, one per monolith: { track, family,
 * name, notes }. `track` is the index in the recording. A song for piano
 * alone would leave one stone in an empty hall, so its three registers
 * stand apart.
 */
export function pitched(tracks) {
  const melodic = tracks.map((track, index) => ({ ...track, index }))
    .filter(({ kind, notes }) => kind !== "hits" && notes.length);
  if (melodic.length === 1 && melodic[0].sample === "piano") {
    const [solo] = melodic;
    const split = [
      ["low", (n) => n.midi < 55, "bass"],
      ["middle", (n) => n.midi >= 55 && n.midi < 68, "keys"],
      ["high", (n) => n.midi >= 68, "lead"],
    ];
    return split.map(([register, test, family]) => ({
      track: solo.index, family, name: `piano · ${register}`, notes: solo.notes.filter(test),
    })).filter(({ notes }) => notes.length);
  }
  return melodic.map(({ index, name, sample, notes }) => {
    const own = readable(name);
    const recorded = sample?.replaceAll("-", " ");
    return {
      track: index, family: familyOf({ sample, name }), notes,
      name: recorded && recorded !== own ? `${own} · ${recorded}` : own,
    };
  });
}

/** The fewest sockets that hold `count` stones: the hall is built with twelve. */
export const socketsFor = (count) => (count <= 12 ? 12 : count <= 16 ? 16 : Math.max(24, count));

/**
 * Stand the parts on the ring. Sockets sit either side of the hall's axis
 * (none blocks the entrance at +z). Families stay together: the basses at
 * the back, the leads flanking the entrance. Returns one entry per part, in
 * the order given: { socket, sockets, angle, family, shade }.
 */
export function stand(parts) {
  const sockets = socketsFor(parts.length);
  const angleOf = (k) => (2 * Math.PI * (k + 0.5)) / sockets; // 0 is +z, the entrance
  // Spread the occupied sockets round the ring, then fill from the back
  // outwards, alternating sides.
  const used = Array.from({ length: parts.length }, (_, i) =>
    Math.floor(((i + 0.5) * sockets) / parts.length));
  const fromBack = (k) => Math.abs(Math.PI - angleOf(k));
  used.sort((a, b) => fromBack(a) - fromBack(b) || a - b);
  const order = parts.map((part, i) => i)
    .sort((a, b) => ORDER.indexOf(parts[a].family) - ORDER.indexOf(parts[b].family) || a - b);
  const seen = {};
  const places = [];
  order.forEach((part, i) => {
    const { family } = parts[part];
    const shade = seen[family] = (seen[family] ?? -1) + 1;
    places[part] = { socket: used[i], sockets, angle: angleOf(used[i]), family, shade };
  });
  return places;
}

/**
 * The part with the most to play between two bars, for the camera to move
 * in on. `skip` is a part it has just looked at.
 */
export function busiest(parts, from, to, skip = -1) {
  let best = -1, most = 0;
  parts.forEach(({ notes }, i) => {
    let weight = 0;
    for (const { start, length = 0, velocity = 1 } of notes) {
      if (start >= from * 16 && start < to * 16) weight += velocity * (1 + Math.min(8, length) / 8);
    }
    if (i === skip) weight *= 0.35;
    if (weight > most) { most = weight; best = i; }
  });
  return best;
}
