// Use the recorded instrument first (a "lead" might be a vibraphone).
// The song's name for a synthesizer tells us which part it plays.
export function speciesOf({ kind, sample, name }) {
  if (kind === "hits") {
    if (/kick|tom|boom|bassDrum/i.test(name)) return "bells";
    if (/snare|clap|snap/i.test(name)) return "chimneys";
    return "polyps";
  }
  if (/pad/i.test(name)) return "plume";
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (/horn|trumpet|trombone|tuba|brass|timpani|stab|accent/.test(instrument)) return "chimneys";
  if (/strings?|violin|viola|cello|spiccato|guitar|harp$|pluck|koto/.test(instrument)) return "fan";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime/.test(instrument)) return "bells";
  if (/reese|wobble|wub|growl|acid|rumble|grit|basselectric|bassmid|midbass|^mid$|donk/.test(instrument)) return "polyps";
  if (/bass|sub|lowvoice/.test(instrument)) return "plates";
  if (/voice|choir|vocal|chant|drone|chord|organ|harmonium|saws|hum|siren|bowl/.test(instrument)) return "plume";
  return "fan";
}
