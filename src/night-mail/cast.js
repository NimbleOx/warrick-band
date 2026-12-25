// Who rides where. Every recorded track gets something of its own on the
// train: a carriage (or a run of its windows) for a melodic part, a piece of
// the engine for the drums and basses, the smoke and sky for pads and voices.

// Metres behind the front buffers.
export const CONSIST = { axle: 8.6, tender: 18.6, first: 34.1, pitch: 20.9, car: 20, windows: 12 };
export const MOST_CARS = 10;

const words = (name) => name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase();
const title = (name) => {
  const text = words(name).trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "Part";
};

// Window light by family. Warm lamps for the acoustic instruments, colder
// and stranger ones for the synthesizers.
export const GLOW = {
  keys: [1, 0.8, 0.52], strings: [1, 0.5, 0.36], brass: [1, 0.63, 0.16], wind: [0.56, 1, 0.74],
  mallet: [0.5, 0.88, 1], guitar: [1, 0.9, 0.34], lead: [0.42, 0.66, 1], synth: [0.84, 0.56, 1],
  voice: [1, 0.66, 0.86],
};

/** What a track is: its role on the train, and its family for a carriage's light. */
export function identify({ name, kind, sample, notes = [] }) {
  if (kind === "hits") {
    if (/kick|boom|bassDrum|thump|808/i.test(name)) return { role: "kick" };
    if (/snare|rim|ghost|snap/i.test(name)) return { role: "snare" };
    if (/clap/i.test(name)) return { role: "clap" };
    if (/crash|cymbal|ride|gong|splash|open/i.test(name)) return { role: "cymbal" };
    if (/hat|closed|shut|tick/i.test(name)) return { role: "hat" };
    return { role: "perc" };
  }
  const instrument = (sample ?? name).toLowerCase().replace(/[-_ ]/g, "");
  if (/contrabass|basselectric/.test(instrument)) return { role: "bass" };
  const pitched = notes.filter((n) => n.midi != null);
  const deep = !sample && pitched.length && pitched.filter((n) => n.midi < 51).length > pitched.length / 2;
  if (deep || (!sample && /bass(?!oon)|sub|reese|wobble|growl|wub|808|donk|acid/i.test(name))) return { role: "bass" };
  if (/pad|drone|choir|voice|vocal|chant|hum|wash|atmos|bowl|siren/i.test(sample ?? name)) return { role: "pad", family: "voice" };
  const family =
    /strings?|violin|viola|cello|spiccato|pizz/.test(instrument) ? "strings"
    : /horn|trumpet|trombone|tuba|brass/.test(instrument) ? "brass"
    : /flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|accordion|melodica/.test(instrument) ? "wind"
    : /vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|musicbox|timpani|steel/.test(instrument) ? "mallet"
    : /guitar|harp$|harp(?!si)|pluck|koto|banjo|mandolin|sitar/.test(instrument) ? "guitar"
    : /piano|rhodes|wurlitzer|organ|harmonium|harpsichord|keys|clav/.test(instrument) ? "keys"
    : sample ? "keys"
    : /lead|solo|melody|whistle|theme/i.test(name) ? "lead" : "synth";
  return { role: "melody", family };
}

// One instrument alone would leave the train dark but for a single coach.
// Give a solo instrument's registers a carriage each.
export function parts(tracks) {
  const pitched = tracks.filter((t) => t.kind !== "hits");
  if (tracks.length !== 1 || pitched.length !== 1 || pitched[0].notes.length < 24) return tracks;
  const [solo] = tracks;
  const label = title(solo.sample ?? solo.name);
  const range = (name, test) => ({ ...solo, label: `${label}, ${name}`, register: name, notes: solo.notes.filter((n) => test(n.midi ?? 60)) });
  return [range("high", (m) => m >= 67), range("middle", (m) => m >= 53 && m < 67), range("low", (m) => m < 53)]
    .filter((part) => part.notes.length);
}

const SLOTS = { kick: "exhaust", snare: "blast", clap: "sparks", cymbal: "whistle", hat: "joints", perc: "lamps" };

/**
 * `tracks` as returned by parts(). Carriages run back from the tender in
 * `cars`. `engine` lists what the drums, basses and pads drive.
 */
export function castTrain(tracks) {
  const engine = [], riders = [], pads = [];
  const counts = {};
  const basses = [];
  tracks.forEach((track, i) => {
    const { role, family } = identify(track);
    const label = track.label ?? title(track.sample && role !== "melody" ? track.name : track.sample ?? track.name);
    if (role === "melody") riders.push({ track: i, family, label });
    else if (role === "pad") pads.push({ track: i, family, label });
    else if (role === "bass") {
      const pitches = track.notes.map((n) => n.midi).filter((m) => m != null);
      basses.push({ track: i, label, pitch: pitches.reduce((a, b) => a + b, 0) / Math.max(1, pitches.length) });
    } else {
      const slot = SLOTS[role];
      engine.push({ slot, variant: counts[slot] = (counts[slot] ?? -1) + 1, track: i, label });
    }
  });
  // The deepest bass stokes the fire. Any others throw the smoke about.
  basses.sort((a, b) => a.pitch - b.pitch).forEach(({ track, label }, i) => {
    const slot = i === 0 ? "fire" : "plume";
    engine.push({ slot, variant: counts[slot] = (counts[slot] ?? -1) + 1, track, label });
  });
  // A song of pads alone still wants its lights on.
  if (!riders.length) riders.push(...pads.splice(0));
  pads.forEach(({ track, label }, variant) => engine.push({ slot: "sky", variant, track, label }));

  // One carriage each while they fit. A bigger band shares by family.
  let share = 1, groups;
  do {
    groups = [];
    const families = [...new Set(riders.map((r) => r.family))];
    const order = share === 1 ? [riders] : families.map((f) => riders.filter((r) => r.family === f));
    for (const list of order) for (let i = 0; i < list.length; i += share) groups.push(list.slice(i, i + share));
  } while (groups.length > MOST_CARS && share++ < CONSIST.windows);

  const seen = {};
  const cars = groups.map((group) => {
    const { family } = group[0];
    const turn = seen[family] = (seen[family] ?? -1) + 1;
    // A second carriage of the same family burns a little paler.
    const color = GLOW[family].map((c) => c + (1 - c) * Math.min(0.5, 0.22 * turn));
    const each = CONSIST.windows / group.length;
    return {
      kind: "coach", family, color, label: group.map((r) => r.label).join(" & "),
      parts: group.map(({ track, label }, i) => ({ track, label, from: Math.round(i * each), to: Math.round((i + 1) * each) })),
    };
  });
  // The mail itself rides behind in sealed vans, with a guard at the tail.
  while (cars.length < 5) cars.push({ kind: "van", family: null, color: [1, 0.7, 0.4], label: "Mail van", parts: [] });
  cars.push({ kind: "brake", family: null, color: [1, 0.2, 0.1], label: "Brake van", parts: [] });
  return { cars, engine };
}

/** Metres from the front buffers to the tail lamp. */
export const trainLength = (cars) => CONSIST.first + (cars - 1) * CONSIST.pitch + CONSIST.car / 2;
/** Metres from the front buffers back to the middle of carriage `i`. */
export const carAt = (i) => CONSIST.first + i * CONSIST.pitch;
