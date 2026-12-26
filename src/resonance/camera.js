import { Matrix4, Vector3 } from "three";
import { PLATE, clamp, lerp, smoothstep, tau } from "./hall.js";

// The sand is what this film is about, so the whole floor is in every frame.
// A shot only says where the camera stands: its angle round the hall from
// the entrance, how far from the axis and how high. fit() then finds the
// tilt and the lens that hold the plate's entire rim.
const RIM = 72;
// Room left round the plate, as shares of the picture. The view picker lies
// over the top edge.
const MARGIN = { top: 0.12, bottom: 0.035, side: 0.03 };

/** Where the rim falls, in tangents from the middle of the lens. */
function extent(r, y, pitch) {
  const c = Math.cos(pitch), s = Math.sin(pitch);
  let top = -Infinity, bottom = Infinity, side = 0;
  for (let i = 0; i <= RIM; i++) {
    const a = (Math.PI * i) / RIM;
    const ahead = r - PLATE * Math.cos(a), across = PLATE * Math.sin(a);
    const depth = Math.max(1e-3, ahead * c + y * s);
    const rise = (ahead * s - y * c) / depth;
    top = Math.max(top, rise);
    bottom = Math.min(bottom, rise);
    side = Math.max(side, across / depth);
  }
  return { top, bottom, side };
}

/**
 * The tilt below the horizon and the vertical field of view (degrees) that
 * put the whole plate in a picture of this shape, from r metres off the
 * hall's axis and y above the floor. The plate rests on the bottom margin
 * and any room to spare goes above it, to the monoliths and the light;
 * from overhead (`centred` 1) it is shared.
 */
export function fit(r, y, aspect, centred = 0) {
  const up = 1 - 2 * MARGIN.top, down = 1 - 2 * MARGIN.bottom, wide = aspect * (1 - 2 * MARGIN.side);
  const solve = (above) => {
    let lo = 0.02, hi = Math.PI / 2;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (above(mid)) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  // Tilting down lifts the plate in the picture.
  const even = solve((pitch) => {
    const e = extent(r, y, pitch);
    return e.top / up > -e.bottom / down;
  });
  const lens = (pitch) => {
    const e = extent(r, y, pitch);
    return Math.max(e.top / up, -e.bottom / down, e.side / wide);
  };
  const low = solve((pitch) => {
    const e = extent(r, y, pitch);
    return -e.bottom / down < Math.max(e.top / up, e.side / wide);
  });
  const pitch = lerp(low, even, centred);
  return { pitch, fov: (360 / Math.PI) * Math.atan(lens(pitch)) };
}

const ease = (u) => smoothstep(u, 0, 1);

/**
 * Where the camera stands for a cut (shots.at(step)): { a, r, y }. Each shot
 * is a short move between two places, eased, so a seek into the middle of
 * one lands mid-move. `facing` is the angle of the monolith an "across" shot
 * looks at over the sand.
 */
export function stand({ shot, u }, { facing = null, calm = false } = {}) {
  const e = ease(u);
  const side = shot.turn % 2 ? -1 : 1;
  const around = shot.turn * 2.39996; // the golden angle: no two shots from the same place
  const between = (from, to) => ({
    a: lerp(from[0], to[0], e), r: lerp(from[1], to[1], e), y: lerp(from[2], to[2], e),
  });
  if (calm) return { a: 0, r: 13.2, y: 12 }; // one frame for the whole song
  switch (shot.kind) {
    // Down out of the dark under the roof, facing in from the entrance.
    case "threshold": return between([0, 13.2, 13], [0, 13.3, 10.6]);
    case "withdraw": return between([0, 13.3, 10.6], [0, 13.2, 13]);
    // Straight down, turning slowly, to read the figure.
    case "zenith": return between([around - side * 0.35, 0.6, 31], [around + side * 0.35, 0.6, 29]);
    // Over the roof's edge, leaning in, so the ridges stand up.
    case "lean": return between([around - side * 0.3, 13, 26], [around + side * 0.3, 11, 24]);
    // Low in the ring, over the sand to whichever monolith is busiest.
    case "across": {
      const a = (facing ?? around) + Math.PI;
      return between([a - side * 0.24, 13.4, 7.2], [a + side * 0.1, 13.4, 8.2]);
    }
    // Up through the roof as it draws back.
    case "unveil": return between([side * 0.3, 13.2, 9.6], [-side * 0.15, 4, 28]);
    // Round the hall under the capitals.
    default: return between([around - side * 0.5, 13.2, 12], [around + side * 0.4, 13.2, 10.8]);
  }
}

/**
 * How much of a monolith stands between the eye and the sand, 0 to 1: it is
 * drawn that much fainter, so nothing ever hides part of the figure.
 */
export function hides(eye, { foot, high, size }, lift = 0) {
  let nearest = Infinity;
  for (let i = 0; i < 40; i++) {
    const a = (tau * (i % 10)) / 10;
    const x = foot.x + Math.sin(a) * 1.3 * size, z = foot.z + Math.cos(a) * 1.3 * size;
    const y = foot.y + lift + (high * (1 + Math.floor(i / 10))) / 4;
    if (y >= eye.y) continue;
    // Where the line of sight through this point comes down on the floor.
    const t = eye.y / (eye.y - y);
    nearest = Math.min(nearest, Math.hypot(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t));
  }
  return 1 - smoothstep(nearest, PLATE - 0.3, PLATE + 0.1);
}

const basis = new Matrix4(), right = new Vector3(), up = new Vector3(), back = new Vector3();

/** Aim `camera` for a cut. Returns how far overhead it is, 0 to 1. */
export function frameShot(camera, cut, { facing, calm, drag, jolt = 0, time = 0 }) {
  let { a, r, y } = stand(cut, { facing, calm });
  // A hand on the picture walks round the floor and up over it.
  if (drag) {
    a += drag.x * Math.PI * 0.9;
    const lift = clamp(drag.y, -1, 1);
    if (lift > 0) { y = lerp(y, 31, lift); r = lerp(r, 0.6, lift); }
    else if (y < 15) y = lerp(y, 7, -lift);
    else { y = lerp(y, 24, -lift); r = lerp(r, 13, -lift); }
  }
  const overhead = smoothstep(y, 15, 27) * (1 - smoothstep(r, 4, 14) * 0.6);
  const { pitch, fov } = fit(r, y, camera.aspect, overhead);
  const s = Math.sin(a), c = Math.cos(a);
  camera.position.set(s * r, y, c * r);
  right.set(c, 0, -s);
  back.set(s * Math.cos(pitch), Math.sin(pitch), c * Math.cos(pitch));
  up.crossVectors(back, right);
  camera.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
  if (!calm) {
    camera.rotateZ(0.005 * Math.sin((time * tau) / 21));
    // The kick comes up through the floor.
    camera.position.y += 0.02 * jolt * Math.sin(time * 61);
  }
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return overhead;
}
