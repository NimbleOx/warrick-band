// The story, planned in bars from the song's own sections, so that a seek
// (even with Play off) opens on the right scene, hour and weather.
//
// Walking cities steer by one another's beacons. This one's went dark a
// hundred years ago and it has walked alone since. A lamplighter crosses the
// sand with a single flame, is taken aboard, and carries it up through the
// city. A storm overtakes them. In the dark of it she lights the beacon, the
// city walks out of the wall, and far off, others answer.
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

// What each act has to show, in order, and what fills it out after that.
// `last` is the one kept when there is only room for one.
export const ACTS = {
  alone: { must: ["bones", "crest"], last: "crest", reel: ["lamplighter", "beasts", "mirage"] },
  met: { must: ["feet", "hoist"], last: "hoist", reel: ["flank", "prow"] },
  aboard: { must: [], reel: ["street", "flank", "prow", "gallery", "under", "quarter", "sails", "aerial"] },
  lull: { must: ["vigil", "stair"], last: "vigil", reel: ["becalmed", "watch", "gallery", "vigil"] },
  alight: { must: [], reel: ["flank", "beam", "prow", "street", "aerial", "quarter", "sails", "under"] },
  answered: { must: ["answer", "recede"], last: "recede", reel: ["quarter", "flank", "aerial"] },
};

export const LINES = {
  bones: "The great cities walk the sand by one another’s light.",
  crest: "One has been dark for a hundred years.",
  met: "She had carried a single flame across the desert to it.",
  lull: "Then the wind stopped.",
  answered: "And far off, something answered.",
};

/** plan(info, bars, busy) → story(step, calm): everything a frame needs to know. */
export function plan(info, bars, busy = null) {
  const loop = !info.length;
  const barSeconds = 240 / (info.bpm || 120);
  const inBars = (seconds) => seconds / barSeconds;
  const sections = roles(info, bars, busy);

  // ── The turning points ──
  // The beacon is lit on an entrance: a big section that comes after a build
  // or a breakdown, between 46% and 80% of the song. With no drop or chorus
  // it is lit where the groove comes back in.
  const inRange = (s, role = "big") => s.role === role && s.start >= bars * 0.46 && s.start <= bars * 0.8;
  const entrance = (s, i) => ["build", "still"].includes(sections[i - 1]?.role);
  const big = sections.findLast((s, i) => inRange(s) && entrance(s, i)) ?? sections.findLast((s) => inRange(s))
    ?? sections.findLast((s, i) => inRange(s, "walk") && (entrance(s, i) || s.energy > (sections[i - 1]?.energy ?? 1) * 1.08));
  const climax = big ? big.start : Math.round(bars * 0.65);
  // She meets the city when the introduction ends, but not before there has
  // been time to see her, and is aboard by the first big section.
  const least = Math.min(climax * 0.3, Math.ceil(inBars(8)));
  const met = Math.round(Math.max(least, sections[0].role === "intro" ? sections[0].end : Math.min(sections[0].end, inBars(20))));
  const full = sections.find((s) => s.start > met && s.role !== "build" && s.role !== "intro");
  const aboard = Math.round(clamp(full?.start ?? met + inBars(18), met + inBars(8), Math.max(met + inBars(8), Math.min(met + inBars(26), climax * 0.6))));
  // The air goes still with the last breakdown before the storm.
  const lead = clamp(Math.round(inBars(15)), 2, Math.max(2, Math.floor((climax - aboard) * 0.4)));
  const quiet = sections.findLast((s) => s.role === "still" && s.start < climax - lead && s.start >= climax - inBars(75) && s.start > aboard);
  const lull = Math.round(quiet ? quiet.start : Math.max(aboard + 1, climax - lead - Math.round(inBars(18))));
  const kindle = clamp(Math.round(inBars(4.4)), 1, 4);
  const emerge = clamp(Math.round(inBars(13)), 4, 12);
  const marked = sections.findLast((s) => s.role === "outro" && s.start > climax)?.start;
  const outro = loop ? bars : Math.round(clamp(marked ?? bars - Math.max(4, bars * 0.12), climax + kindle + 2, Math.max(climax + kindle + 2, bars - inBars(12))));

  // ── The cut ──
  // A shot lasts about nine seconds at any tempo, and always ends on a bar.
  const unit = [1, 2, 4, 8, 16].reduce((best, n) => Math.abs(Math.log(n * barSeconds / 9)) < Math.abs(Math.log(best * barSeconds / 9)) ? n : best);
  const shots = [];
  const turn = {};
  function fill(act, from, to) {
    if (to <= from) return;
    // Cut on the song's sections inside the act too.
    const edges = [from, ...sections.map((s) => s.start).filter((b) => b > from + unit / 2 && b < to - unit / 2), to];
    const slots = [];
    for (let i = 1; i < edges.length; i++) {
      const length = edges[i] - edges[i - 1], n = Math.max(1, Math.round(length / unit));
      for (let k = 0; k < n; k++) slots.push([edges[i - 1] + Math.round(length * k / n), edges[i - 1] + Math.round(length * (k + 1) / n)]);
    }
    const { must, last, reel } = ACTS[act];
    // A short act is cut quicker rather than losing a beat of the story.
    if (slots.length < must.length && (to - from) * barSeconds > 4.4 * must.length) {
      slots.length = 0;
      must.forEach((_, k) => slots.push([from + Math.round((to - from) * k / must.length), from + Math.round((to - from) * (k + 1) / must.length)]));
    }
    const said = slots.length >= must.length ? [...must] : must.length ? [last] : [];
    // The outro's two halves, and the hoist, are for the end of their acts.
    for (const [i, [a, b]] of slots.entries()) {
      let name;
      const left = slots.length - i;
      const held = act === "answered" || act === "met" || act === "alone";
      if (said.length && (!held || said.length === must.length || left <= said.length)) name = said.shift();
      else {
        const n = turn[act] = (turn[act] ?? -1) + 1;
        name = reel[n % reel.length];
      }
      const before = shots.at(-1);
      if (before?.name === name && before.act === act) before.to = b;
      else shots.push({ from: a, to: b, name, act });
    }
  }
  fill("alone", 0, met);
  fill("met", met, aboard);
  fill("aboard", aboard, lull);
  fill("lull", lull, climax - lead);
  const half = climax - Math.max(1, Math.round(lead * 0.5));
  shots.push({ from: climax - lead, to: half, name: "swallowed", act: "storm" }, { from: half, to: climax, name: "shelter", act: "storm" });
  const out = Math.min(climax + kindle, bars), clear = Math.min(out + emerge, outro);
  shots.push({ from: climax, to: out, name: "kindle", act: "alight" });
  if (clear > out) shots.push({ from: out, to: clear, name: "emerge", act: "alight" });
  fill("alight", clear, outro);
  if (!loop) fill("answered", outro, bars);

  // The second time we stand somewhere, stand somewhere else.
  const visits = {};
  for (const s of shots) s.take = visits[s.name] = (visits[s.name] ?? -1) + 1;

  function shotAt(bar) {
    let lo = 0, hi = shots.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (shots[mid].from <= bar) lo = mid + 1;
      else hi = mid;
    }
    return shots[Math.max(0, lo - 1)];
  }

  // ── The storm ──
  // Where its front stands, in metres ahead of the middle of the city: far
  // astern, then closing, over it, and left behind once the beacon is lit.
  const tail = clamp((loop ? bars : outro) - out, inBars(14), inBars(75));
  const front = [
    [lull - inBars(8), -15000], [lull, -2500], [climax - lead - (climax - lead - lull) * 0.35, -1750], [climax - lead, -1250],
    [half - inBars(2), -260], [half, 420], [climax, 420], [out, 330], [out + inBars(1.6), 120], [out + inBars(5), -170],
    [out + inBars(15), -1300], [out + tail * 0.7, -5600], [out + tail, -15000],
  ];
  function along(keys, bar) {
    if (bar <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (bar > keys[i][0]) continue;
      const [b0, x0] = keys[i - 1], [b1, x1] = keys[i];
      const t = clamp((bar - b0) / Math.max(1e-6, b1 - b0));
      return x0 + (x1 - x0) * (keys.even ? t : t * t * (3 - 2 * t));
    }
    return keys.at(-1)[1];
  }
  const near = [[lull - inBars(8), 0], [lull, 0.6], [climax - lead, 1], [out + inBars(12), 1], [out + tail, 0]];

  // ── The hour ──
  // Degrees the sun stands above the horizon. A loop goes no later than the
  // storm, and comes back up while nobody is looking.
  const hours = loop
    ? [[0, 5], [aboard, 4.4], [climax, 1.7], [climax + (bars - climax) * 0.5, 2.8], [bars, 5]]
    : [[0, 7.6], [met, 6.4], [aboard, 5.6], [lull, 3.5], [climax, 1.9], [clear, 1.15], [clear + (outro - clear) * 0.55, -1.5], [outro, -3.3], [bars, -8.2]];

  const lines = [];
  const say = (name, from, seconds = 6) => lines.push({ text: LINES[name], from, to: from + inBars(seconds) });
  const at = (name) => shots.find((s) => s.name === name)?.from;
  if (at("bones") != null) say("bones", inBars(1.4));
  if (at("crest") != null) say("crest", at("crest") + inBars(1));
  say("met", met + inBars(0.8));
  say("lull", lull + inBars(1), 4.5);
  if (!loop) say("answered", (at("answer") ?? outro) + inBars(at("answer") != null ? 2.2 : 1), 6);
  // One line at a time.
  lines.sort((a, b) => a.from - b.from);
  lines.forEach((line, i) => { if (lines[i + 1]) line.to = Math.min(line.to, lines[i + 1].from - inBars(0.4)); });

  function story(step, calm = false) {
    const lap = bars * 16;
    const bar = (loop ? step - Math.floor(step / lap) * lap : clamp(step, 0, lap)) / 16;
    // Reduced motion holds one picture; only the lights go on playing.
    const shot = calm ? { from: 0, to: bars, name: "still", act: "alone" } : shotAt(bar);
    const when = calm ? 0 : bar;
    let still = 0;
    for (const s of sections) {
      if (s.role === "still") still = Math.max(still, smooth(when, s.start - inBars(1.5), s.start + inBars(3)) * (1 - smooth(when, s.end - inBars(3), s.end + inBars(1.5))));
    }
    const brewing = smooth(when, lull - inBars(3), climax - lead) * (1 - smooth(when, out, out + inBars(9)));
    const line = calm ? null : lines.find((l) => bar >= l.from && bar < l.to);
    const shown = line ? smooth(bar, line.from, line.from + inBars(1.1)) * (1 - smooth(bar, line.to - inBars(1.2), line.to)) : 0;
    const wall = along(front, when);
    return {
      bar, act: shot.act, shot: shot.name, take: shot.take ?? 0, cut: shot.from, length: shot.to - shot.from,
      u: calm ? 0 : clamp((bar - shot.from) / Math.max(1e-6, shot.to - shot.from)), seconds: calm ? 0 : (bar - shot.from) * barSeconds,
      sun: along(hours, when),
      wall, storm: along(near, when), engulfed: smooth(wall, -120, 260),
      still: Math.max(still, 0.9 * brewing), brewing,
      // The beacon catches on the downbeat, and settles to a steady burn.
      beacon: calm ? 0 : smooth(bar, climax - 0.02, climax + inBars(0.35)) * (1 + 0.8 * Math.exp(-Math.max(0, bar - climax) * barSeconds / 2.2)),
      // The city's own lamps go out one by one as the storm comes over, and
      // come back when the beacon does.
      lights: calm ? 0.6 : (1 - 0.86 * smooth(bar, climax - lead, half)) * (1 - smooth(bar, climax - 0.02, climax + 0.02)) + 1.7 * smooth(bar, climax, climax + inBars(1.2)),
      stars: loop ? 0 : smooth(-along(hours, when), 2.6, 6.5),
      answers: loop || calm ? 0 : clamp((bar - outro) * barSeconds - 2.5, 0, 60),
      // Down to black at the very end. (Not up from it at the start: that is
      // the picture people see before they press Play.)
      black: loop || calm ? 0 : smooth(bar, bars - inBars(3), bars - inBars(0.4)),
      line: line?.text ?? "", shown,
    };
  }
  return Object.assign(story, { shots, lines, turns: { met, aboard, lull, lead, half, climax, out, clear, outro } });
}
