import * as THREE from "three";
import { clamp, lerp, smoothstep, tau, v3 } from "./build.js";
import { GROUND } from "./pad.js";
import { DECK } from "./sky.js";

// Camera positions for each shot in camera.js. The vehicle stays at the
// origin and the world moves past it, so a shot is written either against
// the pad (the ground cameras) or against the vehicle's own axes:
//   A  along the stack, towards the nose
//   S  the side that turns skyward as the vehicle pitches over
//   Z  across the flight path
const A = v3(), S = v3(), Z = v3(0, 0, 1), UP = v3(0, 1, 0);
const position = v3(), target = v3(), up = v3();
const on = (a, s, z) => position.set(0, 0, 0).addScaledVector(A, a).addScaledVector(S, s).addScaledVector(Z, z);
const look = (a, s = 0, z = 0) => target.set(0, 0, 0).addScaledVector(A, a).addScaledVector(S, s).addScaledVector(Z, z);
const ease = (u) => u * u * (3 - 2 * u);

const SHOTS = {
  // ── On the pad ──
  padWide({ u, side, pad }) {
    // Looking east, so the first light on the horizon is behind the vehicle.
    position.copy(pad).add(v3(lerp(-236, -205, u), GROUND + 2.4 + 3 * u, -side * lerp(150, 118, u)));
    target.copy(pad).add(v3(4, 37, 0));
    return { fov: 33 };
  },
  stackTilt({ u, side, pad }) {
    const rise = ease(u);
    position.copy(pad).add(v3(31, 5 + 30 * rise, side * 33));
    target.copy(pad).add(v3(0, 12 + 50 * rise, 0));
    return { fov: 30 };
  },
  baseClose({ u, side, pad }) {
    const turn = 0.7 + 0.5 * u;
    position.copy(pad).add(v3(27 * Math.cos(turn), -7.6 + 2 * u, side * 27 * Math.sin(turn)));
    target.copy(pad).add(v3(0, 2.5, 0));
    return { fov: 36 };
  },
  towerTop({ u, side, pad }) {
    position.copy(pad).add(v3(-27 - 3 * u, 71 + 2 * u, side * (15 - 5 * u)));
    target.copy(pad).add(v3(2, 63.5, 0));
    return { fov: 44 };
  },
  apronLow({ u, side, pad }) {
    position.copy(pad).add(v3(104 - 10 * u, GROUND + 1.2, side * (-88 + 14 * u)));
    target.copy(pad).add(v3(0, 33, 0));
    return { fov: 50 };
  },
  frostClose({ u, side, pad }) {
    position.copy(pad).add(v3(10.5, 27 + 6 * u, side * 8.5));
    target.copy(pad).add(v3(0.5, 31 + 6 * u, 0));
    return { fov: 38 };
  },
  arms({ u, side, pad }) {
    position.copy(pad).add(v3(-4 + 7 * u, 53 - 3 * u, side * (31 - 3 * u)));
    target.copy(pad).add(v3(-8, 43, 0));
    return { fov: 46 };
  },
  engines({ u, side, pad }) {
    position.copy(pad).add(v3(4.5, -10.6, side * (16.5 - 1.5 * u)));
    target.copy(pad).add(v3(0, -4.6, 0));
    return { fov: 40, grip: 1 };
  },
  ignition({ u, side, pad }) {
    position.copy(pad).add(v3(98 + 10 * u, GROUND + 1.7, side * 36));
    target.copy(pad).add(v3(0, lerp(-1, 9, u), 0));
    return { fov: 44, grip: 1.25 };
  },
  towerClear({ u, side, pad }) {
    position.copy(pad).add(v3(158, GROUND + 2, side * -20));
    look(lerp(16, 30, u));
    // Open wide at the pad, then follow the vehicle up on a longer lens.
    const range = position.length();
    return { fov: Math.min(lerp(50, 40, u), 2 * Math.atan(150 * (1 + range / 1200) / range) * 360 / tau), grip: 0.9 };
  },
  // A long lens on the ground, opening up as the exhaust trail grows.
  groundTrack({ side, pad, take }) {
    position.copy(pad).add(v3(take % 2 ? 420 : -330, GROUND + 2.2, side * 360));
    look(14);
    const range = position.length();
    return { fov: clamp(2 * Math.atan(120 * (1 + range / 3000) / range) * 360 / tau, 0.7, 52), grip: 0.35 };
  },
  cloudBreak({ u, side, pad, deckDown }) {
    position.copy(pad).add(v3(deckDown * 1000 + 260, (DECK + 0.42) * 1000 + GROUND, side * 760));
    look(24);
    const range = position.length();
    return { fov: clamp(2 * Math.atan(190 / range) * 360 / tau, 8, 40) * lerp(1.25, 1, u), grip: 0.3 };
  },

  // ── Alongside and on board ──
  chase({ u, side, focus, size }) {
    on(focus - 0.5 * size + 0.12 * size * u, 0.3 * size, side * (2.5 * size - 0.3 * size * u));
    look(focus - 0.42 * size);
    return { fov: 36, grip: 0.5 };
  },
  chaseLow({ u, side, size }) {
    on(-0.72 * size, -0.35 * size, side * (1.15 * size + 0.2 * size * u));
    look(0.24 * size);
    return { fov: 42, grip: 0.6 };
  },
  onboardDown({ u, side, stage, root }) {
    const turn = Math.PI + side * 0.42;
    const y = stage < 2 ? 54.5 : 57.6, r = stage < 2 ? 4.5 : 3.75;
    position.set(r * Math.cos(turn), y, r * Math.sin(turn)).applyQuaternion(root.quaternion);
    target.set(1.2 * Math.cos(turn), stage < 2 ? -6 + 6 * u : 40, 1.2 * Math.sin(turn)).applyQuaternion(root.quaternion);
    up.set(Math.cos(turn), 0, Math.sin(turn)).applyQuaternion(root.quaternion);
    return { fov: 66, grip: 1, up, near: 0.3 };
  },
  onboardUp({ u, side, stage, root }) {
    // Low on the stack looking up it. On the upper stage the camera sits
    // on the side that faces the dawn, with the horizon level.
    const turn = stage < 2 ? Math.PI + side * 0.36 : 0.95;
    const y = stage < 2 ? 21.5 : 49.2, r = stage < 2 ? 4.3 : 3.9;
    position.set(r * Math.cos(turn), y, r * Math.sin(turn)).applyQuaternion(root.quaternion);
    target.set((stage < 2 ? 2.6 : 5.2) * Math.cos(turn), y + 34 + 6 * u, (stage < 2 ? 2.6 : 5.2) * Math.sin(turn)).applyQuaternion(root.quaternion);
    if (stage < 2) up.set(Math.cos(turn), 0, Math.sin(turn)).applyQuaternion(root.quaternion);
    else up.copy(S);
    return { fov: 60, grip: 1, up, near: 0.3 };
  },
  boosterSep({ u, side, focus }) {
    on(focus - 78 - 14 * u, 50 - 8 * u, side * 44);
    look(focus - 12);
    return { fov: 46, grip: 0.5 };
  },
  wideLimb({ u, side, focus, size }) {
    on(focus - 2.2 * size + 0.7 * size * u, 0.9 * size, side * 4.6 * size);
    look(focus + 0.3 * size, 0.2 * size);
    return { fov: 30, grip: 0.2 };
  },
  fairing({ u, side }) {
    on(82 - 3 * u, 13 - 2 * u, side * (11 + 4 * u));
    look(66);
    return { fov: 50, grip: 0.4 };
  },
  coreSep({ u, side }) {
    on(27 - 5 * u, 24, side * 66);
    look(45);
    return { fov: 40, grip: 0.3 };
  },
  // Behind the vehicle, looking down the flight path into the dawn.
  sunrise({ u, side, focus }) {
    on(focus - 118 + 22 * u, 22 + 8 * u, -44 + 10 * u);
    look(focus + 120, -35, 84);
    return { fov: 36, grip: 0.3 };
  },
  engineClose({ u, side }) {
    on(39 - 2 * u, 8 - 2 * u, side * (15 - 2 * u));
    look(46.5);
    return { fov: 42, grip: 0.7 };
  },
  deploy({ u, side }) {
    on(76 + 3 * u, 9, side * (13 + 3 * u));
    look(61.5);
    return { fov: 46, grip: 0.15 };
  },
  payloadClose({ u, side, take }) {
    const turn = side * (0.6 + 1.1 * u) + take * 2.1;
    on(63.4 + 6 * Math.sin(turn * 0.7), 19 * Math.sin(turn) + 3, 19 * Math.abs(Math.cos(turn)) + 4);
    look(63.6);
    return { fov: 36, grip: 0.1 };
  },
  payloadWide({ u, side }) {
    on(63.4 - 24 + 6 * u, 8 + 2 * u, -30 + 4 * u);
    look(63.4 + 40, -20, 52);
    return { fov: 31, grip: 0.1 };
  },
};

/**
 * Point the camera for a shot. `flight` is the state from flight.js, `rig`
 * the vehicle's root and anchors. Returns how firmly the camera is fixed to
 * something that shakes.
 */
export function aim(camera, shot, flight, rig) {
  A.set(Math.sin(flight.pitch), Math.cos(flight.pitch), 0);
  S.set(-Math.cos(flight.pitch), Math.sin(flight.pitch), 0);
  const side = shot.take % 2 ? -1 : 1;
  const u = shot.calm ? 0.5 : shot.u;
  const pose = SHOTS[shot.name]({ ...rig, u, take: shot.take, side, stage: flight.stage });
  camera.position.copy(position);
  camera.up.copy(pose.up ?? UP);
  camera.lookAt(target);
  camera.fov = pose.fov;
  const range = position.distanceTo(target);
  camera.near = pose.near ?? Math.max(0.5, range * 0.02);
  camera.far = 120000;
  // A sustained shot breathes a little, except with reduced motion.
  if (!shot.calm) camera.rotateZ(0.012 * Math.sin(shot.u * 2.4 + shot.take));
  return { grip: pose.grip ?? 0.25, range, level: smoothstep(position.y - rig.pad.y, 60, 4) };
}
