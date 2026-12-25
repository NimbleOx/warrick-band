// Every recorded track becomes one element of the storm or of the ship.
// The recorded instrument decides first (a "lead" may be a vibraphone), then
// the song's own name for the part.
//
//   fork     snares, claps, rims      lightning that strikes on the note
//   deep     kicks, toms, timpani     flashes buried in cloud, with a shock ring
//   fire     hi-hats                  St Elmo's fire on the masts and fin tips
//   gust     cymbals, shakers         gusts of lit rain across the frame
//   hail     other small percussion   hailstones glancing past the hull
//   roll     sub and plain basses     slow light and a swell in the cloud deck
//   churn    mid basses               the nearest cloud wall boils and glows
//   lamps    keyboards                running lights along the hull, by pitch
//   signals  mallets and bells        lanterns on the signal hoists, by pitch
//   sails    plucked strings          ribs of the fin sails, by pitch
//   beam     brass and stabs          searchlights that tilt with pitch
//   kite     winds and lead lines     a lit kite on a tether, flying the tune
//   aurora   voices, bowed strings    aurora ribbons high in the storm
//   curtain  pads and drones          hanging curtains of lit rain
export const SLOTS = {
  fork: 3, deep: 4, fire: 3, gust: 2, hail: 4, roll: 2, churn: 2,
  lamps: 3, signals: 3, sails: 4, beam: 3, kite: 3, aurora: 3, curtain: 3,
};

const title = (text) => {
  const words = text.replace(/[-_]/g, " ").replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
};

export function kindOf({ kind, sample, name, notes = [] }) {
  if (kind === "hits") {
    if (/kick|boom|thump|bassDrum|tom|surdo|taiko|floor|timp/i.test(name)) return "deep";
    if (/snare|rim|ghost|snap|clap|backbeat/i.test(name)) return "fork";
    if (/hat|closed|open|shut|tick/i.test(name)) return "fire";
    if (/crash|cymbal|ride|splash|china|shaker|maraca|cabasa|tamb|brush|noise|sweep|swish/i.test(name)) return "gust";
    return "hail";
  }
  const instrument = (sample || name).toLowerCase().replace(/[-_ ]/g, "");
  if (/timpani/.test(instrument)) return "deep";
  if (/pad|drone|atmos|wash|swell/i.test(name)) return "curtain";
  if (/reese|wobble|wub|growl|acid|rumble|grit|basselectric|bassmid|midbass|^mid$|donk|slap/.test(instrument)) return "churn";
  if (/contrabass(?!pizz)|bass(?!oon)|sub|808|lowvoice/.test(instrument)) return "roll";
  if (/horn|trumpet|trombone|tuba|brass|stab|accent/.test(instrument)) return "beam";
  if (/pizz|spicc|stacc|guitar|harp(?!si)|pluck|koto|banjo|mandolin|sitar|ukulele|oud|(?<!f)lute|(?<!h)arp/.test(instrument)) return "sails";
  if (/strings?|violin|viola|cello|voice|choir|vocal|chant|hum|siren|bowl|organ|harmonium|saws/.test(instrument)) return "aurora";
  if (/vibraphone|marimba|glockenspiel|xylophone|kalimba|bell|chime|celesta|musicbox|steel|mallet|tine/.test(instrument)) return "signals";
  if (/piano|rhodes|wurlitzer|harpsichord|clav|keys|chord/.test(instrument)) return "lamps";
  if (/flute|oboe|bassoon|clarinet|sax|recorder|harmonica|whistle|lead|melody|solo|theremin|ocarina|pipe|accordion|melodica/.test(instrument)) return "kite";
  // An untagged synth: a low line is a bass, chords are keys, a line is a lead.
  const pitched = notes.filter((n) => n.midi != null);
  if (pitched.length && pitched.filter((n) => n.midi < 51).length > pitched.length / 2) return "roll";
  const stacked = pitched.filter((n, i) => i && Math.abs(n.start - pitched[i - 1].start) < 0.1).length;
  return stacked > pitched.length / 4 ? "lamps" : "kite";
}

// The recorder can give one drum several tracks (the body under a recorded
// kick, the noise of a snare): they are one instrument here.
function drumOf(name) {
  if (/kick|boom|thump|bassDrum/i.test(name)) return "Kick";
  if (/snare|ghost|backbeat/i.test(name)) return "Snare";
  if (/clap|snap/i.test(name)) return "Claps";
  if (/open/i.test(name)) return "Open hi-hat";
  if (/hat|closed|shut|tick/i.test(name)) return "Hi-hat";
  return title(name);
}

/**
 * [{ kind, slot, label, drum, notes }] in recorder order. Tracks of one kind
 * take separate slots (their own mast, hoist, ribbon…) until the ship runs
 * out, then share the last one. No track is left out.
 */
export function castStorm(tracks) {
  const parts = [];
  const taken = {};
  function add(kind, label, track, notes = track.notes) {
    if (!notes.length) return;
    const same = parts.find((part) => part.label === label && part.kind === kind);
    if (same) {
      same.notes = same.notes.concat(notes).sort((a, b) => a.start - b.start);
      return;
    }
    taken[kind] ??= 0;
    const slot = Math.min(taken[kind]++, SLOTS[kind] - 1);
    parts.push({ kind, slot, label, drum: track.kind === "hits", notes });
  }
  for (const track of tracks) {
    if (tracks.length === 1 && track.sample === "piano") {
      // Each hand of a solo piano gets its own row of lights.
      add("lamps", "Piano treble", track, track.notes.filter((n) => n.midi >= 56));
      add("lamps", "Piano bass", track, track.notes.filter((n) => n.midi < 56));
    } else if (track.kind === "hits") add(kindOf(track), drumOf(track.name), track);
    else add(kindOf(track), title(track.sample ?? track.name), track);
  }
  return parts;
}
