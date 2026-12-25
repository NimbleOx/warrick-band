// The running gear in side elevation: `a` metres ahead of the main (middle)
// driving axle, `y` metres above its centre. Everything is a function of the
// song position, so a seek lands the rods exactly where playing would.
export const tau = Math.PI * 2;
export const DRIVER = 1; // radius of a driving wheel
export const CIRCUMFERENCE = tau * DRIVER;
// The drivers turn once a beat: a faster song is a faster train.
export const METRES_PER_STEP = CIRCUMFERENCE / 4;
export const AXLES = [2.15, 0, -2.15];
export const CRANK = 0.36; // half the piston stroke
export const MAIN_ROD = 3.25;
export const RETURN_CRANK = 0.2;
export const ECCENTRIC_ROD = 1.985;
// Where the expansion link hangs, and how far below its pivot the rod drives it.
export const LINK = { a: 1.98, y: 0.62, tail: 0.56, reach: 0.34 };
export const VALVE = { y: 0.74, top: 3.7 };

/** Metres run since the first bar. */
export const distance = (step) => step * METRES_PER_STEP;

/**
 * Angle of the right-hand crank pin, measured from straight ahead towards
 * up. A wheel rolling forwards turns it backwards over the top, so the angle
 * falls. On each beat the right piston is at the front of its cylinder, ready
 * for the stroke a kick drives. The left side leads by a quarter turn, as on
 * any two-cylinder engine (that is what lets it start from any position).
 */
export function crank(step, side = 1) {
  const turn = -(step / 4) * tau;
  return side > 0 ? turn : turn - tau / 4;
}

/** The four exhaust beats in a turn fall on the sixteenths: 1 at the beat itself, falling to 0. */
export function chuff(step) {
  const phase = step - Math.floor(step);
  return Math.exp(-phase * 5);
}

// The point reached from both centres that lies on the chosen side.
function meet(c1, r1, c2, r2, above) {
  const dx = c2.a - c1.a, dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  const along = (d * d + r1 * r1 - r2 * r2) / (2 * d);
  const off = Math.sqrt(Math.max(0, r1 * r1 - along * along)) * (above ? 1 : -1);
  return { a: c1.a + (dx * along - dy * off) / d, y: c1.y + (dy * along + dx * off) / d };
}

/** Every joint of one side's motion for a crank angle. */
export function linkage(angle) {
  const pin = { a: CRANK * Math.cos(angle), y: CRANK * Math.sin(angle) };
  // The crosshead slides on the cylinder's centre line, level with the axles.
  const crosshead = { a: pin.a + Math.sqrt(MAIN_ROD * MAIN_ROD - pin.y * pin.y), y: 0 };
  // The return crank leads the main pin by a quarter turn and rocks the link.
  const eccentric = {
    a: pin.a + RETURN_CRANK * Math.cos(angle - tau / 4),
    y: pin.y + RETURN_CRANK * Math.sin(angle - tau / 4),
  };
  const pivot = { a: LINK.a, y: LINK.y };
  const foot = meet(eccentric, ECCENTRIC_ROD, pivot, LINK.tail, false);
  const swing = Math.atan2(foot.a - pivot.a, pivot.y - foot.y);
  // The radius rod takes its motion from above the pivot, the opposite way.
  const block = { a: pivot.a - LINK.reach * Math.sin(swing), y: pivot.y + LINK.reach * Math.cos(swing) };
  // The combination lever hangs from the valve spindle and follows the crosshead.
  const drop = { a: crosshead.a, y: -0.42 };
  const leverTop = { a: VALVE.top + 0.18 * Math.sin(swing), y: VALVE.y };
  const leverFoot = { a: crosshead.a + 0.34, y: -0.4 };
  return { pin, crosshead, eccentric, pivot, foot, block, swing, drop, leverTop, leverFoot,
    pins: AXLES.map((axle) => ({ a: axle + pin.a, y: pin.y })) };
}
