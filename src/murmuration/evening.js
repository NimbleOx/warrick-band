// The evening is choreographed in bars, so a seek (even with Play off) goes
// straight to the right light, the right shot and the right flock. No
// three.js here: the scene reads these numbers, and so do the tests.

const unit = (x) => Math.max(0, Math.min(1, x));
export const smooth = (x, a = 0, b = 1) => {
  x = unit((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mix = (a, b, t) => a + (b - a) * t;

// Songs name their sections freely ("riddim", "storm", "crevasse"), so read
// the mood from the word rather than from a fixed list.
export function moodOf(type = "") {
  if (/^(intro|prologue|title|lamp|heat|shards|tick|rain|surface)/i.test(type)) return "arrive";
  if (/^(outro|coda|credits|dawn|tag|mended|ride)/i.test(type)) return "roost";
  if (/build|rise|rising|^pre|approach|swell|gather|ignition|muster|speed|hints/i.test(type)) return "build";
  if (/break|bridge|interlude|dub|ebb|alone|crevasse|thaw|lament|deep|standoff|watch|half/i.test(type)) return "loose";
  if (/drop|chorus|peak|storm|final|climax|triumph|main|hook|boss|draw|gold|clash|double|lastcall|wave/i.test(type)) return "peak";
  return "cruise";
}

// Which shots suit which mood, in the order they are used (see shots.js).
const REELS = {
  arrive: ["reeds", "low"],
  cruise: ["low", "abbey", "beside", "reeds", "crane", "nave", "bank", "far"],
  build: ["crane", "beside", "low", "abbey"],
  peak: ["low", "beside", "abbey", "crane", "nave", "bank"],
  loose: ["far", "reeds", "bank", "nave", "abbey"],
};

const TIGHT = { arrive: 0.3, cruise: 0.55, build: 0.6, peak: 0.76, loose: 0.08, roost: 0.4 };

/**
 * The shape of the evening: where the introduction ends, the bar the falcon
 * strikes on, where the birds start down to roost, and the shots in order.
 */
export function plan(info, bars) {
  const loop = !info.length;
  const marked = (info.sections ?? []).filter((s) => s.start < bars).sort((a, b) => a.start - b.start);
  const spans = marked.map((s, i) => ({
    type: s.type, mood: moodOf(s.type), from: s.start, to: marked[i + 1]?.start ?? bars,
  }));
  if (!spans.length || spans[0].from > 0) spans.unshift({ type: "", mood: "cruise", from: 0, to: spans[0]?.from ?? bars });

  // The introduction: a marked one, or the opening bars of an unmarked song.
  const introEnd = spans[0].mood === "arrive" && spans.length > 1
    ? Math.min(spans[0].to, Math.max(4, bars * 0.22)) : Math.max(4, Math.min(8, bars * 0.08));

  // The last big entrance with room left to re-form. Unmarked songs peak at 65%.
  const inWindow = (s) => s.from >= bars * 0.46 && s.from <= bars * 0.8;
  const big = spans.findLast((s) => s.mood === "peak" && inWindow(s))
    ?? spans.findLast((s) => (s.mood === "cruise" || s.mood === "build") && inWindow(s) && s.from > 0);
  const climax = big ? big.from : Math.round(bars * 0.65 / 4) * 4;

  // A looping song never lands.
  const last = spans.at(-1);
  const closing = last.mood === "roost" || (spans.length > 2 && last.from >= bars * 0.75);
  const outro = loop ? Infinity
    : Math.max(climax + 6, Math.min(closing ? Math.max(last.from, bars * 0.72) : bars * 0.88, bars - 6));

  // ── The edit ──
  // Every cut falls on a bar line, and a shot lasts about as long whatever
  // the tempo. The falcon's sequence is laid down first, since it can't move:
  // into the flock, then behind the falcon as it stoops, then the burst from
  // the water. Everything else is cut around it.
  const bar = 240 / (info.bpm ?? 120); // seconds
  const hold = Math.max(4, Math.round(13 / bar / 4) * 4);
  const before = spans.findLast((s) => s.to === climax && s.mood === "build");
  const climb = climax - Math.max(3, Math.min(8, before ? before.to - before.from : 6));
  const stoop = Math.max(climb + 1, climax - 3.3 / bar), burst = climax + 0.42 / bar;
  const settled = Math.min(climax + Math.max(4, Math.round(9 / bar)), outro - 2);

  const cuts = [{ bar: 0, shot: "opening" }];
  const used = {};
  const pick = (mood) => {
    const reel = REELS[mood];
    let shot;
    // The next in this mood's reel, but never the shot already on screen.
    do shot = reel[(used[mood] = (used[mood] ?? -1) + 1) % reel.length]; while (shot === cuts.at(-1).shot && reel.length > 1);
    return shot;
  };
  const lay = (from, to, mood) => {
    for (let at = from; at < to - 1.5; at += hold) {
      // Rather one long shot than a scrap left over at the end.
      cuts.push({ bar: at, shot: pick(mood) });
      if (to - at < hold * 1.6) break;
    }
  };
  if (introEnd >= hold * 1.5) lay(Math.round(introEnd * 0.55 / 2) * 2, introEnd, "arrive");
  for (const s of spans) {
    const from = Math.max(s.from, introEnd), to = Math.min(s.to, outro);
    if (from < climb) lay(from, Math.min(to, climb), s.mood === "arrive" || s.mood === "roost" ? "cruise" : s.mood);
  }
  while (cuts.length > 1 && cuts.at(-1).bar > climb - 1.5) cuts.pop();
  cuts.push({ bar: climb, shot: "inside" }, { bar: stoop, shot: "chase" }, { bar: burst, shot: "burst" });
  for (const s of spans) {
    const from = Math.max(s.from, settled), to = Math.min(s.to, loop ? bars - hold / 2 : outro);
    lay(from, to, s.mood === "arrive" || s.mood === "roost" ? "cruise" : s.mood);
  }
  if (loop) cuts.push({ bar: bars - Math.min(3, hold / 2), shot: "opening" });
  else cuts.push({ bar: outro, shot: "dusk" }, { bar: outro + (bars - outro) * 0.7, shot: "night" });

  return { loop, bars, spans, introEnd, climax, climb, stoop, burst, settled, outro, cuts };
}

/** The 0–1 tightness of the flock at a bar: builds draw it in, breakdowns let it go. */
function gatherer({ spans, climax, outro, bars, loop }) {
  const level = (s, bar) => {
    if (s.mood !== "build") return TIGHT[s.mood];
    return mix(0.42, 1, smooth(bar, s.from, s.to));
  };
  return (bar) => {
    if (loop) bar = ((bar % bars) + bars) % bars;
    const i = Math.max(0, spans.findLastIndex((s) => s.from <= bar));
    const here = spans[i];
    let value = level(here, bar);
    // Ease in from the previous section over the first bar and a half.
    const prev = spans[i - 1] ?? (loop ? spans.at(-1) : null);
    if (prev) value = mix(level(prev, here.from), value, smooth(bar, here.from - 0.25, here.from + 1.5));
    // Birds bunch into a ball as the falcon closes, and stay wary after.
    value = Math.max(value, 0.96 * smooth(bar, climax - 2.5, climax - 0.25) * (1 - smooth(bar, climax + 0.5, climax + 5)));
    if (bar > outro) value = mix(value, 0.5, smooth(bar, outro, outro + 4));
    return unit(value);
  };
}

/**
 * Returns the evening at a position in sixteenths. `calm` (reduced motion)
 * holds one composition for the whole song.
 */
export function direct(info, bars) {
  const shape = plan(info, bars);
  const { loop, introEnd, climax, climb, outro, cuts } = shape;
  const seconds = 240 / (info.bpm ?? 120);
  const gather = gatherer(shape);
  const length = bars * 16;

  function at(step, calm = false) {
    const lap = loop ? Math.floor(step / length) : 0;
    const bar = (loop ? step - lap * length : Math.max(0, Math.min(step, length))) / 16;
    const p = bar / bars;
    // The sun starts a hand above the horizon, is burning on it when the
    // falcon comes, and is long gone by the last bar. On a loop it hovers,
    // and is back where it began at the seam.
    const late = smooth(bar, climax, outro), last = loop ? 0 : unit((bar - outro) / (bars - outro));
    const sun = loop ? 4.6 - 2.4 * Math.sin(Math.PI * p) ** 2
      : calm ? mix(5.2, 1.2, p)
        : mix(mix(7, 2.1, smooth(bar, -climax * 0.25, climax)), 0.7, late) - 5.6 * last ** 1.15;
    const dusk = smooth(-sun, -1.6, 3.6);
    const roost = loop || calm ? 0 : unit((bar - outro) / Math.max(3, (bars - outro) * 0.72));
    // Cloud gathers all through the song and stands highest at the strike.
    const swell = loop ? 0.75 + 0.25 * Math.sin(Math.PI * p) ** 2 : smooth(bar, 0, climax) * (1 - 0.5 * smooth(bar, climax + 2, bars));
    const weather = [0.34 + 0.3 * swell, 0.62 + 0.5 * swell, 0.45 + 0.4 * smooth(p, 0.1, 0.9)];

    const i = calm ? 0 : Math.max(0, cuts.findLastIndex((c) => c.bar <= bar + 1e-6));
    const from = cuts[i].bar, to = calm ? bars : cuts[i + 1]?.bar ?? bars;
    return {
      bar, p, lap, loop, calm, sun, dusk, roost, weather,
      // The shot, how far through it we are, and for how many seconds.
      shot: calm ? "opening" : cuts[i].shot, nth: i, u: unit((bar - from) / (to - from)), held: (bar - from) * seconds, runs: (to - from) * seconds,
      // How long the wind has been blowing.
      wind: (step / 16) * seconds,
      gather: gather(bar),
      arrive: unit(bar / introEnd),
      // Bars since the falcon struck (negative on the way in).
      dive: bar - climax, strike: (bar - climax) * seconds,
      // A slow phase for camera drift that closes exactly on a loop.
      drift: 2 * Math.PI * bar / (bars / Math.max(1, Math.round(bars / 40))),
    };
  }
  return Object.assign(at, { plan: shape, gather, introEnd, climax, climb, outro });
}
