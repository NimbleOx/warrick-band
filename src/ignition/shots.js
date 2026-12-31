import * as THREE from "three";
import { clamp, lerp, tau, v3 } from "./build.js";
import { GROUND } from "./pad.js";
import { DECK } from "./sky.js";

// Camera positions for each shot in camera.js. The vehicle stays at the
// origin and the world moves past it, so a shot is written either against
// the pad (the ground cameras) or against the vehicle's own axes:
//   A  along the stack, towards the nose
//   S  the side that turns skyward as the vehicle pitches over
//   Z  across the flight path
// The dawn is ahead and towards +Z, so most cameras stand on the -Z side and
// shoot into it: the hull is rimmed and the horizon burns behind it.
// `blur` is how strongly the lens falls out of focus away from the subject.
const A = v3(), S = v3(), Z = v3(0, 0, 1), UP = v3(0, 1, 0);
const position = v3(), target = v3(), up = v3();
const on = (a, s, z) => position.set(0, 0, 0).addScaledVector(A, a).addScaledVector(S, s).addScaledVector(Z, z);
const look = (a, s = 0, z = 0) => target.set(0, 0, 0).addScaledVector(A, a).addScaledVector(S, s).addScaledVector(Z, z);
const stand = (pad, x, y, z) => position.copy(pad).add(v3(x, y, z));
const face = (pad, x, y, z) => target.copy(pad).add(v3(x, y, z));
const ease = (u) => u * u * (3 - 2 * u);
const wide = (metres, range) => 2 * Math.atan(metres / 2 / range) * 360 / tau;

const SHOTS = {
  // ── On the pad ──
  // Low over the wet apron, the vehicle standing in its own reflection.
  padWide({ u, pad }) {
    stand(pad, lerp(-74, -66, u), GROUND + lerp(1.3, 1.9, u), lerp(-106, -108, u));
    face(pad, -4, 30, 0);
    return { fov: 47, blur: 0.25 };
  },
  // From across the marsh on a very long lens, the dawn stacked up behind.
  padFar({ u, pad }) {
    stand(pad, -900 + 20 * u, GROUND + 7, -760 - 50 * u);
    face(pad, -4 + 3 * u, 40, 0);
    return { fov: 7.6, blur: 0 };
  },
  crane({ u, pad }) {
    stand(pad, lerp(-86, -58, u), lerp(128, 104, ease(u)), lerp(-70, -96, u));
    face(pad, -2, lerp(20, 34, u), 0);
    return { fov: 46, blur: 0.2 };
  },
  stackTilt({ u, pad }) {
    const rise = ease(u);
    stand(pad, lerp(17, 14, u), 1 + 22 * rise, lerp(-27, -30, u));
    face(pad, 0, 12 + 44 * rise, 0);
    return { fov: 44, blur: 0.7 };
  },
  baseClose({ u, take, pad }) {
    const turn = -0.75 - 0.4 * u - 0.5 * (take % 2);
    stand(pad, 21 * Math.cos(turn), -3 + 1.6 * u, 21 * Math.sin(turn));
    face(pad, 0, 1.6, 0);
    return { fov: 40, blur: 0.9 };
  },
  towerTop({ u, pad }) {
    stand(pad, 15 - 2 * u, 71 + 5 * u, -21 - 2 * u);
    face(pad, -5, 63, 0);
    return { fov: 50, blur: 0.6 };
  },
  apronLow({ u, pad }) {
    stand(pad, 58 - 8 * u, GROUND + 0.9, -92 + 10 * u);
    face(pad, -4, 28, 0);
    return { fov: 50, blur: 0.25 };
  },
  frostClose({ u, pad }) {
    stand(pad, 7.4, 34 + 6 * u, -8.2);
    face(pad, 0.4, 36.5 + 6 * u, 0);
    return { fov: 40, blur: 1 };
  },
  arms({ u, pad }) {
    stand(pad, 9 + 2 * u, 55 - 3 * u, -27 - 3 * u);
    face(pad, -8, 47, 0);
    return { fov: 52, blur: 0.5 };
  },
  engines({ u, pad }) {
    stand(pad, 4.5 - u, -11.2, -13.4 + 1.2 * u);
    face(pad, 0.4, -4.2, 0);
    return { fov: 54, grip: 1, blur: 0.8 };
  },
  ignition({ u, pad }) {
    stand(pad, 106 + 6 * u, GROUND + 1.3, -64);
    face(pad, -2, lerp(12, 26, ease(u)), 0);
    return { fov: lerp(40, 46, u), grip: 1.1, blur: 0 };
  },
  // From the air: the vehicle climbing out of a lit bank of smoke.
  towerClear({ u, pad }) {
    stand(pad, lerp(-250, -200, u), lerp(64, 120, u), lerp(-300, -340, u));
    look(lerp(14, 2, u));
    const range = position.length();
    return { fov: clamp(wide(lerp(170, 260, u), range), 10, 50), grip: 0.45, blur: 0 };
  },
  // A long lens on the ground, opening up as the exhaust trail grows.
  groundTrack({ u, pad, take }) {
    stand(pad, take % 2 ? 980 : -1100, GROUND + 4, take % 2 ? -900 : -760);
    look(-lerp(26, 60, u));
    const range = position.length();
    return { fov: clamp(wide(250 * (1 + range / 3600), range), 1.2, 40), grip: 0.2, blur: 0 };
  },
  // Waiting above the deck for the vehicle to come up through it.
  cloudBreak({ u, pad, deckDown }) {
    stand(pad, deckDown * 1000 - 430 + 60 * u, (DECK + 0.66) * 1000 + GROUND, -560);
    const vehicle = look(-90).clone();
    // Watch the cloud until it breaks, then follow the vehicle up.
    const above = -(pad.y + DECK * 1000);
    face(pad, deckDown * 1000 + 40, DECK * 1000 + 420, 0).lerp(vehicle, clamp((above + 40) / 420, 0, 1));
    target.y = Math.max(target.y, pad.y + DECK * 1000 + 420);
    return { fov: clamp(wide(520 + 260 * u, above < 0 ? 700 : position.distanceTo(vehicle)), 11, 44), grip: 0.2, blur: 0 };
  },

  // ── Alongside and on board ──
  chase({ u, focus, size, take }) {
    const low = take % 2;
    on(focus - (0.72 - 0.16 * u) * size, (low ? 0.22 : 0.52) * size, -(1.75 - 0.25 * u) * size);
    look(focus - 0.2 * size, -0.14 * size);
    return { fov: 38, grip: 0.4, blur: 0.15 };
  },
  // Holding still while the vehicle goes by.
  flyby({ u, focus, size }) {
    const pass = lerp(0.95, -0.75, u);
    on(focus + pass * size, 0.2 * size, -0.62 * size);
    look(focus + (pass > 0 ? 0.1 : -0.1) * size - 0.2 * size * (1 - Math.abs(pass)));
    return { fov: 50, grip: 0.7, blur: 0.25 };
  },
  chaseLow({ u, size, focus }) {
    on(focus - 1.28 * size + 0.16 * size * u, (0.34 - 0.1 * u) * size, -(0.7 + 0.12 * u) * size);
    look(focus + 0.12 * size, -0.12 * size);
    return { fov: 46, grip: 0.6, blur: 0.15 };
  },
  onboardDown({ u, stage, root }) {
    const turn = -1.22;
    const y = stage < 2 ? 56.5 : 57.6, r = stage < 2 ? 6.6 : 5;
    position.set(r * Math.cos(turn), y, r * Math.sin(turn)).applyQuaternion(root.quaternion);
    target.set(3 * Math.cos(turn), stage < 2 ? 2 + 6 * u : 41, 3 * Math.sin(turn)).applyQuaternion(root.quaternion);
    up.set(Math.cos(turn), 0.2, Math.sin(turn)).applyQuaternion(root.quaternion).lerp(UP, 0.35).normalize();
    return { fov: 68, grip: 1, up, near: 0.3, blur: 0.3 };
  },
  onboardUp({ u, stage, root }) {
    // Low on the stack looking up it, with the dawn over its shoulder.
    const turn = stage < 2 ? -2.2 : -2.35;
    const y = stage < 2 ? 9 : 45.6, r = stage < 2 ? 7.4 : 5.6;
    position.set(r * Math.cos(turn), y, r * Math.sin(turn)).applyQuaternion(root.quaternion);
    target.set(0.9 * Math.cos(turn), y + 30 + 5 * u, 0.9 * Math.sin(turn)).applyQuaternion(root.quaternion);
    up.copy(UP).lerp(S, 0.6).normalize();
    return { fov: 62, grip: 1, up, near: 0.3, blur: 0.3 };
  },
  boosterSep({ u, focus }) {
    on(focus - 88 - 6 * u, 42 - 12 * u, -78 + 6 * u);
    look(focus - 26);
    return { fov: 44, grip: 0.5, blur: 0.15 };
  },
  // The whole bell of exhaust, with the edge of the world under it.
  wideLimb({ u, focus, size }) {
    on(focus - 3.2 * size + 0.8 * size * u, 0.9 * size, -5.2 * size);
    look(focus - 1.1 * size, -0.5 * size, 1.2 * size);
    return { fov: 40, grip: 0.12, blur: 0 };
  },
  fairing({ u }) {
    on(84 - 5 * u, 9 + 2 * u, -21 + 2 * u);
    look(65, -1);
    return { fov: 50, grip: 0.35, blur: 0.5 };
  },
  coreSep({ u }) {
    on(33 - 9 * u, 15, -44 - 6 * u);
    look(46 - 4 * u, -2);
    return { fov: 46, grip: 0.3, blur: 0.3 };
  },
  // Behind the vehicle, looking down the flight path into the dawn.
  sunrise({ u, focus }) {
    on(focus - 44 + 12 * u, 11 + 4 * u, -27 + 5 * u);
    look(focus + 60, -15, 46);
    return { fov: 40, grip: 0.3, blur: 0.15 };
  },
  engineClose({ u }) {
    on(37.5 - 3 * u, 4.5 + 2 * u, -13.5 + 1.5 * u);
    look(47.5, -0.6);
    return { fov: 46, grip: 0.7, blur: 0.8 };
  },
  deploy({ u }) {
    on(74 + 2 * u, 7, -14.5 - 2.5 * u);
    look(61.5, -1);
    return { fov: 48, grip: 0.12, blur: 0.5 };
  },
  payloadClose({ u, take }) {
    const turn = 0.45 + 0.4 * u + 0.35 * (take % 3);
    on(63.4 + 9 - 7 * u, 17 * Math.cos(turn), -17 * Math.sin(turn));
    look(63.8, -0.4);
    return { fov: 48, grip: 0.08, blur: 0.4 };
  },
  payloadWide({ u }) {
    on(63.4 - 25 + 7 * u, 8 + 2 * u, -27 + 4 * u);
    look(63.4 + 26, -13, 30);
    return { fov: 40, grip: 0.08, blur: 0.15 };
  },
};

/**
 * Point the camera for a shot. `flight` is the state from flight.js, `rig`
 * the vehicle's root and anchors. Returns how firmly the camera is fixed to
 * something that shakes, and what the lens is focused on.
 */
export function aim(camera, shot, flight, rig) {
  A.set(Math.sin(flight.pitch), Math.cos(flight.pitch), 0);
  S.set(-Math.cos(flight.pitch), Math.sin(flight.pitch), 0);
  const u = shot.calm ? 0.5 : shot.u;
  const pose = SHOTS[shot.name]({ ...rig, u, take: shot.take, stage: flight.stage });
  camera.position.copy(position);
  camera.up.copy(pose.up ?? UP);
  camera.lookAt(target);
  camera.fov = pose.fov;
  const range = position.distanceTo(target);
  camera.near = pose.near ?? clamp(range * 0.02, 0.4, 12);
  camera.far = 160000;
  // A held shot is never quite still: an operator's hands, or a long lens
  // breathing on its mount. Not with reduced motion.
  if (!shot.calm) {
    const t = shot.u * (shot.end - shot.start), scale = camera.fov / 40;
    camera.rotateX(scale * 0.0035 * (Math.sin(t * 1.3 + shot.take) + 0.6 * Math.sin(t * 2.9)));
    camera.rotateY(scale * 0.004 * (Math.sin(t * 1.1 + 2) + 0.5 * Math.sin(t * 2.3 + 1)));
    camera.rotateZ(0.008 * Math.sin(shot.u * 2.4 + shot.take));
  }
  // In flight the camera often aims past the vehicle, but the lens stays on it.
  const sharp = flight.alt > 0.3 ? Math.min(range, position.distanceTo(target.copy(A).multiplyScalar(rig.focus))) : range;
  return { grip: pose.grip ?? 0.25, range, sharp, blur: pose.blur ?? 0.3 };
}
