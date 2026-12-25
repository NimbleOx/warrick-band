// Give every recorded track a place on the vehicle or in its wake.
//
//   sub    the engines: plume length, brightness and the camera shake
//   mid    shock diamonds and turbulence in the plume
//   kick   a pulse that leaves the nozzles and runs down the exhaust
//   snare  thruster puffs, and ice shed from the tanks
//   hat    white strobes (and the gantry lights before liftoff)
//   skin   amber beacons for toms, congas, bongos and timpani
//   wash   the vapour collar for cymbals, risers and sweeps
//   band   a ring of lights on the stack, with pitch as a cursor in the ring
//   trail  a telemetry trail in the wake, with pitch as its offset
//   sky    plume-lit cloud, then airglow and stars, for pads and voices
//
// The recorded instrument comes first (a "lead" might be a vibraphone). The
// song's own name for a synthesizer says which part it plays.
export const CAPACITY = { sub: 5, mid: 4, kick: 5, snare: 8, hat: 16, skin: 8, wash: 3, band: 10, trail: 8, sky: 4 };

const squash = (text) => (text ?? "").toLowerCase().replace(/[-_ ]/g, "");

function median(notes) {
  const midis = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  return midis.length ? midis[midis.length >> 1] : null;
}

function title(text) {
  const words = text.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
}

// [family, style]. The style picks a colour and, for trails, a ribbon.
export function familyOf({ kind, name, sample, notes = [] }) {
  if (kind === "hits") {
    if (/kick|bassDrum|boom|cajonBass|thump|808|surdo/i.test(name)) return ["kick", "kick"];
    if (/snare|clap|snap|rim|ghost/i.test(name)) return ["snare", /clap|snap/i.test(name) ? "clap" : "snare"];
    if (/tom|conga|bongo|timbal|cajon|djembe|tabla|taiko|quinto/i.test(name)) return ["skin", "skin"];
    if (/crash|cymbal|gong|riser|sweep|swell|whoosh|lifter|impact|noise/i.test(name)) return ["wash", "wash"];
    return ["hat", /shaker|tambourine|triangle|cabasa|maraca/i.test(name) ? "shaker" : "hat"];
  }
  const voice = squash(sample);
  const part = squash(name);
  const instrument = voice || part;
  const pitch = median(notes);
  if (voice === "timpani") return ["skin", "timpani"];
  if (/reese|wobble|wub|growl|acid|grit|donk|rumble|midbass|bassmid/.test(part)) return ["mid", "mid"];
  if (/contrabass|basselectric|tuba/.test(voice) || /bass(?!oon)|sub|808/.test(part) || (!voice && pitch != null && pitch < 45)) {
    return [/sub|808/.test(part) || voice || (pitch ?? 0) < 44 ? "sub" : "mid", "bass"];
  }
  if (/pad|drone|choir|voice|vocal|chant|hum|atmos|texture|bowl|halo/.test(part)) return ["sky", /voice|choir|vocal|chant|hum/.test(part) ? "voice" : "pad"];
  if (/organ|harmonium|accordion/.test(instrument)) return ["sky", "organ"];
  if (/piano|rhodes|wurlitzer|harpsichord|clav|keys/.test(instrument)) return ["band", "keys"];
  if (/guitar|harp$|koto|banjo|mandolin|pizz|spiccato|pluck/.test(instrument)) return ["band", "pluck"];
  if (/marimba|vibraphone|kalimba|glockenspiel|xylophone|celesta|bell|chime|musicbox|steel/.test(instrument)) return ["band", "mallet"];
  if (!voice && /arp|chord|stab|gate|accent|comp|seq|blip/.test(part)) return ["band", "synth"];
  if (/violin|viola|cello|string/.test(instrument)) return ["trail", "strings"];
  if (/horn|trombone|trumpet|brass|cornet|flugel/.test(instrument)) return ["trail", "brass"];
  if (/flute|oboe|clarinet|sax|bassoon|recorder|whistle|harmonica|piccolo/.test(instrument)) return ["trail", "wind"];
  return ["trail", "synth"];
}

// Hues in turns. Families that share a fixture type stay apart in colour.
const HUES = {
  keys: [0.11, 0.13, 0.09], pluck: [0.065, 0.17, 0.04], mallet: [0.47, 0.52, 0.42], synth: [0.83, 0.76, 0.9],
  strings: [0.56, 0.6, 0.52], brass: [0.1, 0.075, 0.13], wind: [0.36, 0.3, 0.41],
  pad: [0.74, 0.5, 0.92, 0.62], voice: [0.86, 0.6, 0.72, 0.5], organ: [0.02, 0.7, 0.9, 0.55],
  hat: [0.58], shaker: [0.52], skin: [0.085], timpani: [0.06], snare: [0.6], clap: [0.55], kick: [0.07], wash: [0.6],
  bass: [0.07], mid: [0.5],
};

function hsl(h, s, l) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/**
 * One element per track, in recorder order: { family, style, slot, shared,
 * label, color }. A solo piano is split into registers first, so the left
 * hand still drives the engines. `split` gives the note range of each element.
 */
export function castTracks(tracks) {
  let parts = tracks.map((track, index) => ({ track: index, source: track, range: null }));
  if (tracks.length === 1 && /piano/.test(squash(tracks[0].sample ?? tracks[0].name))) {
    const [solo] = tracks;
    const register = (label, family, style, low, high) => ({
      track: 0, family, style, label, range: [low, high],
      source: { ...solo, notes: solo.notes.filter((n) => n.midi >= low && n.midi < high) },
    });
    parts = [
      register("Piano, left hand", "sub", "bass", 0, 52),
      register("Piano, middle register", "band", "keys", 52, 69),
      register("Piano, right hand", "trail", "strings", 69, 128),
    ].filter((part) => part.source.notes.length);
  }
  for (const part of parts) {
    if (!part.family) [part.family, part.style] = familyOf(part.source);
    part.label ??= title(part.source.sample && !/^(drums|.*percussion.*)$/.test(part.source.sample) ? part.source.sample : part.source.name);
    part.pitch = median(part.source.notes) ?? 0;
  }
  // The engines need something to follow: without a sub, the lowest
  // mid-range bass takes them.
  if (!parts.some((part) => part.family === "sub")) {
    const lowest = parts.filter((part) => part.family === "mid").sort((a, b) => a.pitch - b.pitch)[0];
    if (lowest) lowest.family = "sub";
  }
  // Low instruments sit low on the stack, and the trails fan out in
  // order of register. Past a family's capacity, the newest shares a place.
  for (const family of Object.keys(CAPACITY)) {
    const members = parts.filter((part) => part.family === family);
    const pitched = family === "band" || family === "trail" || family === "sky";
    const order = pitched ? members.slice().sort((a, b) => a.pitch - b.pitch) : members;
    const used = {};
    order.forEach((part, i) => {
      part.slot = i % CAPACITY[family];
      part.shared = i >= CAPACITY[family];
      part.count = Math.min(order.length, CAPACITY[family]);
      const hues = HUES[part.style] ?? [0.6];
      const turn = used[part.style] = (used[part.style] ?? -1) + 1;
      const hue = hues[turn % hues.length] + 0.035 * Math.floor(turn / hues.length);
      const pale = family === "hat" || family === "snare" || family === "wash";
      part.color = hsl(hue % 1, pale ? 0.35 : family === "sky" ? 0.7 : 0.9, pale ? 0.8 : 0.6);
    });
  }
  return parts;
}
