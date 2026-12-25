// One continuous tracking shot. Poses are spaced in bars, so the passes stay
// aligned with the phrases when the tempo changes. Zoom is interpolated in
// log space to keep the retreat from the hull smooth at both ends.
const path = [
  // bar   ship x,y    range  yaw   pitch   bank   shadow x,y  radius  tilt    roll
  [ 0,    .335,.275,   36,    .84,   .375, -.255,   .62, .59,   .209, .119,  .23],
  [ 2.5,  .445,.303,   22,    .89,   .43,  -.28,    .735,.648,  .32,  .14,   .295],
  [ 4,    .478,.298,   17,    .48,   .272, -.16,    .705,.69,   .37,  .135,  .26],
  [ 6,    .49, .33,    29,    .13,   .275, -.13,    .606,.626,  .287, .105,  .16],
  [ 8,    .524,.356,   51,   -.185,  .297,  .05,    .52, .58,   .231, .10,   .044],
  [12,    .563,.265,   92,   -.53,   .276,  .365,   .47, .554,  .159, .145, -.16],
  [16,    .692,.312,   65,   -.795,  .262,  .47,    .36, .562,  .226, .218, -.39],
  [20,    .65, .375,   34,  -1.209,  .149,  .19,    .272,.52,   .351, .129, -.253],
  [23,    .552,.4,     26,   -.727,  .513,  .385,   .373,.515,  .403, .064, -.105],
  [26,    .432,.41,    41,   -.032,  .35,   .157,   .476,.572,  .324, .078,  .045],
  [29,    .339,.32,    49,    .488,  .39,  -.112,   .56, .585,  .255, .113,  .16],
];

// Blocking for each pair of escorts. Follow the tracking camera into a wide V
// on the reveal, then fold both wings along the rim on the return leg. The
// marks are in the image plane, the depth of each ship is set in fleet.js.
const wings = [
  // bar   inner pair             middle pair            outer pair
  [ 0,   .182,.445, .572,.151,   .127,.644, .751,.195,   .321,.597, .887,.34 ],
  [ 2.5, .146,.477, .785,.225,   .123,.71,  .882,.409,   .346,.629, .811,.58 ],
  [ 4,   .134,.51,  .838,.188,   .137,.75,  .863,.433,   .361,.669, .754,.618],
  [ 6,   .208,.409, .773,.26,    .107,.603, .882,.429,   .297,.661, .724,.515],
  [ 8,   .305,.286, .711,.276,   .183,.358, .835,.322,   .084,.448, .921,.416],
  [12,   .404,.188, .713,.219,   .276,.174, .824,.199,   .148,.21,  .924,.263],
  [16,   .539,.216, .82, .403,   .38, .159, .913,.54,    .224,.21,  .742,.597],
  [20,   .438,.216, .813,.556,   .277,.151, .875,.749,   .135,.283, .648,.666],
  [23,   .256,.306, .811,.545,   .197,.132, .882,.296,   .099,.389, .674,.741],
  [26,   .193,.395, .668,.34,    .111,.215, .835,.241,   .13, .588, .837,.493],
  [29,   .163,.435, .552,.218,   .116,.649,  .727,.252,   .31, .566, .864,.38 ],
];

function position(keys, bar, logarithmic = -1) {
  const n = keys.length;
  const index = keys.findLastIndex(key => key[0] <= bar);
  const a = keys[(index + n - 1) % n], b = keys[index];
  const c = keys[(index + 1) % n], d = keys[(index + 2) % n];
  // Scale the cubic tangents by the neighbouring spans so the velocity
  // stays continuous through unevenly spaced keys and at the loop seam.
  const span = (c[0] || 32) - b[0];
  const t = (bar - b[0]) / span;
  const incoming = span / ((c[0] - a[0] + 32) % 32);
  const outgoing = span / ((d[0] - b[0] + 32) % 32);
  const pose = [];
  for (let i = 1; i < b.length; i++) {
    const value = key => i === logarithmic ? Math.log(key[i]) : key[i];
    const start = value(b), end = value(c);
    const s0 = (end - value(a)) * incoming, s1 = (value(d) - start) * outgoing;
    const v = start + t * (s0 + t * (3 * (end - start) - 2 * s0 - s1 + t * (2 * (start - end) + s0 + s1)));
    pose.push(i === logarithmic ? Math.exp(v) : v);
  }
  return pose;
}

export function formation(step) {
  const bar = (step / 16) % 32;
  return { pose: position(path, bar, 3), wings: position(wings, bar) };
}

export function fly(camera, ship, sky, w, h, step, time, music) {
  const { pose, wings } = formation(step);
  const [x, y, range, yaw, pitch, bank, cx, cy, radius, tilt, roll] = pose;
  const { intensity, lift, sustain, thrust } = music;
  const aspect = w / h;
  const fit = Math.min(1, aspect / 1.33);
  // Long songs vary the height and bank of the tracking camera on
  // successive passes. Music time includes the integral of the bass envelope.
  const precession = Math.sin(time * .047);
  const rise = lift * .054 + (sustain - .45) * .033;
  const sway = Math.sin(time * .44) * .015 + .018 * (intensity - .5);
  const bankIn = lift * .17 + Math.sin(time * .58) * .046 + .09 * precession;
  const shipX = x + sway;
  const shipY = y + rise;
  camera.position.z = range * (1 + intensity * .094 + lift * .15 - thrust * .105) / fit;
  camera.setViewOffset(w, h, (.5 - shipX) * w, (shipY - .5) * h, w, h);
  ship.rotation.set(pitch + rise + .086 * thrust, -yaw + sway * 2., bank + bankIn, "YXZ");
  ship.material.uniforms.sun.value.set((cx - x) * 1.5, (cy - y) * 1.32, -.71).normalize();

  sky.centre.value.set(cx - sway * .48, cy - rise * .24);
  sky.radius.value = radius * (1 + .052 * (intensity - .5) + .093 * lift) * Math.min(1, aspect);
  sky.tilt.value = tilt * (1 + .19 * precession) + (sustain - .5) * .034;
  sky.roll.value = roll - bankIn * .39 + Math.sin(time * .061) * .069;
  sky.time.value = time;
  sky.orbit.value = .27 + time * .008;
  return { x: shipX, y: shipY, fit, wings };
}
