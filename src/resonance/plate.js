// The floor is a thin circular plate with a free edge, the kind Chladni
// bowed. Its modes are W(r, θ) = [Jn(λr) + C·In(λr)]·cos(nθ) with r from 0 to
// 1, n nodal diameters and s nodal circles, and they ring at a frequency
// proportional to λ². Everything here is plain arithmetic so it can be
// tested without a graphics card.

const POISSON = 0.3;
const STEPS = 96;

// Bessel's integrals by the trapezoid rule. The integrands are periodic, so
// this converges faster than any power of the step for the orders used here.
export function besselJ(n, x) {
  let sum = 0.5 * (1 + Math.cos(n * Math.PI));
  for (let k = 1; k < STEPS; k++) {
    const t = (k * Math.PI) / STEPS;
    sum += Math.cos(n * t - x * Math.sin(t));
  }
  return sum / STEPS;
}

export function besselI(n, x) {
  let sum = 0.5 * (Math.exp(x) + Math.exp(-x) * Math.cos(n * Math.PI));
  for (let k = 1; k < STEPS; k++) {
    const t = (k * Math.PI) / STEPS;
    sum += Math.exp(x * Math.cos(t)) * Math.cos(n * t);
  }
  return sum / STEPS;
}

const dJ = (n, x) => (besselJ(n - 1, x) - besselJ(n + 1, x)) / 2;
const dI = (n, x) => (besselI(n - 1, x) + besselI(n + 1, x)) / 2;

// No bending moment and no shear at the rim. `moment` gives the two halves
// of the first condition, which also fix how much In is mixed into the mode.
function moment(n, x) {
  const k = 1 - POISSON;
  return [
    x * x * besselJ(n, x) + k * (x * dJ(n, x) - n * n * besselJ(n, x)),
    x * x * besselI(n, x) - k * (x * dI(n, x) - n * n * besselI(n, x)),
  ];
}

function edge(n, x) {
  const k = (1 - POISSON) * n * n;
  const [mj, mi] = moment(n, x);
  const sj = x ** 3 * dJ(n, x) + k * (x * dJ(n, x) - besselJ(n, x));
  const si = x ** 3 * dI(n, x) - k * (x * dI(n, x) - besselI(n, x));
  // In grows like e^x: take that out so the sign changes stay findable.
  return (mj * si - sj * mi) * Math.exp(-x);
}

/**
 * Every mode up to `limit` in λ², lowest first: { n, s, lambda, mix, gain }.
 * `mix` is C above and `gain` scales the shape to a root mean square of 1
 * over the plate, so two modes at the same weight move the sand equally.
 */
export function modes(limit = 620) {
  const top = Math.sqrt(limit);
  const list = [];
  for (let n = 0; ; n++) {
    // The first root of each order climbs with n. Zero diameters and one
    // diameter start with a rigid movement of the whole plate, not a mode.
    let s = n < 2 ? 1 : 0;
    let found = 0;
    const from = Math.max(0.6, n * 0.75);
    let a = from, fa = edge(n, a);
    for (let b = a + 0.05; b <= top; b += 0.05) {
      const fb = edge(n, b);
      if (fa * fb < 0) {
        let lo = a, hi = b, flo = fa;
        for (let i = 0; i < 48; i++) {
          const mid = (lo + hi) / 2, fm = edge(n, mid);
          if (flo * fm <= 0) hi = mid;
          else { lo = mid; flo = fm; }
        }
        const lambda = (lo + hi) / 2;
        const [mj, mi] = moment(n, lambda);
        list.push({ n, s: s++, lambda, mix: mj / mi });
        found++;
      }
      a = b;
      fa = fb;
    }
    if (!found) break;
  }
  list.sort((p, q) => p.lambda - q.lambda);
  for (const mode of list) {
    let sum = 0, area = 0;
    for (let i = 0; i < 200; i++) {
      const r = (i + 0.5) / 200;
      sum += shape(mode, r) ** 2 * r;
      area += r;
    }
    // cos²(nθ) averages a half around the plate, except for n = 0.
    mode.gain = 1 / Math.sqrt((sum / area) * (mode.n ? 0.5 : 1));
  }
  return list;
}

/** The radial part of a mode at r (0 at the centre, 1 at the rim). */
export function shape({ n, lambda, mix, gain = 1 }, r) {
  return gain * (besselJ(n, lambda * r) + mix * besselI(n, lambda * r));
}

/** Radial profiles, one row per mode, for the shader to look up. */
export function profiles(list, width = 256) {
  const data = new Float32Array(list.length * width);
  list.forEach((mode, j) => {
    for (let i = 0; i < width; i++) data[j * width + i] = shape(mode, i / (width - 1));
  });
  return data;
}

// A plate this wide has its lowest mode far below hearing, so even the
// lowest bass note lands among modes with some figure to them. A real
// plate's modes run up as λ² does; here the scale is drawn in a little
// (STRETCH) so that 3 kHz still falls on ridges the sand can draw.
export const FUNDAMENTAL = 8;
const STRETCH = 0.8;
export const pitchOf = (list, j) => FUNDAMENTAL * (list[j].lambda / list[0].lambda) ** (2 / STRETCH);

// Where to listen, in Hz, and how hard each band shakes the plate. The bass
// moves the most sand; the upper bands only bead the ridges it leaves.
export const BANDS = [
  { lo: 28, hi: 170, drive: 1 },
  { lo: 170, hi: 680, drive: 0.32 },
  { lo: 680, hi: 3400, drive: 0.18 },
];

const SILENT = -85;
const levelOf = (db) => Math.min(1, Math.max(0, (db - SILENT) / 62));

/**
 * The loudest peak in each band of a decibel spectrum: [{ hz, level }], one
 * per band (level 0 where the band is silent). A parabola through the peak
 * bin and its neighbours places a tone between bins, which matters in the
 * bass where the bins are a third of an octave wide.
 */
export function peaks(spectrum, hzPerBin, bands = BANDS) {
  return bands.map(({ lo, hi }) => {
    const first = Math.max(1, Math.round(lo / hzPerBin));
    const last = Math.min(spectrum.length - 2, Math.round(hi / hzPerBin));
    let best = -1, db = -Infinity;
    for (let i = first; i <= last; i++) {
      // Weigh by a gentle slope so the fundamental wins over its own
      // harmonics in a band that holds both.
      const tilted = spectrum[i] - 3 * Math.log2(i / first);
      if (tilted > db) { db = tilted; best = i; }
    }
    if (best < 0 || !(spectrum[best] > SILENT)) return { hz: (lo + hi) / 2, level: 0 };
    const a = Math.max(SILENT, spectrum[best - 1]), b = spectrum[best], c = Math.max(SILENT, spectrum[best + 1]);
    const bend = a - 2 * b + c;
    const offset = bend < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0;
    return { hz: Math.max(lo, Math.min(hi, (best + offset) * hzPerBin)), level: levelOf(b) };
  });
}

/**
 * How a plate driven at `hz` answers: each mode is a damped resonator,
 * loudest on its own frequency, and the modes either side of the tone move
 * against each other. Returns up to `count` entries { mode, weight }, the
 * largest weight ±1. Sliding the tone from one mode to the next morphs the
 * figure, so every note of a bass line draws its own.
 *
 * (A damped mode also lags the drive, which on a real plate smears each
 * nodal line into a shallow trough. The weights here keep the size of the
 * response and only the sign of its phase, so the lines stay lines.)
 *
 * `order` > 0 keeps only modes whose nodal diameters are a multiple of it:
 * the figure becomes a rosette with that many axes. `lock` below 1 only
 * favours them.
 */
export function response(list, hz, { count = 3, order = 0, lock = 0 } = {}) {
  const want = (hz / FUNDAMENTAL) ** STRETCH * list[0].lambda ** 2; // in λ²
  const scored = [];
  for (let j = 0; j < list.length; j++) {
    const { n, lambda } = list[j];
    const keep = order && n % order ? 1 - lock : 1;
    if (keep <= 0) continue;
    const own = lambda * lambda;
    const gap = own * own - want * want;
    const damping = 0.14 * own * want;
    const size = (keep * own * want) / Math.hypot(gap, damping);
    scored.push({ mode: j, weight: gap < 0 ? -size : size });
  }
  scored.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
  const chosen = scored.slice(0, count);
  const top = Math.abs(chosen[0]?.weight) || 1;
  for (const c of chosen) c.weight /= top;
  return chosen;
}

/**
 * How many axes the sound wants its figure to have: the nodal diameters of
 * the mode its strongest band shakes hardest. Where a plate is held decides
 * which modes it can sing together; this one is held to suit the loudest
 * tone, and the quieter bands then fill in the same symmetry. 0 in silence.
 */
export function symmetry(list, spectrum, hzPerBin) {
  let best = 0, drive = 0;
  peaks(spectrum, hzPerBin).forEach(({ hz, level }, band) => {
    if (level * BANDS[band].drive <= drive) return;
    drive = level * BANDS[band].drive;
    // Rings and single diameters divide the floor no further.
    best = response(list, hz).map(({ mode }) => list[mode].n).find((n) => n > 1) ?? 2;
  });
  return best;
}

/**
 * The whole mapping for one frame: a spectrum in, the modes to shake out.
 * [{ hz, drive, parts: [{ mode, weight }] }] per band; `drive` is 0 to 1.
 */
export function figure(list, spectrum, hzPerBin, options) {
  return peaks(spectrum, hzPerBin).map(({ hz, level }, band) => ({
    hz,
    drive: level * BANDS[band].drive,
    parts: response(list, hz, options),
  }));
}
