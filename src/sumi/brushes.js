// Every recorded track is a brush with a part of the picture to paint. The recorded
// instrument decides first (a "lead" may be a vibraphone), then the name the
// song gave it.
const median = (values) => values.slice().sort((a, b) => a - b)[values.length >> 1];
const pitched = (notes) => notes.filter((n) => n.midi != null);

export const FAMILIES = {
  sub: "the far mountains", bass: "the great peaks", strings: "the leaves and boughs of the great tree", plucked: "grasses and leaves",
  mallets: "cranes, flowers and lamplight", winds: "the clouds and the boat", brass: "the village and the lit rock", pads: "the sky",
  keys: "the lake", lead: "the ink drawing", kick: "our own bank", tom: "the near rocks", snare: "the woods across the water",
  perc: "the small trees on the crags", hats: "light on the water", cymbal: "the sun and the gold",
};

export function familyOf({ kind, sample, name = "", notes = [] }) {
  if (kind === "hits") {
    if (/riser|whoosh|swell|sweep|breath|wind|fx$/i.test(name)) return "pads";
    if (/kick|bassDrum|boom|thump|surdo|cajonBass/i.test(name)) return "kick";
    if (/tom|taiko|timpani|frameDrum|tumba|timbal/i.test(name)) return "tom";
    if (/snare|clap|snap|slap|caixa|chick/i.test(name)) return "snare";
    if (/crash|cymbal|ride|gong|open|splash|china/i.test(name)) return "cymbal";
    if (/hat|shaker|closed|shut|pedal|tamb|cabasa|maraca|triangle/i.test(name)) return "hats";
    return "perc";
  }
  if (sample === "timpani") return "tom";
  if (/pad/i.test(name)) return "pads";
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (/contrabass|basselectric|reese|wobble|wub|growl|acid|rumble|grit|bassmid|midbass|basstone|donk/.test(instrument)) return "bass";
  if (/bass(?!oon)|sub|lowvoice|808/.test(instrument)) return /sub|low|808/.test(instrument) ? "sub" : "bass";
  if (/horn|trumpet|trombone|tuba|brass|stab|accent/.test(instrument)) return "brass";
  if (/strings?|violin|viola|cello|spiccato|pizz/.test(instrument)) return "strings";
  if (/guitar|harp$|harpsichord|pluck|koto|banjo|mandolin|sitar|oud|skank|chop/.test(instrument)) return "plucked";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|accordion|melodica|sho$/.test(instrument)) return "winds";
  if (/vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|box|bowl/.test(instrument)) return "mallets";
  if (/voice|choir|vocal|chant|drone|organ|harmonium|saws|hum|siren|atmos/.test(instrument)) return "pads";
  if (/piano|rhodes|wurlitzer|keys|clav|chord/.test(instrument)) return "keys";
  // An untagged synthesizer that lives below the staff is a bass, whatever
  // the song called it.
  const midis = pitched(notes).map((n) => n.midi);
  if (!sample && midis.length && median(midis) < 50) return "bass";
  return "lead";
}

/**
 * One part per track, in the recorder's order. `variant` counts the parts
 * that share a family.
 * A song with nothing low enough to lay the ground lends it the bottom of
 * its lowest instrument; a lone instrument is split into three registers.
 */
export function cast(tracks) {
  let parts = [];
  tracks.forEach((track, index) => {
    if (track.notes?.length) parts.push({ track: index, name: track.name, family: familyOf(track), notes: track.notes });
  });
  const tuned = parts.filter((p) => !["kick", "tom", "snare", "perc", "hats", "cymbal"].includes(p.family) && pitched(p.notes).length);
  if (tuned.length === 1 && parts.length === 1) {
    const [solo] = tuned;
    const midis = pitched(solo.notes).map((n) => n.midi).sort((a, b) => a - b);
    const low = midis[Math.floor(midis.length * 0.3)], high = midis[Math.floor(midis.length * 0.72)];
    const upper = solo.family === "strings" ? "mallets" : "strings";
    parts = [
      { ...solo, family: "bass", register: "low", notes: solo.notes.filter((n) => n.midi != null && n.midi < low) },
      { ...solo, family: solo.family === "bass" ? "keys" : solo.family, register: "middle",
        notes: solo.notes.filter((n) => n.midi == null || (n.midi >= low && n.midi < high)) },
      { ...solo, family: upper, register: "high", notes: solo.notes.filter((n) => n.midi != null && n.midi >= high) },
    ].filter((p) => p.notes.length);
  } else if (!parts.some((p) => ["sub", "bass", "kick"].includes(p.family)) && tuned.length) {
    const depth = (p) => median(pitched(p.notes).map((n) => n.midi));
    const lowest = tuned.reduce((a, b) => (depth(b) < depth(a) ? b : a));
    const split = depth(lowest);
    const under = lowest.notes.filter((n) => n.midi != null && n.midi < split);
    if (under.length) {
      const taken = new Set(under);
      lowest.notes = lowest.notes.filter((n) => !taken.has(n));
      lowest.register = "upper";
      parts.splice(parts.indexOf(lowest), 0, { ...lowest, family: "bass", register: "low", notes: under });
      if (!lowest.notes.length) parts.splice(parts.indexOf(lowest), 1);
    }
  }
  const seen = {};
  for (const part of parts) {
    part.variant = seen[part.family] = (seen[part.family] ?? -1) + 1;
    part.subject = FAMILIES[part.family];
  }
  return parts;
}
