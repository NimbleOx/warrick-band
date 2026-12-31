// The shot list. Cuts are placed in bars around the flight's events, so the
// edit follows the song's sections and a seek opens on the shot that was
// running there. shots.js turns a shot and its progress into a camera pose.
const CYCLES = {
  countdown: [["padWide", 4], ["stackTilt", 4], ["crane", 4], ["baseClose", 4], ["towerTop", 4], ["padFar", 4], ["frostClose", 4], ["apronLow", 4]],
  ascent: [["groundTrack", 4], ["chase", 4], ["flyby", 4], ["chaseLow", 4], ["onboardDown", 4]],
  climb: [["chase", 4], ["flyby", 4], ["onboardDown", 4], ["wideLimb", 4], ["chaseLow", 4]],
  high: [["wideLimb", 4], ["chase", 4], ["onboardUp", 4], ["flyby", 4]],
  final: [["engineClose", 4], ["wideLimb", 6], ["onboardUp", 4], ["sunrise", 8]],
  orbit: [["payloadClose", 6], ["payloadWide", 8]],
};

/** Shots covering the whole song: [{ name, start, end, take }] with times in bars. */
export function cutList(plan) {
  const { bars, ignite, cloud, boosters, fairing, core, final, outro } = plan;
  // Fixed shots around each event. A later one trims the one before it.
  const fixed = [
    ["arms", ignite - 4, ignite - 1],
    ["engines", ignite - 1, ignite],
    ["ignition", ignite, ignite + 2],
    ["towerClear", ignite + 2, Math.min(ignite + 6, cloud - 2)],
    ["cloudBreak", cloud - 1, cloud + 2],
    ["boosterSep", boosters - 1, boosters + 3],
    ["fairing", fairing - 1, fairing + 3],
    ["coreSep", Math.floor(core) - 1, final],
    ["sunrise", final, final + Math.min(8, Math.max(2, (outro - final) / 2))],
    ["deploy", outro, Math.min(outro + 4, bars)],
  ].filter(([, start, end]) => end - start >= 1 && start >= 0);
  const fills = [
    ["countdown", ignite - 4], ["ascent", cloud - 1], ["climb", boosters - 1], ["high", fairing - 1],
    ["high", Math.floor(core) - 1], ["final", outro], ["orbit", bars],
  ];

  const shots = [];
  const takes = {};
  const add = (name, start, end) => {
    if (end - start < 0.5) return;
    takes[name] = (takes[name] ?? -1) + 1;
    shots.push({ name, start, end, take: takes[name] });
  };
  let cursor = 0, phase = 0;
  const fill = (until) => {
    while (fills[phase][1] <= cursor && phase < fills.length - 1) phase++;
    const cycle = CYCLES[fills[phase][0]];
    for (let i = 0; cursor < until - 0.5; i++) {
      const [name, length] = cycle[i % cycle.length];
      // Never leave a sliver before the next event.
      const end = until - (cursor + length) < 2 ? until : cursor + length;
      add(name, cursor, end);
      cursor = end;
    }
    cursor = Math.max(cursor, until);
  };
  for (let i = 0; i < fixed.length; i++) {
    const [name, start, end] = fixed[i];
    const begin = Math.max(start, cursor);
    const stop = Math.min(end, fixed[i + 1]?.[1] ?? bars, bars);
    if (stop - begin < 1) continue;
    fill(begin);
    add(name, cursor, stop);
    cursor = stop;
  }
  fill(bars);
  return shots;
}

// With reduced motion, one held composition for each part of the flight.
const HELD = [["padWide", 0], ["chase", 0], ["payloadWide", 0]];

export function createCamera(plan) {
  const shots = cutList(plan);
  return function shotAt(bar, calm = false) {
    bar = plan.loop ? bar - Math.floor(bar / plan.bars) * plan.bars : Math.max(0, Math.min(plan.bars, bar));
    if (calm) {
      const [name, take] = HELD[bar < plan.ignite ? 0 : bar < plan.deploy ? 1 : 2];
      return { name, take, u: 0.5, start: 0, end: plan.bars, calm: true };
    }
    let lo = 0, hi = shots.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (shots[mid].start <= bar) lo = mid;
      else hi = mid - 1;
    }
    const shot = shots[lo];
    return { ...shot, u: Math.max(0, Math.min(1, (bar - shot.start) / (shot.end - shot.start))) };
  };
}
