// Read the silent recording (tracks/record.js) in sixteenth notes. Every value
// is a function of the position alone, so a seek lands on the same picture as
// playing up to it: a hammer already knows how long it has to fall.
import { familyOf, isDrum } from "./cast.js";

const unit = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => (x = unit(x)) * x * (3 - 2 * x);

// One line per track. Notes struck together count as one blow, led by the
// top note of the chord.
function line(track) {
  const family = familyOf(track);
  const drum = isDrum(family);
  const events = [];
  let latest = 0;
  for (const { start, length, velocity, midi, reverse = false } of track.notes) {
    if (!events.length || start - events.at(-1).start > 0.15 || reverse !== events.at(-1).reverse) {
      events.push({ start, end: start, velocity: 0, midi: null, reverse });
    }
    const e = events.at(-1);
    e.velocity = Math.max(e.velocity, unit(velocity));
    // Kit hits are recorded without a length. A reversed cymbal swells from
    // here into the next bar.
    const duration = reverse && !length ? 16 - (Math.round(start) % 16) : length ?? 0;
    e.end = Math.max(e.end, start + duration);
    e.latest = latest = Math.max(latest, e.end);
    if (!drum && midi != null) e.midi = Math.max(e.midi ?? midi, midi);
  }
  // Pitch within this instrument's own register, from -1 to 1.
  const pitches = events.map((e) => e.midi).filter((m) => m != null).sort((a, b) => a - b);
  const at = (fraction) => pitches[Math.floor(fraction * pitches.length)] ?? 0;
  const centre = (at(0.05) + at(0.95)) / 2;
  const span = Math.max(4, at(0.95) - centre);
  // Time spent sounding before each blow, for wheels that turn as they play.
  let worked = 0;
  for (const e of events) {
    e.pitch = Math.max(-1, Math.min(1, ((e.midi ?? centre) - centre) / span));
    e.worked = worked;
    worked += e.velocity * Math.max(1, e.end - e.start);
  }
  return { events, drum, family, worked };
}

// Index just past the last blow at or before this position.
function after(events, step) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].start <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Arrive at the next pitch on the note. Across a long rest, settle to the
// middle before the next phrase calls the carriage back.
function contour(prev, next, step, sps) {
  if (!prev || !next || (next.start - prev.end) * sps > 2) {
    const leaving = prev ? prev.pitch * smooth(1 - (step - prev.end) * sps) : 0;
    const arriving = next ? next.pitch * smooth(1 - (next.start - step) * sps) : 0;
    return leaving + arriving;
  }
  const glide = Math.min(next.start - prev.start, 1 / sps);
  return prev.pitch + (next.pitch - prev.pitch) * smooth(1 - (next.start - step) / glide);
}

const FAR = 1e4; // seconds: "not for a long while"

export function createScore(song, tracks, bars = song.info.length ?? 64) {
  const loop = !song.info.length;
  const period = bars * 16;
  tracks ??= [];
  const lines = tracks.map(line);

  // Every blow in the song, in order: the casting grows with the work done.
  const blows = lines.flatMap(({ events }) => events.filter((e) => !e.reverse && e.start < period).map((e) => e.start))
    .sort((a, b) => a - b);

  if (loop) {
    // Carry the last releases and the lead-in to the first blow over the seam.
    for (const part of lines) {
      const { events, worked } = part;
      if (!events.length) continue;
      const head = { ...events[0], start: events[0].start + period, end: events[0].end + period,
        latest: events[0].latest + period, worked: events[0].worked + worked };
      const tail = events.filter((e) => e.end >= period - 32 || e === events.at(-1));
      events.unshift(...tail.map((e) => ({ ...e, start: e.start - period, end: e.end - period,
        latest: e.latest - period, worked: e.worked - worked })));
      events.push(head);
    }
  }

  // Share of the song's blows struck by this step, from 0 to 1.
  const starts = blows.map((start) => ({ start }));
  function work(step) {
    if (loop) step -= Math.floor(step / period) * period;
    return starts.length ? after(starts, step) / starts.length : 0;
  }

  function sample(step, sps = 15 / song.info.bpm) {
    let lap = 0;
    if (loop) {
      lap = Math.floor(step / period);
      step -= lap * period;
    }
    let sub = 0, churn = 0, beat = 0, power = 0, thud = FAR, strike = FAR;
    const parts = lines.map(({ events, drum, family, worked }) => {
      const index = after(events, step);
      let level = 0, attack = 0;
      // The running latest end keeps a held note under the newer ones.
      for (let j = index - 1; j >= 0 && (step - events[j].latest) * sps < 1.5; j--) {
        const e = events[j];
        if (e.reverse) {
          const swell = smooth((step - e.start) / (e.end - e.start));
          level = Math.max(level, e.velocity * swell * Math.exp(-Math.max(0, step - e.end) * sps / 0.22));
          continue;
        }
        const edge = Math.exp(-(step - e.start) * sps / 0.105);
        const hold = Math.exp(-Math.max(0, step - e.end) * sps / 0.22);
        attack = Math.max(attack, e.velocity * edge);
        level = Math.max(level, e.velocity * (drum ? edge : 0.6 * hold + 0.4 * edge));
      }
      // The last two blows and the next, skipping swells nobody strikes.
      let last = index - 1;
      while (last >= 0 && events[last].reverse) last--;
      let prior = last - 1;
      while (prior >= 0 && events[prior].reverse) prior--;
      let coming = index;
      while (coming < events.length && events[coming].reverse) coming++;
      const a = events[last], b = events[prior], c = events[coming];
      const sounding = a ? Math.min(step, a.end) - a.start : 0;
      const part = {
        level, attack,
        pitch: contour(events[index - 1], events[index], step, sps),
        since: a ? (step - a.start) * sps : FAR,
        prior: b ? (step - b.start) * sps : FAR,
        until: c ? (c.start - step) * sps : FAR,
        velocity: a?.velocity ?? 0,
        force: c?.velocity ?? 0,
        tone: a?.pitch ?? 0,
        earlier: b?.pitch ?? 0,
        // Blows so far, continuing through every lap of a loop.
        count: Math.max(0, last + 1) + lap * Math.max(1, events.length),
        spin: a ? (a.worked + a.velocity * Math.max(0, sounding) + lap * worked) * sps : lap * worked * sps,
      };
      if (family === "fall") sub = Math.max(sub, level);
      if (family === "wheel") churn = Math.max(churn, level);
      if (family === "hammer") {
        thud = Math.min(thud, part.since);
        sub = Math.max(sub, 0.55 * part.velocity * Math.exp(-part.since / 0.25));
      }
      if (family === "anvil") strike = Math.min(strike, part.since);
      if (drum) beat = Math.max(beat, attack);
      power += level * level;
      return part;
    });
    return { parts, sub, churn, beat, thud, strike, energy: Math.tanh(Math.sqrt(power)), work: work(step) };
  }
  sample.work = work;
  return sample;
}
