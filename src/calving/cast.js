// Which part of the picture each recorded track plays. Percussion works on
// the ice, bass is weight inside it, and every other instrument gets a
// ribbon of aurora in the colour of its family.

/** fracture | glitter | thud | bass | ribbon */
export function roleOf({ kind, name, sample, notes = [] }) {
  if (kind === "hits") {
    if (/kick|tom|boom|bassDrum|thump|surdo|floor|taiko/i.test(name)) return "thud";
    if (/snare|clap|snap|rim|ghost/i.test(name)) return "fracture";
    return "glitter";
  }
  const instrument = (sample ?? name).toLowerCase();
  if (instrument === "timpani") return "thud";
  if (/contrabass|bass-electric|tuba/.test(instrument)) return "bass";
  if (/kick|boom/i.test(name)) return "thud";
  // An unsampled synth that lives below the staff is a bass whatever it's called.
  const pitched = notes.filter((n) => n.midi != null);
  const low = !sample && pitched.length > 0 && pitched.filter((n) => n.midi < 51).length > pitched.length / 2;
  if (low || (!sample && /bass(?!oon)|sub|reese|wobble|growl|wub|808|donk/i.test(name))) return "bass";
  return "ribbon";
}

// Colours are linear light. `foot` is the bright lower border of a curtain
// and `crown` what it fades to overhead.
export const FAMILIES = {
  lead: { label: "Synth leads", foot: [0.12, 1, 0.4], crown: [0.75, 0.12, 0.7] },
  strings: { label: "Strings", foot: [0.5, 0.22, 1], crown: [0.12, 0.3, 0.95] },
  brass: { label: "Brass", foot: [1, 0.14, 0.16], crown: [0.85, 0.1, 0.55] },
  winds: { label: "Winds", foot: [0.74, 1, 0.9], crown: [0.2, 0.6, 0.9] },
  keys: { label: "Keyboards", foot: [0.05, 0.8, 1], crown: [0.1, 0.25, 0.9] },
  mallets: { label: "Mallets and bells", foot: [1, 0.25, 0.72], crown: [0.45, 0.15, 0.9] },
  plucked: { label: "Guitars and harp", foot: [0.72, 1, 0.1], crown: [0.1, 0.8, 0.45] },
  voices: { label: "Pads and voices", foot: [0.06, 0.9, 0.72], crown: [0.1, 0.35, 0.85] },
};

export function familyOf({ sample, name }) {
  const instrument = (sample ?? name).toLowerCase().replace(/[-_ ]/g, "");
  if (/string|violin|viola|cello|spiccato|pizz/.test(instrument)) return "strings";
  if (/horn|trumpet|trombone|tuba|brass|stab/.test(instrument)) return "brass";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle/.test(instrument)) return "winds";
  if (/marimba|vibraphone|glockenspiel|xylophone|kalimba|bell|chime|celesta/.test(instrument)) return "mallets";
  if (/guitar|harp$|harpsichord|pluck|koto|banjo|arp/.test(instrument)) return "plucked";
  if (/piano|rhodes|wurlitzer|organ|harmonium|keys|chord/.test(instrument)) return "keys";
  if (/pad|voice|choir|vocal|chant|drone|saws|hum|bowl|swell|atmos/.test(instrument)) return "voices";
  return "lead";
}

const register = (notes) => {
  const pitches = notes.map((n) => n.midi).filter((m) => m != null).sort((a, b) => a - b);
  return pitches.length ? pitches[pitches.length >> 1] : 60;
};

export const LIMITS = { ribbons: 12, thuds: 6, basses: 3 };

/**
 * Give every track a place. Tracks beyond a limit share the last element of
 * their kind, so nothing recorded goes unseen.
 */
export function cast(tracks) {
  // A solo piano is three registers: the left hand is the weight in the ice.
  if (tracks.length === 1 && tracks[0].sample === "piano") {
    const [solo] = tracks;
    const hand = (label, role, keep) => ({ ...solo, name: label, role, notes: solo.notes.filter(keep), track: 0 });
    tracks = [
      hand("Piano bass", "bass", (n) => n.midi < 50),
      hand("Piano", "ribbon", (n) => n.midi >= 50 && n.midi < 67),
      hand("Piano treble", "ribbon", (n) => n.midi >= 67),
    ].filter((part) => part.notes.length);
  } else {
    tracks = tracks.map((t, track) => ({ ...t, track, role: roleOf(t) })).filter((t) => t.notes.length);
  }
  const of = (role) => tracks.filter((t) => t.role === role);

  // Low instruments hang near the horizon and high ones overhead. Neighbours
  // flow in opposite directions.
  const ribbons = of("ribbon")
    .map((t) => ({ ...t, family: familyOf(t), register: register(t.notes) }))
    .sort((a, b) => a.register - b.register || a.track - b.track);
  const seen = {};
  const lanes = Math.min(ribbons.length, LIMITS.ribbons);
  ribbons.forEach((r, i) => {
    r.slot = Math.min(i, LIMITS.ribbons - 1);
    r.lane = lanes > 1 ? r.slot / (lanes - 1) : 0.5;
    r.flow = r.slot % 2 ? -1 : 1;
    // A second ribbon of a family leans towards its crown colour.
    r.shade = seen[r.family] = (seen[r.family] ?? -1) + 1;
  });

  // Each percussion track keeps to its own stretch of the wall, measured
  // from the middle of the picture: -1 is the left edge and 1 the right.
  const spread = (list, limit = Infinity) => list.map((t, i) => {
    const n = Math.min(list.length, limit);
    const slot = Math.min(i, limit - 1);
    return { ...t, slot, across: ((slot + 0.5) / n * 2 - 1) * 0.84 };
  });
  return {
    ribbons,
    fractures: spread(of("fracture")),
    glitters: spread(of("glitter")),
    thuds: spread(of("thud"), LIMITS.thuds),
    basses: of("bass").map((t, i) => ({ ...t, slot: Math.min(i, LIMITS.basses - 1) })),
  };
}
