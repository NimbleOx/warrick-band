// The crossing is planned in bars from the song's sections, so a seek (even
// with Play off) cuts straight to the right shot, weather and time of day.
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = (x, a, b) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const ROLES = [
  ["intro", /^(intro|prologue|title|hints|lamp|muster|dawn|approach|shards|signal|open)/i],
  ["outro", /^(outro|coda|credits|tag|lastcall|end|shore|mended|resurface)/i],
  ["build", /^(build|pre|rising|swell|ignition|gathering|riser|lift)/i],
  ["still", /^(breakdown|bridge|interlude|break$|alone|lament|ebb|crevasse|standoff|watch|silt|half|air)/i],
  ["big", /^(drop|chorus|peak|storm|final|triumph|climax|hook|boss|victory|clash|drive|main)/i],
  ["walk", /^(groove|verse|theme|head|a$|b$|solo|level|riddim|dub|melody|march|drums)/i],
];

/**
 * A role for every section: intro, walk, build, big, still or outro. The
 * song's own `type` decides where it is one we know; otherwise the section
 * is read from how busy its bars are (`busy`, from the score).
 */
export function roles(info, bars, busy = null) {
  const marks = info.sections?.length ? info.sections : [{ start: 0 }];
  const level = (from, to) => {
    if (!busy) return 0.6;
    let sum = 0;
    for (let bar = from; bar < to; bar++) sum += busy[Math.min(bars - 1, bar)] ?? 0;
    return sum / Math.max(1, to - from);
  };
  const sections = marks.map(({ start, type, name }, i) => {
    const end = marks[i + 1]?.start ?? bars;
    return { start, end, label: type ?? name ?? "", energy: level(start, end), typed: type != null };
  });
  const loudest = Math.max(0.01, ...sections.map((s) => s.energy));
  sections.forEach((s, i) => {
    const known = s.typed && ROLES.find(([, words]) => words.test(s.label))?.[0];
    if (known) return void (s.role = known);
    const e = s.energy / loudest;
    const next = sections[i + 1] ? sections[i + 1].energy / loudest : 0;
    if (i === 0 && sections.length > 1 && e < 0.75) s.role = "intro";
    else if (i === sections.length - 1 && sections.length > 2 && e < 0.8) s.role = "outro";
    else if (e < 0.5) s.role = "still";
    else if (s.end - s.start <= 8 && next - e > 0.15) s.role = "build";
    else s.role = e > 0.8 ? "big" : "walk";
  });
  return sections;
}

const CUTS = {
  intro: ["horizon", "approach"],
  walk: ["flank", "quarter", "aerial", "prow"],
  build: ["legs", "climb"],
  big: ["prow", "under", "flank", "aerial", "quarter"],
  still: ["vigil", "lamps"],
  outro: ["recede"],
};

/**
 * plan(info, bars, busy) → journey(step, calm). The last big entrance between
 * 46% and 80% of the song is the storm: the wall of dust overtakes the city in
 * the bars before it and the city walks out of it on the downbeat. Songs
 * with no such section break the storm at 65%.
 */
export function plan(info, bars, busy = null) {
  const loop = !info.length;
  const sections = roles(info, bars, busy);
  // An entrance comes after a build or a breakdown; a second drop that
  // follows straight on from the first is the same storm.
  // A song with no drop or chorus storms where its groove comes back in.
  const inRange = (s, role = "big") => s.role === role && s.start >= bars * 0.46 && s.start <= bars * 0.8;
  const entrance = (s, i) => ["build", "still"].includes(sections[i - 1]?.role);
  const big = sections.findLast((s, i) => inRange(s) && entrance(s, i)) ?? sections.findLast((s) => inRange(s))
    ?? sections.findLast((s, i) => inRange(s, "walk") && (entrance(s, i) || s.energy > (sections[i - 1]?.energy ?? 1) * 1.08));
  const climax = big ? big.start : Math.round(bars * 0.65);
  // The still air starts with the last breakdown before the storm.
  const lull = sections.findLast((s) => s.role === "still" && s.start < climax && s.start >= climax - 56);
  const brew = lull ? lull.start : climax - 16;
  const outro = sections.findLast((s) => s.role === "outro")?.start ?? (loop ? bars : bars - Math.max(4, Math.round(bars * 0.1)));

  // Cut on the section, and every eight bars inside a long one.
  const shots = [];
  const turn = {};
  for (const s of sections) {
    const cuts = CUTS[s.role];
    const length = s.end - s.start;
    let pieces = s.role === "outro" ? 1 : s.role === "intro" || s.role === "build" || s.role === "still"
      ? (length >= 8 ? 2 : 1) : Math.max(1, Math.round(length / 8));
    for (let k = 0; k < pieces; k++) {
      const from = s.start + Math.round(length * k / pieces);
      const to = s.start + Math.round(length * (k + 1) / pieces);
      let name;
      if (s.role === "intro" || s.role === "build" || s.role === "still") name = cuts[pieces === 1 ? (turn[s.role] ?? 0) % cuts.length : k];
      else name = cuts[(turn[s.role] ?? 0) % cuts.length];
      if (pieces === 1 || s.role === "walk" || s.role === "big") turn[s.role] = (turn[s.role] ?? 0) + 1;
      shots.push({ from, to, name, role: s.role });
    }
  }
  // The storm's own shots: from ahead as the wall closes over the city,
  // then low in its path as it walks out.
  const cover = (from, to, name) => {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.to <= from || s.from >= to) continue;
      if (s.from >= from && s.to <= to) shots.splice(i, 1);
      else if (s.from < from && s.to > to) shots.splice(i + 1, 0, { ...s, from: to });
      if (s.from < from) s.to = Math.min(s.to, from);
      else if (s.to > to) s.from = to;
    }
    shots.push({ from, to, name, role: "storm" });
    shots.sort((a, b) => a.from - b.from);
  };
  const lead = clamp(Math.round((climax - brew) / 4), 2, 4);
  if (climax - lead > 0) cover(climax - lead, climax, "swallowed");
  cover(climax, Math.min(bars, climax + 8), "emerge");
  // Every crossing opens on the horizon and, unless it repeats, ends with
  // the city walking away, whatever the song calls its first and last bars.
  if (sections[0].role !== "intro") cover(0, Math.min(4, sections[0].end, climax - lead), "horizon");
  if (!loop && sections.at(-1).role !== "outro") cover(outro, bars, "recede");

  function shotAt(bar) {
    let lo = 0, hi = shots.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (shots[mid].from <= bar) lo = mid + 1;
      else hi = mid;
    }
    return shots[Math.max(0, lo - 1)];
  }

  // Where the front of the storm stands, in units ahead of the city's
  // centre: far behind and unseen, then closing, over it, and left behind.
  // It has blown itself out by the outro, or by the seam of a loop.
  const tail = clamp((loop ? bars : outro) - climax, 10, 30);
  const front = [
    [brew - 6, -1500], [brew, -560], [brew + (climax - brew) * 0.55, -260], [climax - lead, -120],
    [climax - 2, -34], [climax - 1, 30], [climax - 0.5, 24], [climax, 4], [climax + 0.75, -14], [climax + 2, -34], [climax + 8, -150],
    [climax + tail * 0.66, -520], [climax + tail, -1500],
  ];
  function frontAt(bar) {
    if (bar <= front[0][0]) return front[0][1];
    for (let i = 1; i < front.length; i++) {
      if (bar > front[i][0]) continue;
      const [b0, x0] = front[i - 1], [b1, x1] = front[i];
      return x0 + (x1 - x0) * smooth(bar, b0, b1);
    }
    return front.at(-1)[1];
  }

  return function journey(step, calm = false) {
    if (calm) step = 0;
    const lap = bars * 16;
    const bar = (loop ? step - Math.floor(step / lap) * lap : clamp(step, 0, lap)) / 16;
    const shot = calm ? { from: 0, to: bars, name: "still", role: "calm" } : shotAt(bar);
    const section = sections.findLast((s) => s.start <= bar) ?? sections[0];
    const wall = frontAt(bar);
    // Dust in the air: the yellow light of every breakdown, thickest as the
    // front arrives, and the long haze it leaves.
    let lullness = 0;
    for (const s of sections) {
      if (s.role === "still") lullness = Math.max(lullness, smooth(bar, s.start - 1, s.start + 2) * (1 - smooth(bar, s.end - 2, s.end + 1)));
    }
    // Ahead of the front the air clears as the city walks out into it.
    const brewing = smooth(bar, brew - 2, climax - 1.5) * (1 - 0.72 * smooth(bar, climax - 0.75, climax + 1)) * (1 - smooth(bar, climax + 4, climax + 14));
    const dust = clamp(Math.max(0.62 * lullness, brewing));
    // The storm is a presence only while the wall is in sight.
    const storm = smooth(bar, brew - 6, brew + 2) * (1 - smooth(bar, climax + tail * 0.6, climax + tail));
    // The sun sinks through the whole crossing and sets during the outro. A
    // loop holds the hour and returns to it.
    const p = bar / bars;
    const dusk = loop ? 0.34 + 0.2 * Math.sin(Math.PI * p) ** 2 : clamp(0.08 + 0.62 * smooth(bar, 0, outro) + 0.3 * smooth(bar, outro - 2, bars));
    const stars = loop ? 0 : smooth(bar, outro - 4, bars - 1);
    const blaze = smooth(bar, climax - 0.5, climax + 0.1) * (1 - 0.55 * smooth(bar, climax + 6, climax + 26)) * (1 - 0.6 * stars);
    return {
      bar, shot: shot.name, role: shot.role, u: clamp((bar - shot.from) / Math.max(1e-6, shot.to - shot.from)),
      cut: shot.from, length: shot.to - shot.from, section: section.role,
      wall, storm, dust, dusk, stars, blaze, climax, still: lullness,
    };
  };
}
