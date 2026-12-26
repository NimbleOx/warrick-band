// Which paper a part flies. The recorded instrument decides first (a "lead"
// might be a vibraphone); a synthesizer goes by the name the song gave it.
// `shape` picks the silhouette drawn in lanterns.js.
export const FAMILIES = {
  bass: { color: [1, 0.19, 0.1], shape: 2, size: 1.4, paper: "broad red drums" },
  keys: { color: [1, 0.76, 0.47], shape: 0, size: 1.25, paper: "tall cream sky lanterns" },
  plucked: { color: [1, 0.42, 0.1], shape: 8, size: 1.15, paper: "amber bells" },
  bowed: { color: [1, 0.3, 0.36], shape: 1, size: 1.2, paper: "rose globes" },
  brass: { color: [1, 0.64, 0.15], shape: 3, size: 1.25, paper: "saffron hexagons" },
  winds: { color: [0.4, 0.92, 0.58], shape: 6, size: 1.25, paper: "slim jade tubes" },
  mallets: { color: [0.32, 0.76, 0.95], shape: 5, size: 1.1, paper: "turquoise diamonds" },
  voices: { color: [0.6, 0.44, 1], shape: 4, size: 1.35, paper: "violet bulbs" },
  lead: { color: [1, 0.34, 0.64], shape: 7, size: 1.1, paper: "magenta cubes" },
};

export function familyOf({ kind, sample, name }) {
  if (kind === "hits") {
    if (/kick|tom|boom|bassDrum|surdo|taiko|stomp/i.test(name)) return "shell";
    if (/snare|clap|snap|rim/i.test(name)) return "crackle";
    if (/crash|gong|china|splash|cymbal/i.test(name)) return "willow";
    return "sparkler";
  }
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  const role = `${name}`.toLowerCase();
  if (/pad|choir|drone/.test(role) && !sample) return "voices";
  if (/horn|trumpet|trombone|tuba|brass|sax|stab/.test(instrument)) return "brass";
  if (/violin|viola|cello|strings?|spiccato|fiddle|erhu|contrabass/.test(instrument)) return "bowed";
  if (/flute|oboe|bassoon|clarinet|recorder|harmonica|whistle|piccolo|pipe|ocarina|accordion|melodica/.test(instrument)) return "winds";
  if (/bass|sub|reese|wobble|wub|growl|acid|808|rumble|lowvoice|donk/.test(instrument)) return "bass";
  if (/guitar|harp|pluck|koto|banjo|mandolin|sitar|ukulele|oud|lute|shamisen|cavaquinho/.test(instrument)) return "plucked";
  if (/vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|musicbox|steel|timpani|bowl/.test(instrument)) return "mallets";
  if (/piano|rhodes|wurlitzer|keys|clav|harpsichord|organ|harmonium/.test(instrument)) return "keys";
  if (/voice|choir|vocal|chant|drone|pad|hum|siren|chord|saws|wash|air/.test(instrument)) return "voices";
  return "lead";
}

function hsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function rgb([h, s, l]) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

// The n-th part of a family leans a little to one side of the family's hue
// and a little paler, so two guitars can still be told apart.
export function paperOf(family, n) {
  const base = FAMILIES[family];
  const [h, s, l] = hsl(base.color);
  const turn = [0, -0.032, 0.012, -0.058, 0.02][n % 5];
  const pale = [0, 0.1, 0.05, 0.16, 0.02][n % 5];
  return { ...base, color: rgb([(h + turn + 1) % 1, s, Math.min(0.86, l + pale)]) };
}

// Shell colours, one after another, so a run of kicks never repeats a colour.
export const SHELLS = [
  [1, 0.62, 0.22], [1, 0.24, 0.3], [0.42, 1, 0.62], [0.5, 0.62, 1], [1, 0.86, 0.5], [0.9, 0.4, 1],
];
