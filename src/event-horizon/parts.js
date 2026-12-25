// The recorder names kit pieces separately and can give a single sound
// several tracks (the noise and body of a snare, for example).
function identify({ name, kind, sample, notes }) {
  if (kind === "hits") {
    if (/kick|boom|thump/i.test(name)) return ["drums", "Kick"];
    if (/bassDrum/i.test(name)) return ["drums", "Bass drum"];
    if (/snare|rim|ghost|snap/i.test(name)) return ["drums", "Snare"];
    if (/clap/i.test(name)) return ["drums", "Claps"];
    if (/tom/i.test(name)) return ["drums", "Toms"];
    if (/hat|closed|open|shut/i.test(name)) return ["percussion", "Hi-hat"];
    if (/crash|cymbal|ride/i.test(name)) return ["percussion", "Cymbals"];
    if (/shaker/i.test(name)) return ["percussion", "Shaker"];
    return ["percussion", "Percussion"];
  }

  const instrument = sample ?? name;
  if (/contrabass/i.test(instrument)) return ["bass", "Double bass"];
  if (sample === "bass-electric") return ["bass", "Electric bass"];
  // Untagged bass synths often leap above the low register on a fill.
  const low = !sample && notes.filter(n => n.midi != null && n.midi < 51).length > notes.length / 2;
  if (low || /bass(?!oon)|sub|reese|wobble|growl|wub|808/i.test(name)) {
    return ["bass", sample === "piano" ? "Piano bass" : "Bass synth"];
  }
  if (/string|violin|cello/i.test(instrument)) return ["strings", "Strings"];
  if (/horn|trombone|trumpet|tuba/i.test(instrument)) return ["brass", "Brass"];
  if (/guitar/i.test(instrument)) return ["harmony", "Guitar"];
  if (/piano|rhodes|wurlitzer|organ|harmonium|harpsichord|keys/i.test(instrument)) {
    return ["keys", sample === "piano" ? "Piano" : "Keyboards"];
  }
  if (sample === "timpani") return ["drums", "Timpani"];
  if (sample) return ["lead", sample[0].toUpperCase() + sample.slice(1).replaceAll("-", " ")];
  if (/pad|drone/i.test(name)) return ["harmony", "Synth pad"];
  if (/chord|stab|arp/i.test(name)) return ["harmony", "Synth chords"];
  if (/voice|choir|vocal/i.test(name)) return ["harmony", "Voices"];
  return ["lead", "Lead synth"];
}

// Merge layers first, then families when needed. No track is discarded.
const families = {
  bass: "Bass", percussion: "Percussion", harmony: "Harmony", lead: "Melody",
  keys: "Keyboards", drums: "Drums",
};

/** One ship per part. The bass or most active pitched instrument leads. */
export function castParts(tracks, bars, sps, loop) {
  const groups = new Map();
  function add(role, label, notes) {
    if (!notes.length) return;
    if (!groups.has(label)) groups.set(label, { role, label, notes: [] });
    groups.get(label).notes.push(...notes);
  }
  for (const track of tracks) {
    if (tracks.length === 1 && track.sample === "piano") {
      add("bass", "Piano bass", track.notes.filter(n => n.midi < 56));
      add("keys", "Piano treble", track.notes.filter(n => n.midi >= 56));
    } else add(...identify(track), track.notes);
  }
  for (const [role, label] of Object.entries(families)) {
    if (groups.size <= 7) break;
    const same = [...groups.values()].filter(part => part.role === role);
    if (same.length < 2) continue;
    for (const part of same) groups.delete(part.label);
    add(role, label, same.flatMap(part => part.notes));
  }
  // All eight families present: the rhythm section shares the last ship.
  if (groups.size > 7) {
    for (const part of [...groups.values()]) {
      if (part.role !== "drums" && part.role !== "percussion") continue;
      groups.delete(part.label);
      add("drums", "Drums & percussion", part.notes);
    }
  }
  // Keep the recorder's order within a section even if generative parts
  // play a different number of notes on the next run.
  const parts = [...groups.values()];
  const hasBass = parts.some(part => part.role === "bass");
  const priority = ({ role }) => role === "bass" ? 0 : role === "drums" ? 2 : role === "percussion" ? 3 : 1;
  return parts
    .sort((a, b) => priority(a) - priority(b) || (hasBass ? 0 : b.notes.length - a.notes.length))
    .map(({ role, label, notes }) => ({ role, label, sample: envelopes(notes, bars, sps, loop) }));
}

// Precompute in sixteenths, eight samples per step, like the scene score.
// Sampling a ship then costs the same on a seek as on the next frame.
function envelopes(notes, bars, sps, loop) {
  const resolution = 8;
  const count = bars * 16 * resolution;
  const attack = new Float32Array(count);
  const level = new Float32Array(count);
  const lift = new Float32Array(count);
  const pitch = new Float32Array(count);
  let sum = 0, pitched = 0;
  for (const { start, length, velocity, midi, reverse } of notes) {
    const first = Math.min(count - 1, Math.round(start * resolution));
    const end = Math.min(count, Math.max(first + 1, Math.round((start + length) * resolution)));
    const v = Math.min(1, velocity);
    if (!reverse) attack[first] = Math.max(attack[first], v);
    if (midi != null) {
      sum += midi;
      pitched++;
    }
    for (let i = first; i < end; i++) {
      level[i] = Math.max(level[i], v);
      if (midi != null) {
        pitch[i] += midi * v;
        lift[i] += v; // temporarily the weight of the sounding chord
      }
    }
  }

  // Fast flashes, a longer release, then the hull's slower response. The
  // pitch follows a chord's centre relative to this instrument's register.
  const centre = sum / Math.max(1, pitched);
  const decay = seconds => Math.exp(-sps / resolution / seconds);
  const flash = decay(.09), tail = decay(.22), inertia = decay(.42), glide = decay(.16);
  let a = 0, l = 0, rise = 0, p = .5;
  for (let k = loop ? -count : 0; k < count; k++) {
    const i = k < 0 ? k + count : k;
    a = Math.max(attack[i], a * flash);
    l = Math.max(level[i], l * tail);
    rise += (l - rise) * (1 - inertia);
    const note = lift[i] ? pitch[i] / lift[i] : centre;
    p += (.5 + .5 * Math.tanh((note - centre) / 8) - p) * (1 - glide);
    if (k >= 0) {
      attack[i] = a;
      level[i] = l;
      lift[i] = rise;
      pitch[i] = p;
    }
  }
  return step => {
    const t = Math.max(0, step * resolution);
    const i = loop ? Math.floor(t) % count : Math.floor(t);
    const j = loop ? (i + 1) % count : i + 1;
    const f = t - Math.floor(t);
    const read = (line, rest = 0) => (line[i] ?? rest) * (1 - f) + (line[j] ?? rest) * f;
    return { attack: read(attack), level: read(level), lift: read(lift), pitch: read(pitch, .5) };
  };
}
