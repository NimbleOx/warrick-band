// Every recorded track becomes a sub-flock inside the murmuration. This file
// decides which family an instrument belongs to, how many birds it gets and
// where its strand flies in the cloud. It is plain arithmetic (no three.js),
// so the same answers come out in the tests and in the scene.

const unit = (x) => Math.max(0, Math.min(1, x));

// Tints are linear RGB, used as the colour of the sunlight a bird's wings
// throw back. Purple and green are the starling's own sheen; the golds are
// the evening.
export const FAMILIES = {
  bass: { label: "Bass", tint: [1, 0.4, 0.14], weight: 2.1 },
  lead: { label: "Lead", tint: [1, 0.87, 0.56], weight: 1.4 },
  keys: { label: "Keys", tint: [1, 0.63, 0.36], weight: 1.1 },
  strings: { label: "Strings and plucked", tint: [1, 0.4, 0.62], weight: 1.1 },
  brass: { label: "Brass", tint: [1, 0.27, 0.1], weight: 1 },
  winds: { label: "Woodwinds", tint: [0.5, 1, 0.58], weight: 1 },
  mallets: { label: "Mallets and bells", tint: [0.4, 0.95, 0.98], weight: 0.9 },
  voices: { label: "Pads and voices", tint: [0.7, 0.6, 1], weight: 1.2 },
  thunder: { label: "Kick and toms", tint: [1, 0.36, 0.2], weight: 0.8 },
  crack: { label: "Snare and claps", tint: [1, 0.97, 0.9], weight: 0.6 },
  tick: { label: "Hats and small percussion", tint: [0.68, 0.84, 1], weight: 0.5 },
};

export const isDrum = (family) => family === "thunder" || family === "crack" || family === "tick";

/** The family of a recorded track: the sampled instrument first, then the song's own name for it. */
export function familyOf({ kind, sample, name = "", notes = [] }) {
  if (kind === "hits") {
    if (/kick|tom|boom|bassDrum|thump|surdo|taiko/i.test(name)) return "thunder";
    if (/snare|clap|snap|rim|ghost|caixa|timbal/i.test(name)) return "crack";
    return "tick";
  }
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (/timpani/.test(instrument)) return "thunder";
  if (/contrabass|bass(?!oon)|sub|reese|wobble|wub|growl|808|rumble|lowvoice/.test(instrument)) return "bass";
  // An untagged synth that lives below the staff is a bass, whatever it's called.
  const pitched = notes.filter((n) => n.midi != null);
  if (!sample && pitched.length && pitched.filter((n) => n.midi < 48).length > pitched.length / 2) return "bass";
  if (/harpsichord|piano|rhodes|wurlitzer|clav|organ|harmonium|keys/.test(instrument)) return "keys";
  if (/pad|drone|voice|choir|vocal|chant|hum|bowl|siren|saws/.test(instrument)) return "voices";
  if (/horn|trumpet|trombone|tuba|brass|stab/.test(instrument)) return "brass";
  if (/strings?|violin|viola|cello|spiccato|guitar|harp|pluck|koto|sitar|banjo|oud/.test(instrument)) return "strings";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|accordion|melodica/.test(instrument)) return "winds";
  if (/vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|steel|musicbox/.test(instrument)) return "mallets";
  if (/chord|arp/.test(instrument)) return "keys";
  return "lead";
}

const titled = (text) => {
  const words = text.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : "Part";
};

/**
 * One part per recorded track, in the recorder's order. A solo piano is
 * split by register so that its hands can fly apart.
 */
export function readParts(tracks) {
  tracks = (tracks ?? []).filter((track) => track.notes?.length);
  if (tracks.length === 1 && tracks[0].sample === "piano") {
    const [solo] = tracks;
    const hands = [
      ["Piano, top line", "lead", (n) => n.midi >= 67],
      ["Piano, middle", "keys", (n) => n.midi >= 53 && n.midi < 67],
      ["Piano, left hand", "bass", (n) => n.midi < 53],
    ];
    return hands
      .map(([label, family, pick]) => ({ ...solo, label, family, track: 0, notes: solo.notes.filter(pick) }))
      .filter((part) => part.notes.length);
  }
  return tracks.map((track, i) => ({ ...track, label: titled(track.name || track.sample || "part"), family: familyOf(track), track: i }));
}

// How much a part moves: many notes over many pitches in a singing register.
function interest({ notes, family }) {
  const pitches = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  if (!pitches.length) return { rank: 0, centre: 60, span: 6 };
  const at = (fraction) => pitches[Math.min(pitches.length - 1, Math.floor(fraction * pitches.length))];
  const centre = (at(0.05) + at(0.95)) / 2;
  const span = Math.max(4, at(0.95) - centre);
  const changes = Math.min(8, new Set(pitches).size);
  const rank = Math.log1p(notes.length) * changes * (0.5 + unit((centre - 40) / 24)) * (family === "lead" ? 1.3 : 1);
  return { rank, centre, span };
}

// A golden-angle walk gives each strand a slot that stays put when another
// instrument joins the list.
const GOLDEN = 0.6180339887;
const slot = (i, offset = 0) => ((i * GOLDEN + offset) % 1) * 2 - 1;

/**
 * Where each part flies. `share` is its fraction of the birds; `along`,
 * `out` and `high` place the strand in the cloud (metres from the core,
 * along the direction of flight, away from the centre of the wheel, and
 * up); `length`, `reach` and `swing` say how far it stretches, how far it
 * swings clear of the mass and how far pitch moves it when it plays.
 */
export function castFlocks(parts) {
  const read = parts.map((part) => ({ part, ...interest(part) }));
  const melodic = read.filter(({ part }) => !isDrum(part.family) && part.family !== "bass").sort((a, b) => b.rank - a.rank);
  const lead = melodic[0]?.part ?? null;
  const members = {};
  let total = 0;
  const flocks = read.map(({ part, centre, span }, k) => {
    const { family } = part;
    const { tint, weight } = FAMILIES[family];
    const nth = (members[family] = (members[family] ?? 0) + 1) - 1;
    const order = melodic.findIndex((m) => m.part === part);
    // Siblings lean a little warmer or cooler so two guitars can be told apart.
    const lean = nth ? 0.16 * (nth % 2 ? 1 : -1) * Math.ceil(nth / 2) : 0;
    const colour = [tint[0] * (1 + lean), tint[1], tint[2] * (1 - lean)].map((c) => Math.min(1.25, Math.max(0.05, c)));
    const busy = 0.7 + 0.3 * unit(part.notes.length / 160);
    const register = unit((centre - 36) / 48);
    const flock = { part: k, track: part.track, family, label: part.label, tint: colour, lead: part === lead, register, centre, span };
    if (family === "bass") {
      Object.assign(flock, { along: 12 * slot(nth, 0.3), out: -8 + 14 * slot(nth, 0.7), high: -30, length: 130, reach: 0, swing: 11, girth: 1.5 });
    } else if (family === "thunder") {
      Object.assign(flock, { along: 16 * slot(nth, 0.1), out: 12 * slot(nth, 0.5), high: -6, length: 54, reach: 0, swing: 0, girth: 1.3 });
    } else if (family === "crack") {
      Object.assign(flock, { along: 40 * slot(nth, 0.4), out: 18 * slot(nth, 0.9), high: 14, length: 72, reach: 9, swing: 0, girth: 1.1 });
    } else if (family === "tick") {
      Object.assign(flock, { along: 80 * slot(nth, 0.2), out: 44 * slot(nth, 0.6), high: 22 * slot(nth, 0.8), length: 84, reach: 18, swing: 0, girth: 1.2 });
    } else {
      // The melody leads from the top and the outside; the others take turns
      // on either flank, higher the higher they play.
      // The next two fly the flanks; everyone else streams through the body.
      const side = order % 2 ? -1 : 1;
      const flank = order > 0 && order < 3;
      Object.assign(flock, {
        along: part === lead ? 34 : flank ? side * 30 : 52 * slot(order, 0.45),
        out: part === lead ? 20 : side * (flank ? 22 : 6 + 12 * unit(order / 8)),
        high: -10 + 44 * register + (part === lead ? 12 : 0),
        length: part === lead ? 168 : flank ? 128 : 84 + 26 * unit(span / 12),
        reach: part === lead ? 50 : side * (flank ? 34 : 7),
        swing: part === lead ? 30 : flank ? 20 : 11,
        girth: family === "voices" ? 1.5 : part === lead ? 1.35 : 1,
        strung: part === lead ? 0.5 : flank ? 0.42 : 0.26,
      });
    }
    flock.strung ??= family === "bass" ? 0.4 : 0;
    flock.weight = weight * busy * (part === lead ? 3 : 1);
    total += flock.weight;
    return flock;
  });
  // Nobody is left with too few birds to see.
  const floor = Math.min(0.02, 0.5 / Math.max(1, flocks.length));
  let spare = 1 - floor * flocks.length;
  for (const flock of flocks) flock.share = floor + spare * flock.weight / total;
  return flocks;
}

/**
 * Which sub-flock each bird belongs to. The walk through the shares is a
 * low-discrepancy one, so the first thousand birds are split in the same
 * proportions as all of them (a slow GPU draws a prefix of the list).
 */
export function assign(count, shares) {
  const edges = [];
  let sum = 0;
  for (const share of shares) edges.push((sum += share));
  const owners = new Uint8Array(count);
  if (!shares.length) return owners;
  for (let i = 0; i < count; i++) {
    const u = ((i + 0.5) * GOLDEN) % 1 * sum;
    let k = 0;
    while (k < edges.length - 1 && u >= edges[k]) k++;
    owners[i] = k;
  }
  return owners;
}

/**
 * When each sub-flock arrives. Parts that play in the first bars are in the
 * sky when the song opens; the rest come in over the introduction, each one
 * ahead of its first note, and everyone is home shortly after it ends.
 * Returns [from, to] in bars for every part.
 */
export function arrivals(firsts, introEnd) {
  const order = firsts.map((first, k) => ({ k, first })).sort((a, b) => a.first - b.first || a.k - b.k);
  const windows = new Array(firsts.length);
  const late = order.filter(({ first }) => first >= 1);
  order.forEach(({ k, first }) => {
    if (first < 1) return (windows[k] = [-8, -4]);
    const nth = late.findIndex((entry) => entry.k === k);
    // No later than the first note, and no later than the end of the intro.
    const latest = Math.min(first, introEnd + 2);
    const to = Math.min(latest, Math.max(2.5, introEnd * (nth + 1) / late.length));
    const travel = Math.min(Math.max(2, introEnd * 0.5), 6, to);
    windows[k] = [to - travel, to];
  });
  return windows;
}
