import { RING, clamp, polar, smoothstep, v3 } from "./hall.js";

const eye = v3(), aim = v3(), up = v3();

/**
 * Put the camera where the cut says: `cut` is shots.at(step), `focus` the
 * monolith a "stone" shot is about. Each shot is a short move between two
 * poses, eased, so a seek into the middle of one lands mid-move.
 */
export function frameShot(camera, cut, { focus, calm, drag, jolt = 0, time = 0 }) {
  const { shot, u } = cut;
  const e = smoothstep(u, 0, 1);
  const side = shot.turn % 2 ? -1 : 1;
  const around = shot.turn * 2.39996; // the golden angle: no two shots from the same place
  let fov = 46, roll = 0;
  up.set(0, 1, 0);
  const kind = calm ? "still" : shot.kind === "stone" && !focus ? "orbit" : shot.kind;
  switch (kind) {
    case "still":
      // One frame for the whole song: inside the columns, the plate below.
      eye.set(0.4, 3.1, 14.1);
      aim.set(0, 2.2, 0);
      fov = 58;
      break;
    case "threshold":
      // In from the ambulatory, between the two columns at the entrance.
      eye.set(0.5 * (1 - e), 2.25 - 0.25 * e, 19.3 - 3.9 * e);
      aim.set(0, 2.7, 0);
      fov = 50;
      break;
    case "withdraw":
      eye.set(0.5 * e, 2 + 0.25 * e, 15.4 + 3.9 * e);
      aim.set(0, 2.7, 0);
      fov = 50;
      break;
    case "zenith":
      // Straight down through the roof, turning slowly, to read the figure.
      eye.set(Math.sin(around) * 1.4, 32 - 3.5 * e, Math.cos(around) * 1.4);
      aim.set(0, 0, 0);
      up.set(Math.sin(around + side * (0.3 - 0.6 * e)), 0, -Math.cos(around + side * (0.3 - 0.6 * e)));
      fov = 47;
      break;
    case "skim": {
      // Low over the ridges towards the far monoliths.
      const a = around + side * (0.6 - 0.55 * e);
      eye.copy(polar(a, 8.9 - 1.5 * e, 0.62 + 0.2 * e));
      aim.copy(polar(around + Math.PI + side * 0.25, 5.5, 1.9));
      fov = 44;
      roll = side * 0.02;
      break;
    }
    case "stone": {
      // From the plate, looking up at a ringing monolith.
      const a = focus.angle + side * (0.44 - 0.34 * e);
      eye.copy(polar(a, RING - 4.9 + 0.7 * e, 0.95 + 0.6 * e));
      aim.set(focus.foot.x, focus.foot.y + focus.high * 0.5 + focus.lift * 0.85, focus.foot.z).multiplyScalar(0.97);
      fov = 43;
      break;
    }
    case "orbit": {
      // Round the rim of the plate, high enough to read the figure with the
      // far monoliths standing over it.
      const a = around + side * (-0.42 + 0.84 * e);
      eye.copy(polar(a, 10.9, 4.3 + 1.2 * e));
      aim.copy(polar(a + Math.PI, 3.4, 0.9));
      fov = 56;
      break;
    }
    case "unveil": {
      // On the axis, low, tilting up as the roof draws back.
      const lift = smoothstep(u, 0.05, 0.8);
      eye.set(0.9 * side * (1 - e), 0.8 + 0.5 * e, 11.7 - 1.6 * e);
      aim.set(0, 2.2 + 4.3 * lift, -1 - 2.5 * lift);
      fov = 64;
      break;
    }
  }
  camera.position.copy(eye);
  camera.up.copy(up);
  camera.lookAt(aim);
  // A hand on the picture looks around from where the camera stands.
  if (drag) {
    camera.rotateY(-0.55 * drag.x);
    camera.rotateX(0.35 * drag.y);
  }
  if (!calm) {
    camera.rotateZ(roll + 0.006 * Math.sin(time * 0.31));
    // The kick comes up through the floor.
    camera.position.y += 0.02 * jolt * Math.sin(time * 61);
  }
  const fit = Math.max(1, (4 / 3) / camera.aspect);
  camera.fov = clamp((360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * fit), 20, 100);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return kind;
}
