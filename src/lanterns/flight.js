// Where a lantern is. The path depends only on the note and on how long ago it
// was let go, so a seek lands on the right sky at once and nothing has to be
// simulated. lanterns.js writes the same arithmetic into its vertex shader from
// these constants (see `GLSL` below); the tests hold the two descriptions to
// one set of numbers.
export const CLIMB = 4; // metres a second at lift-off
export const WIND = -280; // metres upstream over the whole song (the breeze comes up the river)
export const LOFT = 26; // metres every lantern gains over the whole song
export const SPREAD = 13; // metres a lantern can wander across the wind
export const DIM = 10; // seconds for a new lantern to settle to an ember
export const EMBER = 0.28; // how bright it stays for the rest of the song
export const FLOOR = 9; // the lowest note's ceiling above its quay
export const CEILING = 66; // the highest note's
export const AWAY = 46; // metres the outro lifts the whole sky

// tanh: every lantern leaves at the same speed and eases off at the height of
// its pitch, so high notes are still climbing after low ones have settled.
export function lanternAt(lantern, now, span, outro = 0) {
  const age = now - lantern.start;
  if (age < 0) return null;
  const part = age / span;
  const up = lantern.ceiling * Math.tanh((age * CLIMB) / lantern.ceiling);
  return {
    x: lantern.x + WIND * part,
    y: lantern.y + up + LOFT * part + AWAY * outro * outro * (0.55 + 0.9 * lantern.seed),
    z: lantern.z + SPREAD * part * (lantern.seed * 2 - 1),
    glow: (EMBER + (1 - EMBER) * Math.exp(-age / DIM)) * (1 - 0.45 * outro),
  };
}

// The ceiling for a pitch, given the song's own range.
export function ceilingOf(midi, low, high) {
  const t = high > low ? Math.max(0, Math.min(1, (midi - low) / (high - low))) : 0.5;
  return FLOOR + (CEILING - FLOOR) * t;
}

const f = (n) => n.toFixed(4);
export const GLSL = /* glsl */`
  // origin: where it was let go. note: start (s), ceiling (m), size, seed.
  vec4 flight(vec3 origin, vec4 note, float now, float span, float outro) {
    float age = now - note.x;
    float part = age / span;
    float up = note.y * tanh(age * ${f(CLIMB)} / note.y);
    vec3 p = origin + vec3(${f(WIND)} * part,
      up + ${f(LOFT)} * part + ${f(AWAY)} * outro * outro * (.55 + .9 * note.w),
      ${f(SPREAD)} * part * (note.w * 2. - 1.));
    float glow = (${f(EMBER)} + ${f(1 - EMBER)} * exp(-age / ${f(DIM)})) * (1. - .45 * outro);
    return vec4(p, age < 0. ? 0. : glow);
  }`;
