// The film is cut in bars: which shot, how far through it, and where the day
// has got to are all functions of position, so a seek lands on the right
// frame. No graphics in here.

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export function smoothstep(x, lo, hi) {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}

const BIG = /drop|chorus|peak|storm|final|climax|hook|boss|clash|drive|victory|theme|heat|speed/i;
const RISING = /build|pre|rise|ignition|muster|hints|thaw/i;
const QUIET = /intro|outro|break|bridge|coda|prologue|ebb|alone|lament|silt|title|lamp|drums/i;

// Shots a section of each mood cycles through, every one of them holding the
// whole floor (see camera.js). "zenith" reads the figure straight down,
// "lean" from over the roof's edge, "gallery" goes round under the capitals
// and "across" looks over the sand to whichever monolith is busiest.
const CYCLES = {
  big: ["zenith", "across", "lean", "gallery"],
  rising: ["across", "lean", "gallery"],
  quiet: ["gallery", "zenith", "across"],
};

function moodOf(type, weight, median) {
  if (BIG.test(type)) return "big";
  if (RISING.test(type)) return "rising";
  if (QUIET.test(type)) return "quiet";
  return weight > median * 1.1 ? "big" : weight < median * 0.6 ? "quiet" : "rising";
}

/**
 * Plan a song of `bars` bars. `weight` is score.density(): what is played
 * in each bar. Returns { shots, climax, outro, at }:
 *
 *   shots   [{ start, end, kind, mood, from, to, turn }] in bars, covering the
 *           song (from and to are the section the shot belongs to)
 *   climax  the bar of the last big entrance (the roof opens there)
 *   outro   the bar the stones start to sink
 *   at(step) → { shot, index, u, bar, ...light }
 *
 * and the light: `day` 0 to 1 raises the sun, `slots` 0 to 1 slides the roof
 * stones apart one by one, `open` 0 to 1 draws the whole roof back, `lock`
 * holds the grand figure, `stir` is the pull of a build and `blur` lets the
 * sand go.
 */
export function plan(info, bars, weight) {
  const loop = !info.length;
  const given = (info.sections ?? []).filter(({ start }) => start < bars).sort((a, b) => a.start - b.start);
  const sections = given.length && given[0].start <= 0 ? given
    : [{ type: "intro", start: 0 }, ...given.filter(({ start }) => start >= 4)];
  if (sections.length < 3) {
    // An unmarked song: eight-bar phrases, the middle ones the loudest.
    const phrase = bars >= 32 ? 8 : Math.max(2, Math.round(bars / 6));
    for (let start = phrase; start < bars - phrase / 2; start += phrase) {
      if (sections.some((s) => Math.abs(s.start - start) < phrase / 2)) continue;
      const p = start / bars;
      sections.push({ type: p > 0.86 ? "outro" : p > 0.6 && p < 0.8 ? "peak" : p > 0.45 && p <= 0.6 ? "build" : "groove", start });
    }
    sections.sort((a, b) => a.start - b.start);
  }
  const ends = sections.map((s, i) => sections[i + 1]?.start ?? bars);
  const mean = sections.map((s, i) => {
    let sum = 0;
    for (let bar = Math.floor(s.start); bar < ends[i]; bar++) sum += weight?.[bar] ?? 1;
    return sum / Math.max(1, ends[i] - s.start);
  });
  const median = [...mean].sort((a, b) => a - b)[mean.length >> 1] || 1;

  // The last big entrance with room left to pull away, as the dive in
  // Leviathan does it; failing that the loudest section in that stretch.
  const within = (s) => s.start >= bars * 0.4 && s.start <= bars * 0.82;
  let peak = sections.findLast((s) => BIG.test(s.type) && within(s));
  if (!peak) {
    const loud = sections.filter(within).sort((a, b) => mean[sections.indexOf(b)] - mean[sections.indexOf(a)])[0];
    if (loud && mean[sections.indexOf(loud)] > median) peak = loud;
  }
  const climax = peak ? peak.start : Math.round(bars * 0.65);
  const last = sections.at(-1);
  const outro = last.start > climax && (QUIET.test(last.type) || last.start >= bars * 0.85)
    ? last.start : Math.max(climax + 2, Math.round(bars * 0.92));

  const shots = [];
  const turns = { big: 0, rising: 0, quiet: 0 };
  sections.forEach((section, i) => {
    const from = section.start, to = ends[i];
    const mood = moodOf(section.type, mean[i], median);
    // A long section is several shots of about eight bars.
    const count = Math.max(1, Math.round((to - from) / 8));
    for (let k = 0; k < count; k++) {
      const start = from + Math.round(((to - from) * k) / count);
      const end = from + Math.round(((to - from) * (k + 1)) / count);
      const cycle = CYCLES[mood];
      let kind = cycle[turns[mood]++ % cycle.length];
      if (kind === shots.at(-1)?.kind) kind = cycle[turns[mood]++ % cycle.length];
      shots.push({ start, end, kind, mood, type: section.type, from, to });
    }
  });
  // The roof opens on the climax with the camera rising through it, and the
  // grand figure is then read from above. Cut there even if no section
  // starts on that bar.
  let reveal = shots.findLastIndex((s) => s.start <= climax);
  if (shots[reveal].start < climax) {
    shots.splice(reveal + 1, 0, { ...shots[reveal], start: climax });
    shots[reveal++].end = climax;
    // Too short to read: leave what is left of it to the shot before.
    if (reveal > 1 && climax - shots[reveal - 1].start < 3) {
      shots[reveal - 2].end = climax;
      shots.splice(--reveal, 1);
    }
  }
  const unveil = shots[reveal];
  unveil.kind = "unveil";
  if (unveil.end - unveil.start >= 4 && (unveil.end - unveil.start > 6 || shots[reveal + 1]?.start >= outro)) {
    const half = Math.round((unveil.start + unveil.end) / 2);
    shots.splice(reveal + 1, 0, { ...unveil, start: half, kind: "zenith" });
    unveil.end = half;
  } else if (shots[reveal + 1]) shots[reveal + 1].kind = "zenith";
  shots[0].kind = "threshold";
  if (shots.length > 1) shots.at(-1).kind = "withdraw";
  shots.forEach((s, i) => {
    s.turn = i;
    // Moving the peak's shots about can leave two alike side by side.
    if (i && s.kind === shots[i - 1].kind) s.kind = s.kind === "lean" ? "gallery" : "lean";
  });

  const state = {};
  function at(step) {
    const position = step / 16;
    const bar = loop ? position - Math.floor(position / bars) * bars : clamp(position, 0, bars);
    let index = shots.length - 1;
    while (index > 0 && shots[index].start > bar) index--;
    const shot = shots[index];
    const leaving = smoothstep(bar, outro, bars);
    const open = smoothstep(bar, climax - 0.25, climax + 1.75);
    state.shot = shot;
    state.index = index;
    state.u = clamp((bar - shot.start) / (shot.end - shot.start), 0, 1);
    state.bar = bar;
    state.day = (0.12 + 0.88 * smoothstep(bar, 0, climax + 2)) * (1 - (loop ? 1 : 0.55) * leaving) + (loop ? 0.12 * leaving : 0);
    state.slots = (0.085 + 0.915 * smoothstep(bar, 2, climax)) * (1 - (loop ? 0.915 : 0.6) * leaving);
    state.open = open * (1 - (loop ? 1 : 0.82) * leaving);
    state.lock = open * (1 - smoothstep(bar, outro - 1, outro + 1));
    state.stir = shot.mood === "rising" ? clamp((bar - shot.from) / (shot.to - shot.from), 0, 1) : 0;
    state.blur = leaving;
    return state;
  }
  return { shots, climax, outro, at };
}
