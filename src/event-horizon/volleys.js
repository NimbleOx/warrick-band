// Find rising edges on the same grid as parts.js. A held tone can give an
// onset more weight, but its tail can never trigger a second shot.
const tick = 1 / 8;

export function planVolleys(parts, bars, sps, loop) {
  const end = bars * 16;
  const windows = Array.from({ length: bars * 2 }, () => []);
  parts.forEach(({ sample }, ship) => {
    const accents = [];
    let previous = loop ? sample(end - tick).attack : 0;
    let peak = .25;
    for (let step = 0; step < end; step += tick) {
      const { attack } = sample(step);
      const rise = attack - previous;
      previous = attack;
      if (attack < .25 || rise < .06) continue;
      peak = Math.max(peak, attack);
      accents.push({ step, attack, rise });
    }
    for (const { step, attack, rise } of accents) {
      const held = sample(step + .24 / sps).level;
      const strength = .4 * attack + .35 * attack / peak + .15 * rise + .1 * held;
      windows[Math.floor(step / 8)].push({ step, ship, strength });
    }
  });

  // Pick a highlight from each half-bar. Let quieter passages breathe and
  // give a ship which hasn't fired for a few bars priority over a steady beat.
  const shots = [];
  const last = parts.map(() => -Infinity);
  const gap = Math.max(4, .72 / sps);
  let previous = -Infinity, duet = -Infinity;
  function fire(shot) {
    shots.push(shot);
    previous = last[shot.ship] = shot.step;
  }
  function priority({ step, ship, strength }) {
    const age = step - last[ship];
    const rest = step - previous;
    if (rest < gap || age < 12) return 0;
    // A quiet countermelody can still win against a full-volume kit.
    const wait = Math.max(0, Math.min(age, step) - 64);
    const overdue = .61 * (1 - Math.exp(-wait / 210));
    const threshold = rest < 14 ? .72 : rest < 32 ? .55 : .5;
    if (strength < Math.max(.48, threshold - overdue)) return 0;
    return strength + overdue + .28 * Math.min(1, age / 56);
  }
  for (const [index, candidates] of windows.entries()) {
    const bar = Math.floor(index / 2) * 16;
    if (duet >= bar) continue; // the pair took both slots
    let best, rank = 0;
    for (const shot of candidates) {
      const value = priority(shot);
      if (value > rank) {
        best = shot;
        rank = value;
      }
    }
    if (!best) continue;
    // Leave room across a half-bar boundary for a stronger cue from a
    // different part, e.g. a snare fill just behind a repeating kick.
    if (windows[index + 1]?.some(s => s.step - best.step < gap &&
        s.ship !== best.ship && s.step - last[s.ship] > 64 && priority(s) > rank)) continue;
    // Occasionally answer an especially strong unison with a pair.
    const pair = previous < bar && best.strength > .88 && best.step - duet >= 64;
    fire(best);
    if (pair) {
      const other = candidates.find(s => s.step === best.step && s.strength > .86 && s.step - last[s.ship] >= 24);
      if (other) {
        fire(other);
        duet = best.step;
      }
    }
  }
  if (!loop || !shots.length) return shots;
  // Respect both the fleet and individual cooldowns across the seam.
  const first = parts.map((_, ship) => shots.find(s => s.ship === ship)?.step);
  return shots.filter(s => end - s.step + shots[0].step >= gap && end - s.step + first[s.ship] >= 12);
}
