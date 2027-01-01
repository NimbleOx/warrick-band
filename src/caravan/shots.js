import { SPOTS, BEACON } from "./spots.js";

// The shot list. Each shot stands somewhere on the desert (`ground`, the
// place on the field the city is over when it begins), puts the lamplighter
// and whoever is with her on their marks, and says where the lens is, what
// it is focused on and how it moves from its first bar (u = 0) to its last.
//
// The frame is the city's: it stands at the origin heading +x, its deck near
// y = 58, the knees at 95, the beacon at 203. The sun is ahead and a little
// to its left (-z). The storm comes from astern. `on.ground(x)` is a place
// left behind on the sand as the city walks; `on.hull(p)` rides on the city.
const mix = (a, b, u) => a + (b - a) * u;
const ease = (u) => u * u * (3 - 2 * u);
const out = (u) => 1 - (1 - u) * (1 - u);
const add = (p, x, y, z) => [p.x + x, p.y + y, p.z + z];
const shot = (ground, build) => Object.assign(build, { ground });

/** She walks across the sand with her two beasts behind her. */
function company(on, x, z, yaw, { pose = "walk", speed = 1.35, lift = 1, gap = 3.4, apart = 0.5 } = {}) {
  const gone = on.seconds * speed, c = Math.cos(yaw), s = -Math.sin(yaw);
  const spot = (back, side) => { const px = on.ground(x) + c * (gone - back) - s * side, pz = z + s * (gone - back) + c * side; return [px, on.under(px, pz), pz]; };
  const her = spot(0, 0);
  on.her({ at: her, yaw, stride: gone, pose, lift });
  for (let k = 0; k < 2; k++) {
    const [px, py, pz] = spot(gap + 4.6 * k, k ? apart : -apart), ahead = spot(gap + 4.6 * k - 1, k ? apart : -apart);
    on.beast(px, py, pz, yaw, gone + 30, k * 0.37, Math.max(-0.22, Math.min(0.22, Math.atan2(ahead[1] - py, 1))));
    on.led(k);
  }
  // The way they came.
  for (let k = 1; k < 60; k++) {
    const [px, , pz] = spot(k * 0.72 + (gone % 0.72), (k % 2 ? 0.14 : -0.14) + (k > 6 ? Math.sin(k * 2.4) * 0.5 : 0));
    on.track(px, pz, k > 6 ? 0.2 : 0.13, 0, 1.2);
  }
  return her;
}

export const SHOTS = {
  // ── Alone ──
  // The bones of a walker in the last gold light, and somebody very small
  // going by beneath them. A long way off, another is still on its feet.
  bones: shot([1180, 0], (on) => {
    const u = on.u;
    on.wreck(-2300, 6, 0.32, 0.02, 0.1);
    company(on, -2450, 44, 0.02);
    return { eye: [on.ground(mix(-2512, -2496, u)), 0, mix(66, 58, u)], over: 4.6, look: [on.ground(-2300), mix(44, 34, ease(u)), mix(4, 8, u)], fov: mix(44, 40, u), focus: 110, bite: 9, blur: 0.004, close: [on.ground(-2468), on.under(on.ground(-2468), 50), 50], reach: 14, ev: 0.85 };
  }),
  // Over her shoulder from the crest of a dune, as it goes by below. She
  // holds up her light. Nothing answers.
  crest: shot([1500, 0], (on) => {
    const u = on.u, x = on.ground(-250), z = 452;
    const lift = ease(Math.min(1, Math.max(0, (on.seconds - 1.6) / 1.6)));
    const at = [x, on.under(x, z), z];
    on.her({ at, yaw: 0.92, pose: "raise", lift, wind: 0.6 });
    for (let k = 0; k < 2; k++) { const bx = x - 0.4 - 2.6 * k, bz = z + 3.4 + 2.4 * k; on.beast(bx, on.under(bx, bz), bz, 0.75 + 0.25 * k, 0, k * 0.4 + 0.1); }
    on.train();
    return { eye: [x - mix(3.6, 2.9, u), at[1] + mix(1.9, 1.75, u), z + mix(3.4, 3, u)], look: [x + 6, at[1] + mix(2.3, 3.3, ease(u)), z - 7.4], fov: 42, focus: 5.2, bite: 2.4, blur: 0.011, near: 0.2, close: [x, at[1] + 1, z], reach: 9 };
  }),
  // Who she is.
  lamplighter: shot([1500, 0], (on) => {
    const u = on.u, x = on.ground(-262), z = 452, at = [x, on.under(x, z), z];
    const lift = ease(Math.min(1, Math.max(0, (on.seconds - 0.8) / 2.2)));
    on.her({ at, yaw: 0.92, pose: "raise", lift: 0.12 + 0.8 * lift, wind: 0.5 });
    for (let k = 0; k < 2; k++) { const bx = x - 3.4 - 2.2 * k, bz = z + 0.1 + 3.4 * k; on.beast(bx, on.under(bx, bz), bz, 0.35 + 0.45 * k, 0, k * 0.4 + 0.1); }
    return { eye: [x + mix(3, 2.1, ease(u)), at[1] + mix(1.2, 1.42, u), z - mix(2.6, 1.9, ease(u))], look: [x - 0.1, at[1] + mix(1.3, 1.6, u), z + 0.15], fov: 36, focus: mix(3.9, 2.8, ease(u)), bite: 1.3, blur: 0.012, near: 0.12, close: [x - 1, at[1] + 1, z + 1], reach: 8 };
  }),
  // A mile of heat and dust through a long lens.
  mirage: shot([1180, 0], (on) => {
    on.train();
    return { eye: [-1650, 0, 120], over: 9, look: [0, mix(98, 108, on.u), -14], fov: mix(12, 10.4, on.u), focus: 1650, bite: 200, blur: 0.006 };
  }),
  // Alongside them, the sun behind their legs.
  beasts: shot([1500, 0], (on) => {
    const her = company(on, -300, 474, 0.1);
    return { eye: [her[0] - 4 + on.u * 1.2, her[1] + 1.15, her[2] + 6.4], look: [her[0] - 2.2, her[1] + 1.55, her[2]], fov: 40, focus: 6.8, bite: 2.2, blur: 0.012, near: 0.2, close: [her[0] - 3, her[1] + 1, her[2]], reach: 11 };
  }),

  // ── Met ──
  // On the sand in its path. The feet come down round her.
  feet: shot([3936, 2048], (on) => {
    const x = on.ground(132), z = -62, at = [x, on.under(x, z), z], u = on.u;
    on.her({ at, yaw: Math.PI - 0.25, pose: "raise", lift: 0.75, wind: 0.5 });
    for (let k = 0; k < 2; k++) { const bx = x + 3.4 + 3 * k, bz = z + 2.4 - 1.2 * k; on.beast(bx, on.under(bx, bz), bz, Math.PI + 0.2, 0, k * 0.4 + 0.1); }
    return { eye: [x + mix(6, 4.8, u), at[1] + mix(1, 1.4, u), z - mix(4, 4.6, u)], look: [x - 26, at[1] + mix(5, 13, ease(u)), z + 15], fov: 58, focus: 11, bite: 2.6, blur: 0.007, near: 0.25, close: [x, at[1] + 1, z], reach: 12 };
  }),
  // Up past the feet, the furnace and the ports, to the rail.
  hoist: shot([3936, 2048], (on) => {
    const u = on.u, rise = ease(Math.min(1, u * 1.04)), p = on.hull(SPOTS.hoist(rise));
    on.basket(p);
    on.her({ at: [p.x, p.y + 0.12, p.z], yaw: mix(-0.9, -2.4, u), pose: "stand", wind: 0.4 });
    on.train();
    const a = mix(-2.5, -1.75, ease(u)), r = mix(4.6, 8.5, ease(u));
    return { eye: [p.x + r * Math.cos(a), p.y + mix(1.9, 2.5, ease(u)), p.z + r * Math.sin(a)], look: [p.x + mix(0.6, -1.5, u), p.y + mix(1.7, 3.4, ease(u)), p.z + mix(0.8, 3, u)], fov: mix(56, 60, u), focus: r, bite: 2.2, blur: 0.006, near: 0.25, close: [p.x, p.y + 1, p.z], reach: 12, ev: 1.3 };
  }),

  // ── Aboard, and afterwards ──
  // Behind her up the high street, past whoever lives there.
  street: shot([256, -80], (on) => {
    const lit = on.act === "alight", walk = lit ? 0.62 - on.seconds * 0.012 : 0.2 + 0.33 * (on.take % 2) + on.seconds * 0.019, way = lit ? -1 : 1;
    const p = on.hull(SPOTS.street(walk)), cam = on.hull(SPOTS.street(walk - way * mix(0.075, 0.062, on.u)));
    if (!lit) on.her({ at: [p.x, p.y, p.z], yaw: 0, stride: on.seconds * 1.27, pose: "walk", base: null });
    return { eye: add(cam, 0, lit ? 1.7 : 1.75, 0.5), look: add(p, way * 7, lit ? 3.1 : 2.3, -0.4), fov: 58, focus: lit ? 20 : 5, bite: lit ? 1 : 1.6, blur: 0.009, near: 0.2, close: [p.x, p.y + 2, p.z], reach: 24, flare: 0, ev: lit ? 1.2 : 1.75, street: add(p, way * 4, 4.4, -0.6) };
  }),
  // Its whole length, from the sand on the sunny side.
  flank: shot([256, -80], (on) => {
    on.train();
    // Then nearer the stern and lower; then from up on the dune.
    const [from, to, z, over, y] = [[-46, 34, -268, 7, 97], [-210, -150, -196, 3, 104], [150, 96, -250, 22, 92]][on.take % 3];
    return { eye: [mix(from, to, on.u), 0, z], over, look: [mix(-14, 10, on.u) - 40 * (on.take % 3 === 1), y, 0], fov: 54, focus: 260, bite: 12, blur: 0.004 };
  }),
  // Low in its path as it comes on.
  prow: shot([1664, 1928], (on) => {
    on.train();
    const side = on.take % 2;
    return { eye: [mix(352, 262, on.u) - 40 * side, 0, side ? mix(-196, -150, on.u) : mix(-104, -72, on.u)], over: side ? 26 : 3.2, look: [0, mix(98, 116, on.u) + 12 * side, -4], fov: 48, focus: 260, bite: 14, blur: 0.004 };
  }),
  // Along the fronts of the houses over the rail.
  gallery: shot([256, -80], (on) => {
    const fore = on.take % 2, x = fore ? mix(92, 44, on.u) : mix(-112, -58, on.u);
    const p = on.hull({ x, y: fore ? 84 : 78, z: -72 }), t = on.hull({ x: x + (fore ? -16 : 17), y: fore ? 82 : 86, z: -20 });
    return { eye: add(p, 0, 0, 0), look: add(t, 0, 0, 0), fov: 44, focus: 46, bite: 5, blur: 0.006, near: 0.4, close: add(t, 0, -8, -6), reach: 44, ev: 1.1 };
  }),
  // Under the keel, into the sun between the legs.
  under: shot([3936, 2048], (on) => {
    on.train();
    return { eye: [mix(-128, -84, on.u), 0, mix(34, 22, on.u)], over: 4.5, look: [90, 37, -26], fov: 60, focus: 90, bite: 8, blur: 0.004, ev: 1.1 };
  }),
  // Over its shoulder, going away into the light.
  quarter: shot([1500, 0], (on) => {
    on.train();
    const close = on.take % 2;
    return { eye: [mix(-352, -318, on.u) + 120 * close, 0, mix(176, 150, on.u) - 40 * close], over: close ? 4 : mix(20, 34, on.u), look: [22, close ? 112 : 92, -10], fov: close ? 56 : 42, focus: 340, bite: 16, blur: 0.004 };
  }),
  // Among the sails.
  sails: shot([256, -80], (on) => {
    const p = on.hull({ x: mix(6, 26, on.u), y: mix(112, 126, on.u), z: -66 }), t = on.hull({ x: 72, y: 118, z: 4 });
    return { eye: add(p, 0, 0, 0), look: add(t, 0, 0, 0), fov: 50, focus: 62, bite: 5, blur: 0.006, close: add(t, 0, -20, 0), reach: 60 };
  }),
  // From a bird's height: the plan of it, and its shadow.
  aerial: shot([1180, 0], (on) => {
    on.train();
    return { eye: [mix(-240, -150, on.u), mix(430, 400, on.u), mix(-250, -290, on.u)], look: [mix(-18, 8, on.u), 38, 14], fov: 40, focus: 470, bite: 30, blur: 0.004 };
  }),

  // ── Becalmed ──
  // It stands still, and behind it the sky has come down to the ground.
  vigil: shot([1664, 1928], (on) => {
    on.train(true);
    return { eye: [mix(640, 590, on.u), 0, mix(-196, -180, on.u)], over: 5, look: [-90, mix(196, 228, on.u), 30], fov: 52, focus: 600, bite: 30, blur: 0.004 };
  }),
  // Round and up the outside of the tower with the flame, the storm behind her.
  stair: shot([3936, 2048], (on) => {
    const u0 = 0.823, step = on.seconds * 0.0021, p = on.hull(SPOTS.stair(u0 + step)), q = on.hull(SPOTS.stair(u0 + step + 0.0265));
    const yaw = Math.atan2(-(q.z - p.z), q.x - p.x);
    on.her({ at: [p.x, p.y, p.z], yaw, stride: on.seconds * 1.3, pose: "climb", wind: 0.5 });
    return { eye: add(q, 0.5, 2.1, -1.3), look: add(p, -1.5, 1.75, -1.1), fov: 58, focus: 7.4, bite: 2.4, blur: 0.009, near: 0.2, close: add(p, 0, 1, 0), reach: 10, ev: 1.15 };
  }),
  // At the rail with the people who live there, looking back at it.
  watch: shot([1500, 0], (on) => {
    const p = on.hull({ x: mix(-121.6, -122.4, on.u), y: 65.85, z: mix(6.5, 5, on.u) }), t = on.hull({ x: -160, y: 70, z: -9 });
    return { eye: add(p, 0, 0, 0), look: add(t, 0, mix(0, 9, on.u), 0), fov: 56, focus: 7, bite: 1.6, blur: 0.005, near: 0.2, close: add(p, -8, 0, -4), reach: 14, ev: 1.05 };
  }),
  // Slack canvas, and the wall over the roofs.
  becalmed: shot([3936, 2048], (on) => {
    const p = on.hull({ x: mix(168, 150, on.u), y: mix(118, 126, on.u), z: -70 });
    return { eye: add(p, 0, 0, 0), look: add(on.hull({ x: -40, y: 122, z: 6 }), 0, 0, 0), fov: 48, focus: 150, bite: 9, blur: 0.005 };
  }),

  // ── The storm ──
  // From well ahead: the wall comes over it.
  swallowed: shot([1664, 1928], (on) => {
    on.train(true);
    return { eye: [mix(560, 520, on.u), 0, -150], over: 4, look: [-60, mix(170, 150, on.u), 10], fov: 48, focus: 500, bite: 30, blur: 0.004 };
  }),
  // At the top. Everything has gone out but the one flame.
  shelter: shot([3936, 2048], (on) => {
    const u = on.u, a = mix(0.16, 0.05, ease(u)), p = on.hull(SPOTS.gallery(a, mix(4.3, 3.45, ease(Math.min(1, u * 1.15)))));
    const offer = ease(Math.min(1, Math.max(0, (u - 0.72) / 0.2)));
    on.her({ at: [p.x, p.y - 0.09, p.z], yaw: Math.PI - 0.1, pose: offer > 0 ? "offer" : "shelter", lift: offer > 0 ? offer : 1, stride: 0, wind: 0.8 });
    // In from beyond the rail to her face, by its light.
    const k = ease(Math.min(1, u * 1.2));
    return { eye: [p.x + mix(1.25, -0.62, k), p.y + mix(1.2, 1.3, k), p.z - mix(2.9, 1.12, k)], look: [p.x - mix(0.12, 0.34, k), p.y + mix(1.18, 1.25, k), p.z + 0.02], fov: mix(34, 41, k), focus: mix(3.1, 1.2, k), bite: 0.8, blur: 0.016, near: 0.06, close: [p.x, p.y + 1, p.z], reach: 5 };
  }),
  // It catches.
  kindle: shot([3936, 2048], (on) => {
    const b = on.hull(BEACON), t = out(on.u);
    return { eye: [b.x + mix(30, 74, t), b.y + mix(-3, -16, t), b.z - mix(24, 62, t)], look: [b.x + 2, b.y - mix(1, 14, t), b.z], fov: 50, focus: mix(38, 96, t), bite: 5, blur: 0.006 };
  }),
  // It walks out of the wall with every lamp burning.
  emerge: shot([1664, 1928], (on) => {
    on.train();
    return { eye: [mix(440, 296, ease(on.u)), 0, mix(-128, -108, on.u)], over: mix(3, 6, on.u), look: [mix(-10, 6, on.u), mix(128, 108, on.u), 0], fov: mix(48, 44, on.u), focus: 400, bite: 26, blur: 0.004 };
  }),
  // From behind the light, out along the beam.
  beam: shot([1180, 0], (on) => {
    const p = on.hull({ x: mix(-176, -158, on.u), y: mix(224, 217, on.u), z: mix(48, 40, on.u) });
    return { eye: add(p, 0, 0, 0), look: add(on.hull({ x: 60, y: 158, z: -20 }), 0, 0, 0), fov: 52, focus: 120, bite: 8, blur: 0.005 };
  }),

  // ── Answered ──
  // Beside her at the rail. Far off in the dark, a light; then another.
  answer: shot([1180, 0], (on) => {
    const p = on.hull(SPOTS.gallery(-0.16, 6.9)), u = on.u;
    on.her({ at: [p.x, p.y - 0.09, p.z], yaw: 0.06, pose: "stand", stride: 0, wind: 0.25 });
    on.others();
    return { eye: [p.x - mix(3.1, 2.7, u), p.y + mix(1.75, 1.62, u), p.z + mix(1.5, 1.15, u)], look: [p.x + 30, p.y + mix(1.9, 3.1, ease(u)), p.z - 5.5], beam: 0, beacon: 0.34, flare: 0, fov: 44, focus: mix(3.4, 60, ease(Math.min(1, Math.max(0, on.seconds - 2) / 2))), bite: 1.6, blur: 0.011, near: 0.15, close: [p.x, p.y + 1, p.z], reach: 6 };
  }),
  // Left behind on the sand as it goes to them, under the first stars.
  recede: shot([1180, 0], (on) => {
    on.others();
    on.train();
    return { eye: [on.ground(-400) - 60 * on.u, 0, 112], over: mix(2.4, 9, ease(on.u)), look: [60, mix(118, 190, ease(on.u)), -50], fov: mix(44, 50, on.u), focus: 480, bite: 30, blur: 0.004, ev: 1.5 };
  }),

  // Reduced motion: one picture for the whole song.
  still: shot([1500, 0], (on) => {
    const x = -250, z = 452, at = [x, on.under(x, z), z];
    on.her({ at, yaw: 0.92, pose: "raise", lift: 1 });
    on.train(true);
    return { eye: [x - 5, at[1] + 2.2, z + 5.4], look: [x + 6, at[1] + 4.4, z - 7.4], fov: 46, focus: 200, bite: 0, blur: 0, ev: 0.8, near: 0.2, close: [x, at[1] + 1, z], reach: 9 };
  }),
};
