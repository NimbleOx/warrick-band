// Every recorded track is a brush with a subject of its own. The recorded
// instrument decides first (a "lead" may be a vibraphone), then the name the
// song gave it.
const median = (values) => values.slice().sort((a, b) => a - b)[values.length >> 1];
const pitched = (notes) => notes.filter((n) => n.midi != null);

export const FAMILIES = {
  sub: { brush: "broad pale wash", subject: "the far peaks" },
  bass: { brush: "darker wash", subject: "the near ridges" },
  strings: { brush: "needle fan", subject: "the pines" },
  plucked: { brush: "hair line", subject: "the willow" },
  mallets: { brush: "dab", subject: "birds and reeds" },
  winds: { brush: "one-stroke leaf", subject: "the bamboo" },
  brass: { brush: "dry bristle", subject: "the rock faces" },
  pads: { brush: "clear water", subject: "the mist" },
  keys: { brush: "fine line", subject: "the lake, pavilion and boat" },
  lead: { brush: "bone line", subject: "the outlines of the land" },
  kick: { brush: "heavy drop", subject: "the banks" },
  tom: { brush: "round blot", subject: "the stepping stones" },
  snare: { brush: "flicked spatter", subject: "moss on the crests" },
  perc: { brush: "dotting", subject: "lichen on the rocks" },
  hats: { brush: "fine dash", subject: "ripples on the lake" },
  cymbal: { brush: "ring", subject: "rings spreading on the lake" },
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
 * that share a family, so two string sections plant different pines.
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
    Object.assign(part, FAMILIES[part.family]);
  }
  return parts;
}

/**
 * Who lays which ground. Sub basses take the far ranges and mid basses the
 * near ridges; either covers for the other. Kicks build the banks, or the
 * whole land in a song without a bass.
 */
export function grounds(parts) {
  const has = (family) => parts.some((p) => p.family === family);
  const far = ["far0", "far1"], near = ["mid0", "mid1"], banks = ["bankL", "bankR", "isle"];
  const land = { sub: [], bass: [], kick: [] };
  if (has("sub")) land.sub.push(...far);
  if (has("bass")) land.bass.push(...near);
  if (!has("sub")) (has("bass") ? land.bass : land.kick).unshift(...far);
  if (!has("bass")) (has("sub") ? land.sub : land.kick).push(...near);
  if (has("kick")) land.kick.push(...banks);
  else (has("bass") ? land.bass : land.sub).push(...banks);
  return land;
}
