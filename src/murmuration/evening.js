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

const TIGHT = { arrive: 0.22, cruise: 0.5, build: 0.6, peak: 0.74, loose: 0.06, roost: 0.34 };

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

  // Shots, as the bar each one is reached on. The camera climbs into the
  // flock ahead of the strike and falls away with the survivors.
  const before = spans.findLast((s) => s.to === climax && s.mood === "build");
  const climb = climax - Math.max(4, Math.min(8, before ? before.to - before.from : 6));
  const cuts = [{ bar: 0, shot: "wide" }];
  const add = (bar, shot) => {
    if (bar <= cuts.at(-1).bar + 1.5) return;
    if (cuts.at(-1).shot !== shot) cuts.push({ bar, shot });
  };
  for (const s of spans) {
    if (s.from < introEnd - 0.5) continue;
    const start = Math.max(s.from, introEnd);
    if (start >= climb - 2 && start < climax + 6) continue;
    if (start >= outro - 2) break;
    add(start, s.mood === "loose" ? "far" : s.mood === "build" ? "crane" : "low");
  }
  if (cuts.length === 1) cuts.push({ bar: introEnd, shot: "low" });
  // Long stretches on one shot get a change of angle.
  for (let i = 1; i < cuts.length; i++) {
    const until = Math.min(cuts[i + 1]?.bar ?? climb, climb);
    if (until - cuts[i].bar > 28 && cuts[i].bar < climb) {
      cuts.splice(i + 1, 0, { bar: cuts[i].bar + Math.round((until - cuts[i].bar) / 8) * 4, shot: cuts[i].shot === "low" ? "crane" : "low" });
    }
  }
  const timeline = cuts.filter((c) => c.bar < climb - 2 || c.bar >= climax + 6);
  timeline.push({ bar: climb, shot: "inside" }, { bar: climax + 5, shot: "low" });
  timeline.sort((a, b) => a.bar - b.bar);
  if (loop) timeline.push({ bar: bars - 3, shot: "wide" });
  else timeline.push({ bar: outro, shot: "dusk" });

  return { loop, bars, spans, introEnd, climax, climb, outro, cuts: timeline };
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
  const gather = gatherer(shape);
  const length = bars * 16;

  function at(step, calm = false) {
    const lap = loop ? Math.floor(step / length) : 0;
    const bar = (loop ? step - lap * length : Math.max(0, Math.min(step, length))) / 16;
    const p = bar / bars;
    // The sun starts a hand above the horizon and is gone by the last bar.
    // On a loop it hovers, and is back where it began at the seam.
    const sun = loop ? 5 - 2 * Math.sin(Math.PI * p) ** 2
      : mix(mix(6.6, 2.4, smooth(p, 0, climax / bars + 0.08)), -2.6, smooth(bar, Math.min(outro, bars - 12) - 6, bars - 0.5));
    const dusk = smooth(-sun, -3.2, 2);
    const roost = loop ? 0 : unit((bar - outro) / Math.max(4, bars - 1.5 - outro));

    // Blend through the shots in order: each is reached on its bar, the move
    // starting a little before it. The climb into the flock takes longer.
    const weights = {};
    for (let i = 0; i < cuts.length; i++) {
      const { bar: on, shot } = cuts[i];
      const span = on - (cuts[i - 1]?.bar ?? 0);
      const lead = shot === "inside" ? Math.min(4, span / 2) : shot === "dusk" ? Math.min(3, span / 2) : Math.min(1.75, span / 2);
      const w = i ? smooth(bar, on - lead, on + lead * 0.55) : 1;
      for (const key in weights) weights[key] *= 1 - w;
      weights[shot] = (weights[shot] ?? 0) + w;
    }
    if (calm) {
      for (const key in weights) weights[key] = 0;
      weights.wide = 1;
    }
    return {
      bar, p, lap, sun, dusk, roost, weights,
      gather: gather(bar),
      arrive: unit(bar / introEnd),
      // Bars since the falcon struck (negative on the way in).
      dive: bar - climax,
      // A slow phase for camera drift that closes exactly on a loop.
      drift: 2 * Math.PI * bar / (bars / Math.max(1, Math.round(bars / 40))),
    };
  }
  return Object.assign(at, { plan: shape, gather, introEnd, climax, climb, outro });
}
